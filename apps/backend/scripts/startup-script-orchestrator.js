/**
 * Version-agnostic startup migration orchestrator.
 *
 * Usage: npm run migrate
 *         (or startup via bin/www.js)
 *
 * Runs every registered versioned script (ascending by version) followed by
 * every recurring script on each boot. All registered scripts must be idempotent.
 */

const { MongoClient } = require("mongodb");

const config = require("../config");
const { DATABASE_NAME } = require("../crdc-datahub-database-drivers/database-constants");

const backfillSubmissionRequestID = require("./recurring/backfill-submission-request-id");
const ensureCollections = require("./recurring/ensure-collections");
const ensureIndexes = require("./recurring/ensure-indexes");
const syncPbacDefaults = require("./recurring/sync-pbac-defaults");
const initializeFeatureFlagsConfig = require("./versioned/3-7-2-initialize-feature-flags-config");
const initializeModelContentConfig = require("./versioned/3-7-2-initialize-model-content-config");
const deleteDataCommonsListConfig = require("./versioned/3-8-0-delete-data-commons-list-config");

const VERSIONED = [
  {
    file: "versioned/3-7-2-initialize-model-content-config.js",
    module: initializeModelContentConfig,
  },
  {
    file: "versioned/3-7-2-initialize-feature-flags-config.js",
    module: initializeFeatureFlagsConfig,
  },
  {
    file: "versioned/3-8-0-delete-data-commons-list-config.js",
    module: deleteDataCommonsListConfig,
  },
  // Add new versioned scripts here, ascending by version
];

const RECURRING = [
  // Must precede ensure-indexes: it does not create collections.
  {
    file: "recurring/ensure-collections.js",
    module: ensureCollections,
  },
  {
    file: "recurring/ensure-indexes.js",
    module: ensureIndexes,
  },
  {
    file: "recurring/sync-pbac-defaults.js",
    module: syncPbacDefaults,
  },
  {
    file: "recurring/backfill-submission-request-id.js",
    module: backfillSubmissionRequestID,
  },
];

/**
 * Connects a MongoClient to DocumentDB and returns the target database handle.
 * @param {import('mongodb').MongoClient} client
 * @returns {Promise<{db: import('mongodb').Db, dbName: string}>}
 */
async function createDatabaseConnection(client) {
  await client.connect();

  const dbName = DATABASE_NAME;
  const db = client.db(dbName);

  console.log(`📊 Connected to database: ${dbName}`);

  return { db, dbName };
}

/**
 * Closes the DocumentDB client connection.
 * @param {import('mongodb').MongoClient} client
 * @returns {Promise<void>}
 */
async function closeDatabaseConnection(client) {
  try {
    await client.close();
    console.log("✅ Database connection closed");
  } catch (error) {
    console.error("❌ Error closing database connection:", error.message);
  }
}

/**
 * Executes a list of migration entries sequentially against the given db handle.
 * Continues running remaining scripts when one returns success: false or throws.
 * @param {import('mongodb').Db} db
 * @param {{ file: string, type: 'versioned'|'recurring', module: { name: string, run: Function } }[]} entries
 * @returns {Promise<{ name: string, file: string, type: 'versioned'|'recurring', success: boolean, result?: object, error?: string }[]>}
 */
async function runMigrations(db, entries) {
  const results = [];

  /* eslint-disable no-restricted-syntax, no-await-in-loop -- scripts must execute sequentially in registration order */
  for (const entry of entries) {
    const scriptName = entry.module?.name || entry.file;
    console.log(`🔄 ${scriptName} (${entry.file})`);
    try {
      const result = await entry.module.run(db);
      const success = result?.success !== false;
      if (success) {
        console.log(`✅ ${scriptName} (${entry.file})`);
      } else {
        console.error(
          `❌ ${scriptName} (${entry.file}) failed: ${result?.error || "unknown error"}`
        );
      }
      results.push({
        name: scriptName,
        file: entry.file,
        type: entry.type,
        success,
        result,
      });
    } catch (error) {
      console.error(`❌ ${scriptName} (${entry.file}) failed: ${error.message}`);
      results.push({
        name: scriptName,
        file: entry.file,
        type: entry.type,
        success: false,
        error: error.message,
      });
    }
  }
  /* eslint-enable no-restricted-syntax, no-await-in-loop */

  return results;
}

/**
 * Connects to DocumentDB, runs all registered versioned and recurring startup scripts,
 * and closes the connection.
 * @returns {Promise<{success: boolean, duration?: number, migrationsExecuted?: number, migrationsSuccessful?: number, results?: object[], error?: string}>}
 */
async function orchestrateMigration() {
  console.log("🚀 Starting startup migrations execution...");
  console.log("============================================================");

  const startTime = new Date();
  const client = new MongoClient(config.document_db_connection_string);

  try {
    const { db } = await createDatabaseConnection(client);

    const entries = [
      ...VERSIONED.map((entry) => ({ ...entry, type: "versioned" })),
      ...RECURRING.map((entry) => ({ ...entry, type: "recurring" })),
    ];

    const results = await runMigrations(db, entries);

    const endTime = new Date();
    const duration = endTime - startTime;
    const successCount = results.filter((m) => m.success).length;
    const totalCount = results.length;

    console.log(
      `✅ Migration process completed: ${successCount}/${totalCount} successful (${duration}ms)`
    );

    if (successCount !== totalCount) {
      console.warn("⚠️  Some migrations encountered issues - see errors above");
    }

    return {
      success: successCount === totalCount,
      duration,
      migrationsExecuted: totalCount,
      migrationsSuccessful: successCount,
      results,
    };
  } catch (error) {
    console.error("❌ Migration orchestration failed:", error.message);
    return { success: false, error: error.message };
  } finally {
    if (client) {
      await closeDatabaseConnection(client);
    }
  }
}

/**
 * CLI entrypoint for running migrations standalone.
 * @returns {Promise<void>}
 */
async function main() {
  try {
    const result = await orchestrateMigration();
    process.exit(result.success ? 0 : 1);
  } catch (error) {
    console.error("\n❌ Fatal error:", error.message);
    process.exit(1);
  }
}

// Registered only for CLI runs. bin/www.js imports this module, and process-wide
// handlers here would otherwise terminate the running server.
if (require.main === module) {
  process.on("unhandledRejection", (error) => {
    console.error("❌ Unhandled rejection:", error.message);
    process.exit(1);
  });

  process.on("SIGINT", () => {
    console.log("\n🛑 Received SIGINT, shutting down gracefully...");
    process.exit(0);
  });

  main();
}

module.exports = {
  orchestrateMigration,
  runMigrations,
};

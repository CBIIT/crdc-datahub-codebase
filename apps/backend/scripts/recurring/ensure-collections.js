/**
 * Recurring: create DocumentDB collections declared in COLLECTIONS when they are missing.
 * Must run before ensure-indexes, which does not create collections.
 * Idempotent: existing collections are skipped. A concurrent "namespace exists" error
 * (another instance created the collection first) is treated as skipped.
 * Errors on one collection are logged; remaining collections still run.
 */

const {
  MESSAGE_COLLECTION,
  MESSAGE_READ_STATUS_COLLECTION,
} = require("../../crdc-datahub-database-drivers/database-constants");

const name = "Ensure DocumentDB collections";

const NAMESPACE_EXISTS_CODE = 48;

/**
 * Collections to ensure. Add new entries here.
 * @type {string[]}
 */
const COLLECTIONS = [MESSAGE_COLLECTION, MESSAGE_READ_STATUS_COLLECTION];

/**
 * @param {{ code?: number, message?: string }} error
 * @returns {boolean}
 */
function isNamespaceExists(error) {
  return (
    error?.code === NAMESPACE_EXISTS_CODE ||
    (error?.message || "").toLowerCase().includes("already exists")
  );
}

/**
 * Creates each collection in COLLECTIONS that does not exist yet.
 * @param {import('mongodb').Db} db
 * @returns {Promise<{success: boolean, created: number, skipped: number, error?: string}>}
 */
async function run(db) {
  console.log("🔄 Ensuring DocumentDB collections...");
  let created = 0;
  let skipped = 0;
  const errors = [];

  try {
    const existing = await db.listCollections({}, { nameOnly: true }).toArray();
    const existingNames = new Set(existing.map((entry) => entry.name));

    /* eslint-disable no-restricted-syntax, no-await-in-loop, no-continue -- sequential creation over a short list */
    for (const collectionName of COLLECTIONS) {
      if (existingNames.has(collectionName)) {
        console.log(`   ⏭️  ${collectionName} already exists`);
        skipped += 1;
        continue;
      }
      try {
        await db.createCollection(collectionName);
        console.log(`   ✅ Created ${collectionName}`);
        created += 1;
      } catch (error) {
        if (isNamespaceExists(error)) {
          console.log(`   ⏭️  ${collectionName} already exists`);
          skipped += 1;
        } else {
          console.error(`❌ Error creating ${collectionName}:`, error.message);
          errors.push(`${collectionName}: ${error.message}`);
        }
      }
    }
    /* eslint-enable no-restricted-syntax, no-await-in-loop, no-continue */

    if (errors.length > 0) {
      const error = errors.join("; ");
      console.error("❌ Error ensuring collections:", error);
      return { success: false, created, skipped, error };
    }
    console.log(`✅ Collection ensure completed: ${created} created, ${skipped} skipped`);
    return { success: true, created, skipped };
  } catch (error) {
    console.error("❌ Error ensuring collections:", error.message);
    return { success: false, created, skipped, error: error.message };
  }
}

module.exports = {
  name,
  run,
  COLLECTIONS,
};

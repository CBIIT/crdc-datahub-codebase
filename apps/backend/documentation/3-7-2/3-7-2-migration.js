/**
 * 3.7.2 Migration Script
 *
 * Usage: npm run migrate
 *         (or startup via bin/www.js)
 *
 * Migration files:
 * - initialize-model-content-config.js: Initialize MODEL_CONTENT configuration
 * - initialize-feature-flags-config.js: Initialize FEATURE_FLAGS configuration
 * - ensure-indexes-migration.js: Ensure DocumentDB indexes (recurring)
 * - sync-pbac-defaults-migration.js: Sync PBAC defaults from JSON (recurring)
 * - backfill-submission-submission-request-id.js: Backfill Submission.submissionRequestID (recurring)
 */

const {
    createDatabaseConnection,
    closeDatabaseConnection
} = require('../recurring-steps/migration-utils');

const { executeEnsureIndexes } = require('./ensure-indexes-migration');
const { executeSyncPbacDefaults } = require('./sync-pbac-defaults-migration');
const { executeBackfillSubmissionRequestID } = require('./backfill-submission-submission-request-id');
const { executeInitializeModelContentConfig } = require('./initialize-model-content-config');
const { executeInitializeFeatureFlagsConfig } = require('./initialize-feature-flags-config');

async function orchestrateMigration() {
    console.log('🚀 Starting 3.7.2 migrations execution...');
    console.log('============================================================');

    const startTime = new Date();
    let client;

    try {
        const dbConnection = await createDatabaseConnection();
        client = dbConnection.client;
        const db = dbConnection.db;

        const availableMigrations = [
            {
                name: 'Initialize MODEL_CONTENT configuration',
                file: 'initialize-model-content-config.js',
                execute: () => executeInitializeModelContentConfig(db)
            },
            {
                name: 'Initialize FEATURE_FLAGS configuration',
                file: 'initialize-feature-flags-config.js',
                execute: () => executeInitializeFeatureFlagsConfig(db)
            },
            {
                name: 'Ensure DocumentDB indexes (recurring)',
                file: 'ensure-indexes-migration.js',
                execute: () => executeEnsureIndexes(db)
            },
            {
                name: 'Sync PBAC defaults from JSON (recurring)',
                file: 'sync-pbac-defaults-migration.js',
                execute: () => executeSyncPbacDefaults(db)
            },
            {
                name: 'Backfill Submission.submissionRequestID (recurring)',
                file: 'backfill-submission-submission-request-id.js',
                execute: () => executeBackfillSubmissionRequestID(db)
            }
        ];

        const migrations = [];

        for (const migration of availableMigrations) {
            try {
                const result = await migration.execute();
                migrations.push({
                    name: migration.name,
                    file: migration.file,
                    success: result.success !== false,
                    result
                });
            } catch (error) {
                console.error(`❌ ${migration.name} failed: ${error.message}`);
                migrations.push({
                    name: migration.name,
                    file: migration.file,
                    success: false,
                    error: error.message
                });
            }
        }

        const endTime = new Date();
        const duration = endTime - startTime;
        const successCount = migrations.filter((m) => m.success).length;
        const totalCount = migrations.length;

        console.log(`✅ Migration process completed: ${successCount}/${totalCount} successful (${duration}ms)`);

        if (successCount !== totalCount) {
            console.warn('⚠️  Some migrations encountered issues - see errors above');
        }

        return {
            success: successCount === totalCount,
            duration,
            migrationsExecuted: totalCount,
            migrationsSuccessful: successCount,
            results: migrations
        };
    } catch (error) {
        console.error('❌ Migration orchestration failed:', error.message);
        return { success: false, error: error.message };
    } finally {
        if (client) {
            await closeDatabaseConnection(client);
        }
    }
}

async function main() {
    try {
        const result = await orchestrateMigration();
        process.exit(result.success ? 0 : 1);
    } catch (error) {
        console.error('\n❌ Fatal error:', error.message);
        process.exit(1);
    }
}

// Registered only for CLI runs. bin/www.js imports this module, and process-wide
// handlers here would otherwise terminate the running server.
if (require.main === module) {
    process.on('unhandledRejection', (error) => {
        console.error('❌ Unhandled rejection:', error.message);
        process.exit(1);
    });

    process.on('SIGINT', () => {
        console.log('\n🛑 Received SIGINT, shutting down gracefully...');
        process.exit(0);
    });

    main();
}

module.exports = {
    orchestrateMigration
};

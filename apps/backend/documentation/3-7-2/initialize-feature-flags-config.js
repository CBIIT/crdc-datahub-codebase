const { createNewConfiguration } = require("../recurring-steps/migration-utils");
const {
  FEATURE_FLAGS_CONFIG_TYPE,
  DEFAULT_FEATURE_FLAGS,
} = require("../../constants/feature-flag-constants");

const FEATURE_FLAGS_CONFIG_ID = "e428bb9c-aa35-4060-9148-a0c995c8d479";

/**
 * Add the FEATURE_FLAGS configuration if missing
 *
 * @param {import('mongodb').Db} db - MongoDB database connection
 * @returns {Promise<{success: boolean, created?: boolean, skipped?: boolean, error?: string}>}
 */
async function executeInitializeFeatureFlagsConfig(db) {
  console.log("🔄 Executing initialize feature flags config...");
  try {
    const result = await createNewConfiguration(
      db,
      FEATURE_FLAGS_CONFIG_ID,
      FEATURE_FLAGS_CONFIG_TYPE,
      { ...DEFAULT_FEATURE_FLAGS }
    );
    if (result.success) {
      console.log("✅ Initialize feature flags config completed successfully");
    } else {
      console.log("❌ Initialize feature flags config failed");
    }
    return result;
  } catch (error) {
    console.error("❌ Error executing initialize feature flags config:", error.message);
    return { success: false, error: error.message };
  }
}

module.exports = {
  executeInitializeFeatureFlagsConfig,
};

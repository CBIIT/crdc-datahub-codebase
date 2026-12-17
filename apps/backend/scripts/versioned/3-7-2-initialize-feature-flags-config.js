/**
 * Versioned 3.7.2: initialize the FEATURE_FLAGS configuration document.
 * Idempotent: skips when a configuration document with type FEATURE_FLAGS already exists.
 */

const {
  FEATURE_FLAGS_CONFIG_TYPE,
  DEFAULT_FEATURE_FLAGS,
} = require("../../constants/feature-flag-constants");

const name = "Initialize FEATURE_FLAGS configuration";

const FEATURE_FLAGS_CONFIG_ID = "e428bb9c-aa35-4060-9148-a0c995c8d479";

/**
 * Inserts a configuration document when no document with this type exists.
 * Does not modify an existing document.
 * @param {import('mongodb').Db} db
 * @param {string} fixedID _id used when inserting
 * @param {string} type Configuration type discriminator
 * @param {object} keys Configuration keys
 * @returns {Promise<{success: boolean, created: boolean, skipped?: boolean}>}
 */
async function createNewConfiguration(db, fixedID, type, keys) {
  const configurationCollection = db.collection("configuration");
  const existingConfiguration = await configurationCollection.findOne({ type });
  if (existingConfiguration) {
    console.log(`Configuration with type ${type} already exists`);
    return { success: true, created: false, skipped: true };
  }
  await configurationCollection.insertOne({
    _id: fixedID,
    type,
    keys,
  });
  return { success: true, created: true };
}

/**
 * Adds the FEATURE_FLAGS configuration document if missing.
 * @param {import('mongodb').Db} db
 * @returns {Promise<{success: boolean, created?: boolean, skipped?: boolean, error?: string}>}
 */
async function run(db) {
  try {
    return await createNewConfiguration(db, FEATURE_FLAGS_CONFIG_ID, FEATURE_FLAGS_CONFIG_TYPE, {
      ...DEFAULT_FEATURE_FLAGS,
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
}

module.exports = {
  name,
  run,
};

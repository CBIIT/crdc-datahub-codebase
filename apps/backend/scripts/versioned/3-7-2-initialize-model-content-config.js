/**
 * Versioned 3.7.2: initialize the MODEL_CONTENT configuration document.
 * Idempotent: skips when a configuration document with type MODEL_CONTENT already exists.
 */

const name = "Initialize MODEL_CONTENT configuration";

const MODEL_CONTENT_CONFIG_ID = "a6bcc9e0-5d5a-4088-b7db-91cd9db3df9b";
const MODEL_CONTENT_CONFIG_TYPE = "MODEL_CONTENT";
const MODEL_CONTENT_KEYS = {
  ttl_minutes: 24 * 60,
  repo_url: "https://raw.githubusercontent.com/CBIIT/crdc-datahub-models",
  content_path: "cache/content.json",
};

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
 * Adds the MODEL_CONTENT configuration document if missing.
 * @param {import('mongodb').Db} db
 * @returns {Promise<{success: boolean, created?: boolean, skipped?: boolean, error?: string}>}
 */
async function run(db) {
  try {
    return await createNewConfiguration(
      db,
      MODEL_CONTENT_CONFIG_ID,
      MODEL_CONTENT_CONFIG_TYPE,
      MODEL_CONTENT_KEYS
    );
  } catch (error) {
    return { success: false, error: error.message };
  }
}

module.exports = {
  name,
  run,
};

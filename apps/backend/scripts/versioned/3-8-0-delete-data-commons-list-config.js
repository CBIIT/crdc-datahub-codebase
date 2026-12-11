/**
 * Versioned 3.8.0: delete the DATA_COMMONS_LIST configuration document.
 * Idempotent: deleting by type is a no-op when the document does not exist.
 */

const name = "Delete DATA_COMMONS_LIST configuration";

const CONFIGURATION_COLLECTION = "configuration";
const DATA_COMMONS_LIST_CONFIG_TYPE = "DATA_COMMONS_LIST";

/**
 * Deletes any configuration document with type DATA_COMMONS_LIST.
 * @param {import('mongodb').Db} db
 * @returns {Promise<{success: boolean, deletedCount?: number, error?: string}>}
 */
async function run(db) {
  try {
    const configurationCollection = db.collection(CONFIGURATION_COLLECTION);
    const result = await configurationCollection.deleteMany({
      type: DATA_COMMONS_LIST_CONFIG_TYPE,
    });
    return {
      success: true,
      deletedCount: result.deletedCount,
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

module.exports = {
  name,
  run,
};

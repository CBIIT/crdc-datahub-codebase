import { savedDraftSchema } from "@/schemas/Messaging";

const DATABASE_NAME = "crdc-messaging";
const STORE_NAME = "drafts";

/**
 * Opens the drafts database, creating the store on first use.
 *
 * @returns {Promise<IDBDatabase>} The open database.
 */
const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);

    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/**
 * Runs a single request against the drafts store and waits for its transaction to finish.
 *
 * @param {IDBTransactionMode} mode The transaction mode.
 * @param {Function} createRequest Creates the request from the drafts store.
 * @returns {Promise<Result>} The result of the request.
 */
const runRequest = async <Result>(
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<Result>
): Promise<Result> => {
  const database = await openDatabase();

  try {
    return await new Promise<Result>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = createRequest(transaction.objectStore(STORE_NAME));

      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
};

/**
 * Reads a saved draft.
 *
 * @param {string} key The draft key.
 * @returns {Promise<string>} The draft as Markdown, or an empty string when there is none.
 */
export const readDraft = async (key: string): Promise<string> => {
  const draft = await runRequest<unknown>("readonly", (store) => store.get(key));

  return savedDraftSchema.parse(draft);
};

/**
 * Saves a draft, replacing any draft saved under the same key.
 *
 * @param {string} key The draft key.
 * @param {string} body The draft as Markdown.
 * @returns {Promise<void>}
 */
export const writeDraft = async (key: string, body: string): Promise<void> => {
  await runRequest("readwrite", (store) => store.put(body, key));
};

/**
 * Deletes a saved draft. Does nothing when there is no draft.
 *
 * @param {string} key The draft key.
 * @returns {Promise<void>}
 */
export const deleteDraft = async (key: string): Promise<void> => {
  await runRequest("readwrite", (store) => store.delete(key));
};

import * as utils from "./draftStorageUtils";

type MockRequest = { result: unknown; error: unknown };

/**
 * Creates an in-memory stand-in for IndexedDB, since jsdom does not provide one.
 */
const createMockIndexedDB = (failTransactions = false) => {
  const drafts = new Map<string, string>();
  const close = vi.fn();
  const createObjectStore = vi.fn();

  const store = {
    get: (key: string): MockRequest => ({ result: drafts.get(key), error: null }),
    put: (value: string, key: string): MockRequest => {
      drafts.set(key, value);
      return { result: key, error: null };
    },
    delete: (key: string): MockRequest => {
      drafts.delete(key);
      return { result: undefined, error: null };
    },
  };

  const database = {
    close,
    createObjectStore,
    transaction: () => {
      const transaction = {
        error: failTransactions ? new Error("Transaction failed") : null,
        oncomplete: null as () => void,
        onerror: null as () => void,
        onabort: null as () => void,
        objectStore: () => store,
      };

      setTimeout(
        () => (failTransactions ? transaction.onerror?.() : transaction.oncomplete?.()),
        0
      );

      return transaction;
    },
  };

  const open = vi.fn(() => {
    const request = {
      result: database,
      error: null,
      onupgradeneeded: null as () => void,
      onsuccess: null as () => void,
      onerror: null as () => void,
    };

    setTimeout(() => {
      request.onupgradeneeded?.();
      request.onsuccess?.();
    }, 0);

    return request;
  });

  return { indexedDB: { open } as unknown as IDBFactory, open, close, createObjectStore, drafts };
};

const originalIndexedDB = globalThis.indexedDB;

afterEach(() => {
  globalThis.indexedDB = originalIndexedDB;
});

describe("writeDraft", () => {
  it("should save a draft so it can be read back", async () => {
    globalThis.indexedDB = createMockIndexedDB().indexedDB;

    await utils.writeDraft("user-1:SRF:srf-1", "**Hello**");

    expect(await utils.readDraft("user-1:SRF:srf-1")).toBe("**Hello**");
  });

  it("should replace the draft that was saved under the same key", async () => {
    globalThis.indexedDB = createMockIndexedDB().indexedDB;

    await utils.writeDraft("user-1:SRF:srf-1", "First");
    await utils.writeDraft("user-1:SRF:srf-1", "Second");

    expect(await utils.readDraft("user-1:SRF:srf-1")).toBe("Second");
  });

  it("should keep the drafts of different records separate", async () => {
    globalThis.indexedDB = createMockIndexedDB().indexedDB;

    await utils.writeDraft("user-1:SRF:record-1", "For the SRF");
    await utils.writeDraft("user-1:DS:record-1", "For the data submission");

    expect(await utils.readDraft("user-1:SRF:record-1")).toBe("For the SRF");
    expect(await utils.readDraft("user-1:DS:record-1")).toBe("For the data submission");
  });

  it("should save drafts in the drafts store of the messaging database", async () => {
    const mock = createMockIndexedDB();
    globalThis.indexedDB = mock.indexedDB;

    await utils.writeDraft("user-1:SRF:srf-1", "Hello");

    expect(mock.open).toHaveBeenCalledWith("crdc-messaging", 1);
    expect(mock.createObjectStore).toHaveBeenCalledWith("drafts");
  });

  it("should reject when the draft can't be saved", async () => {
    globalThis.indexedDB = createMockIndexedDB(true).indexedDB;

    await expect(utils.writeDraft("user-1:SRF:srf-1", "Hello")).rejects.toThrow(
      "Transaction failed"
    );
  });

  it("should close the database when the draft can't be saved", async () => {
    const mock = createMockIndexedDB(true);
    globalThis.indexedDB = mock.indexedDB;

    await utils.writeDraft("user-1:SRF:srf-1", "Hello").catch(() => {});

    expect(mock.close).toHaveBeenCalledTimes(1);
  });
});

describe("readDraft", () => {
  it("should return an empty draft when nothing is saved", async () => {
    globalThis.indexedDB = createMockIndexedDB().indexedDB;

    expect(await utils.readDraft("user-1:SRF:srf-1")).toBe("");
  });

  it("should return an empty draft when the saved value is not text", async () => {
    const mock = createMockIndexedDB();
    mock.drafts.set("user-1:SRF:srf-1", { body: "Hello" } as unknown as string);
    globalThis.indexedDB = mock.indexedDB;

    expect(await utils.readDraft("user-1:SRF:srf-1")).toBe("");
  });

  it("should reject when the draft can't be read", async () => {
    globalThis.indexedDB = createMockIndexedDB(true).indexedDB;

    await expect(utils.readDraft("user-1:SRF:srf-1")).rejects.toThrow("Transaction failed");
  });
});

describe("deleteDraft", () => {
  it("should delete a saved draft", async () => {
    globalThis.indexedDB = createMockIndexedDB().indexedDB;

    await utils.writeDraft("user-1:SRF:srf-1", "Hello");
    await utils.deleteDraft("user-1:SRF:srf-1");

    expect(await utils.readDraft("user-1:SRF:srf-1")).toBe("");
  });

  it("should do nothing when there is no saved draft", async () => {
    globalThis.indexedDB = createMockIndexedDB().indexedDB;

    await expect(utils.deleteDraft("user-1:SRF:srf-1")).resolves.toBeUndefined();
  });
});

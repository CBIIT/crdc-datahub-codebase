const { MongoClient } = require("mongodb");

jest.mock("mongodb", () => ({ MongoClient: jest.fn() }));
jest.mock("../../config", () => ({
  document_db_connection_string: "mongodb://localhost:27017/test",
}));

const PROCESS_EVENTS = ["unhandledRejection", "SIGINT"];
const countProcessHandlers = () => PROCESS_EVENTS.map((event) => process.listenerCount(event));

// Captured around the top-level require so the module-load check needs no require() in a test body.
const handlerCountsBeforeRequire = countProcessHandlers();
const {
  orchestrateMigration,
  runMigrations,
} = require("../../scripts/startup-script-orchestrator");

const handlerCountsAfterRequire = countProcessHandlers();

describe("startup-script-orchestrator", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("runs entries sequentially in the given order with the same db", async () => {
    const db = {};
    const calls = [];
    const entries = ["a", "b", "c"].map((id) => ({
      file: `${id}.js`,
      type: "recurring",
      module: {
        name: id,
        run: jest.fn(async (receivedDb) => {
          calls.push({ id, receivedDb });
          return { success: true };
        }),
      },
    }));

    const results = await runMigrations(db, entries);

    expect(calls.map((c) => c.id)).toEqual(["a", "b", "c"]);
    calls.forEach((c) => expect(c.receivedDb).toBe(db));
    expect(results.every((r) => r.success)).toBe(true);
  });

  it("continues after a script returns success:false or throws", async () => {
    const run = jest.fn().mockResolvedValue({ success: true });
    const entries = [
      {
        file: "fails.js",
        type: "versioned",
        module: { name: "fails", run: async () => ({ success: false, error: "nope" }) },
      },
      {
        file: "throws.js",
        type: "recurring",
        module: {
          name: "throws",
          run: async () => {
            throw new Error("boom");
          },
        },
      },
      { file: "ok.js", type: "recurring", module: { name: "ok", run } },
    ];

    const results = await runMigrations({}, entries);

    expect(run).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.success)).toEqual([false, false, true]);
    expect(results[1].error).toBe("boom");
  });

  it("returns success:false and closes the client when the connection fails", async () => {
    const close = jest.fn().mockResolvedValue(undefined);
    MongoClient.mockImplementation(() => ({
      connect: jest.fn().mockRejectedValue(new Error("ECONNREFUSED")),
      close,
    }));

    const result = await orchestrateMigration();

    expect(result).toEqual({ success: false, error: "ECONNREFUSED" });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("does not register process handlers when required as a module", () => {
    expect(handlerCountsAfterRequire).toEqual(handlerCountsBeforeRequire);
  });
});

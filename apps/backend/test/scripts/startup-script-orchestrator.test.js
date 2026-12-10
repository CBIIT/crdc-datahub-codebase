describe("startup-script-orchestrator", () => {
  let mockConnect;
  let mockClose;
  let mockDb;
  let mockClient;
  let mockModelContentRun;
  let mockFeatureFlagsRun;
  let mockDeleteDataCommonsListRun;
  let mockEnsureIndexesRun;
  let mockSyncPbacRun;
  let mockBackfillRun;

  function loadOrchestrator() {
    jest.doMock("mongodb", () => ({
      MongoClient: jest.fn(() => mockClient),
    }));

    jest.doMock("../../config", () => ({
      document_db_connection_string: "mongodb://localhost:27017/test",
    }));

    jest.doMock("../../scripts/versioned/3-7-2-initialize-model-content-config", () => ({
      name: "Initialize MODEL_CONTENT configuration",
      run: mockModelContentRun,
    }));

    jest.doMock("../../scripts/versioned/3-7-2-initialize-feature-flags-config", () => ({
      name: "Initialize FEATURE_FLAGS configuration",
      run: mockFeatureFlagsRun,
    }));

    jest.doMock("../../scripts/versioned/3-8-0-delete-data-commons-list-config", () => ({
      name: "Delete DATA_COMMONS_LIST configuration",
      run: mockDeleteDataCommonsListRun,
    }));

    jest.doMock("../../scripts/recurring/ensure-indexes", () => ({
      name: "Ensure DocumentDB indexes",
      run: mockEnsureIndexesRun,
    }));

    jest.doMock("../../scripts/recurring/sync-pbac-defaults", () => ({
      name: "Sync PBAC defaults from JSON",
      run: mockSyncPbacRun,
    }));

    jest.doMock("../../scripts/recurring/backfill-submission-request-id", () => ({
      name: "Backfill Submission.submissionRequestID",
      run: mockBackfillRun,
    }));

    return require("../../scripts/startup-script-orchestrator");
  }

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();

    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});

    mockDb = { collection: jest.fn() };
    mockConnect = jest.fn().mockResolvedValue(undefined);
    mockClose = jest.fn().mockResolvedValue(undefined);
    mockClient = {
      connect: mockConnect,
      close: mockClose,
      db: jest.fn(() => mockDb),
    };

    mockModelContentRun = jest.fn().mockResolvedValue({ success: true });
    mockFeatureFlagsRun = jest.fn().mockResolvedValue({ success: true });
    mockDeleteDataCommonsListRun = jest.fn().mockResolvedValue({ success: true });
    mockEnsureIndexesRun = jest.fn().mockResolvedValue({ success: true });
    mockSyncPbacRun = jest.fn().mockResolvedValue({ success: true });
    mockBackfillRun = jest.fn().mockResolvedValue({ success: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("runs every registered script once in registration order (versioned before recurring) with the same db", async () => {
    const callOrder = [];
    mockModelContentRun.mockImplementation(async (db) => {
      callOrder.push({ name: "model-content", db });
      return { success: true };
    });
    mockFeatureFlagsRun.mockImplementation(async (db) => {
      callOrder.push({ name: "feature-flags", db });
      return { success: true };
    });
    mockDeleteDataCommonsListRun.mockImplementation(async (db) => {
      callOrder.push({ name: "delete-data-commons-list", db });
      return { success: true };
    });
    mockEnsureIndexesRun.mockImplementation(async (db) => {
      callOrder.push({ name: "ensure-indexes", db });
      return { success: true };
    });
    mockSyncPbacRun.mockImplementation(async (db) => {
      callOrder.push({ name: "sync-pbac", db });
      return { success: true };
    });
    mockBackfillRun.mockImplementation(async (db) => {
      callOrder.push({ name: "backfill", db });
      return { success: true };
    });

    const { orchestrateMigration } = loadOrchestrator();
    const result = await orchestrateMigration();

    expect(callOrder.map((c) => c.name)).toEqual([
      "model-content",
      "feature-flags",
      "delete-data-commons-list",
      "ensure-indexes",
      "sync-pbac",
      "backfill",
    ]);
    callOrder.forEach((entry) => {
      expect(entry.db).toBe(mockDb);
    });

    expect(result.success).toBe(true);
    expect(result.migrationsExecuted).toBe(6);
    expect(result.migrationsSuccessful).toBe(6);
    expect(result.results.map((r) => r.type)).toEqual([
      "versioned",
      "versioned",
      "versioned",
      "recurring",
      "recurring",
      "recurring",
    ]);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("continues running remaining scripts when one returns success:false and another throws", async () => {
    mockFeatureFlagsRun.mockResolvedValue({ success: false, error: "flag write failed" });
    mockEnsureIndexesRun.mockRejectedValue(new Error("index build boom"));

    const { orchestrateMigration } = loadOrchestrator();
    const result = await orchestrateMigration();

    expect(mockModelContentRun).toHaveBeenCalledTimes(1);
    expect(mockFeatureFlagsRun).toHaveBeenCalledTimes(1);
    expect(mockDeleteDataCommonsListRun).toHaveBeenCalledTimes(1);
    expect(mockEnsureIndexesRun).toHaveBeenCalledTimes(1);
    expect(mockSyncPbacRun).toHaveBeenCalledTimes(1);
    expect(mockBackfillRun).toHaveBeenCalledTimes(1);

    expect(result.success).toBe(false);
    expect(result.migrationsExecuted).toBe(6);
    expect(result.migrationsSuccessful).toBe(4);

    expect(result.results[1]).toMatchObject({
      file: "versioned/3-7-2-initialize-feature-flags-config.js",
      type: "versioned",
      success: false,
      result: { success: false, error: "flag write failed" },
    });
    expect(result.results[3]).toMatchObject({
      file: "recurring/ensure-indexes.js",
      type: "recurring",
      success: false,
      error: "index build boom",
    });
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("returns success:false and runs no scripts when the database connection fails", async () => {
    mockConnect.mockRejectedValue(new Error("ECONNREFUSED"));

    const { orchestrateMigration } = loadOrchestrator();
    const result = await orchestrateMigration();

    expect(result).toEqual({ success: false, error: "ECONNREFUSED" });
    expect(mockModelContentRun).not.toHaveBeenCalled();
    expect(mockFeatureFlagsRun).not.toHaveBeenCalled();
    expect(mockDeleteDataCommonsListRun).not.toHaveBeenCalled();
    expect(mockEnsureIndexesRun).not.toHaveBeenCalled();
    expect(mockSyncPbacRun).not.toHaveBeenCalled();
    expect(mockBackfillRun).not.toHaveBeenCalled();
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("does not register process handlers when required as a module", () => {
    const processOnSpy = jest.spyOn(process, "on");

    loadOrchestrator();

    expect(processOnSpy).not.toHaveBeenCalledWith("unhandledRejection", expect.any(Function));
    expect(processOnSpy).not.toHaveBeenCalledWith("SIGINT", expect.any(Function));
  });
});

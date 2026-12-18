const { DEFAULT_FEATURE_FLAGS } = require("../../../constants/feature-flag-constants");
const {
  executeInitializeFeatureFlagsConfig,
} = require("../../../documentation/3-7-2/initialize-feature-flags-config");

describe("Initialize FEATURE_FLAGS Configuration Migration", () => {
  let mockDb;
  let mockConfigCollection;

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});

    mockConfigCollection = {
      findOne: jest.fn(),
      insertOne: jest.fn(),
    };

    mockDb = {
      collection: jest.fn(() => mockConfigCollection),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should insert the record with every flag off when it is missing", async () => {
    mockConfigCollection.findOne.mockResolvedValue(null);

    const result = await executeInitializeFeatureFlagsConfig(mockDb);

    expect(mockDb.collection).toHaveBeenCalledWith("configuration");
    expect(mockConfigCollection.findOne).toHaveBeenCalledWith({ type: "FEATURE_FLAGS" });
    expect(mockConfigCollection.insertOne).toHaveBeenCalledWith({
      _id: "e428bb9c-aa35-4060-9148-a0c995c8d479",
      type: "FEATURE_FLAGS",
      keys: { ...DEFAULT_FEATURE_FLAGS },
    });
    expect(result).toEqual({ success: true, created: true });
  });

  it("should leave an existing record untouched", async () => {
    mockConfigCollection.findOne.mockResolvedValue({
      type: "FEATURE_FLAGS",
      keys: { isChatBotEnabled: true },
    });

    const result = await executeInitializeFeatureFlagsConfig(mockDb);

    expect(mockConfigCollection.insertOne).not.toHaveBeenCalled();
    expect(result).toEqual({ success: true, created: false, skipped: true });
  });

  it("should report a failure instead of throwing when the database errors", async () => {
    mockConfigCollection.findOne.mockRejectedValue(new Error("connection lost"));

    const result = await executeInitializeFeatureFlagsConfig(mockDb);

    expect(result).toEqual({ success: false, error: "connection lost" });
  });
});

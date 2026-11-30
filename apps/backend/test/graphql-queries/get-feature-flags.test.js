const fs = require("fs");
const path = require("path");
const {
  ConfigurationService,
  FEATURE_FLAGS_CACHE_TTL_MS,
} = require("../../services/configurationService");

const typeDefs = fs.readFileSync(
  path.join(__dirname, "../../resources/graphql/crdc-datahub.graphql"),
  "utf8",
);

describe("getFeatureFlags API test", () => {
  let configurationService;
  let findByType;

  beforeEach(() => {
    configurationService = new ConfigurationService();
    findByType = jest.spyOn(configurationService.configurationDAO, "findByType");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("returns the flags stored in the database", async () => {
    findByType.mockResolvedValue({
      type: "FEATURE_FLAGS",
      keys: {
        isMaintenanceMode: false,
        isChatBotEnabled: true,
        isNetriasEnabled: true,
      },
    });

    const flags = await configurationService.getFeatureFlags();

    expect(flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: true,
      isNetriasEnabled: true,
    });
  });

  test("turns a flag off unless it is stored as true", async () => {
    findByType.mockResolvedValue({
      type: "FEATURE_FLAGS",
      keys: { isMaintenanceMode: false, isChatBotEnabled: "true" },
    });

    const flags = await configurationService.getFeatureFlags();

    expect(flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
  });

  test("turns every flag off and logs an error when the record is missing", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    findByType.mockResolvedValue(null);

    const flags = await configurationService.getFeatureFlags();

    expect(flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test("turns every flag off and logs an error when the database cannot be read", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    findByType.mockRejectedValue(new Error("DB unavailable"));

    const flags = await configurationService.getFeatureFlags();

    expect(flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  describe("caching", () => {
    const storedFlags = (isMaintenanceMode) => ({
      type: "FEATURE_FLAGS",
      keys: { isMaintenanceMode },
    });
    let now;

    beforeEach(() => {
      now = 1_000_000;
      jest.spyOn(Date, "now").mockImplementation(() => now);
      jest.spyOn(console, "error").mockImplementation(() => {});
    });

    test("reuses the stored flags until the cache expires", async () => {
      findByType.mockResolvedValue(storedFlags(false));
      await configurationService.getFeatureFlags();

      findByType.mockResolvedValue(storedFlags(true));
      now += FEATURE_FLAGS_CACHE_TTL_MS - 1;

      expect(await configurationService.isFeatureEnabled("isMaintenanceMode")).toBe(false);
      expect(findByType).toHaveBeenCalledTimes(1);
    });

    test("reads the flags again once the cache expires", async () => {
      findByType.mockResolvedValue(storedFlags(false));
      await configurationService.getFeatureFlags();

      findByType.mockResolvedValue(storedFlags(true));
      now += FEATURE_FLAGS_CACHE_TTL_MS;

      expect(await configurationService.isFeatureEnabled("isMaintenanceMode")).toBe(true);
      expect(findByType).toHaveBeenCalledTimes(2);
    });

    test.each([
      ["the record is missing", () => findByType.mockResolvedValueOnce(null)],
      ["the database cannot be read", () => findByType.mockRejectedValueOnce(new Error("DB unavailable"))],
    ])("does not cache the fallback when %s", async (_name, failRead) => {
      failRead();
      await configurationService.getFeatureFlags();

      findByType.mockResolvedValue(storedFlags(true));

      expect(await configurationService.isFeatureEnabled("isMaintenanceMode")).toBe(true);
    });
  });
});

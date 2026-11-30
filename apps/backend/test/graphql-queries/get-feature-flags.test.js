const fs = require("fs");
const path = require("path");
const { ConfigurationService } = require("../../services/configurationService");

const typeDefs = fs.readFileSync(
  path.join(__dirname, "../../resources/graphql/crdc-datahub.graphql"),
  "utf8",
);

const configurationService = new ConfigurationService();
const findByType = jest.spyOn(
  configurationService.configurationDAO,
  "findByType",
);

describe("getFeatureFlags API test", () => {
  afterEach(() => {
    jest.clearAllMocks();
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
});


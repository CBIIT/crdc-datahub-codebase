const { MESSAGING_FEATURE_FLAG } = require("../../constants/message-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let configurationService;

  beforeAll(() => {
    // Feature-flag read from the database
    configurationService = { isFeatureEnabled: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, configurationService, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_isEnabled", () => {
    const BASE_CASE = {
      conversationType: "SRF",
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      configurationService.isFeatureEnabled.mockResolvedValue(input.isFeatureEnabledReturns);
      // Act
      const result = await service._isEnabled(...input.args);
      // Assert
      if (expected.isFeatureEnabledCalledWith) {
        expect(configurationService.isFeatureEnabled).toHaveBeenCalledWith(
          ...expected.isFeatureEnabledCalledWith
        );
      }
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the SRF messaging flag is on",
          input: { args: [BASE_CASE.conversationType], isFeatureEnabledReturns: true },
          expected: {
            isFeatureEnabledCalledWith: [MESSAGING_FEATURE_FLAG.SRF],
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return false when the SRF messaging flag is off",
          input: { args: [BASE_CASE.conversationType], isFeatureEnabledReturns: false },
          expected: {
            isFeatureEnabledCalledWith: [MESSAGING_FEATURE_FLAG.SRF],
            result: false,
          },
        },
        {
          name: "should return true when the Data Submission flag is on",
          input: { args: ["DATA_SUBMISSION"], isFeatureEnabledReturns: true },
          expected: {
            isFeatureEnabledCalledWith: [MESSAGING_FEATURE_FLAG.DATA_SUBMISSION],
            result: true,
          },
        },
        {
          name: "should return false when the Data Submission flag is off",
          input: { args: ["DATA_SUBMISSION"], isFeatureEnabledReturns: false },
          expected: {
            isFeatureEnabledCalledWith: [MESSAGING_FEATURE_FLAG.DATA_SUBMISSION],
            result: false,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutLookup = [
        {
          name: "should return false without a lookup when the type is unknown",
          input: { args: ["OTHER"] },
          expected: { result: false },
        },
        {
          name: "should return false without a lookup when the type is null",
          input: { args: [null] },
          expected: { result: false },
        },
        {
          name: "should return false without a lookup when the type is undefined",
          input: { args: [undefined] },
          expected: { result: false },
        },
        {
          name: "should return false without a lookup when the type is an inherited object key",
          input: { args: ["toString"] },
          expected: { result: false },
        },
      ];

      it.each(edgeCasesWithoutLookup)("$name", async ({ input, expected }) => {
        // Arrange
        configurationService.isFeatureEnabled.mockResolvedValue(true);
        // Act
        const result = await service._isEnabled(...input.args);
        // Assert
        expect(configurationService.isFeatureEnabled).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const edgeCases = [
        {
          name: "should return false when the flag lookup resolves undefined",
          input: { args: [BASE_CASE.conversationType], isFeatureEnabledReturns: undefined },
          expected: { result: false },
        },
        {
          name: "should return false when the flag lookup resolves a truthy non-boolean",
          input: { args: [BASE_CASE.conversationType], isFeatureEnabledReturns: 1 },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the flag lookup fails",
          input: {
            args: [BASE_CASE.conversationType],
            isFeatureEnabledRejects: "config unavailable",
          },
          expected: { error: "config unavailable" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        configurationService.isFeatureEnabled.mockRejectedValue(
          new Error(input.isFeatureEnabledRejects)
        );
        // Act + Assert
        await expect(service._isEnabled(...input.args)).rejects.toThrow(expected.error);
      });
    });
  });
});

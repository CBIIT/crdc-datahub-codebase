const ERROR = require("../../constants/error-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // The flag lookup is a same-class method replaced per case
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_verifyAnyEnabled", () => {
    const arrangeCollaborators = (input) => {
      if (input._isEnabledRejects) {
        jest.spyOn(service, "_isEnabled").mockRejectedValue(new Error(input._isEnabledRejects));
      } else {
        jest
          .spyOn(service, "_isEnabled")
          .mockImplementation(async (type) => input._isEnabledReturns[type]);
      }
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should resolve when messaging is on for every type",
          input: { _isEnabledReturns: { SRF: true, DATA_SUBMISSION: true } },
          expected: { _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]] },
        },
      ];

      it.each(goldenPathCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._verifyAnyEnabled();
        // Assert
        expect(service._isEnabled.mock.calls).toEqual(expected._isEnabledCalledWith);
      });
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should resolve when messaging is on only for SRF",
          input: { _isEnabledReturns: { SRF: true, DATA_SUBMISSION: false } },
        },
        {
          name: "should resolve when messaging is on only for Data Submission",
          input: { _isEnabledReturns: { SRF: false, DATA_SUBMISSION: true } },
        },
      ];

      it.each(coreCases)("$name", async ({ input }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._verifyAnyEnabled()).resolves.toBeUndefined();
      });
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw the feature-disabled error when messaging is off for every type",
          input: { _isEnabledReturns: { SRF: false, DATA_SUBMISSION: false } },
          expected: { error: ERROR.MESSAGE.FEATURE_DISABLED },
        },
        {
          name: "should throw when a flag lookup fails",
          input: { _isEnabledRejects: "config unavailable" },
          expected: { error: "config unavailable" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._verifyAnyEnabled()).rejects.toThrow(expected.error);
      });
    });
  });
});

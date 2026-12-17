const {
  DATA_SUBMISSION,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_canViewSubmission", () => {
    const BASE_CASE = {
      user: { _id: "user-1", role: "Submitter", studies: [], dataCommons: [] },
      submission: { _id: "sub-1", submitterID: "user-1", studyID: "study-1", dataCommons: "CDS" },
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Same-class collaborator has its own tests; only the wiring is tested here
      jest
        .spyOn(service, "_hasSubmissionScope")
        .mockResolvedValue(input._hasSubmissionScopeReturns);
      // Act
      const result = await service._canViewSubmission(...input.args);
      // Assert
      expect(service._hasSubmissionScope).toHaveBeenCalledWith(
        ...expected._hasSubmissionScopeCalledWith
      );
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the view scope covers the submission",
          input: { args: [BASE_CASE.user, BASE_CASE.submission], _hasSubmissionScopeReturns: true },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.user,
              DATA_SUBMISSION.VIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return false when the view scope does not cover the submission",
          input: {
            args: [BASE_CASE.user, BASE_CASE.submission],
            _hasSubmissionScopeReturns: false,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.user,
              DATA_SUBMISSION.VIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: false,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when the scope check fails",
          input: {
            args: [BASE_CASE.user, BASE_CASE.submission],
            _hasSubmissionScopeRejects: "scope failed",
          },
          expected: { error: "scope failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborator has its own tests; here it only fails
        jest
          .spyOn(service, "_hasSubmissionScope")
          .mockRejectedValue(new Error(input._hasSubmissionScopeRejects));
        // Act + Assert
        await expect(service._canViewSubmission(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("scope memo", () => {
      const memoCases = [
        {
          name: "should pass the memo to the scope check",
          input: { args: [BASE_CASE.user, BASE_CASE.submission] },
          expected: { memoIndex: 3 },
        },
      ];

      it.each(memoCases)("$name", async ({ input, expected }) => {
        // Arrange
        jest.spyOn(service, "_hasSubmissionScope").mockResolvedValue(true);
        const memo = new Map();
        // Act
        await service._canViewSubmission(...input.args, memo);
        // Assert
        expect(service._hasSubmissionScope.mock.calls[0][expected.memoIndex]).toBe(memo);
      });
    });
  });
});

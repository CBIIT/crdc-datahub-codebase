// userHasValidScope is destructured when message-service.js loads, so spyOn can't replace it.
// It has its own unit tests; the rest of the module stays real.
jest.mock("../../utility/submission-access", () => ({
  ...jest.requireActual("../../utility/submission-access"),
  userHasValidScope: jest.fn(),
}));

const {
  DATA_SUBMISSION,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const { UserScope } = require("../../domain/user-scope");
const MessageService = require("../../services/message-service");
const { userHasValidScope } = require("../../utility/submission-access");

describe("MessageService", () => {
  let service;
  let authorizationService;

  beforeAll(() => {
    // Scope resolution reads PBAC configuration; it has its own tests
    authorizationService = { getPermissionScope: jest.fn() };
    service = new MessageService(authorizationService, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_hasSubmissionScope", () => {
    const BASE_CASE = {
      user: {
        _id: "user-1",
        role: "Federal Lead",
        studies: [{ _id: "study-1" }],
        dataCommons: ["CDS"],
      },
      submission: { _id: "sub-1", submitterID: "user-2", studyID: "study-1", dataCommons: "CDS" },
      studyScope: [{ scope: "study", scopeValues: [] }],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      authorizationService.getPermissionScope.mockResolvedValue(input.getPermissionScopeReturns);
      userHasValidScope.mockReturnValue(input.userHasValidScopeReturns);
      // Act
      const result = await service._hasSubmissionScope(...input.args);
      // Assert
      expect(authorizationService.getPermissionScope).toHaveBeenCalledWith(
        ...expected.getPermissionScopeCalledWith
      );
      expect(userHasValidScope).toHaveBeenCalledWith(...expected.userHasValidScopeCalledWith);
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the scope is not none and covers the submission",
          input: {
            args: [BASE_CASE.user, DATA_SUBMISSION.REVIEW, BASE_CASE.submission],
            getPermissionScopeReturns: BASE_CASE.studyScope,
            userHasValidScopeReturns: true,
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.user, DATA_SUBMISSION.REVIEW],
            userHasValidScopeCalledWith: [
              BASE_CASE.user._id,
              expect.any(UserScope),
              BASE_CASE.user.studies,
              BASE_CASE.user.dataCommons,
              BASE_CASE.submission,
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
          name: "should return false when the scope does not cover the submission",
          input: {
            args: [BASE_CASE.user, DATA_SUBMISSION.VIEW, BASE_CASE.submission],
            getPermissionScopeReturns: BASE_CASE.studyScope,
            userHasValidScopeReturns: false,
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.user, DATA_SUBMISSION.VIEW],
            userHasValidScopeCalledWith: [
              BASE_CASE.user._id,
              expect.any(UserScope),
              BASE_CASE.user.studies,
              BASE_CASE.user.dataCommons,
              BASE_CASE.submission,
            ],
            result: false,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);

      const coreCasesWhenNoneScope = [
        {
          name: "should return false without checking coverage when the scope is none",
          input: {
            args: [BASE_CASE.user, DATA_SUBMISSION.REVIEW, BASE_CASE.submission],
            getPermissionScopeReturns: [{ scope: "none", scopeValues: [] }],
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.user, DATA_SUBMISSION.REVIEW],
            userHasValidScopeCalled: false,
            result: false,
          },
        },
      ];

      it.each(coreCasesWhenNoneScope)("$name", async ({ input, expected }) => {
        // Arrange
        authorizationService.getPermissionScope.mockResolvedValue(input.getPermissionScopeReturns);
        // Act
        const result = await service._hasSubmissionScope(...input.args);
        // Assert
        expect(authorizationService.getPermissionScope).toHaveBeenCalledWith(
          ...expected.getPermissionScopeCalledWith
        );
        expect(userHasValidScope).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when resolving the scope fails",
          input: {
            args: [BASE_CASE.user, DATA_SUBMISSION.REVIEW, BASE_CASE.submission],
            getPermissionScopeRejects: "PBAC read failed",
          },
          expected: { error: "PBAC read failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        authorizationService.getPermissionScope.mockRejectedValue(
          new Error(input.getPermissionScopeRejects)
        );
        // Act + Assert
        await expect(service._hasSubmissionScope(...input.args)).rejects.toThrow(expected.error);
      });
    });
  });
});

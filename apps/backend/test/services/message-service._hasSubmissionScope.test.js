// userScopeCoversSubmission is destructured when message-service.js loads, so spyOn can't
// replace it. It has its own unit tests; the rest of the module, including toStudyObjects,
// stays real so the normalized study arguments are visible in the assertions.
jest.mock("../../utility/submission-access", () => ({
  ...jest.requireActual("../../utility/submission-access"),
  userScopeCoversSubmission: jest.fn(),
}));

const {
  DATA_SUBMISSION,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const { UserScope } = require("../../domain/user-scope");
const MessageService = require("../../services/message-service");
const { userScopeCoversSubmission } = require("../../utility/submission-access");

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
      legacyUser: {
        _id: "user-1",
        role: "Federal Lead",
        studies: ["study-1"],
        dataCommons: ["CDS"],
      },
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      authorizationService.getPermissionScope.mockResolvedValue(input.getPermissionScopeReturns);
      userScopeCoversSubmission.mockReturnValue(input.userScopeCoversSubmissionReturns);
      // Act
      const result = await service._hasSubmissionScope(...input.args);
      // Assert
      expect(authorizationService.getPermissionScope).toHaveBeenCalledWith(
        ...expected.getPermissionScopeCalledWith
      );
      expect(userScopeCoversSubmission).toHaveBeenCalledWith(
        ...expected.userScopeCoversSubmissionCalledWith
      );
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the scope is not none and covers the submission",
          input: {
            args: [BASE_CASE.user, DATA_SUBMISSION.REVIEW, BASE_CASE.submission],
            getPermissionScopeReturns: BASE_CASE.studyScope,
            userScopeCoversSubmissionReturns: true,
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.user, DATA_SUBMISSION.REVIEW],
            userScopeCoversSubmissionCalledWith: [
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
            userScopeCoversSubmissionReturns: false,
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.user, DATA_SUBMISSION.VIEW],
            userScopeCoversSubmissionCalledWith: [
              BASE_CASE.user._id,
              expect.any(UserScope),
              BASE_CASE.user.studies,
              BASE_CASE.user.dataCommons,
              BASE_CASE.submission,
            ],
            result: false,
          },
        },
        {
          name: "should resolve and check the scope with study objects when the user's studies are legacy IDs",
          input: {
            args: [BASE_CASE.legacyUser, DATA_SUBMISSION.VIEW, BASE_CASE.submission],
            getPermissionScopeReturns: BASE_CASE.studyScope,
            userScopeCoversSubmissionReturns: true,
          },
          expected: {
            getPermissionScopeCalledWith: [
              {
                _id: BASE_CASE.legacyUser._id,
                role: BASE_CASE.legacyUser.role,
                studies: [{ _id: "study-1" }],
                dataCommons: BASE_CASE.legacyUser.dataCommons,
              },
              DATA_SUBMISSION.VIEW,
            ],
            userScopeCoversSubmissionCalledWith: [
              BASE_CASE.legacyUser._id,
              expect.any(UserScope),
              [{ _id: "study-1" }],
              BASE_CASE.legacyUser.dataCommons,
              BASE_CASE.submission,
            ],
            result: true,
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
            userScopeCoversSubmissionCalled: false,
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
        expect(userScopeCoversSubmission).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should pass an empty study list when the user has no studies",
          input: {
            args: [
              {
                _id: BASE_CASE.user._id,
                role: BASE_CASE.user.role,
                dataCommons: BASE_CASE.user.dataCommons,
              },
              DATA_SUBMISSION.VIEW,
              BASE_CASE.submission,
            ],
            getPermissionScopeReturns: [{ scope: "DC", scopeValues: [] }],
            userScopeCoversSubmissionReturns: true,
          },
          expected: {
            getPermissionScopeCalledWith: [
              {
                _id: BASE_CASE.user._id,
                role: BASE_CASE.user.role,
                dataCommons: BASE_CASE.user.dataCommons,
                studies: [],
              },
              DATA_SUBMISSION.VIEW,
            ],
            userScopeCoversSubmissionCalledWith: [
              BASE_CASE.user._id,
              expect.any(UserScope),
              [],
              BASE_CASE.user.dataCommons,
              BASE_CASE.submission,
            ],
            result: true,
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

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

    describe("comprehensive", () => {
      const comprehensiveCasesWhenInputKept = [
        {
          name: "should not change the caller's user object when normalizing studies",
          input: {
            args: [
              { _id: "user-1", role: "Federal Lead", studies: ["study-1"], dataCommons: ["CDS"] },
              DATA_SUBMISSION.VIEW,
              BASE_CASE.submission,
            ],
            getPermissionScopeReturns: BASE_CASE.studyScope,
            userScopeCoversSubmissionReturns: true,
          },
          expected: {
            userAfterCall: {
              _id: "user-1",
              role: "Federal Lead",
              studies: ["study-1"],
              dataCommons: ["CDS"],
            },
          },
        },
      ];

      it.each(comprehensiveCasesWhenInputKept)("$name", async ({ input, expected }) => {
        // Arrange
        authorizationService.getPermissionScope.mockResolvedValue(input.getPermissionScopeReturns);
        userScopeCoversSubmission.mockReturnValue(input.userScopeCoversSubmissionReturns);
        const [user, ...rest] = structuredClone(input.args);
        // Act
        await service._hasSubmissionScope(user, ...rest);
        // Assert
        expect(user).toEqual(expected.userAfterCall);
      });
    });
  });
});

const {
  SUBMISSION_REQUEST,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const MessageService = require("../../services/message-service");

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

  describe("_checkViewMessagePermissions", () => {
    const BASE_CASE = {
      owner: { _id: "user-1", role: "Submitter" },
      reviewer: { _id: "user-9", role: "Federal Lead" },
      applicantID: "user-1",
      own: [{ scope: "own", scopeValues: [] }],
      all: [{ scope: "all", scopeValues: [] }],
      none: [{ scope: "none", scopeValues: [] }],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      authorizationService.getPermissionScope.mockResolvedValue(input.viewScopes);
      // Act
      const result = await service._checkViewMessagePermissions(input.user, input.applicantID);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the owner has view own scope",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            viewScopes: BASE_CASE.own,
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.owner, SUBMISSION_REQUEST.VIEW],
            result: true,
          },
        },
        {
          name: "should return true when a non-owner has view all scope",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            viewScopes: BASE_CASE.all,
          },
          expected: {
            getPermissionScopeCalledWith: [BASE_CASE.reviewer, SUBMISSION_REQUEST.VIEW],
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", async ({ input, expected }) => {
        // Arrange
        authorizationService.getPermissionScope.mockResolvedValue(input.viewScopes);
        // Act
        const result = await service._checkViewMessagePermissions(input.user, input.applicantID);
        // Assert
        expect(authorizationService.getPermissionScope).toHaveBeenCalledWith(
          ...expected.getPermissionScopeCalledWith
        );
        expect(result).toBe(expected.result);
      });
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return false when a non-owner has only view own scope",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            viewScopes: BASE_CASE.own,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the owner has view all scope",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            viewScopes: BASE_CASE.all,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the owner has view none scope",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            viewScopes: BASE_CASE.none,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has only a study scope",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            viewScopes: [{ scope: "study", scopeValues: ["study-1"] }],
          },
          expected: { result: false },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the scope list is empty",
          input: { user: BASE_CASE.owner, applicantID: BASE_CASE.applicantID, viewScopes: [] },
          expected: { result: false },
        },
        {
          name: "should return false when none and all scopes are both present",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            viewScopes: [BASE_CASE.none[0], BASE_CASE.all[0]],
          },
          expected: { result: false },
        },
        {
          name: "should return false when the applicant ID is null and the user has own scope",
          input: { user: BASE_CASE.owner, applicantID: null, viewScopes: BASE_CASE.own },
          expected: { result: false },
        },
        {
          name: "should return false when both the user ID and the applicant ID are undefined and the user has own scope",
          input: {
            user: { _id: undefined, role: BASE_CASE.owner.role },
            applicantID: undefined,
            viewScopes: BASE_CASE.own,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the applicant ID is an empty string and the user ID is an empty string",
          input: {
            user: { _id: "", role: BASE_CASE.owner.role },
            applicantID: "",
            viewScopes: BASE_CASE.own,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user is null and has own scope",
          input: { user: null, applicantID: BASE_CASE.applicantID, viewScopes: BASE_CASE.own },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

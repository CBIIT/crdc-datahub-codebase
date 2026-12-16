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

  describe("_checkSendMessagePermissions", () => {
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
      authorizationService.getPermissionScope.mockImplementation(
        async (user, permission) => input.scopesByPermission[permission]
      );
      // Act
      const result = await service._checkSendMessagePermissions(input.user, input.applicantID);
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
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.own,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: true },
        },
        {
          name: "should return true when a non-owner has review all scope",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.all,
            },
          },
          expected: { result: true },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return true when the owner has view all scope",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: true },
        },
        {
          name: "should return false when a non-owner has only view all scope",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: false },
        },
        {
          name: "should return false when a non-owner has view own scope",
          input: {
            user: { _id: "user-2", role: "Submitter" },
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.own,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: false },
        },
        {
          name: "should return true when the owner has lost view access but has review all scope",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.none,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.all,
            },
          },
          expected: { result: true },
        },
        {
          name: "should return false when the owner has lost view access and has no review scope",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.none,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: false },
        },
        {
          name: "should return false when a non-owner has review own scope, because review must be all",
          input: {
            user: BASE_CASE.reviewer,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.none,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.own,
            },
          },
          expected: { result: false },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the applicant ID is missing and the user has no _id",
          input: {
            user: { role: "Submitter" },
            applicantID: undefined,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.own,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user is null and has no review scope",
          input: {
            user: null,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.own,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
          },
          expected: { result: false },
        },
        {
          name: "should return false when both scope lists are empty",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: [],
              [SUBMISSION_REQUEST.REVIEW]: [],
            },
          },
          expected: { result: false },
        },
        {
          name: "should return false when a none scope carries values and no other scope is present",
          input: {
            user: BASE_CASE.owner,
            applicantID: BASE_CASE.applicantID,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: [{ scope: "none", scopeValues: ["x"] }],
              [SUBMISSION_REQUEST.REVIEW]: [],
            },
          },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

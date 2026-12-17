const {
  SUBMISSION_REQUEST,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const { UserScope } = require("../../domain/user-scope");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let applicationService;

  beforeAll(() => {
    // Application reads go through the application service, which has its own tests
    applicationService = { getConversationApplicants: jest.fn() };
    service = new MessageService({}, {}, applicationService, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_readableSrfConversations", () => {
    // UserScope is a value object built from the scope lists; it is used as is
    const BASE_CASE = {
      user: { _id: "user-1", role: "Federal Lead" },
      conversationIDs: ["app-1", "app-2"],
      own: [{ scope: "own", scopeValues: [] }],
      all: [{ scope: "all", scopeValues: [] }],
      none: [{ scope: "none", scopeValues: [] }],
      applicants: new Map([
        ["app-1", "owner-1"],
        ["app-2", "owner-2"],
      ]),
    };

    // Collaborators have their own unit tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      if (input._getPermissionScopeRejects) {
        jest
          .spyOn(service, "_getPermissionScope")
          .mockRejectedValue(new Error(input._getPermissionScopeRejects));
      } else {
        jest
          .spyOn(service, "_getPermissionScope")
          .mockImplementation(async (user, permission) => input.scopesByPermission[permission]);
      }
      if (input.getConversationApplicantsRejects) {
        applicationService.getConversationApplicants.mockRejectedValue(
          new Error(input.getConversationApplicantsRejects)
        );
      } else {
        applicationService.getConversationApplicants.mockResolvedValue(
          input.getConversationApplicantsReturns
        );
      }
      jest.spyOn(service, "_canReadSrf").mockReturnValue(false);
      (input._canReadSrfReturns || []).forEach((value) => {
        service._canReadSrf.mockReturnValueOnce(value);
      });
    };

    const assertCalls = (spy, calledWith) => {
      expect(spy).toHaveBeenCalledTimes(calledWith.length);
      calledWith.forEach((args, index) => {
        expect(spy).toHaveBeenNthCalledWith(index + 1, ...args);
      });
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._readableSrfConversations(input.user, input.conversationIDs);
      // Assert
      assertCalls(service._getPermissionScope, expected._getPermissionScopeCalledWith);
      assertCalls(
        applicationService.getConversationApplicants,
        expected.getConversationApplicantsCalledWith
      );
      assertCalls(service._canReadSrf, expected._canReadSrfCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the SRFs the user can read, looking up each scope once",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
            getConversationApplicantsReturns: BASE_CASE.applicants,
            _canReadSrfReturns: [true, true],
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [[["app-1", "app-2"]]],
            _canReadSrfCalledWith: [
              [
                UserScope.create(BASE_CASE.all),
                UserScope.create(BASE_CASE.none),
                "user-1",
                "owner-1",
              ],
              [
                UserScope.create(BASE_CASE.all),
                UserScope.create(BASE_CASE.none),
                "user-1",
                "owner-2",
              ],
            ],
            result: new Set(["app-1", "app-2"]),
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should leave out an SRF the user cannot read",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.own,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
            getConversationApplicantsReturns: BASE_CASE.applicants,
            _canReadSrfReturns: [false, true],
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [[["app-1", "app-2"]]],
            _canReadSrfCalledWith: [
              [
                UserScope.create(BASE_CASE.own),
                UserScope.create(BASE_CASE.none),
                "user-1",
                "owner-1",
              ],
              [
                UserScope.create(BASE_CASE.own),
                UserScope.create(BASE_CASE.none),
                "user-1",
                "owner-2",
              ],
            ],
            result: new Set(["app-2"]),
          },
        },
        {
          name: "should leave out an SRF that no longer exists without checking it",
          input: {
            user: BASE_CASE.user,
            conversationIDs: ["app-1", "app-missing"],
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
            getConversationApplicantsReturns: new Map([["app-1", "owner-1"]]),
            _canReadSrfReturns: [true],
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [[["app-1", "app-missing"]]],
            _canReadSrfCalledWith: [
              [
                UserScope.create(BASE_CASE.all),
                UserScope.create(BASE_CASE.none),
                "user-1",
                "owner-1",
              ],
            ],
            result: new Set(["app-1"]),
          },
        },
        {
          name: "should read the applications when the user has review all scope but no view scope",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.none,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.all,
            },
            getConversationApplicantsReturns: BASE_CASE.applicants,
            _canReadSrfReturns: [true, true],
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [[["app-1", "app-2"]]],
            _canReadSrfCalledWith: [
              [
                UserScope.create(BASE_CASE.none),
                UserScope.create(BASE_CASE.all),
                "user-1",
                "owner-1",
              ],
              [
                UserScope.create(BASE_CASE.none),
                UserScope.create(BASE_CASE.all),
                "user-1",
                "owner-2",
              ],
            ],
            result: new Set(["app-1", "app-2"]),
          },
        },
        {
          name: "should pass a null applicant through for an SRF without one",
          input: {
            user: BASE_CASE.user,
            conversationIDs: ["app-1"],
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
            getConversationApplicantsReturns: new Map([["app-1", null]]),
            _canReadSrfReturns: [true],
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [[["app-1"]]],
            _canReadSrfCalledWith: [
              [UserScope.create(BASE_CASE.all), UserScope.create(BASE_CASE.none), "user-1", null],
            ],
            result: new Set(["app-1"]),
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty Set without any lookup when the list is empty",
          input: {
            user: BASE_CASE.user,
            conversationIDs: [],
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.all,
            },
            getConversationApplicantsReturns: BASE_CASE.applicants,
          },
          expected: {
            _getPermissionScopeCalledWith: [],
            getConversationApplicantsCalledWith: [],
            _canReadSrfCalledWith: [],
            result: new Set(),
          },
        },
        {
          name: "should not read the applications when neither scope can grant access",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.none,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
            getConversationApplicantsReturns: BASE_CASE.applicants,
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [],
            _canReadSrfCalledWith: [],
            result: new Set(),
          },
        },
        {
          name: "should not read the applications when the review scope is own and the view scope is none",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.none,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.own,
            },
            getConversationApplicantsReturns: BASE_CASE.applicants,
          },
          expected: {
            _getPermissionScopeCalledWith: [
              [BASE_CASE.user, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.user, SUBMISSION_REQUEST.REVIEW],
            ],
            getConversationApplicantsCalledWith: [],
            _canReadSrfCalledWith: [],
            result: new Set(),
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when a scope lookup fails",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            _getPermissionScopeRejects: "PBAC unavailable",
          },
          expected: { error: "PBAC unavailable" },
        },
        {
          name: "should throw when the applications cannot be read",
          input: {
            user: BASE_CASE.user,
            conversationIDs: BASE_CASE.conversationIDs,
            scopesByPermission: {
              [SUBMISSION_REQUEST.VIEW]: BASE_CASE.all,
              [SUBMISSION_REQUEST.REVIEW]: BASE_CASE.none,
            },
            getConversationApplicantsRejects: "Failed to find many Application",
          },
          expected: { error: "Failed to find many Application" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(
          service._readableSrfConversations(input.user, input.conversationIDs)
        ).rejects.toThrow(expected.error);
      });
    });
  });
});

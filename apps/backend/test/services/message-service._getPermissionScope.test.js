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

  describe("_getPermissionScope", () => {
    const BASE_CASE = {
      user: { _id: "user-1", role: "Federal Lead" },
      view: "submission_request:view",
      review: "submission_request:review",
      all: [{ scope: "all", scopeValues: [] }],
      none: [{ scope: "none", scopeValues: [] }],
    };

    const arrangeCollaborators = (input) => {
      if (input.getPermissionScopeRejects) {
        authorizationService.getPermissionScope.mockRejectedValue(
          new Error(input.getPermissionScopeRejects)
        );
      } else {
        authorizationService.getPermissionScope.mockImplementation(
          async (user, permission) => input.scopesByPermission[permission]
        );
      }
    };

    // Runs the listed lookups in order, sharing the memo when one is given
    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      const memo = input.useMemo ? new Map() : undefined;
      // Act
      const results = await input.lookups.reduce(async (previous, permission) => {
        const done = await previous;
        return [...done, await service._getPermissionScope(input.user, permission, memo)];
      }, Promise.resolve([]));
      // Assert
      expect(authorizationService.getPermissionScope).toHaveBeenCalledTimes(
        expected.getPermissionScopeCalledWith.length
      );
      expected.getPermissionScopeCalledWith.forEach((args, index) => {
        expect(authorizationService.getPermissionScope).toHaveBeenNthCalledWith(index + 1, ...args);
      });
      expect(results).toEqual(expected.results);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should look up a permission once and reuse the result when a memo is given",
          input: {
            user: BASE_CASE.user,
            lookups: [BASE_CASE.view, BASE_CASE.view],
            useMemo: true,
            scopesByPermission: { [BASE_CASE.view]: BASE_CASE.all },
          },
          expected: {
            getPermissionScopeCalledWith: [[BASE_CASE.user, BASE_CASE.view]],
            results: [BASE_CASE.all, BASE_CASE.all],
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should look up the permission every time when no memo is given",
          input: {
            user: BASE_CASE.user,
            lookups: [BASE_CASE.view, BASE_CASE.view],
            useMemo: false,
            scopesByPermission: { [BASE_CASE.view]: BASE_CASE.all },
          },
          expected: {
            getPermissionScopeCalledWith: [
              [BASE_CASE.user, BASE_CASE.view],
              [BASE_CASE.user, BASE_CASE.view],
            ],
            results: [BASE_CASE.all, BASE_CASE.all],
          },
        },
        {
          name: "should look up each permission separately when they share a memo",
          input: {
            user: BASE_CASE.user,
            lookups: [BASE_CASE.view, BASE_CASE.review, BASE_CASE.view],
            useMemo: true,
            scopesByPermission: {
              [BASE_CASE.view]: BASE_CASE.all,
              [BASE_CASE.review]: BASE_CASE.none,
            },
          },
          expected: {
            getPermissionScopeCalledWith: [
              [BASE_CASE.user, BASE_CASE.view],
              [BASE_CASE.user, BASE_CASE.review],
            ],
            results: [BASE_CASE.all, BASE_CASE.none, BASE_CASE.all],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when the lookup fails without a memo",
          input: {
            user: BASE_CASE.user,
            permission: BASE_CASE.view,
            useMemo: false,
            getPermissionScopeRejects: "PBAC unavailable",
          },
          expected: { error: "PBAC unavailable" },
        },
        {
          name: "should throw when the lookup fails with a memo",
          input: {
            user: BASE_CASE.user,
            permission: BASE_CASE.view,
            useMemo: true,
            getPermissionScopeRejects: "PBAC unavailable",
          },
          expected: { error: "PBAC unavailable" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        const memo = input.useMemo ? new Map() : undefined;
        // Act + Assert
        await expect(
          service._getPermissionScope(input.user, input.permission, memo)
        ).rejects.toThrow(expected.error);
      });

      const sharedFailureCases = [
        {
          name: "should give every caller sharing the memo the same failure with one lookup",
          input: {
            user: BASE_CASE.user,
            permission: BASE_CASE.view,
            getPermissionScopeRejects: "PBAC unavailable",
          },
          expected: { error: "PBAC unavailable", getPermissionScopeCallCount: 1 },
        },
      ];

      it.each(sharedFailureCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        const memo = new Map();
        // Act
        const first = service._getPermissionScope(input.user, input.permission, memo);
        const second = service._getPermissionScope(input.user, input.permission, memo);
        // Assert
        await expect(first).rejects.toThrow(expected.error);
        await expect(second).rejects.toThrow(expected.error);
        expect(authorizationService.getPermissionScope).toHaveBeenCalledTimes(
          expected.getPermissionScopeCallCount
        );
      });
    });
  });
});

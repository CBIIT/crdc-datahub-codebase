const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Every collaborator is a same-class method replaced per case
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_loadUnreadConversations", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      found: [
        { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
        { conversationType: "DATA_SUBMISSION", conversationID: "sub-1", afterSequenceNumber: 0 },
      ],
    };

    // Collaborators have their own unit tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      if (input._findUnreadConversationsRejects) {
        jest
          .spyOn(service, "_findUnreadConversations")
          .mockRejectedValue(new Error(input._findUnreadConversationsRejects));
      } else {
        jest
          .spyOn(service, "_findUnreadConversations")
          .mockResolvedValue(input._findUnreadConversationsReturns);
      }
      if (input._filterReadableConversationsRejects) {
        jest
          .spyOn(service, "_filterReadableConversations")
          .mockRejectedValue(new Error(input._filterReadableConversationsRejects));
      } else {
        jest
          .spyOn(service, "_filterReadableConversations")
          .mockResolvedValue(input._filterReadableConversationsReturns);
      }
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._loadUnreadConversations(...input.args);
      // Assert
      expect(service._findUnreadConversations).toHaveBeenCalledWith(
        ...expected._findUnreadConversationsCalledWith
      );
      if (expected._filterReadableConversationsCalledWith) {
        expect(service._filterReadableConversations).toHaveBeenCalledTimes(1);
        expect(service._filterReadableConversations).toHaveBeenCalledWith(
          ...expected._filterReadableConversationsCalledWith
        );
      } else {
        expect(service._filterReadableConversations).not.toHaveBeenCalled();
      }
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the unread conversations the user can read",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found,
            _filterReadableConversationsReturns: [true, true],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [BASE_CASE.user, BASE_CASE.found],
            result: BASE_CASE.found,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should leave out a conversation the user can no longer read",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found,
            _filterReadableConversationsReturns: [false, true],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [BASE_CASE.user, BASE_CASE.found],
            result: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                afterSequenceNumber: 0,
              },
            ],
          },
        },
        {
          name: "should keep the order of the found conversations when a middle one is left out",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
              { conversationType: "SRF", conversationID: "app-3", afterSequenceNumber: 3 },
            ],
            _filterReadableConversationsReturns: [true, false, true],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [
              BASE_CASE.user,
              [
                { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
                { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
                { conversationType: "SRF", conversationID: "app-3", afterSequenceNumber: 3 },
              ],
            ],
            result: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              { conversationType: "SRF", conversationID: "app-3", afterSequenceNumber: 3 },
            ],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty list without an access check when nothing is unread",
          input: { args: [BASE_CASE.user], _findUnreadConversationsReturns: [] },
          expected: { _findUnreadConversationsCalledWith: [BASE_CASE.user], result: [] },
        },
        {
          name: "should return an empty list when no conversation can be read",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found,
            _filterReadableConversationsReturns: [false, false],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [BASE_CASE.user, BASE_CASE.found],
            result: [],
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the unread conversations cannot be found",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
        {
          name: "should throw when the access filter fails",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found,
            _filterReadableConversationsRejects: "access check failed",
          },
          expected: { error: "access check failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._loadUnreadConversations(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the found conversations",
          input: {
            args: [BASE_CASE.user],
            found: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                afterSequenceNumber: 0,
              },
            ],
            _filterReadableConversationsReturns: [false, true],
          },
          expected: {
            foundAfter: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                afterSequenceNumber: 0,
              },
            ],
          },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          _findUnreadConversationsReturns: input.found,
          _filterReadableConversationsReturns: input._filterReadableConversationsReturns,
        });
        // Act
        await service._loadUnreadConversations(...input.args);
        // Assert
        expect(input.found).toEqual(expected.foundAfter);
      });
    });
  });
});

// Session verification has its own tests; each case decides whether it passes
jest.mock("../../verifier/user-info-verifier", () => ({ verifySession: jest.fn() }));

const ERROR = require("../../constants/error-constants");
const MessageService = require("../../services/message-service");
const { verifySession } = require("../../verifier/user-info-verifier");

describe("MessageService", () => {
  let service;
  let messageDAO;

  beforeAll(() => {
    // Database reads; the DAO has its own tests
    messageDAO = { countUnreadForConversations: jest.fn(), listUnreadForUser: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, messageDAO, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("getUnreadMessages", () => {
    const BASE_CASE = {
      params: { first: 100, offset: 0 },
      context: { userInfo: { _id: "user-1", role: "Submitter" } },
      page: { skip: 0, limit: 100 },
      conversations: [
        {
          conversationType: "SRF",
          conversationID: "app-1",
          unreadCount: 2,
          latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
          afterSequenceNumber: 1,
        },
        {
          conversationType: "DATA_SUBMISSION",
          conversationID: "sub-1",
          unreadCount: 1,
          latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
          afterSequenceNumber: 0,
        },
      ],
      scopes: [
        { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
        { conversationType: "DATA_SUBMISSION", conversationID: "sub-1", afterSequenceNumber: 0 },
      ],
      messages: [
        {
          _id: "msg-3",
          conversationType: "SRF",
          conversationID: "app-1",
          senderID: "user-2",
          sequenceNumber: 3,
          messageContent: "Third",
          sentAt: new Date("2026-12-16T14:00:00.000Z"),
        },
        {
          _id: "msg-2",
          conversationType: "SRF",
          conversationID: "app-1",
          senderID: "user-2",
          sequenceNumber: 2,
          messageContent: "Second",
          sentAt: new Date("2026-12-16T13:30:00.000Z"),
        },
        {
          _id: "msg-1",
          conversationType: "DATA_SUBMISSION",
          conversationID: "sub-1",
          senderID: "user-3",
          sequenceNumber: 1,
          messageContent: "First",
          sentAt: new Date("2026-12-16T13:00:00.000Z"),
        },
      ],
      senderNames: new Map([
        ["user-2", "Jane Roe"],
        ["user-3", "Sam Poe"],
      ]),
      // Stand-ins for the _toMessageResponse output
      responses: [
        { _id: "msg-3", response: true },
        { _id: "msg-2", response: true },
        { _id: "msg-1", response: true },
      ],
    };

    // Collaborators have their own unit tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      verifySession.mockReturnValue({
        verifyInitialized: jest.fn(() => {
          if (input.verifyInitializedThrows) {
            throw new Error(input.verifyInitializedThrows);
          }
        }),
      });
      if (input._parsePaginationThrows) {
        jest.spyOn(service, "_parsePagination").mockImplementation(() => {
          throw new Error(input._parsePaginationThrows);
        });
      } else {
        jest.spyOn(service, "_parsePagination").mockReturnValue(input._parsePaginationReturns);
      }
      if (input._loadUnreadConversationsRejects) {
        jest
          .spyOn(service, "_loadUnreadConversations")
          .mockRejectedValue(new Error(input._loadUnreadConversationsRejects));
      } else {
        jest
          .spyOn(service, "_loadUnreadConversations")
          .mockResolvedValue(input._loadUnreadConversationsReturns);
      }
      if (input.countUnreadForConversationsRejects) {
        messageDAO.countUnreadForConversations.mockRejectedValue(
          new Error(input.countUnreadForConversationsRejects)
        );
      } else {
        messageDAO.countUnreadForConversations.mockResolvedValue(
          input.countUnreadForConversationsReturns
        );
      }
      if (input.listUnreadForUserRejects) {
        messageDAO.listUnreadForUser.mockRejectedValue(new Error(input.listUnreadForUserRejects));
      } else {
        messageDAO.listUnreadForUser.mockResolvedValue(input.listUnreadForUserReturns);
      }
      if (input._loadSenderNamesRejects) {
        jest
          .spyOn(service, "_loadSenderNames")
          .mockRejectedValue(new Error(input._loadSenderNamesRejects));
      } else {
        jest.spyOn(service, "_loadSenderNames").mockResolvedValue(input._loadSenderNamesReturns);
      }
      jest.spyOn(service, "_toMessageResponse").mockReturnValue(undefined);
      (input._toMessageResponseReturns || []).forEach((value) => {
        service._toMessageResponse.mockReturnValueOnce(value);
      });
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.getUnreadMessages(...input.args);
      // Assert
      expect(verifySession).toHaveBeenCalledWith(...expected.verifySessionCalledWith);
      expect(service._parsePagination).toHaveBeenCalledWith(...expected._parsePaginationCalledWith);
      expect(service._loadUnreadConversations).toHaveBeenCalledWith(
        ...expected._loadUnreadConversationsCalledWith
      );
      if (expected.countUnreadForConversationsCalledWith) {
        expect(messageDAO.countUnreadForConversations).toHaveBeenCalledWith(
          ...expected.countUnreadForConversationsCalledWith
        );
      }
      if (expected.listUnreadForUserCalledWith) {
        expect(messageDAO.listUnreadForUser).toHaveBeenCalledWith(
          ...expected.listUnreadForUserCalledWith
        );
      }
      if (expected._loadSenderNamesCalledWith) {
        expect(service._loadSenderNames).toHaveBeenCalledWith(
          ...expected._loadSenderNamesCalledWith
        );
      }
      if (expected._toMessageResponseCalledWith) {
        expect(service._toMessageResponse).toHaveBeenCalledTimes(
          expected._toMessageResponseCalledWith.length
        );
        expected._toMessageResponseCalledWith.forEach((args, index) => {
          expect(service._toMessageResponse).toHaveBeenNthCalledWith(index + 1, ...args);
        });
      }
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the exact total and the newest unread messages across conversations",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 3,
            listUnreadForUserReturns: BASE_CASE.messages,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [100, 0],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            countUnreadForConversationsCalledWith: ["user-1", BASE_CASE.scopes],
            listUnreadForUserCalledWith: ["user-1", BASE_CASE.scopes, { skip: 0, limit: 100 }],
            _loadSenderNamesCalledWith: [["user-2", "user-2", "user-3"]],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", false],
              [BASE_CASE.messages[1], "Jane Roe", false],
              [BASE_CASE.messages[2], "Sam Poe", false],
            ],
            result: { total: 3, messages: BASE_CASE.responses },
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should query with the page the parser returns",
          input: {
            args: [{ first: 10, offset: 20 }, BASE_CASE.context],
            _parsePaginationReturns: { skip: 20, limit: 10 },
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 3,
            listUnreadForUserReturns: BASE_CASE.messages,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [10, 20],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            listUnreadForUserCalledWith: ["user-1", BASE_CASE.scopes, { skip: 20, limit: 10 }],
            result: { total: 3, messages: BASE_CASE.responses },
          },
        },
        {
          name: "should return the total from the count, not the page size",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 42,
            listUnreadForUserReturns: [BASE_CASE.messages[0]],
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _toMessageResponseReturns: [BASE_CASE.responses[0]],
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [100, 0],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            result: { total: 42, messages: [BASE_CASE.responses[0]] },
          },
        },
        {
          name: "should pass a null sender name when the sender is not found",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 3,
            listUnreadForUserReturns: BASE_CASE.messages,
            _loadSenderNamesReturns: new Map([["user-2", "Jane Roe"]]),
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [100, 0],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", false],
              [BASE_CASE.messages[1], "Jane Roe", false],
              [BASE_CASE.messages[2], null, false],
            ],
            result: { total: 3, messages: BASE_CASE.responses },
          },
        },
        {
          name: "should return an empty page with the total when the offset is past the end",
          input: {
            args: [{ first: 100, offset: 50 }, BASE_CASE.context],
            _parsePaginationReturns: { skip: 50, limit: 100 },
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 3,
            listUnreadForUserReturns: [],
            _loadSenderNamesReturns: new Map(),
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [100, 50],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            _loadSenderNamesCalledWith: [[]],
            result: { total: 3, messages: [] },
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutQuery = [
        {
          name: "should return no messages without a query when the user has no unread conversations",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: [],
          },
          expected: {
            countUnreadForConversationsCalled: false,
            listUnreadForUserCalled: false,
            _loadSenderNamesCalled: false,
            _toMessageResponseCalled: false,
            result: { total: 0, messages: [] },
          },
        },
      ];

      it.each(edgeCasesWithoutQuery)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.getUnreadMessages(...input.args);
        // Assert
        expect(messageDAO.countUnreadForConversations).not.toHaveBeenCalled();
        expect(messageDAO.listUnreadForUser).not.toHaveBeenCalled();
        expect(service._loadSenderNames).not.toHaveBeenCalled();
        expect(service._toMessageResponse).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should pass undefined first and offset to the parser when they are not given",
          input: {
            args: [{}, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: [],
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [undefined, undefined],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            result: { total: 0, messages: [] },
          },
        },
        {
          name: "should pass undefined first and offset to the parser when params is undefined",
          input: {
            args: [undefined, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: [],
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _parsePaginationCalledWith: [undefined, undefined],
            _loadUnreadConversationsCalledWith: [BASE_CASE.context.userInfo],
            result: { total: 0, messages: [] },
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the session is not initialized",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            verifyInitializedThrows: "not initialized",
          },
          expected: { error: "not initialized" },
        },
        {
          name: "should throw when the pagination is invalid",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationThrows: ERROR.MESSAGE.INVALID_PAGINATION,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PAGINATION },
        },
        {
          name: "should throw when the unread conversations cannot be loaded",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
        {
          name: "should throw when the total cannot be counted",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsRejects: "Failed to count Message",
            listUnreadForUserReturns: BASE_CASE.messages,
          },
          expected: { error: "Failed to count Message" },
        },
        {
          name: "should throw when the messages cannot be read",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 3,
            listUnreadForUserRejects: "Failed to find many Message",
          },
          expected: { error: "Failed to find many Message" },
        },
        {
          name: "should throw when the sender names cannot be loaded",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _parsePaginationReturns: BASE_CASE.page,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            countUnreadForConversationsReturns: 3,
            listUnreadForUserReturns: BASE_CASE.messages,
            _loadSenderNamesRejects: "Failed to find many User",
          },
          expected: { error: "Failed to find many User" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service.getUnreadMessages(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the conversations list",
          input: {
            conversations: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                afterSequenceNumber: 1,
              },
            ],
          },
          expected: {
            conversationsAfter: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                afterSequenceNumber: 1,
              },
            ],
          },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          _parsePaginationReturns: BASE_CASE.page,
          _loadUnreadConversationsReturns: input.conversations,
          countUnreadForConversationsReturns: 2,
          listUnreadForUserReturns: [BASE_CASE.messages[0]],
          _loadSenderNamesReturns: BASE_CASE.senderNames,
          _toMessageResponseReturns: [BASE_CASE.responses[0]],
        });
        // Act
        await service.getUnreadMessages(BASE_CASE.params, BASE_CASE.context);
        // Assert
        expect(input.conversations).toEqual(expected.conversationsAfter);
      });

      const orderCases = [
        {
          name: "should keep the order the database returned",
          input: {
            listUnreadForUserReturns: [BASE_CASE.messages[2], BASE_CASE.messages[0]],
            _toMessageResponseReturns: [BASE_CASE.responses[2], BASE_CASE.responses[0]],
          },
          expected: {
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[2], "Sam Poe", false],
              [BASE_CASE.messages[0], "Jane Roe", false],
            ],
            messages: [BASE_CASE.responses[2], BASE_CASE.responses[0]],
          },
        },
      ];

      it.each(orderCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          _parsePaginationReturns: BASE_CASE.page,
          _loadUnreadConversationsReturns: BASE_CASE.conversations,
          countUnreadForConversationsReturns: 3,
          listUnreadForUserReturns: input.listUnreadForUserReturns,
          _loadSenderNamesReturns: BASE_CASE.senderNames,
          _toMessageResponseReturns: input._toMessageResponseReturns,
        });
        // Act
        const result = await service.getUnreadMessages(BASE_CASE.params, BASE_CASE.context);
        // Assert
        expect(service._toMessageResponse).toHaveBeenNthCalledWith(
          1,
          ...expected._toMessageResponseCalledWith[0]
        );
        expect(service._toMessageResponse).toHaveBeenNthCalledWith(
          2,
          ...expected._toMessageResponseCalledWith[1]
        );
        expect(result.messages).toEqual(expected.messages);
      });
    });
  });
});

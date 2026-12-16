// Session verification has its own tests; each case decides whether it passes
jest.mock("../../verifier/user-info-verifier", () => ({ verifySession: jest.fn() }));

const MessageService = require("../../services/message-service");
const { verifySession } = require("../../verifier/user-info-verifier");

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

  describe("getUnreadMessageSummary", () => {
    const BASE_CASE = {
      args: [{}, { userInfo: { _id: "user-1", role: "Submitter" } }],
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
      summary: {
        totalUnread: 3,
        conversations: [
          {
            conversationType: "SRF",
            conversationID: "app-1",
            unreadCount: 2,
            latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
          },
          {
            conversationType: "DATA_SUBMISSION",
            conversationID: "sub-1",
            unreadCount: 1,
            latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
          },
        ],
      },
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
      if (input._loadUnreadConversationsRejects) {
        jest
          .spyOn(service, "_loadUnreadConversations")
          .mockRejectedValue(new Error(input._loadUnreadConversationsRejects));
      } else {
        jest
          .spyOn(service, "_loadUnreadConversations")
          .mockResolvedValue(input._loadUnreadConversationsReturns);
      }
      jest.spyOn(service, "_toUnreadSummary").mockReturnValue(input._toUnreadSummaryReturns);
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.getUnreadMessageSummary(...input.args);
      // Assert
      expect(verifySession).toHaveBeenCalledWith(...expected.verifySessionCalledWith);
      expect(service._loadUnreadConversations).toHaveBeenCalledWith(
        ...expected._loadUnreadConversationsCalledWith
      );
      expect(service._toUnreadSummary).toHaveBeenCalledWith(...expected._toUnreadSummaryCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the summary built from the user's unread conversations",
          input: {
            args: BASE_CASE.args,
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            _toUnreadSummaryReturns: BASE_CASE.summary,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.args[1]],
            _loadUnreadConversationsCalledWith: [BASE_CASE.args[1].userInfo],
            _toUnreadSummaryCalledWith: [BASE_CASE.conversations],
            result: BASE_CASE.summary,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should summarize an empty list when the user has no unread conversations",
          input: {
            args: BASE_CASE.args,
            _loadUnreadConversationsReturns: [],
            _toUnreadSummaryReturns: { totalUnread: 0, conversations: [] },
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.args[1]],
            _loadUnreadConversationsCalledWith: [BASE_CASE.args[1].userInfo],
            _toUnreadSummaryCalledWith: [[]],
            result: { totalUnread: 0, conversations: [] },
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when the session is not initialized",
          input: { args: BASE_CASE.args, verifyInitializedThrows: "not initialized" },
          expected: { error: "not initialized" },
        },
        {
          name: "should throw when the unread conversations cannot be loaded",
          input: {
            args: BASE_CASE.args,
            _loadUnreadConversationsRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service.getUnreadMessageSummary(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should ignore the params argument",
          input: {
            args: [{ first: 5, offset: 9 }, BASE_CASE.args[1]],
            _loadUnreadConversationsReturns: BASE_CASE.conversations,
            _toUnreadSummaryReturns: BASE_CASE.summary,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.args[1]],
            _loadUnreadConversationsCalledWith: [BASE_CASE.args[1].userInfo],
            _toUnreadSummaryCalledWith: [BASE_CASE.conversations],
            result: BASE_CASE.summary,
          },
        },
      ];

      it.each(comprehensiveCases)("$name", runCase);
    });
  });
});

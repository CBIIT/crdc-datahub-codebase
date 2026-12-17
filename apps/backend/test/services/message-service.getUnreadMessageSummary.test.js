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
      if (input._hasUnreadConversationRejects) {
        jest
          .spyOn(service, "_hasUnreadConversation")
          .mockRejectedValue(new Error(input._hasUnreadConversationRejects));
      } else {
        jest
          .spyOn(service, "_hasUnreadConversation")
          .mockResolvedValue(input._hasUnreadConversationReturns);
      }
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.getUnreadMessageSummary(...input.args);
      // Assert
      expect(verifySession).toHaveBeenCalledWith(...expected.verifySessionCalledWith);
      expect(service._hasUnreadConversation).toHaveBeenCalledWith(
        ...expected._hasUnreadConversationCalledWith
      );
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return hasUnread true when the user has an unread conversation they can read",
          input: { args: BASE_CASE.args, _hasUnreadConversationReturns: true },
          expected: {
            verifySessionCalledWith: [BASE_CASE.args[1]],
            _hasUnreadConversationCalledWith: [BASE_CASE.args[1].userInfo],
            result: { hasUnread: true },
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return hasUnread false when the user has no readable unread conversation",
          input: { args: BASE_CASE.args, _hasUnreadConversationReturns: false },
          expected: {
            verifySessionCalledWith: [BASE_CASE.args[1]],
            _hasUnreadConversationCalledWith: [BASE_CASE.args[1].userInfo],
            result: { hasUnread: false },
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
          name: "should throw when the unread check fails",
          input: {
            args: BASE_CASE.args,
            _hasUnreadConversationRejects: "Failed to find many MessageReadStatus",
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
            _hasUnreadConversationReturns: true,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.args[1]],
            _hasUnreadConversationCalledWith: [BASE_CASE.args[1].userInfo],
            result: { hasUnread: true },
          },
        },
      ];

      it.each(comprehensiveCases)("$name", runCase);
    });
  });
});

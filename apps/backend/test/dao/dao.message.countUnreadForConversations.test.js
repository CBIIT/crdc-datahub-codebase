const MessageDAO = require("../../dao/message");

describe("MessageDAO", () => {
  let messageDAO;

  beforeAll(() => {
    messageDAO = new MessageDAO();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("countUnreadForConversations", () => {
    const BASE_CASE = {
      userID: "user-1",
      conversations: [
        { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
        { conversationType: "DATA_SUBMISSION", conversationID: "sub-1", afterSequenceNumber: 0 },
      ],
    };
    const SRF_CLAUSE = {
      conversationType: "SRF",
      conversationID: "app-1",
      senderID: { $ne: "user-1" },
      sequenceNumber: { $gt: 1 },
    };
    const DS_CLAUSE = {
      conversationType: "DATA_SUBMISSION",
      conversationID: "sub-1",
      senderID: { $ne: "user-1" },
      sequenceNumber: { $gt: 0 },
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(messageDAO, "count").mockResolvedValue(input.countReturns);
      // Act
      const result = await messageDAO.countUnreadForConversations(...input.args);
      // Assert
      if (expected.countCalledWith) {
        expect(messageDAO.count).toHaveBeenCalledWith(...expected.countCalledWith);
      }
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should count other users' messages after each conversation's sequence number",
          input: { args: [BASE_CASE.userID, BASE_CASE.conversations], countReturns: 3 },
          expected: { countCalledWith: [{ $or: [SRF_CLAUSE, DS_CLAUSE] }], result: 3 },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should query one conversation when only one is given",
          input: { args: [BASE_CASE.userID, [BASE_CASE.conversations[0]]], countReturns: 2 },
          expected: { countCalledWith: [{ $or: [SRF_CLAUSE] }], result: 2 },
        },
        {
          name: "should return 0 when nothing is unread",
          input: { args: [BASE_CASE.userID, BASE_CASE.conversations], countReturns: 0 },
          expected: { countCalledWith: [{ $or: [SRF_CLAUSE, DS_CLAUSE] }], result: 0 },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutQuery = [
        {
          name: "should return 0 without a query when there are no conversations",
          input: { args: [BASE_CASE.userID, []] },
          expected: { countCalled: false, result: 0 },
        },
        {
          name: "should return 0 without a query when conversations is null",
          input: { args: [BASE_CASE.userID, null] },
          expected: { countCalled: false, result: 0 },
        },
      ];

      it.each(edgeCasesWithoutQuery)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "count").mockResolvedValue(99);
        // Act
        const result = await messageDAO.countUnreadForConversations(...input.args);
        // Assert
        expect(messageDAO.count).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const errorCases = [
        {
          name: "should throw when the count fails",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations],
            countRejects: "Failed to count Message",
          },
          expected: { error: "Failed to count Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "count").mockRejectedValue(new Error(input.countRejects));
        // Act + Assert
        await expect(messageDAO.countUnreadForConversations(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the conversations argument",
          input: {
            conversations: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
            ],
          },
          expected: {
            conversationsAfter: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
            ],
          },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "count").mockResolvedValue(1);
        // Act
        await messageDAO.countUnreadForConversations(BASE_CASE.userID, input.conversations);
        // Assert
        expect(input.conversations).toEqual(expected.conversationsAfter);
      });
    });
  });
});

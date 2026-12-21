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

  describe("countUnreadInRange", () => {
    const BASE_CASE = {
      conversationType: "SRF",
      conversationID: "app-1",
      userID: "user-1",
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(messageDAO, "count").mockResolvedValue(input.countReturns);
      // Act
      const result = await messageDAO.countUnreadInRange(...input.args);
      // Assert
      if (expected.countCalledWith) {
        expect(messageDAO.count).toHaveBeenCalledWith(...expected.countCalledWith);
      }
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should count other users' messages after one sequence number and up to another",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, 1, 4],
            countReturns: 3,
          },
          expected: {
            countCalledWith: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                senderID: { $ne: "user-1" },
                sequenceNumber: { $gt: 1, $lte: 4 },
              },
            ],
            result: 3,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should filter by the Data Submission conversation when the type is DATA_SUBMISSION",
          input: {
            args: ["DATA_SUBMISSION", "sub-1", BASE_CASE.userID, 0, 2],
            countReturns: 2,
          },
          expected: {
            countCalledWith: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                senderID: { $ne: "user-1" },
                sequenceNumber: { $gt: 0, $lte: 2 },
              },
            ],
            result: 2,
          },
        },
        {
          name: "should return 0 when no message is in the range",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, 1, 4],
            countReturns: 0,
          },
          expected: { result: 0 },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should pass equal bounds through unchanged",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, 3, 3],
            countReturns: 0,
          },
          expected: {
            countCalledWith: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                senderID: { $ne: "user-1" },
                sequenceNumber: { $gt: 3, $lte: 3 },
              },
            ],
            result: 0,
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the count fails",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, 1, 4],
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
        await expect(messageDAO.countUnreadInRange(...input.args)).rejects.toThrow(expected.error);
      });
    });
  });
});

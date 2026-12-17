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

  describe("countUnreadForUser", () => {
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
      const result = await messageDAO.countUnreadForUser(...input.args);
      // Assert
      expect(messageDAO.count).toHaveBeenCalledWith(...expected.countCalledWith);
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should count other users' messages after the given sequence number",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, 1],
            countReturns: 1,
          },
          expected: {
            countCalledWith: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                senderID: { $ne: "user-1" },
                sequenceNumber: { $gt: 1 },
              },
            ],
            result: 1,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should count every message from other users when the sequence number is 0",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, 0],
            countReturns: 3,
          },
          expected: {
            countCalledWith: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                senderID: { $ne: "user-1" },
                sequenceNumber: { $gt: 0 },
              },
            ],
            result: 3,
          },
        },
        {
          name: "should filter by the Data Submission conversation when the type is DATA_SUBMISSION",
          input: {
            args: ["DATA_SUBMISSION", "sub-1", BASE_CASE.userID, 2],
            countReturns: 0,
          },
          expected: {
            countCalledWith: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                senderID: { $ne: "user-1" },
                sequenceNumber: { $gt: 2 },
              },
            ],
            result: 0,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });
  });
});

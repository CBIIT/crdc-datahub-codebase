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

  describe("countByConversation", () => {
    const BASE_CASE = {
      conversationType: "SRF",
      conversationID: "app-1",
      filter: { conversationType: "SRF", conversationID: "app-1" },
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(messageDAO, "count").mockResolvedValue(input.countReturns);
      // Act
      const result = await messageDAO.countByConversation(...input.args);
      // Assert
      expect(messageDAO.count).toHaveBeenCalledWith(...expected.countCalledWith);
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the number of messages in the conversation",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID],
            countReturns: 7,
          },
          expected: { countCalledWith: [BASE_CASE.filter], result: 7 },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return 0 when the conversation has no messages",
          input: { args: ["DATA_SUBMISSION", "sub-1"], countReturns: 0 },
          expected: {
            countCalledWith: [{ conversationType: "DATA_SUBMISSION", conversationID: "sub-1" }],
            result: 0,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });
  });
});

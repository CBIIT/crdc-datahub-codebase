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

  describe("getLatestSequenceNumber", () => {
    const BASE_CASE = {
      conversationType: "SRF",
      conversationID: "app-1",
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(messageDAO, "findFirst").mockResolvedValue(input.findFirstReturns);
      // Act
      const result = await messageDAO.getLatestSequenceNumber(...input.args);
      // Assert
      if (expected.findFirstCalledWith) {
        expect(messageDAO.findFirst).toHaveBeenCalledWith(...expected.findFirstCalledWith);
      }
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the highest sequence number when the conversation has messages",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID],
            findFirstReturns: { sequenceNumber: 7 },
          },
          expected: {
            findFirstCalledWith: [
              { conversationType: "SRF", conversationID: "app-1" },
              { sort: { sequenceNumber: -1 }, projection: { sequenceNumber: 1 } },
            ],
            result: 7,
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
            args: ["DATA_SUBMISSION", "sub-1"],
            findFirstReturns: { sequenceNumber: 2 },
          },
          expected: {
            findFirstCalledWith: [
              { conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
              { sort: { sequenceNumber: -1 }, projection: { sequenceNumber: 1 } },
            ],
            result: 2,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return 0 when the conversation has no messages",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID],
            findFirstReturns: null,
          },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the document has no sequence number",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID],
            findFirstReturns: {},
          },
          expected: { result: 0 },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the query fails",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID],
            findFirstRejects: "Failed to find first Message",
          },
          expected: { error: "Failed to find first Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "findFirst").mockRejectedValue(new Error(input.findFirstRejects));
        // Act + Assert
        await expect(messageDAO.getLatestSequenceNumber(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });
  });
});

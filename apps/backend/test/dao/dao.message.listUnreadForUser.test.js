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

  describe("listUnreadForUser", () => {
    const BASE_CASE = {
      userID: "user-1",
      conversations: [
        { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
        { conversationType: "DATA_SUBMISSION", conversationID: "sub-1", afterSequenceNumber: 0 },
      ],
      page: { skip: 0, limit: 100 },
      messages: [{ _id: "msg-3" }, { _id: "msg-2" }],
    };
    const SORT = { sentAt: -1, sequenceNumber: -1, _id: -1 };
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
      jest.spyOn(messageDAO, "findMany").mockResolvedValue(input.findManyReturns);
      // Act
      const result = await messageDAO.listUnreadForUser(...input.args);
      // Assert
      expect(messageDAO.findMany).toHaveBeenCalledWith(...expected.findManyCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should list other users' messages after each conversation's sequence number, newest first",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations, BASE_CASE.page],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [
              { $or: [SRF_CLAUSE, DS_CLAUSE] },
              { sort: SORT, skip: 0, limit: 100 },
            ],
            result: BASE_CASE.messages,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should query one conversation when only one is given",
          input: {
            args: [BASE_CASE.userID, [BASE_CASE.conversations[0]], BASE_CASE.page],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [{ $or: [SRF_CLAUSE] }, { sort: SORT, skip: 0, limit: 100 }],
            result: BASE_CASE.messages,
          },
        },
        {
          name: "should apply the skip and limit of the page",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations, { skip: 20, limit: 10 }],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [
              { $or: [SRF_CLAUSE, DS_CLAUSE] },
              { sort: SORT, skip: 20, limit: 10 },
            ],
            result: BASE_CASE.messages,
          },
        },
        {
          name: "should apply only the page keys that are given",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations, { limit: 5 }],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [{ $or: [SRF_CLAUSE, DS_CLAUSE] }, { sort: SORT, limit: 5 }],
            result: BASE_CASE.messages,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutQuery = [
        {
          name: "should return an empty list without querying when there are no conversations",
          input: { args: [BASE_CASE.userID, [], BASE_CASE.page] },
          expected: { findManyCalled: false, result: [] },
        },
        {
          name: "should return an empty list without querying when conversations is null",
          input: { args: [BASE_CASE.userID, null, BASE_CASE.page] },
          expected: { findManyCalled: false, result: [] },
        },
      ];

      it.each(edgeCasesWithoutQuery)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "findMany").mockResolvedValue([]);
        // Act
        const result = await messageDAO.listUnreadForUser(...input.args);
        // Assert
        expect(messageDAO.findMany).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should apply no skip or limit when the page is omitted",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [{ $or: [SRF_CLAUSE, DS_CLAUSE] }, { sort: SORT }],
            result: BASE_CASE.messages,
          },
        },
        {
          name: "should return an empty list when the page is empty",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations, BASE_CASE.page],
            findManyReturns: [],
          },
          expected: {
            findManyCalledWith: [
              { $or: [SRF_CLAUSE, DS_CLAUSE] },
              { sort: SORT, skip: 0, limit: 100 },
            ],
            result: [],
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the query fails",
          input: {
            args: [BASE_CASE.userID, BASE_CASE.conversations, BASE_CASE.page],
            findManyRejects: "Failed to find many Message",
          },
          expected: { error: "Failed to find many Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "findMany").mockRejectedValue(new Error(input.findManyRejects));
        // Act + Assert
        await expect(messageDAO.listUnreadForUser(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the conversations argument",
          input: {
            conversations: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                afterSequenceNumber: 0,
              },
            ],
          },
          expected: {
            conversationsAfter: [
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
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "findMany").mockResolvedValue([]);
        // Act
        await messageDAO.listUnreadForUser(BASE_CASE.userID, input.conversations, BASE_CASE.page);
        // Assert
        expect(input.conversations).toEqual(expected.conversationsAfter);
      });
    });
  });
});

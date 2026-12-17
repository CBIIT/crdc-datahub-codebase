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

  describe("listConversationsWithUnread", () => {
    const BASE_CASE = {
      userID: "user-1",
      srfConversation: { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
      dsConversation: {
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        afterSequenceNumber: 0,
      },
      found: [
        { conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
        { conversationType: "SRF", conversationID: "app-1" },
      ],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(messageDAO, "aggregate").mockResolvedValue(input.aggregateReturns);
      // Act
      const result = await messageDAO.listConversationsWithUnread(...input.args);
      // Assert
      expect(messageDAO.aggregate).toHaveBeenCalledTimes(1);
      expect(messageDAO.aggregate).toHaveBeenCalledWith(...expected.aggregateCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the conversations that have unread messages from other users",
          input: {
            args: [BASE_CASE.userID, [BASE_CASE.srfConversation]],
            aggregateReturns: [BASE_CASE.found[1]],
          },
          expected: {
            aggregateCalledWith: [
              [
                {
                  $match: {
                    $or: [
                      {
                        conversationType: "SRF",
                        conversationID: "app-1",
                        senderID: { $ne: "user-1" },
                        sequenceNumber: { $gt: 1 },
                      },
                    ],
                  },
                },
                {
                  $group: {
                    _id: {
                      conversationType: "$conversationType",
                      conversationID: "$conversationID",
                    },
                  },
                },
                {
                  $project: {
                    _id: 0,
                    conversationType: "$_id.conversationType",
                    conversationID: "$_id.conversationID",
                  },
                },
              ],
            ],
            result: [BASE_CASE.found[1]],
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should match every given conversation with its own sequence number",
          input: {
            args: [BASE_CASE.userID, [BASE_CASE.srfConversation, BASE_CASE.dsConversation]],
            aggregateReturns: BASE_CASE.found,
          },
          expected: {
            aggregateCalledWith: [
              [
                {
                  $match: {
                    $or: [
                      {
                        conversationType: "SRF",
                        conversationID: "app-1",
                        senderID: { $ne: "user-1" },
                        sequenceNumber: { $gt: 1 },
                      },
                      {
                        conversationType: "DATA_SUBMISSION",
                        conversationID: "sub-1",
                        senderID: { $ne: "user-1" },
                        sequenceNumber: { $gt: 0 },
                      },
                    ],
                  },
                },
                {
                  $group: {
                    _id: {
                      conversationType: "$conversationType",
                      conversationID: "$conversationID",
                    },
                  },
                },
                {
                  $project: {
                    _id: 0,
                    conversationType: "$_id.conversationType",
                    conversationID: "$_id.conversationID",
                  },
                },
              ],
            ],
            result: BASE_CASE.found,
          },
        },
        {
          name: "should return the aggregate rows unchanged and in the order returned",
          input: {
            args: [BASE_CASE.userID, [BASE_CASE.srfConversation, BASE_CASE.dsConversation]],
            aggregateReturns: [BASE_CASE.found[1], BASE_CASE.found[0]],
          },
          expected: {
            aggregateCalledWith: [
              [
                {
                  $match: {
                    $or: [
                      {
                        conversationType: "SRF",
                        conversationID: "app-1",
                        senderID: { $ne: "user-1" },
                        sequenceNumber: { $gt: 1 },
                      },
                      {
                        conversationType: "DATA_SUBMISSION",
                        conversationID: "sub-1",
                        senderID: { $ne: "user-1" },
                        sequenceNumber: { $gt: 0 },
                      },
                    ],
                  },
                },
                {
                  $group: {
                    _id: {
                      conversationType: "$conversationType",
                      conversationID: "$conversationID",
                    },
                  },
                },
                {
                  $project: {
                    _id: 0,
                    conversationType: "$_id.conversationType",
                    conversationID: "$_id.conversationID",
                  },
                },
              ],
            ],
            result: [
              { conversationType: "SRF", conversationID: "app-1" },
              { conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
            ],
          },
        },
        {
          name: "should return an empty list when no conversation has unread messages",
          input: {
            args: [BASE_CASE.userID, [BASE_CASE.srfConversation]],
            aggregateReturns: [],
          },
          expected: {
            aggregateCalledWith: [
              [
                {
                  $match: {
                    $or: [
                      {
                        conversationType: "SRF",
                        conversationID: "app-1",
                        senderID: { $ne: "user-1" },
                        sequenceNumber: { $gt: 1 },
                      },
                    ],
                  },
                },
                {
                  $group: {
                    _id: {
                      conversationType: "$conversationType",
                      conversationID: "$conversationID",
                    },
                  },
                },
                {
                  $project: {
                    _id: 0,
                    conversationType: "$_id.conversationType",
                    conversationID: "$_id.conversationID",
                  },
                },
              ],
            ],
            result: [],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutQuery = [
        {
          name: "should return an empty list without a query when the conversation list is empty",
          input: { args: [BASE_CASE.userID, []] },
          expected: { result: [] },
        },
        {
          name: "should return an empty list without a query when the conversation list is null",
          input: { args: [BASE_CASE.userID, null] },
          expected: { result: [] },
        },
        {
          name: "should return an empty list without a query when the conversation list is undefined",
          input: { args: [BASE_CASE.userID, undefined] },
          expected: { result: [] },
        },
      ];

      it.each(edgeCasesWithoutQuery)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "aggregate").mockResolvedValue([BASE_CASE.found[0]]);
        // Act
        const result = await messageDAO.listConversationsWithUnread(...input.args);
        // Assert
        expect(messageDAO.aggregate).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const errorCases = [
        {
          name: "should throw when the aggregate fails",
          input: {
            args: [BASE_CASE.userID, [BASE_CASE.srfConversation]],
            aggregateRejects: "Failed to aggregate Message",
          },
          expected: { error: "Failed to aggregate Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(messageDAO, "aggregate").mockRejectedValue(new Error(input.aggregateRejects));
        // Act + Assert
        await expect(messageDAO.listConversationsWithUnread(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the conversation list",
          input: {
            conversations: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
            ],
            aggregateReturns: [],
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
        jest.spyOn(messageDAO, "aggregate").mockResolvedValue(input.aggregateReturns);
        // Act
        await messageDAO.listConversationsWithUnread(BASE_CASE.userID, input.conversations);
        // Assert
        expect(input.conversations).toEqual(expected.conversationsAfter);
      });
    });
  });
});

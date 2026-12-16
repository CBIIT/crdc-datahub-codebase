const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let messageDAO;

  beforeAll(() => {
    // Database read; the DAO has its own tests
    messageDAO = { countUnreadForUser: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, messageDAO, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_loadUnreadCount", () => {
    const BASE_CASE = {
      conversationType: "SRF",
      conversationID: "app-1",
      userID: "user-1",
      readStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 3,
        lastReadSequenceNumber: 1,
        viewed: false,
      },
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      messageDAO.countUnreadForUser.mockResolvedValue(input.countUnreadForUserReturns);
      // Act
      const result = await service._loadUnreadCount(...input.args);
      // Assert
      expect(messageDAO.countUnreadForUser).toHaveBeenCalledWith(
        ...expected.countUnreadForUserCalledWith
      );
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the number of other users' messages after the last read one",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              BASE_CASE.readStatus,
            ],
            countUnreadForUserReturns: 2,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 1], result: 2 },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should count a newer message when the read-status row is stale",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              {
                userID: BASE_CASE.readStatus.userID,
                conversationType: BASE_CASE.readStatus.conversationType,
                conversationID: BASE_CASE.readStatus.conversationID,
                latestSequenceNumber: 1,
                lastReadSequenceNumber: 1,
                viewed: true,
              },
            ],
            countUnreadForUserReturns: 1,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 1], result: 1 },
        },
        {
          name: "should return 0 when no message from another user is after the last read one",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              BASE_CASE.readStatus,
            ],
            countUnreadForUserReturns: 0,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 1], result: 0 },
        },
        {
          name: "should count from the start when the last read sequence number is null",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              {
                userID: BASE_CASE.readStatus.userID,
                conversationType: BASE_CASE.readStatus.conversationType,
                conversationID: BASE_CASE.readStatus.conversationID,
                latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
                lastReadSequenceNumber: null,
                viewed: BASE_CASE.readStatus.viewed,
              },
            ],
            countUnreadForUserReturns: 3,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 0], result: 3 },
        },
        {
          name: "should pass the Data Submission conversation through",
          input: {
            args: [
              "DATA_SUBMISSION",
              "sub-1",
              BASE_CASE.userID,
              {
                userID: BASE_CASE.readStatus.userID,
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
                lastReadSequenceNumber: BASE_CASE.readStatus.lastReadSequenceNumber,
                viewed: BASE_CASE.readStatus.viewed,
              },
            ],
            countUnreadForUserReturns: 2,
          },
          expected: {
            countUnreadForUserCalledWith: ["DATA_SUBMISSION", "sub-1", "user-1", 1],
            result: 2,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutQuery = [
        {
          name: "should return 0 without a query when the user has no read-status row",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, null],
          },
          expected: { countUnreadForUserCalled: false, result: 0 },
        },
        {
          name: "should return 0 without a query when the read status is undefined",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              undefined,
            ],
          },
          expected: { countUnreadForUserCalled: false, result: 0 },
        },
      ];

      it.each(edgeCasesWithoutQuery)("$name", async ({ input, expected }) => {
        // Act
        const result = await service._loadUnreadCount(...input.args);
        // Assert
        expect(messageDAO.countUnreadForUser).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const edgeCases = [
        {
          name: "should count from the start when the last read sequence number is missing",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              {
                userID: BASE_CASE.readStatus.userID,
                conversationType: BASE_CASE.readStatus.conversationType,
                conversationID: BASE_CASE.readStatus.conversationID,
                latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
                viewed: BASE_CASE.readStatus.viewed,
              },
            ],
            countUnreadForUserReturns: 3,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 0], result: 3 },
        },
        {
          name: "should count from the start when the last read sequence number is NaN",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              {
                userID: BASE_CASE.readStatus.userID,
                conversationType: BASE_CASE.readStatus.conversationType,
                conversationID: BASE_CASE.readStatus.conversationID,
                latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
                lastReadSequenceNumber: NaN,
                viewed: BASE_CASE.readStatus.viewed,
              },
            ],
            countUnreadForUserReturns: 3,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 0], result: 3 },
        },
        {
          name: "should count from the start when the read status is an empty object",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.userID, {}],
            countUnreadForUserReturns: 3,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 0], result: 3 },
        },
        {
          name: "should ignore the row's latest sequence number",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              {
                userID: BASE_CASE.readStatus.userID,
                conversationType: BASE_CASE.readStatus.conversationType,
                conversationID: BASE_CASE.readStatus.conversationID,
                latestSequenceNumber: 99,
                lastReadSequenceNumber: 1,
                viewed: BASE_CASE.readStatus.viewed,
              },
            ],
            countUnreadForUserReturns: 2,
          },
          expected: { countUnreadForUserCalledWith: ["SRF", "app-1", "user-1", 1], result: 2 },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the count cannot be read",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              BASE_CASE.readStatus,
            ],
            countUnreadForUserRejects: "Failed to count Message",
          },
          expected: { error: "Failed to count Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        messageDAO.countUnreadForUser.mockRejectedValue(new Error(input.countUnreadForUserRejects));
        // Act + Assert
        await expect(service._loadUnreadCount(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the read status",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.userID,
              BASE_CASE.readStatus,
            ],
            countUnreadForUserReturns: 2,
          },
          expected: { readStatusAfter: structuredClone(BASE_CASE.readStatus) },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        messageDAO.countUnreadForUser.mockResolvedValue(input.countUnreadForUserReturns);
        // Act
        await service._loadUnreadCount(...input.args);
        // Assert
        expect(input.args[3]).toEqual(expected.readStatusAfter);
      });
    });
  });
});

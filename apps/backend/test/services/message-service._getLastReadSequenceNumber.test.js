const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_getLastReadSequenceNumber", () => {
    const BASE_CASE = {
      readStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 3,
        lastReadSequenceNumber: 2,
        viewed: false,
      },
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._getLastReadSequenceNumber(input.readStatus);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the last read sequence number",
          input: { readStatus: BASE_CASE.readStatus },
          expected: { result: 2 },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return 0 when the user has no read-status row",
          input: { readStatus: null },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the last read sequence number is null",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              lastReadSequenceNumber: null,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return the number when it is 0",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              lastReadSequenceNumber: 0,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return 0 when the read status is undefined",
          input: { readStatus: undefined },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the read status is an empty object",
          input: { readStatus: {} },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the last read sequence number is NaN",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              lastReadSequenceNumber: NaN,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the last read sequence number is a string",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              lastReadSequenceNumber: "2",
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should ignore the latest sequence number",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: 99,
              lastReadSequenceNumber: 1,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 1 },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the read status",
          input: {
            readStatus: {
              userID: "user-1",
              conversationType: "SRF",
              conversationID: "app-1",
              latestSequenceNumber: 3,
              lastReadSequenceNumber: 2,
              viewed: false,
            },
          },
          expected: {
            readStatusAfter: {
              userID: "user-1",
              conversationType: "SRF",
              conversationID: "app-1",
              latestSequenceNumber: 3,
              lastReadSequenceNumber: 2,
              viewed: false,
            },
          },
        },
      ];

      it.each(comprehensiveCases)("$name", ({ input, expected }) => {
        // Act
        service._getLastReadSequenceNumber(input.readStatus);
        // Assert
        expect(input.readStatus).toEqual(expected.readStatusAfter);
      });
    });
  });
});

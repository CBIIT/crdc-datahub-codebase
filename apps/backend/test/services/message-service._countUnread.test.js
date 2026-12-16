const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_countUnread", () => {
    const BASE_CASE = {
      readStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 5,
        lastReadSequenceNumber: 2,
        viewed: false,
      },
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._countUnread(input.readStatus);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the number of messages after the last read one",
          input: { readStatus: BASE_CASE.readStatus },
          expected: { result: 3 },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return 0 when the user has read the latest message",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: 5,
              lastReadSequenceNumber: 5,
              viewed: true,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the user has no read-status row",
          input: { readStatus: null },
          expected: { result: 0 },
        },
        {
          name: "should count every message when the last read sequence number is null",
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
          expected: { result: 5 },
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
          name: "should count every message when the last read sequence number is missing",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 5 },
        },
        {
          name: "should return 0 when the last read sequence number is above the latest",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: 5,
              lastReadSequenceNumber: 7,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the latest sequence number is null",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: null,
              lastReadSequenceNumber: 2,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the latest sequence number is a numeric string",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: "5",
              lastReadSequenceNumber: 2,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the latest sequence number is NaN",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: NaN,
              lastReadSequenceNumber: 2,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 0 },
        },
        {
          name: "should return 1 when only the first message exists and is unread",
          input: {
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: 1,
              lastReadSequenceNumber: 0,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: 1 },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

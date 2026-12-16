const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_isViewed", () => {
    const BASE_CASE = {
      userID: "user-1",
      message: { _id: "msg-2", senderID: "user-2", sequenceNumber: 2 },
      readStatus: {
        userID: "user-1",
        latestSequenceNumber: 3,
        lastReadSequenceNumber: 2,
        viewed: false,
      },
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._isViewed(input.message, input.userID, input.readStatus);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the message is at or before the last read one",
          input: {
            message: BASE_CASE.message,
            userID: BASE_CASE.userID,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: true },
        },
        {
          name: "should return false when another user's message is after the last read one",
          input: {
            message: { _id: "msg-3", senderID: "user-2", sequenceNumber: 3 },
            userID: BASE_CASE.userID,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: false },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return true when the user sent the message, even after the last read one",
          input: {
            message: { _id: "msg-3", senderID: "user-1", sequenceNumber: 3 },
            userID: BASE_CASE.userID,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: true },
        },
        {
          name: "should return true when the user has no read-status row",
          input: { message: BASE_CASE.message, userID: BASE_CASE.userID, readStatus: null },
          expected: { result: true },
        },
        {
          name: "should return true when the message is before the last read one",
          input: {
            message: { _id: "msg-1", senderID: "user-2", sequenceNumber: 1 },
            userID: BASE_CASE.userID,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: true },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return true when the read status is undefined",
          input: { message: BASE_CASE.message, userID: BASE_CASE.userID, readStatus: undefined },
          expected: { result: true },
        },
        {
          name: "should return false when the last read sequence number is null",
          input: {
            message: { _id: "msg-1", senderID: "user-2", sequenceNumber: 1 },
            userID: BASE_CASE.userID,
            readStatus: {
              userID: BASE_CASE.readStatus.userID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              lastReadSequenceNumber: null,
              viewed: BASE_CASE.readStatus.viewed,
            },
          },
          expected: { result: false },
        },
        {
          name: "should return false when the message has no sequence number",
          input: {
            message: { _id: "msg-x", senderID: "user-2" },
            userID: BASE_CASE.userID,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the user ID is undefined and the message is at or before the last read one",
          input: {
            message: BASE_CASE.message,
            userID: undefined,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user ID is undefined and the message is after the last read one",
          input: {
            message: { _id: "msg-3", senderID: "user-2", sequenceNumber: 3 },
            userID: undefined,
            readStatus: BASE_CASE.readStatus,
          },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the message or the read status",
          input: {
            message: BASE_CASE.message,
            userID: BASE_CASE.userID,
            readStatus: BASE_CASE.readStatus,
          },
          expected: {
            messageAfter: structuredClone(BASE_CASE.message),
            readStatusAfter: structuredClone(BASE_CASE.readStatus),
          },
        },
      ];

      it.each(comprehensiveCases)("$name", ({ input, expected }) => {
        // Act
        service._isViewed(input.message, input.userID, input.readStatus);
        // Assert
        expect(input.message).toEqual(expected.messageAfter);
        expect(input.readStatus).toEqual(expected.readStatusAfter);
      });
    });
  });
});

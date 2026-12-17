const ERROR = require("../../constants/error-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let messageDAO;

  beforeAll(() => {
    // Database read; the DAO has its own tests
    messageDAO = { findById: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, messageDAO, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("getMessage", () => {
    const BASE_CASE = {
      messageID: "msg-1",
      message: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-1",
        sequenceNumber: 1,
        messageContent: "Hello",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
    };

    const runFoundCase = async ({ input, expected }) => {
      // Arrange
      messageDAO.findById.mockResolvedValue(input.findByIdReturns);
      // Act
      const result = await service.getMessage(input.messageID);
      // Assert
      expect(messageDAO.findById).toHaveBeenCalledWith(...expected.findByIdCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the stored message when the ID is a non-empty string",
          input: { messageID: BASE_CASE.messageID, findByIdReturns: BASE_CASE.message },
          expected: { findByIdCalledWith: [BASE_CASE.messageID], result: BASE_CASE.message },
        },
      ];

      it.each(goldenPathCases)("$name", runFoundCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return null when no message has the ID",
          input: { messageID: "missing", findByIdReturns: null },
          expected: { findByIdCalledWith: ["missing"], result: null },
        },
      ];

      it.each(coreCases)("$name", runFoundCase);
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when the ID is null",
          input: { messageID: null },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_ID, findByIdCalled: false },
        },
        {
          name: "should throw when the ID is undefined",
          input: { messageID: undefined },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_ID, findByIdCalled: false },
        },
        {
          name: "should throw when the ID is an empty string",
          input: { messageID: "" },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_ID, findByIdCalled: false },
        },
        {
          name: "should throw when the ID is not a string",
          input: { messageID: 123 },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_ID, findByIdCalled: false },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Act + Assert
        await expect(service.getMessage(input.messageID)).rejects.toThrow(expected.error);
        expect(messageDAO.findById).not.toHaveBeenCalled();
      });
    });
  });
});

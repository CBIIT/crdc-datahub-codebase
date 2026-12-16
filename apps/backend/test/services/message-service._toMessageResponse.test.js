const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_toMessageResponse", () => {
    const BASE_CASE = {
      message: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-2",
        sequenceNumber: 1,
        messageContent: "Hello, **world**!",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
      attachment: {
        _id: "att-1",
        fileName: "notes.pdf",
        fileSizeBytes: 2048,
        s3Key: "messages/app-1/att-1",
      },
      senderName: "Jane Roe",
    };
    // The response for BASE_CASE.message from Jane Roe, viewed, written out once
    const EXPECTED = {
      response: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-2",
        senderName: "Jane Roe",
        sequenceNumber: 1,
        messageContent: "Hello, **world**!",
        sentAt: BASE_CASE.message.sentAt,
        viewed: true,
        attachments: [],
      },
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._toMessageResponse(...input.args);
      // Assert
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the message with the sender name, view status and an empty attachment list",
          input: { args: [BASE_CASE.message, BASE_CASE.senderName, true] },
          expected: { result: EXPECTED.response },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return attachments without their storage key",
          input: {
            args: [
              {
                _id: BASE_CASE.message._id,
                conversationType: BASE_CASE.message.conversationType,
                conversationID: BASE_CASE.message.conversationID,
                senderID: BASE_CASE.message.senderID,
                sequenceNumber: BASE_CASE.message.sequenceNumber,
                messageContent: BASE_CASE.message.messageContent,
                sentAt: BASE_CASE.message.sentAt,
                attachments: [BASE_CASE.attachment],
              },
              BASE_CASE.senderName,
              true,
            ],
          },
          expected: {
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-2",
              senderName: "Jane Roe",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.message.sentAt,
              viewed: true,
              attachments: [{ _id: "att-1", fileName: "notes.pdf", fileSizeBytes: 2048 }],
            },
          },
        },
        {
          name: "should return a null sender name when none is given",
          input: { args: [BASE_CASE.message, null, true] },
          expected: {
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-2",
              senderName: null,
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.message.sentAt,
              viewed: true,
              attachments: [],
            },
          },
        },
        {
          name: "should return viewed false when the message is unread",
          input: { args: [BASE_CASE.message, BASE_CASE.senderName, false] },
          expected: {
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-2",
              senderName: "Jane Roe",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.message.sentAt,
              viewed: false,
              attachments: [],
            },
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty attachment list when attachments is null",
          input: {
            args: [
              {
                _id: BASE_CASE.message._id,
                conversationType: BASE_CASE.message.conversationType,
                conversationID: BASE_CASE.message.conversationID,
                senderID: BASE_CASE.message.senderID,
                sequenceNumber: BASE_CASE.message.sequenceNumber,
                messageContent: BASE_CASE.message.messageContent,
                sentAt: BASE_CASE.message.sentAt,
                attachments: null,
              },
              BASE_CASE.senderName,
              true,
            ],
          },
          expected: { result: EXPECTED.response },
        },
        {
          name: "should return an empty attachment list when attachments is empty",
          input: {
            args: [
              {
                _id: BASE_CASE.message._id,
                conversationType: BASE_CASE.message.conversationType,
                conversationID: BASE_CASE.message.conversationID,
                senderID: BASE_CASE.message.senderID,
                sequenceNumber: BASE_CASE.message.sequenceNumber,
                messageContent: BASE_CASE.message.messageContent,
                sentAt: BASE_CASE.message.sentAt,
                attachments: [],
              },
              BASE_CASE.senderName,
              true,
            ],
          },
          expected: { result: EXPECTED.response },
        },
        {
          name: "should keep the attachment order when there are several",
          input: {
            args: [
              {
                _id: BASE_CASE.message._id,
                conversationType: BASE_CASE.message.conversationType,
                conversationID: BASE_CASE.message.conversationID,
                senderID: BASE_CASE.message.senderID,
                sequenceNumber: BASE_CASE.message.sequenceNumber,
                messageContent: BASE_CASE.message.messageContent,
                sentAt: BASE_CASE.message.sentAt,
                attachments: [
                  BASE_CASE.attachment,
                  {
                    _id: "att-2",
                    fileName: "figure.png",
                    fileSizeBytes: 4096,
                    s3Key: "messages/app-1/att-2",
                  },
                ],
              },
              BASE_CASE.senderName,
              true,
            ],
          },
          expected: {
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-2",
              senderName: "Jane Roe",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.message.sentAt,
              viewed: true,
              attachments: [
                { _id: "att-1", fileName: "notes.pdf", fileSizeBytes: 2048 },
                { _id: "att-2", fileName: "figure.png", fileSizeBytes: 4096 },
              ],
            },
          },
        },
        {
          name: "should drop fields that are not part of the message type",
          input: {
            args: [
              {
                _id: BASE_CASE.message._id,
                conversationType: BASE_CASE.message.conversationType,
                conversationID: BASE_CASE.message.conversationID,
                senderID: BASE_CASE.message.senderID,
                sequenceNumber: BASE_CASE.message.sequenceNumber,
                messageContent: BASE_CASE.message.messageContent,
                sentAt: BASE_CASE.message.sentAt,
                __v: 0,
                internalNote: "x",
              },
              BASE_CASE.senderName,
              true,
            ],
          },
          expected: { result: EXPECTED.response },
        },
        {
          name: "should drop attachment fields that are not part of the attachment type",
          input: {
            args: [
              {
                _id: BASE_CASE.message._id,
                conversationType: BASE_CASE.message.conversationType,
                conversationID: BASE_CASE.message.conversationID,
                senderID: BASE_CASE.message.senderID,
                sequenceNumber: BASE_CASE.message.sequenceNumber,
                messageContent: BASE_CASE.message.messageContent,
                sentAt: BASE_CASE.message.sentAt,
                attachments: [
                  {
                    _id: BASE_CASE.attachment._id,
                    fileName: BASE_CASE.attachment.fileName,
                    fileSizeBytes: BASE_CASE.attachment.fileSizeBytes,
                    s3Key: BASE_CASE.attachment.s3Key,
                    contentType: "application/pdf",
                  },
                ],
              },
              BASE_CASE.senderName,
              true,
            ],
          },
          expected: {
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-2",
              senderName: "Jane Roe",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.message.sentAt,
              viewed: true,
              attachments: [{ _id: "att-1", fileName: "notes.pdf", fileSizeBytes: 2048 }],
            },
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const messageWithAttachment = {
        _id: BASE_CASE.message._id,
        conversationType: BASE_CASE.message.conversationType,
        conversationID: BASE_CASE.message.conversationID,
        senderID: BASE_CASE.message.senderID,
        sequenceNumber: BASE_CASE.message.sequenceNumber,
        messageContent: BASE_CASE.message.messageContent,
        sentAt: BASE_CASE.message.sentAt,
        attachments: [BASE_CASE.attachment],
      };

      const comprehensiveCasesNotMutated = [
        {
          name: "should not modify the message or its attachments",
          input: { args: [messageWithAttachment, BASE_CASE.senderName, true] },
          expected: { messageAfter: structuredClone(messageWithAttachment) },
        },
      ];

      it.each(comprehensiveCasesNotMutated)("$name", ({ input, expected }) => {
        // Act
        service._toMessageResponse(...input.args);
        // Assert
        expect(input.args[0]).toEqual(expected.messageAfter);
      });

      const comprehensiveCasesSameDate = [
        {
          name: "should return the same sentAt Date instance",
          input: { args: [BASE_CASE.message, BASE_CASE.senderName, true] },
          expected: { sentAt: BASE_CASE.message.sentAt },
        },
      ];

      it.each(comprehensiveCasesSameDate)("$name", ({ input, expected }) => {
        // Act
        const result = service._toMessageResponse(...input.args);
        // Assert
        expect(result.sentAt).toBe(expected.sentAt);
      });
    });
  });
});

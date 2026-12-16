const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageReadStatusDAO = require("../../dao/messageReadStatus");

describe("MessageReadStatusDAO", () => {
  let dao;

  beforeAll(() => {
    dao = new MessageReadStatusDAO();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("recordNewMessage", () => {
    const BASE_CASE = {
      conversationType: CONVERSATION_TYPE.SRF,
      conversationID: "app-1",
      senderID: "sender-1",
      viewerIDs: ["viewer-1"],
      sequenceNumber: 3,
      sentAt: new Date("2026-12-11T12:00:00.000Z"),
      bulkWriteResult: { modifiedCount: 3, upsertedCount: 2 },
    };
    // Each user's two operations, written out so every shape can be read directly.
    // _id values come from uuidv4, so only their type is checked.
    const EXPECTED_OPS = {
      viewer1: [
        {
          updateOne: {
            filter: { userID: "viewer-1", conversationType: "SRF", conversationID: "app-1" },
            update: {
              $max: { latestSequenceNumber: 3, latestMessageAt: BASE_CASE.sentAt },
              $setOnInsert: {
                _id: expect.any(String),
                lastReadSequenceNumber: 2,
                lastReadAt: null,
                viewed: false,
              },
            },
            upsert: true,
          },
        },
        {
          updateOne: {
            filter: {
              userID: "viewer-1",
              conversationType: "SRF",
              conversationID: "app-1",
              viewed: true,
              $or: [{ lastReadSequenceNumber: { $lt: 3 } }, { lastReadSequenceNumber: null }],
            },
            update: { $set: { viewed: false } },
          },
        },
      ],
      viewer2: [
        {
          updateOne: {
            filter: { userID: "viewer-2", conversationType: "SRF", conversationID: "app-1" },
            update: {
              $max: { latestSequenceNumber: 3, latestMessageAt: BASE_CASE.sentAt },
              $setOnInsert: {
                _id: expect.any(String),
                lastReadSequenceNumber: 2,
                lastReadAt: null,
                viewed: false,
              },
            },
            upsert: true,
          },
        },
        {
          updateOne: {
            filter: {
              userID: "viewer-2",
              conversationType: "SRF",
              conversationID: "app-1",
              viewed: true,
              $or: [{ lastReadSequenceNumber: { $lt: 3 } }, { lastReadSequenceNumber: null }],
            },
            update: { $set: { viewed: false } },
          },
        },
      ],
      sender: [
        {
          updateOne: {
            filter: { userID: "sender-1", conversationType: "SRF", conversationID: "app-1" },
            update: {
              $max: {
                latestSequenceNumber: 3,
                latestMessageAt: BASE_CASE.sentAt,
                lastReadSequenceNumber: 3,
                lastReadAt: BASE_CASE.sentAt,
              },
              $setOnInsert: { _id: expect.any(String), viewed: true },
            },
            upsert: true,
          },
        },
        {
          updateOne: {
            filter: {
              userID: "sender-1",
              conversationType: "SRF",
              conversationID: "app-1",
              viewed: false,
              latestSequenceNumber: { $lte: 3 },
            },
            update: { $set: { viewed: true } },
          },
        },
      ],
    };

    const runSuccessCase = async ({ input, expected }) => {
      // Arrange
      // The batch write has its own unit tests; only the operations it receives are checked here
      jest.spyOn(dao, "_bulkWriteWithRetry").mockResolvedValue(input._bulkWriteWithRetryReturns);
      // Act
      const result = await dao.recordNewMessage(...input.args);
      // Assert
      expect(dao._bulkWriteWithRetry).toHaveBeenCalledWith(expected.operations);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should write the viewer's two operations then the sender's two operations and return the counts when there is one viewer",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              BASE_CASE.viewerIDs,
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
      ];

      it.each(goldenPathCases)("$name", runSuccessCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should write only the sender's operations when there are no viewers",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              [],
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
        {
          name: "should write each viewer in order before the sender when there are several viewers",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              ["viewer-1", "viewer-2"],
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.viewer2, ...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
        {
          name: "should write the sender only as the sender when the sender is also in the viewer list",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              ["viewer-1", "sender-1"],
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
        {
          name: "should write a viewer once when the viewer list has duplicates",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              ["viewer-1", "viewer-1"],
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
      ];

      it.each(coreCases)("$name", runSuccessCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should write only the sender's operations when the viewer list is null",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              null,
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
        {
          name: "should write only the sender's operations when the viewer list is undefined",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              undefined,
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
        {
          name: "should skip empty and null viewer IDs when the list contains them",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              ["", null, "viewer-1"],
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.sender],
            result: { modified: 3, upserted: 2 },
          },
        },
        {
          name: "should return zero counts when the write result has no counts",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              BASE_CASE.viewerIDs,
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: {},
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.sender],
            result: { modified: 0, upserted: 0 },
          },
        },
        {
          name: "should return zero counts when the write result is undefined",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              BASE_CASE.viewerIDs,
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: undefined,
          },
          expected: {
            operations: [...EXPECTED_OPS.viewer1, ...EXPECTED_OPS.sender],
            result: { modified: 0, upserted: 0 },
          },
        },
      ];

      it.each(edgeCases)("$name", runSuccessCase);

      const edgeCasesFirstMessage = [
        {
          name: "should start a new viewer row at last read 0 when the message is the first in the conversation",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              BASE_CASE.viewerIDs,
              1,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: {
            operations: [
              {
                updateOne: {
                  filter: { userID: "viewer-1", conversationType: "SRF", conversationID: "app-1" },
                  update: {
                    $max: { latestSequenceNumber: 1, latestMessageAt: BASE_CASE.sentAt },
                    $setOnInsert: {
                      _id: expect.any(String),
                      lastReadSequenceNumber: 0,
                      lastReadAt: null,
                      viewed: false,
                    },
                  },
                  upsert: true,
                },
              },
              {
                updateOne: {
                  filter: {
                    userID: "viewer-1",
                    conversationType: "SRF",
                    conversationID: "app-1",
                    viewed: true,
                    $or: [{ lastReadSequenceNumber: { $lt: 1 } }, { lastReadSequenceNumber: null }],
                  },
                  update: { $set: { viewed: false } },
                },
              },
              {
                updateOne: {
                  filter: { userID: "sender-1", conversationType: "SRF", conversationID: "app-1" },
                  update: {
                    $max: {
                      latestSequenceNumber: 1,
                      latestMessageAt: BASE_CASE.sentAt,
                      lastReadSequenceNumber: 1,
                      lastReadAt: BASE_CASE.sentAt,
                    },
                    $setOnInsert: { _id: expect.any(String), viewed: true },
                  },
                  upsert: true,
                },
              },
              {
                updateOne: {
                  filter: {
                    userID: "sender-1",
                    conversationType: "SRF",
                    conversationID: "app-1",
                    viewed: false,
                    latestSequenceNumber: { $lte: 1 },
                  },
                  update: { $set: { viewed: true } },
                },
              },
            ],
            result: { modified: 3, upserted: 2 },
          },
        },
      ];

      it.each(edgeCasesFirstMessage)("$name", runSuccessCase);

      const errorCases = [
        {
          name: "should throw a generic update error when the batch write fails",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              BASE_CASE.viewerIDs,
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryRejects: "boom",
          },
          expected: { error: "Failed to update many MessageReadStatus" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // The batch write has its own unit tests; here it only fails
        jest
          .spyOn(dao, "_bulkWriteWithRetry")
          .mockRejectedValue(new Error(input._bulkWriteWithRetryRejects));
        // Silences the failure log, which is not part of this assertion
        jest.spyOn(console, "error").mockImplementation(() => {});
        // Act + Assert
        await expect(dao.recordNewMessage(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCasesNotMutated = [
        {
          name: "should not change the viewer list it is given",
          input: {
            args: [
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.senderID,
              ["viewer-1", "sender-1", "viewer-1"],
              BASE_CASE.sequenceNumber,
              BASE_CASE.sentAt,
            ],
            _bulkWriteWithRetryReturns: BASE_CASE.bulkWriteResult,
          },
          expected: { viewerIDs: ["viewer-1", "sender-1", "viewer-1"] },
        },
      ];

      it.each(comprehensiveCasesNotMutated)("$name", async ({ input, expected }) => {
        // Arrange
        // The batch write has its own unit tests; only the input is checked here
        jest.spyOn(dao, "_bulkWriteWithRetry").mockResolvedValue(input._bulkWriteWithRetryReturns);
        // Act
        await dao.recordNewMessage(...input.args);
        // Assert
        expect(input.args[3]).toEqual(expected.viewerIDs);
      });
    });
  });
});

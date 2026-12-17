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

  describe("markRead", () => {
    const BASE_CASE = {
      userID: "user-1",
      conversationType: "SRF",
      conversationID: "app-1",
      sequenceNumber: 5,
      readAt: new Date("2026-12-16T15:00:00.000Z"),
      rowBefore: { _id: "rs-1", lastReadSequenceNumber: 2 },
    };

    // The raise of the last read mark, written out so the shape can be read directly
    const expectedRaise = (conversationType, conversationID, sequenceNumber) => [
      { userID: "user-1", conversationType, conversationID },
      { $max: { lastReadSequenceNumber: sequenceNumber, lastReadAt: BASE_CASE.readAt } },
      { new: false, lean: true, projection: { lastReadSequenceNumber: 1 } },
    ];

    // The conditional viewed flip (set only when no newer message has reached the row)
    const expectedViewed = (conversationType, conversationID, sequenceNumber) => [
      {
        userID: "user-1",
        conversationType,
        conversationID,
        viewed: false,
        latestSequenceNumber: { $lte: sequenceNumber },
      },
      { $set: { viewed: true } },
    ];

    // Database writes; the generic DAO has its own tests
    const arrangeCollaborators = (input) => {
      if (input.findOneAndUpdateRejects) {
        jest
          .spyOn(dao.model, "findOneAndUpdate")
          .mockRejectedValue(new Error(input.findOneAndUpdateRejects));
      } else {
        jest.spyOn(dao.model, "findOneAndUpdate").mockResolvedValue(input.findOneAndUpdateReturns);
      }
      if (input.updateOneRejects) {
        jest.spyOn(dao.model, "updateOne").mockRejectedValue(new Error(input.updateOneRejects));
      } else {
        jest.spyOn(dao.model, "updateOne").mockResolvedValue({ modifiedCount: 1 });
      }
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await dao.markRead(...input.args);
      // Assert
      expect(dao.model.findOneAndUpdate).toHaveBeenCalledWith(
        ...expected.findOneAndUpdateCalledWith
      );
      if (expected.updateOneCalledWith) {
        expect(dao.model.updateOne).toHaveBeenCalledWith(...expected.updateOneCalledWith);
      } else {
        expect(dao.model.updateOne).not.toHaveBeenCalled();
      }
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should raise the last read, set viewed only when nothing newer has arrived, and return the previous last read",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: BASE_CASE.rowBefore,
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("SRF", "app-1", 5),
            updateOneCalledWith: expectedViewed("SRF", "app-1", 5),
            result: { found: true, previousLastReadSequenceNumber: 2 },
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should use the sequence number in both writes when it is lower",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              2,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: BASE_CASE.rowBefore,
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("SRF", "app-1", 2),
            updateOneCalledWith: expectedViewed("SRF", "app-1", 2),
            result: { found: true, previousLastReadSequenceNumber: 2 },
          },
        },
        {
          name: "should address the Data Submission row when the type is DATA_SUBMISSION",
          input: {
            args: [BASE_CASE.userID, "DATA_SUBMISSION", "sub-1", 5, BASE_CASE.readAt],
            findOneAndUpdateReturns: BASE_CASE.rowBefore,
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("DATA_SUBMISSION", "sub-1", 5),
            updateOneCalledWith: expectedViewed("DATA_SUBMISSION", "sub-1", 5),
            result: { found: true, previousLastReadSequenceNumber: 2 },
          },
        },
        {
          name: "should report the row as not found and skip the viewed write when there is no row",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: null,
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("SRF", "app-1", 5),
            result: { found: false, previousLastReadSequenceNumber: 0 },
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return 0 as the previous last read when the row was never read",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: { _id: "rs-1", lastReadSequenceNumber: null },
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("SRF", "app-1", 5),
            updateOneCalledWith: expectedViewed("SRF", "app-1", 5),
            result: { found: true, previousLastReadSequenceNumber: 0 },
          },
        },
        {
          name: "should return 0 as the previous last read when the row has no last read field",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: { _id: "rs-1" },
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("SRF", "app-1", 5),
            updateOneCalledWith: expectedViewed("SRF", "app-1", 5),
            result: { found: true, previousLastReadSequenceNumber: 0 },
          },
        },
        {
          name: "should accept sequence number 0",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              0,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: { _id: "rs-1", lastReadSequenceNumber: 0 },
          },
          expected: {
            findOneAndUpdateCalledWith: expectedRaise("SRF", "app-1", 0),
            updateOneCalledWith: expectedViewed("SRF", "app-1", 0),
            result: { found: true, previousLastReadSequenceNumber: 0 },
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when raising the last read fails",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateRejects: "write failed",
          },
          expected: { error: "Failed to update MessageReadStatus" },
        },
        {
          name: "should throw when setting viewed fails",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: BASE_CASE.rowBefore,
            updateOneRejects: "write failed",
          },
          expected: { error: "Failed to update MessageReadStatus" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // The failure is logged by the DAO; keep the test output clean
        jest.spyOn(console, "error").mockImplementation(() => {});
        // Act + Assert
        await expect(dao.markRead(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should raise the last read before setting viewed",
          input: {
            args: [
              BASE_CASE.userID,
              BASE_CASE.conversationType,
              BASE_CASE.conversationID,
              BASE_CASE.sequenceNumber,
              BASE_CASE.readAt,
            ],
            findOneAndUpdateReturns: BASE_CASE.rowBefore,
          },
          expected: { order: ["findOneAndUpdate", "updateOne"] },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        const order = [];
        jest.spyOn(dao.model, "findOneAndUpdate").mockImplementation(async () => {
          order.push("findOneAndUpdate");
          return input.findOneAndUpdateReturns;
        });
        jest.spyOn(dao.model, "updateOne").mockImplementation(async () => {
          order.push("updateOne");
          return { modifiedCount: 1 };
        });
        // Act
        await dao.markRead(...input.args);
        // Assert
        expect(order).toEqual(expected.order);
      });
    });
  });
});

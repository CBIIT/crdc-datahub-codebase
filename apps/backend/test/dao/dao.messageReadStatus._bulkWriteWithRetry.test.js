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

  describe("_bulkWriteWithRetry", () => {
    const BASE_CASE = {
      operations: [
        { updateOne: { filter: { userID: "user-1" }, update: { $set: { viewed: true } } } },
      ],
      result: { modifiedCount: 1, upsertedCount: 0 },
      duplicateKeyError: {
        message: "E11000 duplicate key",
        code: 11000,
        writeErrors: [{ code: 11000 }],
      },
    };

    // bulkWrite is the database write; results are queued in the order the case lists them
    const queueBulkWriteResults = (bulkWriteResults) => {
      const bulkWrite = jest.spyOn(dao.model, "bulkWrite");
      bulkWriteResults.forEach((item) => {
        if (item.rejects) {
          bulkWrite.mockRejectedValueOnce(
            Object.assign(new Error(item.rejects.message), item.rejects)
          );
        } else {
          bulkWrite.mockResolvedValueOnce(item.resolves);
        }
      });
      return bulkWrite;
    };

    const runSuccessCase = async ({ input, expected }) => {
      // Arrange
      const bulkWrite = queueBulkWriteResults(input.bulkWriteResults);
      // Act
      const result = await dao._bulkWriteWithRetry(input.operations);
      // Assert
      expect(result).toEqual(expected.result);
      expect(bulkWrite.mock.calls).toEqual(expected.bulkWriteCalls);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should run the operations in order once and return the result when the write succeeds",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [{ resolves: BASE_CASE.result }],
          },
          expected: {
            result: BASE_CASE.result,
            bulkWriteCalls: [[BASE_CASE.operations, { ordered: true }]],
          },
        },
      ];

      it.each(goldenPathCases)("$name", runSuccessCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should retry the whole batch once when the first write fails only on duplicate keys",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [
              { rejects: BASE_CASE.duplicateKeyError },
              { resolves: BASE_CASE.result },
            ],
          },
          expected: {
            result: BASE_CASE.result,
            bulkWriteCalls: [
              [BASE_CASE.operations, { ordered: true }],
              [BASE_CASE.operations, { ordered: true }],
            ],
          },
        },
        {
          name: "should retry when the error has a duplicate-key code and no write errors",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [
              { rejects: { message: "E11000 duplicate key", code: 11000 } },
              { resolves: BASE_CASE.result },
            ],
          },
          expected: {
            result: BASE_CASE.result,
            bulkWriteCalls: [
              [BASE_CASE.operations, { ordered: true }],
              [BASE_CASE.operations, { ordered: true }],
            ],
          },
        },
        {
          name: "should retry when the write errors list is empty and the error code is a duplicate key",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [
              { rejects: { message: "E11000 duplicate key", code: 11000, writeErrors: [] } },
              { resolves: BASE_CASE.result },
            ],
          },
          expected: {
            result: BASE_CASE.result,
            bulkWriteCalls: [
              [BASE_CASE.operations, { ordered: true }],
              [BASE_CASE.operations, { ordered: true }],
            ],
          },
        },
      ];

      it.each(coreCases)("$name", runSuccessCase);
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw without retrying when the error is not a duplicate key",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [{ rejects: { message: "boom", code: 2 } }],
          },
          expected: { error: "boom", bulkWriteCallCount: 1 },
        },
        {
          name: "should throw without retrying when only some write errors are duplicate keys",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [
              {
                rejects: {
                  message: "mixed",
                  code: 11000,
                  writeErrors: [{ code: 11000 }, { code: 2 }],
                },
              },
            ],
          },
          expected: { error: "mixed", bulkWriteCallCount: 1 },
        },
        {
          name: "should throw the retry's error when the retry also fails",
          input: {
            operations: BASE_CASE.operations,
            bulkWriteResults: [
              { rejects: BASE_CASE.duplicateKeyError },
              { rejects: { message: "second failure", code: 11000 } },
            ],
          },
          expected: { error: "second failure", bulkWriteCallCount: 2 },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        const bulkWrite = queueBulkWriteResults(input.bulkWriteResults);
        // Act + Assert
        await expect(dao._bulkWriteWithRetry(input.operations)).rejects.toThrow(expected.error);
        expect(bulkWrite.mock.calls.length).toBe(expected.bulkWriteCallCount);
      });
    });
  });
});

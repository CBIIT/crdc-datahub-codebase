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

  describe("listUnviewedByUser", () => {
    const BASE_CASE = {
      userID: "user-1",
      rows: [
        { _id: "row-2", viewed: false },
        { _id: "row-1", viewed: false },
      ],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(dao, "findMany").mockResolvedValue(input.findManyReturns);
      // Act
      const result = await dao.listUnviewedByUser(...input.args);
      // Assert
      if (expected.findManyCalledWith) {
        expect(dao.findMany).toHaveBeenCalledWith(...expected.findManyCalledWith);
      }
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the user's unviewed rows, newest message first",
          input: { args: [BASE_CASE.userID], findManyReturns: BASE_CASE.rows },
          expected: {
            findManyCalledWith: [
              { userID: "user-1", viewed: false },
              { sort: { latestMessageAt: -1 } },
            ],
            result: BASE_CASE.rows,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty list when the user has no unviewed rows",
          input: { args: [BASE_CASE.userID], findManyReturns: [] },
          expected: { result: [] },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the query fails",
          input: {
            args: [BASE_CASE.userID],
            findManyRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Database read; the generic DAO has its own tests
        jest.spyOn(dao, "findMany").mockRejectedValue(new Error(input.findManyRejects));
        // Act + Assert
        await expect(dao.listUnviewedByUser(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should return the rows in the order the database gave them",
          input: {
            args: [BASE_CASE.userID],
            findManyReturns: [
              { _id: "row-9", viewed: false },
              { _id: "row-3", viewed: false },
            ],
          },
          expected: {
            result: [
              { _id: "row-9", viewed: false },
              { _id: "row-3", viewed: false },
            ],
          },
        },
      ];

      it.each(comprehensiveCases)("$name", runCase);
    });
  });
});

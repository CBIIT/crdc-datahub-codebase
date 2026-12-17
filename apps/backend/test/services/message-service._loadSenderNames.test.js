const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let userDAO;

  beforeAll(() => {
    // Database read; the DAO has its own tests
    userDAO = { findManyByIds: jest.fn() };
    service = new MessageService({}, {}, {}, {}, userDAO, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_loadSenderNames", () => {
    const BASE_CASE = {
      jane: { _id: "user-2", fullName: "Jane Roe", firstName: "Jane", lastName: "Roe" },
      john: { _id: "user-1", fullName: "John Doe", firstName: "John", lastName: "Doe" },
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      userDAO.findManyByIds.mockResolvedValue(input.findManyByIdsReturns);
      // Act
      const result = await service._loadSenderNames(input.senderIDs);
      // Assert
      expect(userDAO.findManyByIds).toHaveBeenCalledWith(...expected.findManyByIdsCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should map each sender ID to the user's full name",
          input: {
            senderIDs: ["user-2", "user-1"],
            findManyByIdsReturns: [BASE_CASE.jane, BASE_CASE.john],
          },
          expected: {
            findManyByIdsCalledWith: [["user-2", "user-1"]],
            result: new Map([
              ["user-2", "Jane Roe"],
              ["user-1", "John Doe"],
            ]),
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should read each sender once when an ID repeats",
          input: {
            senderIDs: ["user-2", "user-1", "user-2"],
            findManyByIdsReturns: [BASE_CASE.jane, BASE_CASE.john],
          },
          expected: {
            findManyByIdsCalledWith: [["user-2", "user-1"]],
            result: new Map([
              ["user-2", "Jane Roe"],
              ["user-1", "John Doe"],
            ]),
          },
        },
        {
          name: "should leave out a sender who no longer exists",
          input: { senderIDs: ["user-2", "user-3"], findManyByIdsReturns: [BASE_CASE.jane] },
          expected: {
            findManyByIdsCalledWith: [["user-2", "user-3"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
        {
          name: "should build the name from first and last name when the full name is missing",
          input: {
            senderIDs: ["user-2"],
            findManyByIdsReturns: [
              {
                _id: BASE_CASE.jane._id,
                firstName: BASE_CASE.jane.firstName,
                lastName: BASE_CASE.jane.lastName,
              },
            ],
          },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
        {
          name: "should build the name from first and last name when the full name is only whitespace",
          input: {
            senderIDs: ["user-2"],
            findManyByIdsReturns: [
              {
                _id: BASE_CASE.jane._id,
                fullName: "   ",
                firstName: BASE_CASE.jane.firstName,
                lastName: BASE_CASE.jane.lastName,
              },
            ],
          },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
        {
          name: "should trim the full name",
          input: {
            senderIDs: ["user-2"],
            findManyByIdsReturns: [
              {
                _id: BASE_CASE.jane._id,
                fullName: "  Jane Roe  ",
                firstName: BASE_CASE.jane.firstName,
                lastName: BASE_CASE.jane.lastName,
              },
            ],
          },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
        {
          name: "should map the sender to null when the user has no name at all",
          input: { senderIDs: ["user-2"], findManyByIdsReturns: [{ _id: "user-2" }] },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", null]]),
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutRead = [
        {
          name: "should return an empty Map without a read when there are no sender IDs",
          input: { senderIDs: [] },
          expected: { findManyByIdsCalled: false, result: new Map() },
        },
        {
          name: "should return an empty Map without a read when every sender ID is empty",
          input: { senderIDs: [null, undefined, ""] },
          expected: { findManyByIdsCalled: false, result: new Map() },
        },
      ];

      it.each(edgeCasesWithoutRead)("$name", async ({ input, expected }) => {
        // Act
        const result = await service._loadSenderNames(input.senderIDs);
        // Assert
        expect(userDAO.findManyByIds).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should skip empty sender IDs",
          input: { senderIDs: [null, "user-2", ""], findManyByIdsReturns: [BASE_CASE.jane] },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
        {
          name: "should ignore users that were not asked for",
          input: { senderIDs: ["user-2"], findManyByIdsReturns: [BASE_CASE.jane, BASE_CASE.john] },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
        {
          name: "should skip a null entry in the users returned",
          input: { senderIDs: ["user-2"], findManyByIdsReturns: [null, BASE_CASE.jane] },
          expected: {
            findManyByIdsCalledWith: [["user-2"]],
            result: new Map([["user-2", "Jane Roe"]]),
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const senderIDs = ["user-2", "user-1", "user-2"];

      const comprehensiveCases = [
        {
          name: "should not modify the sender ID list",
          input: { senderIDs, findManyByIdsReturns: [BASE_CASE.jane, BASE_CASE.john] },
          expected: { senderIDsAfter: structuredClone(senderIDs) },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        userDAO.findManyByIds.mockResolvedValue(input.findManyByIdsReturns);
        // Act
        await service._loadSenderNames(input.senderIDs);
        // Assert
        expect(input.senderIDs).toEqual(expected.senderIDsAfter);
      });
    });
  });
});

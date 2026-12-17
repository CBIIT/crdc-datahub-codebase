const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_parsePagination", () => {
    const BASE_CASE = {
      first: 100,
      offset: 0,
      paginationError:
        "Invalid pagination: first must be between 0 and 100, and offset must be 0 or more.",
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._parsePagination(input.first, input.offset);
      // Assert
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return skip 0 and limit 100 when given the default values",
          input: { first: BASE_CASE.first, offset: BASE_CASE.offset },
          expected: { result: { skip: 0, limit: 100 } },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should map offset to skip and first to limit",
          input: { first: 20, offset: 40 },
          expected: { result: { skip: 40, limit: 20 } },
        },
        {
          name: "should use the defaults when first and offset are undefined",
          input: { first: undefined, offset: undefined },
          expected: { result: { skip: 0, limit: 100 } },
        },
        {
          name: "should use the defaults when first and offset are null",
          input: { first: null, offset: null },
          expected: { result: { skip: 0, limit: 100 } },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should accept a first of 0",
          input: { first: 0, offset: BASE_CASE.offset },
          expected: { result: { skip: 0, limit: 0 } },
        },
        {
          name: "should accept a first of 1",
          input: { first: 1, offset: BASE_CASE.offset },
          expected: { result: { skip: 0, limit: 1 } },
        },
        {
          name: "should accept a first of 100, the maximum",
          input: { first: 100, offset: 5 },
          expected: { result: { skip: 5, limit: 100 } },
        },
        {
          name: "should accept an offset beyond the end of the conversation",
          input: { first: BASE_CASE.first, offset: 1000000 },
          expected: { result: { skip: 1000000, limit: 100 } },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when first is 101, above the maximum",
          input: { first: 101, offset: BASE_CASE.offset },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when first is -1",
          input: { first: -1, offset: BASE_CASE.offset },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when first is not an integer",
          input: { first: 1.5, offset: BASE_CASE.offset },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when first is NaN",
          input: { first: NaN, offset: BASE_CASE.offset },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when first is a numeric string",
          input: { first: "10", offset: BASE_CASE.offset },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when offset is -1",
          input: { first: BASE_CASE.first, offset: -1 },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when offset is not an integer",
          input: { first: BASE_CASE.first, offset: 2.5 },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when offset is a numeric string",
          input: { first: BASE_CASE.first, offset: "0" },
          expected: { error: BASE_CASE.paginationError },
        },
        {
          name: "should throw when offset is Infinity",
          input: { first: BASE_CASE.first, offset: Infinity },
          expected: { error: BASE_CASE.paginationError },
        },
      ];

      it.each(errorCases)("$name", ({ input, expected }) => {
        // Act + Assert
        expect(() => service._parsePagination(input.first, input.offset)).toThrow(expected.error);
      });
    });
  });
});

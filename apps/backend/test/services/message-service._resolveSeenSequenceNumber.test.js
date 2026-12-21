const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_resolveSeenSequenceNumber", () => {
    const BASE_CASE = {
      latestSequenceNumber: 5,
    };
    const INVALID_MESSAGE =
      "Invalid latestSeenSequenceNumber: it must be a whole number, 0 or more.";

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the requested number when it is not above the latest",
          input: { args: [3, BASE_CASE.latestSequenceNumber] },
          expected: { result: 3 },
        },
      ];

      it.each(goldenPathCases)("$name", ({ input, expected }) => {
        // Act
        const result = service._resolveSeenSequenceNumber(...input.args);
        // Assert
        expect(result).toBe(expected.result);
      });
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return the latest when the request is null",
          input: { args: [null, BASE_CASE.latestSequenceNumber] },
          expected: { result: 5 },
        },
        {
          name: "should return the latest when the request is undefined",
          input: { args: [undefined, BASE_CASE.latestSequenceNumber] },
          expected: { result: 5 },
        },
        {
          name: "should return the latest when the request is above it",
          input: { args: [9, BASE_CASE.latestSequenceNumber] },
          expected: { result: 5 },
        },
        {
          name: "should return the number when it equals the latest",
          input: { args: [5, BASE_CASE.latestSequenceNumber] },
          expected: { result: 5 },
        },
        {
          name: "should return 0 when the request is 0",
          input: { args: [0, BASE_CASE.latestSequenceNumber] },
          expected: { result: 0 },
        },
      ];

      it.each(coreCases)("$name", ({ input, expected }) => {
        // Act
        const result = service._resolveSeenSequenceNumber(...input.args);
        // Assert
        expect(result).toBe(expected.result);
      });
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return 0 when the conversation has no messages and the request is null",
          input: { args: [null, 0] },
          expected: { result: 0 },
        },
        {
          name: "should return 0 when the conversation has no messages and the request is above it",
          input: { args: [3, 0] },
          expected: { result: 0 },
        },
      ];

      it.each(edgeCases)("$name", ({ input, expected }) => {
        // Act
        const result = service._resolveSeenSequenceNumber(...input.args);
        // Assert
        expect(result).toBe(expected.result);
      });

      const errorCases = [
        {
          name: "should throw when the request is negative",
          input: { args: [-1, BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
        {
          name: "should throw when the request is not a whole number",
          input: { args: [1.5, BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
        {
          name: "should throw when the request is NaN",
          input: { args: [NaN, BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
        {
          name: "should throw when the request is Infinity",
          input: { args: [Infinity, BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
        {
          name: "should throw when the request is a numeric string",
          input: { args: ["3", BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
        {
          name: "should throw when the request is a boolean",
          input: { args: [true, BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
        {
          name: "should throw when the request is an object",
          input: { args: [{}, BASE_CASE.latestSequenceNumber] },
          expected: { error: INVALID_MESSAGE },
        },
      ];

      it.each(errorCases)("$name", ({ input, expected }) => {
        // Act + Assert
        expect(() => service._resolveSeenSequenceNumber(...input.args)).toThrow(expected.error);
      });
    });
  });
});

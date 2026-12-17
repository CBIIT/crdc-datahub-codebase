const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Every collaborator is a same-class method replaced per case
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_hasUnreadConversation", () => {
    // n conversations app-1 .. app-n, so a case can use a list of any size
    const makeConversations = (count) =>
      Array.from({ length: count }, (_, index) => ({
        conversationType: "SRF",
        conversationID: `app-${index + 1}`,
        afterSequenceNumber: 0,
      }));
    // One access result per conversation: all false, except the given index when there is one
    const makeFlags = (count, trueIndex) =>
      Array.from({ length: count }, (_, index) => index === trueIndex);

    const BASE_CASE = {
      user: { _id: "user-1" },
      found2: makeConversations(2),
      found20: makeConversations(20),
      found21: makeConversations(21),
      found45: makeConversations(45),
    };

    // Collaborators have their own unit tests; only the wiring is tested here.
    // The access filter returns the listed values one call at a time.
    const arrangeCollaborators = (input) => {
      if (input._findUnreadConversationsRejects) {
        jest
          .spyOn(service, "_findUnreadConversations")
          .mockRejectedValue(new Error(input._findUnreadConversationsRejects));
      } else {
        jest
          .spyOn(service, "_findUnreadConversations")
          .mockResolvedValue(input._findUnreadConversationsReturns);
      }
      jest.spyOn(service, "_filterReadableConversations").mockResolvedValue(undefined);
      (input._filterReadableConversationsReturns || []).forEach((value) => {
        service._filterReadableConversations.mockResolvedValueOnce(value);
      });
      if (input._filterReadableConversationsRejects) {
        service._filterReadableConversations.mockReset();
        service._filterReadableConversations.mockRejectedValue(
          new Error(input._filterReadableConversationsRejects)
        );
      }
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._hasUnreadConversation(...input.args);
      // Assert
      expect(service._findUnreadConversations).toHaveBeenCalledTimes(1);
      expect(service._findUnreadConversations).toHaveBeenCalledWith(
        ...expected._findUnreadConversationsCalledWith
      );
      expect(service._filterReadableConversations).toHaveBeenCalledTimes(
        expected._filterReadableConversationsCalledWith.length
      );
      expected._filterReadableConversationsCalledWith.forEach((args, index) => {
        expect(service._filterReadableConversations).toHaveBeenNthCalledWith(index + 1, ...args);
      });
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when a found conversation is readable",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found2,
            _filterReadableConversationsReturns: [[true, false]],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, BASE_CASE.found2]],
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return false when no found conversation is readable",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found2,
            _filterReadableConversationsReturns: [[false, false]],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, BASE_CASE.found2]],
            result: false,
          },
        },
        {
          name: "should return false without an access check when nothing is unread",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: [],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [],
            result: false,
          },
        },
        {
          name: "should check a full slice of 20 in one call",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found20,
            _filterReadableConversationsReturns: [makeFlags(20)],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, BASE_CASE.found20]],
            result: false,
          },
        },
        {
          name: "should check the next slice when the first one has no readable conversation",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found21,
            _filterReadableConversationsReturns: [makeFlags(20), [true]],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, BASE_CASE.found21.slice(0, 20)],
              [BASE_CASE.user, BASE_CASE.found21.slice(20)],
            ],
            result: true,
          },
        },
        {
          name: "should stop at the first slice that has a readable conversation",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found45,
            _filterReadableConversationsReturns: [makeFlags(20, 3)],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, BASE_CASE.found45.slice(0, 20)],
            ],
            result: true,
          },
        },
        {
          name: "should check every slice and return false when none has a readable conversation",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found45,
            _filterReadableConversationsReturns: [makeFlags(20), makeFlags(20), makeFlags(5)],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, BASE_CASE.found45.slice(0, 20)],
              [BASE_CASE.user, BASE_CASE.found45.slice(20, 40)],
              [BASE_CASE.user, BASE_CASE.found45.slice(40)],
            ],
            result: false,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should treat a slice whose filter result is empty as unreadable",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found2,
            _filterReadableConversationsReturns: [[]],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, BASE_CASE.found2]],
            result: false,
          },
        },
        {
          name: "should count only an exact true as readable",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found2,
            _filterReadableConversationsReturns: [[undefined, "yes"]],
          },
          expected: {
            _findUnreadConversationsCalledWith: [BASE_CASE.user],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, BASE_CASE.found2]],
            result: false,
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the unread conversations cannot be found",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
        {
          name: "should throw when the access filter fails",
          input: {
            args: [BASE_CASE.user],
            _findUnreadConversationsReturns: BASE_CASE.found2,
            _filterReadableConversationsRejects: "access check failed",
          },
          expected: { error: "access check failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._hasUnreadConversation(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the found conversations",
          input: {
            args: [BASE_CASE.user],
            found: makeConversations(21),
            _filterReadableConversationsReturns: [makeFlags(20), [false]],
          },
          expected: { foundAfter: makeConversations(21) },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          _findUnreadConversationsReturns: input.found,
          _filterReadableConversationsReturns: input._filterReadableConversationsReturns,
        });
        // Act
        await service._hasUnreadConversation(...input.args);
        // Assert
        expect(input.found).toEqual(expected.foundAfter);
      });
    });
  });
});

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

  describe("_filterReadableConversations", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      srfRow: { userID: "user-1", conversationType: "SRF", conversationID: "app-1" },
      srfRow2: { userID: "user-1", conversationType: "SRF", conversationID: "app-2" },
      dsRow: { userID: "user-1", conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
      dsRow2: { userID: "user-1", conversationType: "DATA_SUBMISSION", conversationID: "sub-2" },
    };

    // Collaborators have their own unit tests; only the wiring is tested here.
    // Per-row values are listed in row order and consumed one call at a time.
    const arrangeCollaborators = (input) => {
      if (input._readableSrfConversationsRejects) {
        jest
          .spyOn(service, "_readableSrfConversations")
          .mockRejectedValue(new Error(input._readableSrfConversationsRejects));
      } else {
        jest
          .spyOn(service, "_readableSrfConversations")
          .mockResolvedValue(input._readableSrfConversationsReturns);
      }
      jest.spyOn(service, "_canReadConversation").mockResolvedValue(undefined);
      (input._canReadConversationReturns || []).forEach((value) => {
        if (value && value.rejects) {
          service._canReadConversation.mockRejectedValueOnce(new Error(value.rejects));
        } else {
          service._canReadConversation.mockResolvedValueOnce(value);
        }
      });
      // A failed check is logged by the service; keep the output clean and check the log
      jest.spyOn(console, "error").mockImplementation(() => {});
    };

    const assertCalls = (spy, calledWith) => {
      expect(spy).toHaveBeenCalledTimes(calledWith.length);
      calledWith.forEach((args, index) => {
        expect(spy).toHaveBeenNthCalledWith(index + 1, ...args);
      });
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._filterReadableConversations(input.user, input.rows);
      // Assert
      assertCalls(service._readableSrfConversations, expected._readableSrfConversationsCalledWith);
      assertCalls(service._canReadConversation, expected._canReadConversationCalledWith);
      expect(console.error).toHaveBeenCalledTimes(expected.consoleErrorCallCount);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should check all SRF rows in one batch and Data Submission rows one at a time, keeping row order",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.srfRow, BASE_CASE.dsRow, BASE_CASE.srfRow2],
            _readableSrfConversationsReturns: new Set(["app-1", "app-2"]),
            _canReadConversationReturns: [true],
          },
          expected: {
            _readableSrfConversationsCalledWith: [[BASE_CASE.user, ["app-1", "app-2"]]],
            _canReadConversationCalledWith: [[BASE_CASE.user, "DATA_SUBMISSION", "sub-1"]],
            consoleErrorCallCount: 0,
            result: [true, true, true],
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should mark an SRF row unreadable when the batch leaves it out",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.srfRow, BASE_CASE.srfRow2],
            _readableSrfConversationsReturns: new Set(["app-2"]),
          },
          expected: {
            _readableSrfConversationsCalledWith: [[BASE_CASE.user, ["app-1", "app-2"]]],
            _canReadConversationCalledWith: [],
            consoleErrorCallCount: 0,
            result: [false, true],
          },
        },
        {
          name: "should mark a Data Submission row unreadable when its check returns false",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.dsRow, BASE_CASE.dsRow2],
            _canReadConversationReturns: [false, true],
          },
          expected: {
            _readableSrfConversationsCalledWith: [],
            _canReadConversationCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", "sub-1"],
              [BASE_CASE.user, "DATA_SUBMISSION", "sub-2"],
            ],
            consoleErrorCallCount: 0,
            result: [false, true],
          },
        },
        {
          name: "should log once and mark only the SRF rows unreadable when the batch check fails",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.srfRow, BASE_CASE.dsRow, BASE_CASE.srfRow2],
            _readableSrfConversationsRejects: "PBAC unavailable",
            _canReadConversationReturns: [true],
          },
          expected: {
            _readableSrfConversationsCalledWith: [[BASE_CASE.user, ["app-1", "app-2"]]],
            _canReadConversationCalledWith: [[BASE_CASE.user, "DATA_SUBMISSION", "sub-1"]],
            consoleErrorCallCount: 1,
            result: [false, true, false],
          },
        },
        {
          name: "should log and mark only that row unreadable when one Data Submission check fails",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.dsRow, BASE_CASE.srfRow, BASE_CASE.dsRow2],
            _readableSrfConversationsReturns: new Set(["app-1"]),
            _canReadConversationReturns: [{ rejects: "scope failed" }, true],
          },
          expected: {
            _readableSrfConversationsCalledWith: [[BASE_CASE.user, ["app-1"]]],
            _canReadConversationCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", "sub-1"],
              [BASE_CASE.user, "DATA_SUBMISSION", "sub-2"],
            ],
            consoleErrorCallCount: 1,
            result: [false, true, true],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty list without checks when there are no rows",
          input: { user: BASE_CASE.user, rows: [] },
          expected: {
            _readableSrfConversationsCalledWith: [],
            _canReadConversationCalledWith: [],
            consoleErrorCallCount: 0,
            result: [],
          },
        },
        {
          name: "should treat a Data Submission check that returns nothing as unreadable",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.dsRow],
            _canReadConversationReturns: [undefined],
          },
          expected: {
            _readableSrfConversationsCalledWith: [],
            _canReadConversationCalledWith: [[BASE_CASE.user, "DATA_SUBMISSION", "sub-1"]],
            consoleErrorCallCount: 0,
            result: [false],
          },
        },
        {
          name: "should log each failure and not throw when every check fails",
          input: {
            user: BASE_CASE.user,
            rows: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _readableSrfConversationsRejects: "PBAC unavailable",
            _canReadConversationReturns: [{ rejects: "scope failed" }],
          },
          expected: {
            _readableSrfConversationsCalledWith: [[BASE_CASE.user, ["app-1"]]],
            _canReadConversationCalledWith: [[BASE_CASE.user, "DATA_SUBMISSION", "sub-1"]],
            consoleErrorCallCount: 2,
            result: [false, false],
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

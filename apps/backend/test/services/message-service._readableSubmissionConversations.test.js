const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let submissionDAO;

  beforeAll(() => {
    // Database read; the DAO has its own tests
    submissionDAO = { findMany: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, submissionDAO, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_readableSubmissionConversations", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      projection: { _id: 1, submitterID: 1, studyID: 1, dataCommons: 1, collaborators: 1 },
      submission1: { _id: "sub-1", submitterID: "user-2", studyID: "study-1" },
      submission2: { _id: "sub-2", submitterID: "user-3", studyID: "study-2" },
      submission3: { _id: "sub-3", submitterID: "user-4", studyID: "study-1" },
    };

    // Collaborators have their own unit tests; only the wiring is tested here.
    // The access check returns the listed values one call at a time.
    const arrangeCollaborators = (input) => {
      if (input.findManyRejects) {
        submissionDAO.findMany.mockRejectedValue(new Error(input.findManyRejects));
      } else {
        submissionDAO.findMany.mockResolvedValue(input.findManyReturns);
      }
      jest.spyOn(service, "_canReadTarget").mockResolvedValue(undefined);
      (input._canReadTargetReturns || []).forEach((value) => {
        if (value && value.rejects) {
          service._canReadTarget.mockRejectedValueOnce(new Error(value.rejects));
        } else {
          service._canReadTarget.mockResolvedValueOnce(value);
        }
      });
      // A failed check is logged by the service; keep the output clean and check the log
      jest.spyOn(console, "error").mockImplementation(() => {});
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._readableSubmissionConversations(...input.args);
      // Assert
      expect(submissionDAO.findMany).toHaveBeenCalledTimes(expected.findManyCalledWith.length);
      expected.findManyCalledWith.forEach((args, index) => {
        expect(submissionDAO.findMany).toHaveBeenNthCalledWith(index + 1, ...args);
      });
      const checkCalls = service._canReadTarget.mock.calls;
      expect(checkCalls).toHaveLength(expected._canReadTargetCalledWith.length);
      expected._canReadTargetCalledWith.forEach((args, index) => {
        expect(checkCalls[index].slice(0, 3)).toEqual(args);
      });
      if (expected.memoShared) {
        const memos = checkCalls.map((call) => call[3]);
        expect(memos[0]).toBeInstanceOf(Map);
        memos.forEach((memo) => expect(memo).toBe(memos[0]));
      }
      expect(console.error).toHaveBeenCalledTimes(expected.consoleErrorCallCount);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should read all submissions once and return the IDs the user can read",
          input: {
            args: [BASE_CASE.user, ["sub-1", "sub-2"]],
            findManyReturns: [BASE_CASE.submission1, BASE_CASE.submission2],
            _canReadTargetReturns: [true, true],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "sub-2"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission2],
            ],
            memoShared: true,
            consoleErrorCallCount: 0,
            result: new Set(["sub-1", "sub-2"]),
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should leave out an ID whose check returns false",
          input: {
            args: [BASE_CASE.user, ["sub-1", "sub-2", "sub-3"]],
            findManyReturns: [BASE_CASE.submission1, BASE_CASE.submission2, BASE_CASE.submission3],
            _canReadTargetReturns: [true, false, true],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "sub-2", "sub-3"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission2],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission3],
            ],
            memoShared: true,
            consoleErrorCallCount: 0,
            result: new Set(["sub-1", "sub-3"]),
          },
        },
        {
          name: "should leave out an ID with no submission and not check it",
          input: {
            args: [BASE_CASE.user, ["sub-1", "missing"]],
            findManyReturns: [BASE_CASE.submission1],
            _canReadTargetReturns: [true],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "missing"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [[BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1]],
            consoleErrorCallCount: 0,
            result: new Set(["sub-1"]),
          },
        },
        {
          name: "should log and leave out only the ID whose check throws",
          input: {
            args: [BASE_CASE.user, ["sub-1", "sub-2"]],
            findManyReturns: [BASE_CASE.submission1, BASE_CASE.submission2],
            _canReadTargetReturns: [{ rejects: "scope failed" }, true],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "sub-2"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission2],
            ],
            consoleErrorCallCount: 1,
            result: new Set(["sub-2"]),
          },
        },
        {
          name: "should read each ID once when the list has duplicates",
          input: {
            args: [BASE_CASE.user, ["sub-1", "sub-1", "sub-2"]],
            findManyReturns: [BASE_CASE.submission1, BASE_CASE.submission2],
            _canReadTargetReturns: [true, true],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "sub-2"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission2],
            ],
            consoleErrorCallCount: 0,
            result: new Set(["sub-1", "sub-2"]),
          },
        },
        {
          name: "should include an ID only when the check returns exactly true",
          input: {
            args: [BASE_CASE.user, ["sub-1", "sub-2"]],
            findManyReturns: [BASE_CASE.submission1, BASE_CASE.submission2],
            _canReadTargetReturns: [undefined, "yes"],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "sub-2"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission2],
            ],
            consoleErrorCallCount: 0,
            result: new Set(),
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutRead = [
        {
          name: "should return an empty set without a read when the list is empty",
          input: { args: [BASE_CASE.user, []] },
          expected: { result: new Set() },
        },
        {
          name: "should return an empty set without a read when the list is null",
          input: { args: [BASE_CASE.user, null] },
          expected: { result: new Set() },
        },
      ];

      it.each(edgeCasesWithoutRead)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({ findManyReturns: [BASE_CASE.submission1] });
        // Act
        const result = await service._readableSubmissionConversations(...input.args);
        // Assert
        expect(submissionDAO.findMany).not.toHaveBeenCalled();
        expect(service._canReadTarget).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should return an empty set without checks when no submission is found",
          input: { args: [BASE_CASE.user, ["sub-1"]], findManyReturns: [] },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [],
            consoleErrorCallCount: 0,
            result: new Set(),
          },
        },
        {
          name: "should return an empty set without checks when the read returns null",
          input: { args: [BASE_CASE.user, ["sub-1"]], findManyReturns: null },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [],
            consoleErrorCallCount: 0,
            result: new Set(),
          },
        },
        {
          name: "should log each failure and return an empty set when every check throws",
          input: {
            args: [BASE_CASE.user, ["sub-1", "sub-2"]],
            findManyReturns: [BASE_CASE.submission1, BASE_CASE.submission2],
            _canReadTargetReturns: [{ rejects: "a" }, { rejects: "b" }],
          },
          expected: {
            findManyCalledWith: [
              [{ _id: { $in: ["sub-1", "sub-2"] } }, { projection: BASE_CASE.projection }],
            ],
            _canReadTargetCalledWith: [
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission1],
              [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission2],
            ],
            consoleErrorCallCount: 2,
            result: new Set(),
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the submissions cannot be read",
          input: {
            args: [BASE_CASE.user, ["sub-1"]],
            findManyRejects: "Failed to find many Submission",
          },
          expected: { error: "Failed to find many Submission" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._readableSubmissionConversations(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const separateMemoCases = [
        {
          name: "should use a separate memo for each call",
          input: {
            args: [BASE_CASE.user, ["sub-1"]],
            findManyReturns: [BASE_CASE.submission1],
            _canReadTargetReturns: [true, true],
          },
          expected: { memosAreSeparate: true },
        },
      ];

      it.each(separateMemoCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._readableSubmissionConversations(...input.args);
        await service._readableSubmissionConversations(...input.args);
        // Assert
        const memos = service._canReadTarget.mock.calls.map((call) => call[3]);
        expect(memos).toHaveLength(2);
        expect(memos[0] !== memos[1]).toBe(expected.memosAreSeparate);
      });

      const notModifiedCases = [
        {
          name: "should not modify the ID list",
          input: {
            ids: ["sub-1", "sub-1"],
            findManyReturns: [BASE_CASE.submission1],
            _canReadTargetReturns: [true],
          },
          expected: { idsAfter: ["sub-1", "sub-1"] },
        },
      ];

      it.each(notModifiedCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._readableSubmissionConversations(BASE_CASE.user, input.ids);
        // Assert
        expect(input.ids).toEqual(expected.idsAfter);
      });
    });
  });
});

const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let messageReadStatusDAO;

  beforeAll(() => {
    // Database read; the DAO has its own tests
    messageReadStatusDAO = { listUnviewedByUser: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, messageReadStatusDAO);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_loadUnreadConversations", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      srfRow: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 3,
        lastReadSequenceNumber: 1,
        latestMessageAt: new Date("2026-12-16T14:00:00.000Z"),
        viewed: false,
      },
      srfRow2: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-2",
        latestSequenceNumber: 4,
        lastReadSequenceNumber: 2,
        latestMessageAt: new Date("2026-12-16T12:00:00.000Z"),
        viewed: false,
      },
      dsRow: {
        userID: "user-1",
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        latestSequenceNumber: 2,
        lastReadSequenceNumber: null,
        latestMessageAt: new Date("2026-12-16T13:00:00.000Z"),
        viewed: false,
      },
      enabled: { SRF: true, DATA_SUBMISSION: true },
    };

    // Collaborators have their own unit tests; only the wiring is tested here.
    // Per-row values are listed in row order and consumed one call at a time; the access check
    // returns one boolean per candidate row.
    const arrangeCollaborators = (input) => {
      if (input.listUnviewedByUserRejects) {
        messageReadStatusDAO.listUnviewedByUser.mockRejectedValue(
          new Error(input.listUnviewedByUserRejects)
        );
      } else {
        messageReadStatusDAO.listUnviewedByUser.mockResolvedValue(input.listUnviewedByUserReturns);
      }
      jest.spyOn(service, "_countUnreadFromRow").mockReturnValue(undefined);
      (input._countUnreadFromRowReturns || []).forEach((value) => {
        service._countUnreadFromRow.mockReturnValueOnce(value);
      });
      if (input._isEnabledRejects) {
        jest.spyOn(service, "_isEnabled").mockRejectedValue(new Error(input._isEnabledRejects));
      } else {
        jest
          .spyOn(service, "_isEnabled")
          .mockImplementation(async (type) => input._isEnabledReturns[type]);
      }
      jest
        .spyOn(service, "_filterReadableConversations")
        .mockResolvedValue(input._filterReadableConversationsReturns);
      jest.spyOn(service, "_getLastReadSequenceNumber").mockReturnValue(undefined);
      (input._getLastReadSequenceNumberReturns || []).forEach((value) => {
        service._getLastReadSequenceNumber.mockReturnValueOnce(value);
      });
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
      const result = await service._loadUnreadConversations(...input.args);
      // Assert
      expect(messageReadStatusDAO.listUnviewedByUser).toHaveBeenCalledWith(
        ...expected.listUnviewedByUserCalledWith
      );
      assertCalls(service._countUnreadFromRow, expected._countUnreadFromRowCalledWith);
      assertCalls(service._isEnabled, expected._isEnabledCalledWith);
      assertCalls(
        service._filterReadableConversations,
        expected._filterReadableConversationsCalledWith
      );
      assertCalls(
        service._getLastReadSequenceNumber,
        expected._getLastReadSequenceNumberCalledWith
      );
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return each enabled, readable conversation with its unread count from the row",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [2, 2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [true, true],
            _getLastReadSequenceNumberReturns: [1, 0],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, [BASE_CASE.srfRow, BASE_CASE.dsRow]],
            ],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            result: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                afterSequenceNumber: 1,
              },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should leave out a row whose unread count is 0 before any lookup",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [0, 2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [true],
            _getLastReadSequenceNumberReturns: [0],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [["DATA_SUBMISSION"]],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, [BASE_CASE.dsRow]]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.dsRow]],
            result: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
        },
        {
          name: "should leave out conversations of a type whose messaging flag is off",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [2, 2],
            _isEnabledReturns: { SRF: false, DATA_SUBMISSION: true },
            _filterReadableConversationsReturns: [true],
            _getLastReadSequenceNumberReturns: [0],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _filterReadableConversationsCalledWith: [[BASE_CASE.user, [BASE_CASE.dsRow]]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.dsRow]],
            result: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
        },
        {
          name: "should leave out a conversation the user can no longer read",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [2, 2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [false, true],
            _getLastReadSequenceNumberReturns: [0],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, [BASE_CASE.srfRow, BASE_CASE.dsRow]],
            ],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.dsRow]],
            result: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
        },
        {
          name: "should look up each type's flag once when several rows share a type",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.srfRow2],
            _countUnreadFromRowReturns: [2, 2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [true, true],
            _getLastReadSequenceNumberReturns: [1, 2],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.srfRow2]],
            _isEnabledCalledWith: [["SRF"]],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, [BASE_CASE.srfRow, BASE_CASE.srfRow2]],
            ],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.srfRow2]],
            result: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                afterSequenceNumber: 1,
              },
              {
                conversationType: "SRF",
                conversationID: "app-2",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 2,
              },
            ],
          },
        },
        {
          name: "should use the row's latest message time as the latest unread time",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [
              {
                userID: BASE_CASE.srfRow.userID,
                conversationType: BASE_CASE.srfRow.conversationType,
                conversationID: BASE_CASE.srfRow.conversationID,
                latestSequenceNumber: BASE_CASE.srfRow.latestSequenceNumber,
                lastReadSequenceNumber: BASE_CASE.srfRow.lastReadSequenceNumber,
                latestMessageAt: new Date("2026-12-16T15:30:00.000Z"),
                viewed: BASE_CASE.srfRow.viewed,
              },
            ],
            _countUnreadFromRowReturns: [2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [true],
            _getLastReadSequenceNumberReturns: [1],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [
              [
                {
                  userID: "user-1",
                  conversationType: "SRF",
                  conversationID: "app-1",
                  latestSequenceNumber: 3,
                  lastReadSequenceNumber: 1,
                  latestMessageAt: new Date("2026-12-16T15:30:00.000Z"),
                  viewed: false,
                },
              ],
            ],
            _isEnabledCalledWith: [["SRF"]],
            _filterReadableConversationsCalledWith: [
              [
                BASE_CASE.user,
                [
                  {
                    userID: "user-1",
                    conversationType: "SRF",
                    conversationID: "app-1",
                    latestSequenceNumber: 3,
                    lastReadSequenceNumber: 1,
                    latestMessageAt: new Date("2026-12-16T15:30:00.000Z"),
                    viewed: false,
                  },
                ],
              ],
            ],
            _getLastReadSequenceNumberCalledWith: [
              [
                {
                  userID: "user-1",
                  conversationType: "SRF",
                  conversationID: "app-1",
                  latestSequenceNumber: 3,
                  lastReadSequenceNumber: 1,
                  latestMessageAt: new Date("2026-12-16T15:30:00.000Z"),
                  viewed: false,
                },
              ],
            ],
            result: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T15:30:00.000Z"),
                afterSequenceNumber: 1,
              },
            ],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutLookups = [
        {
          name: "should return an empty list when the user has no unviewed rows",
          input: { args: [BASE_CASE.user], listUnviewedByUserReturns: [] },
          expected: { result: [] },
        },
        {
          name: "should return an empty list when the row list is null",
          input: { args: [BASE_CASE.user], listUnviewedByUserReturns: null },
          expected: { result: [] },
        },
      ];

      it.each(edgeCasesWithoutLookups)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          listUnviewedByUserReturns: input.listUnviewedByUserReturns,
          _isEnabledReturns: BASE_CASE.enabled,
        });
        // Act
        const result = await service._loadUnreadConversations(...input.args);
        // Assert
        expect(service._countUnreadFromRow).not.toHaveBeenCalled();
        expect(service._isEnabled).not.toHaveBeenCalled();
        expect(service._filterReadableConversations).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should return an empty list without lookups when every row has a count of 0",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [0, 0],
            _isEnabledReturns: BASE_CASE.enabled,
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [],
            _filterReadableConversationsCalledWith: [],
            _getLastReadSequenceNumberCalledWith: [],
            result: [],
          },
        },
        {
          name: "should return an empty list when every type is disabled",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [2, 2],
            _isEnabledReturns: { SRF: false, DATA_SUBMISSION: false },
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _filterReadableConversationsCalledWith: [],
            _getLastReadSequenceNumberCalledWith: [],
            result: [],
          },
        },
        {
          name: "should return an empty list when no conversation can be read",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _countUnreadFromRowReturns: [2, 2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [false, false],
          },
          expected: {
            listUnviewedByUserCalledWith: ["user-1"],
            _countUnreadFromRowCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _filterReadableConversationsCalledWith: [
              [BASE_CASE.user, [BASE_CASE.srfRow, BASE_CASE.dsRow]],
            ],
            _getLastReadSequenceNumberCalledWith: [],
            result: [],
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the unviewed rows cannot be read",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
        {
          name: "should throw when the flag lookup fails",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [BASE_CASE.srfRow],
            _countUnreadFromRowReturns: [2],
            _isEnabledRejects: "config unavailable",
          },
          expected: { error: "config unavailable" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._loadUnreadConversations(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should keep the order of the rows when a middle row is left out",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [
              BASE_CASE.srfRow,
              BASE_CASE.srfRow2,
              {
                userID: "user-1",
                conversationType: "SRF",
                conversationID: "app-3",
                latestSequenceNumber: 9,
                lastReadSequenceNumber: 8,
                latestMessageAt: new Date("2026-12-16T11:00:00.000Z"),
                viewed: false,
              },
            ],
            _countUnreadFromRowReturns: [2, 2, 1],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [true, false, true],
            _getLastReadSequenceNumberReturns: [1, 8],
          },
          expected: { conversationIDs: ["app-1", "app-3"] },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._loadUnreadConversations(...input.args);
        // Assert
        expect(result.map((entry) => entry.conversationID)).toEqual(expected.conversationIDs);
      });

      const notModifiedCases = [
        {
          name: "should not modify the rows",
          input: {
            args: [BASE_CASE.user],
            listUnviewedByUserReturns: [
              {
                userID: "user-1",
                conversationType: "SRF",
                conversationID: "app-1",
                latestSequenceNumber: 3,
                lastReadSequenceNumber: 1,
                latestMessageAt: new Date("2026-12-16T14:00:00.000Z"),
                viewed: false,
              },
            ],
            _countUnreadFromRowReturns: [2],
            _isEnabledReturns: BASE_CASE.enabled,
            _filterReadableConversationsReturns: [true],
            _getLastReadSequenceNumberReturns: [1],
          },
          expected: {
            rowsAfter: [
              {
                userID: "user-1",
                conversationType: "SRF",
                conversationID: "app-1",
                latestSequenceNumber: 3,
                lastReadSequenceNumber: 1,
                latestMessageAt: new Date("2026-12-16T14:00:00.000Z"),
                viewed: false,
              },
            ],
          },
        },
      ];

      it.each(notModifiedCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._loadUnreadConversations(...input.args);
        // Assert
        expect(input.listUnviewedByUserReturns).toEqual(expected.rowsAfter);
      });
    });
  });
});

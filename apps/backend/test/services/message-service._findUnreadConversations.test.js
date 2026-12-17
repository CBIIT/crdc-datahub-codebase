const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let messageDAO;
  let messageReadStatusDAO;

  beforeAll(() => {
    // Database reads; the DAOs have their own tests
    messageDAO = { listConversationsWithUnread: jest.fn() };
    messageReadStatusDAO = { listByUser: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, messageDAO, messageReadStatusDAO);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_findUnreadConversations", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      enabled: { SRF: true, DATA_SUBMISSION: true },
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
      // The row left behind when the write for message 2 failed
      staleSrfRow: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-3",
        latestSequenceNumber: 1,
        lastReadSequenceNumber: 1,
        latestMessageAt: new Date("2026-12-16T10:00:00.000Z"),
        viewed: true,
      },
    };

    // Collaborators have their own unit tests; only the wiring is tested here.
    // Per-row values are listed in row order and consumed one call at a time.
    const arrangeCollaborators = (input) => {
      if (input.listByUserRejects) {
        messageReadStatusDAO.listByUser.mockRejectedValue(new Error(input.listByUserRejects));
      } else {
        messageReadStatusDAO.listByUser.mockResolvedValue(input.listByUserReturns);
      }
      if (input._isEnabledRejects) {
        jest.spyOn(service, "_isEnabled").mockRejectedValue(new Error(input._isEnabledRejects));
      } else {
        jest
          .spyOn(service, "_isEnabled")
          .mockImplementation(async (type) => (input._isEnabledReturns || {})[type]);
      }
      jest.spyOn(service, "_getLastReadSequenceNumber").mockReturnValue(undefined);
      (input._getLastReadSequenceNumberReturns || []).forEach((value) => {
        service._getLastReadSequenceNumber.mockReturnValueOnce(value);
      });
      if (input.listConversationsWithUnreadRejects) {
        messageDAO.listConversationsWithUnread.mockRejectedValue(
          new Error(input.listConversationsWithUnreadRejects)
        );
      } else {
        messageDAO.listConversationsWithUnread.mockResolvedValue(
          input.listConversationsWithUnreadReturns
        );
      }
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
      const result = await service._findUnreadConversations(...input.args);
      // Assert
      expect(messageReadStatusDAO.listByUser).toHaveBeenCalledWith(
        ...expected.listByUserCalledWith
      );
      assertCalls(service._isEnabled, expected._isEnabledCalledWith);
      assertCalls(
        service._getLastReadSequenceNumber,
        expected._getLastReadSequenceNumberCalledWith
      );
      assertCalls(
        messageDAO.listConversationsWithUnread,
        expected.listConversationsWithUnreadCalledWith
      );
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return each enabled conversation with unread messages with the row's last read number",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1, 0],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-1" },
              { conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.dsRow]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [
                  { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
                  {
                    conversationType: "DATA_SUBMISSION",
                    conversationID: "sub-1",
                    afterSequenceNumber: 0,
                  },
                ],
              ],
            ],
            result: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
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
          name: "should include a conversation whose row says viewed when its messages are unread",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.staleSrfRow],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-3" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.staleSrfRow]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [{ conversationType: "SRF", conversationID: "app-3", afterSequenceNumber: 1 }],
              ],
            ],
            result: [{ conversationType: "SRF", conversationID: "app-3", afterSequenceNumber: 1 }],
          },
        },
        {
          name: "should ignore the row's latest sequence number",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [
              {
                userID: BASE_CASE.srfRow.userID,
                conversationType: BASE_CASE.srfRow.conversationType,
                conversationID: BASE_CASE.srfRow.conversationID,
                latestSequenceNumber: 99,
                lastReadSequenceNumber: 1,
                latestMessageAt: BASE_CASE.srfRow.latestMessageAt,
                viewed: BASE_CASE.srfRow.viewed,
              },
            ],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-1" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [
              [
                {
                  userID: "user-1",
                  conversationType: "SRF",
                  conversationID: "app-1",
                  latestSequenceNumber: 99,
                  lastReadSequenceNumber: 1,
                  latestMessageAt: new Date("2026-12-16T14:00:00.000Z"),
                  viewed: false,
                },
              ],
            ],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [{ conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 }],
              ],
            ],
            result: [{ conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 }],
          },
        },
        {
          name: "should leave out conversations of a type whose messaging flag is off before looking at messages",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _isEnabledReturns: { SRF: false, DATA_SUBMISSION: true },
            _getLastReadSequenceNumberReturns: [0],
            listConversationsWithUnreadReturns: [
              { conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.dsRow]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [
                  {
                    conversationType: "DATA_SUBMISSION",
                    conversationID: "sub-1",
                    afterSequenceNumber: 0,
                  },
                ],
              ],
            ],
            result: [
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                afterSequenceNumber: 0,
              },
            ],
          },
        },
        {
          name: "should look up each type's flag once when several rows share a type",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.srfRow2],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1, 2],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-1" },
              { conversationType: "SRF", conversationID: "app-2" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.srfRow2]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [
                  { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
                  { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
                ],
              ],
            ],
            result: [
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
              { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
            ],
          },
        },
        {
          name: "should leave out a conversation the messages query does not return",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.srfRow2],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1, 2],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-2" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.srfRow2]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [
                  { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
                  { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
                ],
              ],
            ],
            result: [{ conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 }],
          },
        },
        {
          name: "should take afterSequenceNumber from the matching row, not from the order the messages query returns",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.srfRow2],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1, 2],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-2" },
              { conversationType: "SRF", conversationID: "app-1" },
            ],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow], [BASE_CASE.srfRow2]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [
                  { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
                  { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
                ],
              ],
            ],
            result: [
              { conversationType: "SRF", conversationID: "app-2", afterSequenceNumber: 2 },
              { conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 },
            ],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutLookups = [
        {
          name: "should return an empty list when the user has no read-status rows",
          input: { args: [BASE_CASE.user], listByUserReturns: [] },
          expected: { result: [] },
        },
        {
          name: "should return an empty list when the row list is null",
          input: { args: [BASE_CASE.user], listByUserReturns: null },
          expected: { result: [] },
        },
      ];

      it.each(edgeCasesWithoutLookups)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          listByUserReturns: input.listByUserReturns,
          _isEnabledReturns: BASE_CASE.enabled,
        });
        // Act
        const result = await service._findUnreadConversations(...input.args);
        // Assert
        expect(service._isEnabled).not.toHaveBeenCalled();
        expect(messageDAO.listConversationsWithUnread).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should return an empty list without looking at messages when every type is disabled",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.dsRow],
            _isEnabledReturns: { SRF: false, DATA_SUBMISSION: false },
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"], ["DATA_SUBMISSION"]],
            _getLastReadSequenceNumberCalledWith: [],
            listConversationsWithUnreadCalledWith: [],
            result: [],
          },
        },
        {
          name: "should return an empty list when no conversation has unread messages",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1],
            listConversationsWithUnreadReturns: [],
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [{ conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 }],
              ],
            ],
            result: [],
          },
        },
        {
          name: "should return an empty list when the messages query returns null",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1],
            listConversationsWithUnreadReturns: null,
          },
          expected: {
            listByUserCalledWith: ["user-1"],
            _isEnabledCalledWith: [["SRF"]],
            _getLastReadSequenceNumberCalledWith: [[BASE_CASE.srfRow]],
            listConversationsWithUnreadCalledWith: [
              [
                "user-1",
                [{ conversationType: "SRF", conversationID: "app-1", afterSequenceNumber: 1 }],
              ],
            ],
            result: [],
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the read-status rows cannot be read",
          input: {
            args: [BASE_CASE.user],
            listByUserRejects: "Failed to find many MessageReadStatus",
          },
          expected: { error: "Failed to find many MessageReadStatus" },
        },
        {
          name: "should throw when the flag lookup fails",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow],
            _isEnabledRejects: "config unavailable",
          },
          expected: { error: "config unavailable" },
        },
        {
          name: "should throw when the unread conversations cannot be found",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1],
            listConversationsWithUnreadRejects: "Failed to aggregate Message",
          },
          expected: { error: "Failed to aggregate Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._findUnreadConversations(...input.args)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should keep the order the messages query returned",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [BASE_CASE.srfRow, BASE_CASE.srfRow2, BASE_CASE.staleSrfRow],
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1, 2, 1],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-3" },
              { conversationType: "SRF", conversationID: "app-1" },
            ],
          },
          expected: { conversationIDs: ["app-3", "app-1"] },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._findUnreadConversations(...input.args);
        // Assert
        expect(result.map((entry) => entry.conversationID)).toEqual(expected.conversationIDs);
      });

      const notModifiedCases = [
        {
          name: "should not modify the rows",
          input: {
            args: [BASE_CASE.user],
            listByUserReturns: [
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
            _isEnabledReturns: BASE_CASE.enabled,
            _getLastReadSequenceNumberReturns: [1],
            listConversationsWithUnreadReturns: [
              { conversationType: "SRF", conversationID: "app-1" },
            ],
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
        await service._findUnreadConversations(...input.args);
        // Assert
        expect(input.listByUserReturns).toEqual(expected.rowsAfter);
      });
    });
  });
});

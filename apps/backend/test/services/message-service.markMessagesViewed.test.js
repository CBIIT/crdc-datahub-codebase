// Session verification has its own tests; each case decides whether it passes
jest.mock("../../verifier/user-info-verifier", () => ({ verifySession: jest.fn() }));
// The clock is non-deterministic
jest.mock("../../crdc-datahub-database-drivers/utility/time-utility", () => ({
  getCurrentTime: jest.fn(),
}));

const { getCurrentTime } = require("../../crdc-datahub-database-drivers/utility/time-utility");
const MessageService = require("../../services/message-service");
const { verifySession } = require("../../verifier/user-info-verifier");

describe("MessageService", () => {
  let service;
  let messageDAO;
  let messageReadStatusDAO;

  beforeAll(() => {
    // Database access; the DAOs have their own tests
    messageDAO = { getLatestSequenceNumber: jest.fn(), countUnreadInRange: jest.fn() };
    messageReadStatusDAO = { findByUserAndConversation: jest.fn(), markRead: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, messageDAO, messageReadStatusDAO);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("markMessagesViewed", () => {
    const BASE_CASE = {
      params: { conversationType: "SRF", conversationID: "app-1", latestSeenSequenceNumber: 4 },
      dsParams: {
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        latestSeenSequenceNumber: 4,
      },
      context: { userInfo: { _id: "user-1", role: "Submitter" } },
      now: new Date("2026-12-16T15:00:00.000Z"),
      readStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 5,
        lastReadSequenceNumber: 1,
        viewed: false,
      },
      dsReadStatus: {
        userID: "user-1",
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        latestSequenceNumber: 5,
        lastReadSequenceNumber: 1,
        viewed: false,
      },
    };

    // Collaborators have their own unit tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      verifySession.mockReturnValue({
        verifyInitialized: jest.fn(() => {
          if (input.verifyInitializedThrows) {
            throw new Error(input.verifyInitializedThrows);
          }
        }),
      });
      if (input._verifyEnabledRejects) {
        jest
          .spyOn(service, "_verifyEnabled")
          .mockRejectedValue(new Error(input._verifyEnabledRejects));
      } else {
        jest.spyOn(service, "_verifyEnabled").mockResolvedValue(undefined);
      }
      if (input._authorizeReadRejects) {
        jest
          .spyOn(service, "_authorizeRead")
          .mockRejectedValue(new Error(input._authorizeReadRejects));
      } else {
        jest.spyOn(service, "_authorizeRead").mockResolvedValue(undefined);
      }
      if (input.findByUserAndConversationRejects) {
        messageReadStatusDAO.findByUserAndConversation.mockRejectedValue(
          new Error(input.findByUserAndConversationRejects)
        );
      } else {
        messageReadStatusDAO.findByUserAndConversation.mockResolvedValue(
          input.findByUserAndConversationReturns
        );
      }
      if (input.getLatestSequenceNumberRejects) {
        messageDAO.getLatestSequenceNumber.mockRejectedValue(
          new Error(input.getLatestSequenceNumberRejects)
        );
      } else {
        messageDAO.getLatestSequenceNumber.mockResolvedValue(input.getLatestSequenceNumberReturns);
      }
      if (input._resolveSeenSequenceNumberThrows) {
        jest.spyOn(service, "_resolveSeenSequenceNumber").mockImplementation(() => {
          throw new Error(input._resolveSeenSequenceNumberThrows);
        });
      } else {
        jest
          .spyOn(service, "_resolveSeenSequenceNumber")
          .mockReturnValue(input._resolveSeenSequenceNumberReturns);
      }
      getCurrentTime.mockReturnValue(input.getCurrentTimeReturns);
      if (input.markReadRejects) {
        messageReadStatusDAO.markRead.mockRejectedValue(new Error(input.markReadRejects));
      } else {
        messageReadStatusDAO.markRead.mockResolvedValue(input.markReadReturns);
      }
      if (input.countUnreadInRangeRejects) {
        messageDAO.countUnreadInRange.mockRejectedValue(new Error(input.countUnreadInRangeRejects));
      } else {
        messageDAO.countUnreadInRange.mockResolvedValue(input.countUnreadInRangeReturns);
      }
    };

    // Asserts each listed call; a collaborator whose key is missing is not checked
    const assertCalls = (expected) => {
      const checks = [
        [verifySession, expected.verifySessionCalledWith],
        [service._verifyEnabled, expected._verifyEnabledCalledWith],
        [service._authorizeRead, expected._authorizeReadCalledWith],
        [
          messageReadStatusDAO.findByUserAndConversation,
          expected.findByUserAndConversationCalledWith,
        ],
        [messageDAO.getLatestSequenceNumber, expected.getLatestSequenceNumberCalledWith],
        [service._resolveSeenSequenceNumber, expected._resolveSeenSequenceNumberCalledWith],
        [messageReadStatusDAO.markRead, expected.markReadCalledWith],
        [messageDAO.countUnreadInRange, expected.countUnreadInRangeCalledWith],
      ];
      checks
        .filter(([, calledWith]) => calledWith !== undefined)
        .forEach(([mock, calledWith]) => {
          expect(mock).toHaveBeenCalledWith(...calledWith);
        });
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.markMessagesViewed(...input.args);
      // Assert
      assertCalls(expected);
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should mark the conversation read up to the requested number and return how many messages were newly viewed",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 3,
          },
          expected: {
            verifySessionCalledWith: [BASE_CASE.context],
            _verifyEnabledCalledWith: ["SRF"],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, "SRF", "app-1"],
            findByUserAndConversationCalledWith: ["user-1", "SRF", "app-1"],
            getLatestSequenceNumberCalledWith: ["SRF", "app-1"],
            _resolveSeenSequenceNumberCalledWith: [4, 5],
            markReadCalledWith: ["user-1", "SRF", "app-1", 4, BASE_CASE.now],
            countUnreadInRangeCalledWith: ["SRF", "app-1", "user-1", 1, 4],
            result: 3,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should pass undefined to the resolver when no sequence number is given",
          input: {
            args: [
              {
                conversationType: BASE_CASE.params.conversationType,
                conversationID: BASE_CASE.params.conversationID,
              },
              BASE_CASE.context,
            ],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 5,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 4,
          },
          expected: {
            _resolveSeenSequenceNumberCalledWith: [undefined, 5],
            markReadCalledWith: ["user-1", "SRF", "app-1", 5, BASE_CASE.now],
            countUnreadInRangeCalledWith: ["SRF", "app-1", "user-1", 1, 5],
            result: 4,
          },
        },
        {
          name: "should mark every message read when the sequence number is null",
          input: {
            args: [
              {
                conversationType: BASE_CASE.params.conversationType,
                conversationID: BASE_CASE.params.conversationID,
                latestSeenSequenceNumber: null,
              },
              BASE_CASE.context,
            ],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 5,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 4,
          },
          expected: {
            _resolveSeenSequenceNumberCalledWith: [null, 5],
            markReadCalledWith: ["user-1", "SRF", "app-1", 5, BASE_CASE.now],
            countUnreadInRangeCalledWith: ["SRF", "app-1", "user-1", 1, 5],
            result: 4,
          },
        },
        {
          name: "should mark the number the resolver returns, not the requested one",
          input: {
            args: [
              {
                conversationType: BASE_CASE.params.conversationType,
                conversationID: BASE_CASE.params.conversationID,
                latestSeenSequenceNumber: 9,
              },
              BASE_CASE.context,
            ],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 5,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 4,
          },
          expected: {
            _resolveSeenSequenceNumberCalledWith: [9, 5],
            markReadCalledWith: ["user-1", "SRF", "app-1", 5, BASE_CASE.now],
            result: 4,
          },
        },
        {
          name: "should pass the Data Submission conversation through",
          input: {
            args: [BASE_CASE.dsParams, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.dsReadStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 3,
          },
          expected: {
            _verifyEnabledCalledWith: ["DATA_SUBMISSION"],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, "DATA_SUBMISSION", "sub-1"],
            findByUserAndConversationCalledWith: ["user-1", "DATA_SUBMISSION", "sub-1"],
            getLatestSequenceNumberCalledWith: ["DATA_SUBMISSION", "sub-1"],
            markReadCalledWith: ["user-1", "DATA_SUBMISSION", "sub-1", 4, BASE_CASE.now],
            countUnreadInRangeCalledWith: ["DATA_SUBMISSION", "sub-1", "user-1", 1, 4],
            result: 3,
          },
        },
        {
          name: "should return 0 when no message from another user is in the range",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 0,
          },
          expected: { result: 0 },
        },
        {
          name: "should count from the last read returned by the write, not from the earlier row read",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 3 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 1,
          },
          expected: {
            countUnreadInRangeCalledWith: ["SRF", "app-1", "user-1", 3, 4],
            result: 1,
          },
        },
        {
          name: "should stamp the read time from the clock",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: new Date("2026-12-17T09:30:00.000Z"),
            countUnreadInRangeReturns: 3,
          },
          expected: {
            markReadCalledWith: ["user-1", "SRF", "app-1", 4, new Date("2026-12-17T09:30:00.000Z")],
            result: 3,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);

      const coreCasesWithoutCount = [
        {
          name: "should still write the read status but not count when the resolved number is not above the last read",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 1,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 9,
          },
          expected: {
            markReadCalledWith: ["user-1", "SRF", "app-1", 1, BASE_CASE.now],
            countUnreadInRangeCalled: false,
            result: 0,
          },
        },
        {
          name: "should not count when the resolved number is below the last read",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 0,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 9,
          },
          expected: { countUnreadInRangeCalled: false, result: 0 },
        },
        {
          name: "should not count when the row disappeared between the read and the write",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: false, previousLastReadSequenceNumber: 0 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeReturns: 9,
          },
          expected: {
            markReadCalledWith: ["user-1", "SRF", "app-1", 4, BASE_CASE.now],
            countUnreadInRangeCalled: false,
            result: 0,
          },
        },
      ];

      it.each(coreCasesWithoutCount)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.markMessagesViewed(...input.args);
        // Assert
        assertCalls(expected);
        expect(messageDAO.countUnreadInRange).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const coreCasesWithoutRow = [
        {
          name: "should return 0 without writing when the user has no read-status row",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: null,
          },
          expected: {
            getLatestSequenceNumberCalled: false,
            markReadCalled: false,
            countUnreadInRangeCalled: false,
            result: 0,
          },
        },
      ];

      it.each(coreCasesWithoutRow)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.markMessagesViewed(...input.args);
        // Assert
        expect(messageDAO.getLatestSequenceNumber).not.toHaveBeenCalled();
        expect(messageReadStatusDAO.markRead).not.toHaveBeenCalled();
        expect(messageDAO.countUnreadInRange).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when the session is not initialized",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            verifyInitializedThrows: "not initialized",
          },
          expected: { error: "not initialized" },
        },
        {
          name: "should throw when messaging is off for the type",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _verifyEnabledRejects: "Messaging is not currently available.",
          },
          expected: { error: "Messaging is not currently available." },
        },
        {
          name: "should throw when the caller cannot read the conversation",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            _authorizeReadRejects: "You do not have permission to perform this action.",
          },
          expected: { error: "You do not have permission to perform this action." },
        },
        {
          name: "should throw when the read status cannot be read",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationRejects: "Failed to find first MessageReadStatus",
          },
          expected: { error: "Failed to find first MessageReadStatus" },
        },
        {
          name: "should throw when the latest sequence number cannot be read",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberRejects: "Failed to find first Message",
          },
          expected: { error: "Failed to find first Message" },
        },
        {
          name: "should throw when the sequence number is invalid",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberThrows: "Invalid latestSeenSequenceNumber",
          },
          expected: { error: "Invalid latestSeenSequenceNumber" },
        },
        {
          name: "should throw when the read status cannot be written",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            markReadRejects: "Failed to update MessageReadStatus",
          },
          expected: { error: "Failed to update MessageReadStatus" },
        },
        {
          name: "should throw when the newly viewed count fails",
          input: {
            args: [BASE_CASE.params, BASE_CASE.context],
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            getLatestSequenceNumberReturns: 5,
            _resolveSeenSequenceNumberReturns: 4,
            markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
            getCurrentTimeReturns: BASE_CASE.now,
            countUnreadInRangeRejects: "Failed to count Message",
          },
          expected: { error: "Failed to count Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service.markMessagesViewed(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the params",
          input: {
            params: {
              conversationType: "SRF",
              conversationID: "app-1",
              latestSeenSequenceNumber: 4,
            },
          },
          expected: {
            paramsAfter: {
              conversationType: "SRF",
              conversationID: "app-1",
              latestSeenSequenceNumber: 4,
            },
          },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({
          findByUserAndConversationReturns: BASE_CASE.readStatus,
          getLatestSequenceNumberReturns: 5,
          _resolveSeenSequenceNumberReturns: 4,
          markReadReturns: { found: true, previousLastReadSequenceNumber: 1 },
          getCurrentTimeReturns: BASE_CASE.now,
          countUnreadInRangeReturns: 3,
        });
        // Act
        await service.markMessagesViewed(input.params, BASE_CASE.context);
        // Assert
        expect(input.params).toEqual(expected.paramsAfter);
      });
    });
  });
});

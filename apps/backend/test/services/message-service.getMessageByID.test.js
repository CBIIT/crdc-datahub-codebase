// Session verification has its own tests; destructured at load, so spyOn can't replace it
jest.mock("../../verifier/user-info-verifier", () => ({ verifySession: jest.fn() }));

const ERROR = require("../../constants/error-constants");
const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageService = require("../../services/message-service");
const { verifySession } = require("../../verifier/user-info-verifier");

describe("MessageService", () => {
  let service;
  let messageReadStatusDAO;

  beforeAll(() => {
    // Database read; the DAO has its own tests
    messageReadStatusDAO = { findByUserAndConversation: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, messageReadStatusDAO);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("getMessageByID", () => {
    const BASE_CASE = {
      params: { _id: "msg-1" },
      context: { userInfo: { _id: "user-1", role: "Submitter", fullName: "John Doe" } },
      message: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-2",
        sequenceNumber: 1,
        messageContent: "Question",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
      dsMessage: {
        _id: "msg-3",
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        senderID: "user-2",
        sequenceNumber: 1,
        messageContent: "Question",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
      srfTarget: {
        _id: "app-1",
        applicantID: "user-1",
        status: "In Progress",
        pendingConditions: [],
      },
      submission: { _id: "sub-1", submitterID: "user-1", status: "In Progress" },
      readStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 1,
        lastReadSequenceNumber: 1,
        viewed: true,
      },
      senderNames: new Map([["user-2", "Jane Roe"]]),
      // Stand-in for the _toMessageResponse output
      response: { _id: "msg-1", response: true },
    };

    // Every collaborator is replaced; only getMessageByID's own logic runs for real
    const arrangeCollaborators = (input) => {
      verifySession.mockReturnValue({
        verifyInitialized: jest.fn(() => {
          if (input.verifyInitializedThrows) {
            throw new Error(input.verifyInitializedThrows);
          }
        }),
      });
      if (input.getMessageRejects) {
        jest.spyOn(service, "getMessage").mockRejectedValue(new Error(input.getMessageRejects));
      } else {
        jest.spyOn(service, "getMessage").mockResolvedValue(input.getMessageReturns);
      }
      if (input._verifyAnyEnabledRejects) {
        jest
          .spyOn(service, "_verifyAnyEnabled")
          .mockRejectedValue(new Error(input._verifyAnyEnabledRejects));
      } else {
        jest.spyOn(service, "_verifyAnyEnabled").mockResolvedValue(undefined);
      }
      jest.spyOn(service, "_isEnabled").mockResolvedValue(input._isEnabledReturns ?? true);
      if (input._authorizeReadRejects) {
        jest
          .spyOn(service, "_authorizeRead")
          .mockRejectedValue(new Error(input._authorizeReadRejects));
      } else {
        jest.spyOn(service, "_authorizeRead").mockResolvedValue(input._authorizeReadReturns);
      }
      messageReadStatusDAO.findByUserAndConversation.mockResolvedValue(
        input.findByUserAndConversationReturns
      );
      jest.spyOn(service, "_loadSenderNames").mockResolvedValue(input._loadSenderNamesReturns);
      jest.spyOn(service, "_isViewed").mockReturnValue(input._isViewedReturns);
      jest.spyOn(service, "_toMessageResponse").mockReturnValue(input._toMessageResponseReturns);
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.getMessageByID(input.params, input.context);
      // Assert
      expect(service.getMessage).toHaveBeenCalledWith(...expected.getMessageCalledWith);
      expect(service._verifyAnyEnabled).toHaveBeenCalledTimes(1);
      expect(service._isEnabled).toHaveBeenCalledWith(...expected._isEnabledCalledWith);
      expect(service._authorizeRead).toHaveBeenCalledWith(...expected._authorizeReadCalledWith);
      expect(messageReadStatusDAO.findByUserAndConversation).toHaveBeenCalledWith(
        ...expected.findByUserAndConversationCalledWith
      );
      expect(service._loadSenderNames).toHaveBeenCalledWith(...expected._loadSenderNamesCalledWith);
      expect(service._isViewed).toHaveBeenCalledWith(...expected._isViewedCalledWith);
      expect(service._toMessageResponse).toHaveBeenCalledWith(
        ...expected._toMessageResponseCalledWith
      );
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the message response when the user may read its conversation",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _isViewedReturns: true,
            _toMessageResponseReturns: BASE_CASE.response,
          },
          expected: {
            getMessageCalledWith: ["msg-1"],
            _isEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2"]],
            _isViewedCalledWith: [BASE_CASE.message, "user-1", BASE_CASE.readStatus],
            _toMessageResponseCalledWith: [BASE_CASE.message, "Jane Roe", true],
            result: BASE_CASE.response,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should use the message's own conversation when it is a Data Submission message",
          input: {
            params: { _id: "msg-3" },
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.dsMessage,
            _authorizeReadReturns: { target: BASE_CASE.submission, hasSendPermission: true },
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _isViewedReturns: true,
            _toMessageResponseReturns: BASE_CASE.response,
          },
          expected: {
            getMessageCalledWith: ["msg-3"],
            _isEnabledCalledWith: [CONVERSATION_TYPE.DATA_SUBMISSION],
            _authorizeReadCalledWith: [
              BASE_CASE.context.userInfo,
              CONVERSATION_TYPE.DATA_SUBMISSION,
              "sub-1",
            ],
            findByUserAndConversationCalledWith: [
              "user-1",
              CONVERSATION_TYPE.DATA_SUBMISSION,
              "sub-1",
            ],
            _loadSenderNamesCalledWith: [["user-2"]],
            _isViewedCalledWith: [BASE_CASE.dsMessage, "user-1", BASE_CASE.readStatus],
            _toMessageResponseCalledWith: [BASE_CASE.dsMessage, "Jane Roe", true],
            result: BASE_CASE.response,
          },
        },
        {
          name: "should pass a null sender name when the sender no longer exists",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: new Map(),
            _isViewedReturns: true,
            _toMessageResponseReturns: BASE_CASE.response,
          },
          expected: {
            getMessageCalledWith: ["msg-1"],
            _isEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2"]],
            _isViewedCalledWith: [BASE_CASE.message, "user-1", BASE_CASE.readStatus],
            _toMessageResponseCalledWith: [BASE_CASE.message, null, true],
            result: BASE_CASE.response,
          },
        },
        {
          name: "should pass a null read status when the user has no read-status row",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            findByUserAndConversationReturns: null,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _isViewedReturns: true,
            _toMessageResponseReturns: BASE_CASE.response,
          },
          expected: {
            getMessageCalledWith: ["msg-1"],
            _isEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2"]],
            _isViewedCalledWith: [BASE_CASE.message, "user-1", null],
            _toMessageResponseCalledWith: [BASE_CASE.message, "Jane Roe", true],
            result: BASE_CASE.response,
          },
        },
        {
          name: "should pass viewed false when the message is unread",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _isViewedReturns: false,
            _toMessageResponseReturns: BASE_CASE.response,
          },
          expected: {
            getMessageCalledWith: ["msg-1"],
            _isEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2"]],
            _isViewedCalledWith: [BASE_CASE.message, "user-1", BASE_CASE.readStatus],
            _toMessageResponseCalledWith: [BASE_CASE.message, "Jane Roe", false],
            result: BASE_CASE.response,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw the permission error when no message has the ID",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: null,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw when the ID is invalid",
          input: {
            params: { _id: "" },
            context: BASE_CASE.context,
            getMessageRejects: ERROR.MESSAGE.INVALID_MESSAGE_ID,
          },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_ID },
        },
        {
          name: "should throw when the session is not initialized",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            verifyInitializedThrows: "Session is not initialized",
          },
          expected: { error: "Session is not initialized" },
        },
        {
          name: "should throw the feature-disabled error when messaging is off for every type",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _verifyAnyEnabledRejects: ERROR.MESSAGE.FEATURE_DISABLED,
          },
          expected: { error: ERROR.MESSAGE.FEATURE_DISABLED },
        },
        {
          name: "should throw the permission error when messaging is off for the message's conversation type",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _isEnabledReturns: false,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw when the user may not read the message's conversation",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _authorizeReadRejects: ERROR.MESSAGE.INVALID_PERMISSION,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service.getMessageByID(input.params, input.context)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const orderCases = [
        {
          name: "should not look up the message when messaging is off for every type",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _verifyAnyEnabledRejects: ERROR.MESSAGE.FEATURE_DISABLED,
          },
          expected: { getMessageCalled: false, _authorizeReadCalled: false },
        },
        {
          name: "should not check access when messaging is off for the message's conversation type",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _isEnabledReturns: false,
          },
          expected: { getMessageCalled: true, _authorizeReadCalled: false },
        },
      ];

      it.each(orderCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service.getMessageByID(input.params, input.context).catch(() => {});
        // Assert
        expect(service.getMessage.mock.calls.length > 0).toBe(expected.getMessageCalled);
        expect(service._authorizeRead.mock.calls.length > 0).toBe(expected._authorizeReadCalled);
      });

      const comprehensiveCases = [
        {
          name: "should not modify the params",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            getMessageReturns: BASE_CASE.message,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _isViewedReturns: true,
            _toMessageResponseReturns: BASE_CASE.response,
          },
          expected: { paramsAfter: structuredClone(BASE_CASE.params) },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service.getMessageByID(input.params, input.context);
        // Assert
        expect(input.params).toEqual(expected.paramsAfter);
      });
    });
  });
});

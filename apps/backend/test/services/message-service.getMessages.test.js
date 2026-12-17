// Session verification has its own tests; destructured at load, so spyOn can't replace it
jest.mock("../../verifier/user-info-verifier", () => ({ verifySession: jest.fn() }));

const ERROR = require("../../constants/error-constants");
const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageService = require("../../services/message-service");
const { verifySession } = require("../../verifier/user-info-verifier");

describe("MessageService", () => {
  let service;
  let messageDAO;
  let messageReadStatusDAO;

  beforeAll(() => {
    // Database reads; the DAOs have their own tests
    messageDAO = { listByConversation: jest.fn(), countByConversation: jest.fn() };
    messageReadStatusDAO = { findByUserAndConversation: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, messageDAO, messageReadStatusDAO);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("getMessages", () => {
    const BASE_CASE = {
      params: { conversationType: "SRF", conversationID: "app-1", first: 100, offset: 0 },
      dsParams: {
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        first: 100,
        offset: 0,
      },
      context: { userInfo: { _id: "user-1", role: "Submitter", fullName: "John Doe" } },
      srfTarget: {
        _id: "app-1",
        applicantID: "user-1",
        status: "In Progress",
        pendingConditions: [],
        sequenceNumber: 3,
      },
      submission: { _id: "sub-1", submitterID: "user-1", status: "In Progress" },
      page: { skip: 0, limit: 100 },
      messages: [
        {
          _id: "msg-1",
          conversationType: "SRF",
          conversationID: "app-1",
          senderID: "user-2",
          sequenceNumber: 1,
          messageContent: "Question",
          sentAt: new Date("2026-12-14T12:00:00.000Z"),
        },
        {
          _id: "msg-2",
          conversationType: "SRF",
          conversationID: "app-1",
          senderID: "user-1",
          sequenceNumber: 2,
          messageContent: "Answer",
          sentAt: new Date("2026-12-14T13:00:00.000Z"),
        },
      ],
      dsMessages: [
        {
          _id: "msg-3",
          conversationType: "DATA_SUBMISSION",
          conversationID: "sub-1",
          senderID: "user-2",
          sequenceNumber: 1,
          messageContent: "Question",
          sentAt: new Date("2026-12-14T12:00:00.000Z"),
        },
        {
          _id: "msg-4",
          conversationType: "DATA_SUBMISSION",
          conversationID: "sub-1",
          senderID: "user-1",
          sequenceNumber: 2,
          messageContent: "Answer",
          sentAt: new Date("2026-12-14T13:00:00.000Z"),
        },
      ],
      readStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 2,
        lastReadSequenceNumber: 2,
        viewed: true,
      },
      dsReadStatus: {
        userID: "user-1",
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        latestSequenceNumber: 2,
        lastReadSequenceNumber: 2,
        viewed: true,
      },
      senderNames: new Map([
        ["user-2", "Jane Roe"],
        ["user-1", "John Doe"],
      ]),
      // Stand-ins for the _toMessageResponse output
      responses: [
        { _id: "msg-1", response: true },
        { _id: "msg-2", response: true },
      ],
      openState: { canSend: true, readOnlyReason: null },
      // The caller sent message 1; message 2 is from someone else
      staleMessages: [
        {
          _id: "msg-1",
          conversationType: "SRF",
          conversationID: "app-1",
          senderID: "user-1",
          sequenceNumber: 1,
          messageContent: "Question",
          sentAt: new Date("2026-12-14T12:00:00.000Z"),
        },
        {
          _id: "msg-2",
          conversationType: "SRF",
          conversationID: "app-1",
          senderID: "user-2",
          sequenceNumber: 2,
          messageContent: "Answer",
          sentAt: new Date("2026-12-14T13:00:00.000Z"),
        },
      ],
      // The row left behind when the read-status write for message 2 failed
      staleReadStatus: {
        userID: "user-1",
        conversationType: "SRF",
        conversationID: "app-1",
        latestSequenceNumber: 1,
        lastReadSequenceNumber: 1,
        viewed: true,
      },
    };

    // Every collaborator is replaced; only getMessages's own logic runs for real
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
      if (input._parsePaginationThrows) {
        jest.spyOn(service, "_parsePagination").mockImplementation(() => {
          throw new Error(input._parsePaginationThrows);
        });
      } else {
        jest.spyOn(service, "_parsePagination").mockReturnValue(input._parsePaginationReturns);
      }
      if (input._authorizeReadRejects) {
        jest
          .spyOn(service, "_authorizeRead")
          .mockRejectedValue(new Error(input._authorizeReadRejects));
      } else {
        jest.spyOn(service, "_authorizeRead").mockResolvedValue(input._authorizeReadReturns);
      }
      if (input.listByConversationRejects) {
        messageDAO.listByConversation.mockRejectedValue(new Error(input.listByConversationRejects));
      } else {
        messageDAO.listByConversation.mockResolvedValue(input.listByConversationReturns);
      }
      messageDAO.countByConversation.mockResolvedValue(input.countByConversationReturns);
      messageReadStatusDAO.findByUserAndConversation.mockResolvedValue(
        input.findByUserAndConversationReturns
      );
      jest.spyOn(service, "_loadSenderNames").mockResolvedValue(input._loadSenderNamesReturns);
      jest.spyOn(service, "_getSendState").mockReturnValue(input._getSendStateReturns);
      jest.spyOn(service, "_loadUnreadCount").mockResolvedValue(input._loadUnreadCountReturns);
      jest.spyOn(service, "_isViewed").mockReturnValue(undefined);
      (input._isViewedReturns || []).forEach((value) => {
        service._isViewed.mockReturnValueOnce(value);
      });
      jest.spyOn(service, "_toMessageResponse").mockReturnValue(undefined);
      (input._toMessageResponseReturns || []).forEach((value) => {
        service._toMessageResponse.mockReturnValueOnce(value);
      });
    };

    const assertSharedCalls = (expected) => {
      expect(service._verifyEnabled).toHaveBeenCalledWith(...expected._verifyEnabledCalledWith);
      expect(service._parsePagination).toHaveBeenCalledWith(...expected._parsePaginationCalledWith);
      expect(service._authorizeRead).toHaveBeenCalledWith(...expected._authorizeReadCalledWith);
      expect(messageDAO.listByConversation).toHaveBeenCalledWith(
        ...expected.listByConversationCalledWith
      );
      expect(messageDAO.countByConversation).toHaveBeenCalledWith(
        ...expected.countByConversationCalledWith
      );
      expect(messageReadStatusDAO.findByUserAndConversation).toHaveBeenCalledWith(
        ...expected.findByUserAndConversationCalledWith
      );
      expect(service._loadSenderNames).toHaveBeenCalledWith(...expected._loadSenderNamesCalledWith);
      expect(service._getSendState).toHaveBeenCalledWith(...expected._getSendStateCalledWith);
      expect(service._loadUnreadCount).toHaveBeenCalledWith(...expected._loadUnreadCountCalledWith);
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.getMessages(input.params, input.context);
      // Assert
      assertSharedCalls(expected);
      expect(service._isViewed).toHaveBeenCalledTimes(expected._isViewedCalledWith.length);
      expected._isViewedCalledWith.forEach((args, index) => {
        expect(service._isViewed).toHaveBeenNthCalledWith(index + 1, ...args);
      });
      expect(service._toMessageResponse).toHaveBeenCalledTimes(
        expected._toMessageResponseCalledWith.length
      );
      expected._toMessageResponseCalledWith.forEach((args, index) => {
        expect(service._toMessageResponse).toHaveBeenNthCalledWith(index + 1, ...args);
      });
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the page with counts, send state and per-message responses when the owner reads an open SRF",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.readStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.messages[0], "user-1", BASE_CASE.readStatus],
              [BASE_CASE.messages[1], "user-1", BASE_CASE.readStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", true],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return the read-only state when the user can only view",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: false },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: {
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
            },
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, false],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.readStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.messages[0], "user-1", BASE_CASE.readStatus],
              [BASE_CASE.messages[1], "user-1", BASE_CASE.readStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", true],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 0,
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
              messages: BASE_CASE.responses,
            },
          },
        },
        {
          name: "should read a Data Submission conversation when the type is DATA_SUBMISSION",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.submission, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.dsMessages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.dsReadStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.DATA_SUBMISSION],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [
              BASE_CASE.context.userInfo,
              CONVERSATION_TYPE.DATA_SUBMISSION,
              "sub-1",
            ],
            listByConversationCalledWith: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              "sub-1",
              BASE_CASE.page,
            ],
            countByConversationCalledWith: [CONVERSATION_TYPE.DATA_SUBMISSION, "sub-1"],
            findByUserAndConversationCalledWith: [
              "user-1",
              CONVERSATION_TYPE.DATA_SUBMISSION,
              "sub-1",
            ],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              BASE_CASE.submission,
              true,
            ],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              "sub-1",
              "user-1",
              BASE_CASE.dsReadStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.dsMessages[0], "user-1", BASE_CASE.dsReadStatus],
              [BASE_CASE.dsMessages[1], "user-1", BASE_CASE.dsReadStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.dsMessages[0], "Jane Roe", true],
              [BASE_CASE.dsMessages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: null,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
        {
          name: "should pass the parsed page to the message list",
          input: {
            params: {
              conversationType: BASE_CASE.params.conversationType,
              conversationID: BASE_CASE.params.conversationID,
              first: 20,
              offset: 40,
            },
            context: BASE_CASE.context,
            _parsePaginationReturns: { skip: 40, limit: 20 },
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 60,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [20, 40],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", { skip: 40, limit: 20 }],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.readStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.messages[0], "user-1", BASE_CASE.readStatus],
              [BASE_CASE.messages[1], "user-1", BASE_CASE.readStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", true],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 60,
              srfSequenceNumber: 3,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
        {
          name: "should pass a null sender name when the sender no longer exists",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: new Map([["user-1", "John Doe"]]),
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.readStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.messages[0], "user-1", BASE_CASE.readStatus],
              [BASE_CASE.messages[1], "user-1", BASE_CASE.readStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], null, true],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
        {
          name: "should pass a null read status when the user has no read-status row",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: null,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [CONVERSATION_TYPE.SRF, "app-1", "user-1", null],
            _isViewedCalledWith: [
              [BASE_CASE.messages[0], "user-1", null],
              [BASE_CASE.messages[1], "user-1", null],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", true],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
        {
          name: "should return the unread count and per-message view status from the read status",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: {
              userID: BASE_CASE.readStatus.userID,
              conversationType: BASE_CASE.readStatus.conversationType,
              conversationID: BASE_CASE.readStatus.conversationID,
              latestSequenceNumber: BASE_CASE.readStatus.latestSequenceNumber,
              lastReadSequenceNumber: 0,
              viewed: false,
            },
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 1,
            _isViewedReturns: [false, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              {
                userID: "user-1",
                conversationType: "SRF",
                conversationID: "app-1",
                latestSequenceNumber: 2,
                lastReadSequenceNumber: 0,
                viewed: false,
              },
            ],
            _isViewedCalledWith: [
              [
                BASE_CASE.messages[0],
                "user-1",
                {
                  userID: "user-1",
                  conversationType: "SRF",
                  conversationID: "app-1",
                  latestSequenceNumber: 2,
                  lastReadSequenceNumber: 0,
                  viewed: false,
                },
              ],
              [
                BASE_CASE.messages[1],
                "user-1",
                {
                  userID: "user-1",
                  conversationType: "SRF",
                  conversationID: "app-1",
                  latestSequenceNumber: 2,
                  lastReadSequenceNumber: 0,
                  viewed: false,
                },
              ],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", false],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 1,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
        {
          name: "should return the unread count from the conversation's messages when the read-status row is stale",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.staleMessages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.staleReadStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 1,
            _isViewedReturns: [true, false],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-1", "user-2"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.staleReadStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.staleMessages[0], "user-1", BASE_CASE.staleReadStatus],
              [BASE_CASE.staleMessages[1], "user-1", BASE_CASE.staleReadStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.staleMessages[0], "John Doe", true],
              [BASE_CASE.staleMessages[1], "Jane Roe", false],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 1,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesEmptyPage = [
        {
          name: "should return an empty page when the conversation has no messages",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: [],
            countByConversationReturns: 0,
            findByUserAndConversationReturns: null,
            _loadSenderNamesReturns: new Map(),
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [[]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [CONVERSATION_TYPE.SRF, "app-1", "user-1", null],
            _isViewedCalled: false,
            _toMessageResponseCalled: false,
            result: {
              total: 0,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              srfSequenceNumber: 3,
              messages: [],
            },
          },
        },
        {
          name: "should return an empty page with the total when the offset is past the end",
          input: {
            params: {
              conversationType: BASE_CASE.params.conversationType,
              conversationID: BASE_CASE.params.conversationID,
              first: BASE_CASE.params.first,
              offset: 500,
            },
            context: BASE_CASE.context,
            _parsePaginationReturns: { skip: 500, limit: 100 },
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: [],
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: new Map(),
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 500],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              { skip: 500, limit: 100 },
            ],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [[]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.readStatus,
            ],
            _isViewedCalled: false,
            _toMessageResponseCalled: false,
            result: {
              total: 2,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              srfSequenceNumber: 3,
              messages: [],
            },
          },
        },
      ];

      const edgeCasesWithoutSrfSequenceNumber = [
        {
          name: "should return a null SRF sequence number when the SRF target has none",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: {
              target: {
                _id: "app-1",
                applicantID: "user-1",
                status: "In Progress",
                pendingConditions: [],
              },
              hasSendPermission: true,
            },
            listByConversationReturns: [],
            countByConversationReturns: 0,
            findByUserAndConversationReturns: null,
            _loadSenderNamesReturns: new Map(),
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [100, 0],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [[]],
            _getSendStateCalledWith: [
              CONVERSATION_TYPE.SRF,
              {
                _id: "app-1",
                applicantID: "user-1",
                status: "In Progress",
                pendingConditions: [],
              },
              true,
            ],
            _loadUnreadCountCalledWith: [CONVERSATION_TYPE.SRF, "app-1", "user-1", null],
            _isViewedCalledWith: [],
            _toMessageResponseCalledWith: [],
            result: {
              total: 0,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              srfSequenceNumber: null,
              messages: [],
            },
          },
        },
      ];

      it.each(edgeCasesWithoutSrfSequenceNumber)("$name", runCase);

      it.each(edgeCasesEmptyPage)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.getMessages(input.params, input.context);
        // Assert
        assertSharedCalls(expected);
        expect(service._isViewed).not.toHaveBeenCalled();
        expect(service._toMessageResponse).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const edgeCases = [
        {
          name: "should pass undefined first and offset to the parser when they are not given",
          input: {
            params: {
              conversationType: BASE_CASE.params.conversationType,
              conversationID: BASE_CASE.params.conversationID,
            },
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationReturns: BASE_CASE.messages,
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
            _loadSenderNamesReturns: BASE_CASE.senderNames,
            _getSendStateReturns: BASE_CASE.openState,
            _loadUnreadCountReturns: 0,
            _isViewedReturns: [true, true],
            _toMessageResponseReturns: BASE_CASE.responses,
          },
          expected: {
            _verifyEnabledCalledWith: [CONVERSATION_TYPE.SRF],
            _parsePaginationCalledWith: [undefined, undefined],
            _authorizeReadCalledWith: [BASE_CASE.context.userInfo, CONVERSATION_TYPE.SRF, "app-1"],
            listByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1", BASE_CASE.page],
            countByConversationCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            findByUserAndConversationCalledWith: ["user-1", CONVERSATION_TYPE.SRF, "app-1"],
            _loadSenderNamesCalledWith: [["user-2", "user-1"]],
            _getSendStateCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true],
            _loadUnreadCountCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "user-1",
              BASE_CASE.readStatus,
            ],
            _isViewedCalledWith: [
              [BASE_CASE.messages[0], "user-1", BASE_CASE.readStatus],
              [BASE_CASE.messages[1], "user-1", BASE_CASE.readStatus],
            ],
            _toMessageResponseCalledWith: [
              [BASE_CASE.messages[0], "Jane Roe", true],
              [BASE_CASE.messages[1], "John Doe", true],
            ],
            result: {
              total: 2,
              srfSequenceNumber: 3,
              unreadCount: 0,
              canSend: true,
              readOnlyReason: null,
              messages: BASE_CASE.responses,
            },
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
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
          name: "should throw when messaging is disabled for the conversation type",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _verifyEnabledRejects: ERROR.MESSAGE.FEATURE_DISABLED,
          },
          expected: { error: ERROR.MESSAGE.FEATURE_DISABLED },
        },
        {
          name: "should throw when the pagination is invalid",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationThrows:
              "Invalid pagination: first must be between 0 and 100, and offset must be 0 or more.",
          },
          expected: {
            error:
              "Invalid pagination: first must be between 0 and 100, and offset must be 0 or more.",
          },
        },
        {
          name: "should throw when the user may not read the conversation",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadRejects: ERROR.MESSAGE.INVALID_PERMISSION,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw when the message list cannot be read",
          input: {
            params: BASE_CASE.params,
            context: BASE_CASE.context,
            _parsePaginationReturns: BASE_CASE.page,
            _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
            listByConversationRejects: "Failed to find many Message",
            countByConversationReturns: 2,
            findByUserAndConversationReturns: BASE_CASE.readStatus,
          },
          expected: { error: "Failed to find many Message" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service.getMessages(input.params, input.context)).rejects.toThrow(
          expected.error
        );
      });
    });

    describe("comprehensive", () => {
      const goldenInput = {
        params: BASE_CASE.params,
        context: BASE_CASE.context,
        _parsePaginationReturns: BASE_CASE.page,
        _authorizeReadReturns: { target: BASE_CASE.srfTarget, hasSendPermission: true },
        listByConversationReturns: BASE_CASE.messages,
        countByConversationReturns: 2,
        findByUserAndConversationReturns: BASE_CASE.readStatus,
        _loadSenderNamesReturns: BASE_CASE.senderNames,
        _getSendStateReturns: BASE_CASE.openState,
        _loadUnreadCountReturns: 0,
        _isViewedReturns: [true, true],
        _toMessageResponseReturns: BASE_CASE.responses,
      };

      const comprehensiveCasesParams = [
        {
          name: "should not modify the params",
          input: goldenInput,
          expected: { paramsAfter: structuredClone(BASE_CASE.params) },
        },
      ];

      it.each(comprehensiveCasesParams)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service.getMessages(input.params, input.context);
        // Assert
        expect(input.params).toEqual(expected.paramsAfter);
      });

      const comprehensiveCasesUser = [
        {
          name: "should pass the session user object unchanged to the read check",
          input: goldenInput,
          expected: { user: BASE_CASE.context.userInfo },
        },
      ];

      it.each(comprehensiveCasesUser)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service.getMessages(input.params, input.context);
        // Assert
        expect(service._authorizeRead.mock.calls[0][0]).toBe(expected.user);
      });
    });
  });
});

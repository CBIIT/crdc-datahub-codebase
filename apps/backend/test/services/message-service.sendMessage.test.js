// Session verification has its own tests; each case decides whether it passes
jest.mock("../../verifier/user-info-verifier", () => ({ verifySession: jest.fn() }));
// Content rules have their own unit tests; destructured at load, so spyOn can't replace them
jest.mock("../../utility/markdown-content-validator", () => ({
  validateMarkdownContent: jest.fn(),
}));
// The clock is non-deterministic
jest.mock("../../crdc-datahub-database-drivers/utility/time-utility", () => ({
  getCurrentTime: jest.fn(),
}));
// Name formatting has its own tests; destructured at load, so spyOn can't replace it
jest.mock("../../utility/format-name", () => ({ formatName: jest.fn() }));

const APPLICATION_STATUS = require("../../constants/application-constants");
const ERROR = require("../../constants/error-constants");
const { FEATURE_FLAGS } = require("../../constants/feature-flag-constants");
const {
  CONVERSATION_TYPE,
  MESSAGE_CONTENT_MAX_LENGTH,
} = require("../../constants/message-constants");
const SUBMISSION_STATUS = require("../../constants/submission-constants");
const { getCurrentTime } = require("../../crdc-datahub-database-drivers/utility/time-utility");
const MessageService = require("../../services/message-service");
const { formatName } = require("../../utility/format-name");
const { validateMarkdownContent } = require("../../utility/markdown-content-validator");
const { replaceErrorString } = require("../../utility/string-util");
const { verifySession } = require("../../verifier/user-info-verifier");

describe("MessageService", () => {
  let service;
  let messageDAO;
  let configurationService;

  beforeAll(() => {
    // Database write; the DAO has its own tests
    messageDAO = { createMessage: jest.fn() };
    // Feature flag read; the configuration service has its own tests
    configurationService = { isFeatureEnabled: jest.fn() };
    // Empty objects for the other dependencies so no real DAO is built
    service = new MessageService({}, configurationService, {}, {}, {}, messageDAO, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("sendMessage", () => {
    const BASE_CASE = {
      srfParams: {
        conversationType: CONVERSATION_TYPE.SRF,
        conversationID: "app-1",
        messageContent: "Hello, **world**!",
      },
      dsParams: {
        conversationType: CONVERSATION_TYPE.DATA_SUBMISSION,
        conversationID: "sub-1",
        messageContent: "Hello, **world**!",
      },
      context: {
        userInfo: { _id: "user-1", fullName: "John Doe", firstName: "John", lastName: "Doe" },
      },
      srfTarget: {
        _id: "app-1",
        applicantID: "user-1",
        status: APPLICATION_STATUS.IN_PROGRESS,
        pendingConditions: [],
      },
      submission: {
        _id: "sub-1",
        submitterID: "user-1",
        status: SUBMISSION_STATUS.IN_PROGRESS,
        studyID: "study-1",
        dataCommons: "CDS",
        collaborators: [],
      },
      now: new Date("2026-12-14T12:00:00.000Z"),
      savedSrfMessage: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-1",
        sequenceNumber: 1,
        messageContent: "Hello, **world**!",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
      savedDsMessage: {
        _id: "msg-2",
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        senderID: "user-1",
        sequenceNumber: 4,
        messageContent: "Hello, **world**!",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
    };
    // The insert and the response for the typical SRF and Data Submission sends, written out once
    const EXPECTED = {
      srfInsert: {
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-1",
        messageContent: "Hello, **world**!",
        sentAt: BASE_CASE.now,
      },
      srfResult: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "user-1",
        sequenceNumber: 1,
        messageContent: "Hello, **world**!",
        sentAt: BASE_CASE.now,
        senderName: "John Doe",
        viewed: true,
        attachments: [],
      },
      dsInsert: {
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        senderID: "user-1",
        messageContent: "Hello, **world**!",
        sentAt: BASE_CASE.now,
      },
      dsResult: {
        _id: "msg-2",
        conversationType: "DATA_SUBMISSION",
        conversationID: "sub-1",
        senderID: "user-1",
        sequenceNumber: 4,
        messageContent: "Hello, **world**!",
        sentAt: BASE_CASE.now,
        senderName: "John Doe",
        viewed: true,
        attachments: [],
      },
    };

    // Every collaborator is replaced; only sendMessage's own logic (including the private
    // content and status checks) runs for real.
    const arrangeCollaborators = (input) => {
      verifySession.mockReturnValue({ verifyInitialized: jest.fn() });
      // Both messaging flags are on unless a case lists which ones are
      const enabledFlags = input.enabledFlags ?? [
        FEATURE_FLAGS.SRF_MESSAGING,
        FEATURE_FLAGS.DATA_SUBMISSION_MESSAGING,
      ];
      configurationService.isFeatureEnabled.mockImplementation(async (flag) =>
        enabledFlags.includes(flag)
      );
      validateMarkdownContent.mockReturnValue(input.validateMarkdownContentReturns);
      jest
        .spyOn(service, "_loadConversationTarget")
        .mockResolvedValue(input._loadConversationTargetReturns);
      jest.spyOn(service, "_canSend").mockResolvedValue(input._canSendReturns);
      jest.spyOn(service, "_recordReadStatus").mockResolvedValue(undefined);
      getCurrentTime.mockReturnValue(input.getCurrentTimeReturns);
      messageDAO.createMessage.mockResolvedValue(input.createMessageReturns);
      formatName.mockReturnValue(input.formatNameReturns);
    };

    const runAcceptedCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service.sendMessage(input.params, input.context);
      // Assert
      expect(messageDAO.createMessage).toHaveBeenCalledWith(...expected.createMessageCalledWith);
      expect(result).toEqual(expected.result);
    };

    const runErrorCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act + Assert
      await expect(service.sendMessage(input.params, input.context)).rejects.toThrow(
        expected.error
      );
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should save and return the message with the sender's name when the owner sends to an open SRF",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: {
            validateMarkdownContentCalledWith: ["Hello, **world**!"],
            _loadConversationTargetCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            _canSendCalledWith: [
              BASE_CASE.context.userInfo,
              CONVERSATION_TYPE.SRF,
              BASE_CASE.srfTarget,
            ],
            createMessageCalledWith: [EXPECTED.srfInsert],
            _recordReadStatusCalledWith: [
              CONVERSATION_TYPE.SRF,
              BASE_CASE.srfTarget,
              BASE_CASE.savedSrfMessage,
            ],
            result: EXPECTED.srfResult,
          },
        },
        {
          name: "should save and return the message when the owner sends to an open Data Submission",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.submission,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: {
            validateMarkdownContentCalledWith: ["Hello, **world**!"],
            _loadConversationTargetCalledWith: [CONVERSATION_TYPE.DATA_SUBMISSION, "sub-1"],
            _canSendCalledWith: [
              BASE_CASE.context.userInfo,
              CONVERSATION_TYPE.DATA_SUBMISSION,
              BASE_CASE.submission,
            ],
            createMessageCalledWith: [EXPECTED.dsInsert],
            _recordReadStatusCalledWith: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              BASE_CASE.submission,
              BASE_CASE.savedDsMessage,
            ],
            result: EXPECTED.dsResult,
          },
        },
      ];

      it.each(goldenPathCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.sendMessage(input.params, input.context);
        // Assert
        expect(validateMarkdownContent).toHaveBeenCalledWith(
          ...expected.validateMarkdownContentCalledWith
        );
        expect(service._loadConversationTarget).toHaveBeenCalledWith(
          ...expected._loadConversationTargetCalledWith
        );
        expect(service._canSend).toHaveBeenCalledWith(...expected._canSendCalledWith);
        expect(messageDAO.createMessage).toHaveBeenCalledWith(...expected.createMessageCalledWith);
        expect(service._recordReadStatus).toHaveBeenCalledWith(
          ...expected._recordReadStatusCalledWith
        );
        expect(result).toEqual(expected.result);
      });
    });

    describe("core", () => {
      const coreCasesAcceptedSrfStatuses = [
        {
          name: "should accept the message when the SRF is In Progress",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.IN_PROGRESS,
              pendingConditions: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should accept the message when the SRF is Inquired",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.INQUIRED,
              pendingConditions: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should accept the message when the SRF is In Revision",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.IN_REVISION,
              pendingConditions: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should accept the message when the SRF is Submitted",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.SUBMITTED,
              pendingConditions: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should accept the message when the SRF is In Review",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.IN_REVIEW,
              pendingConditions: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should accept the message when the SRF is Reopened",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.REOPENED,
              pendingConditions: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should accept the message when the SRF is Approved with pending conditions",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.APPROVED,
              pendingConditions: ["Pending dbGaP ID"],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
      ];

      it.each(coreCasesAcceptedSrfStatuses)("$name", runAcceptedCase);

      const coreCasesAcceptedSubmissionStatuses = [
        {
          name: "should accept the message when the Data Submission is New",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.NEW,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
        {
          name: "should accept the message when the Data Submission is In Progress",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.IN_PROGRESS,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
        {
          name: "should accept the message when the Data Submission is Submitted",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.SUBMITTED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
        {
          name: "should accept the message when the Data Submission is Released",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.RELEASED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
        {
          name: "should accept the message when the Data Submission is Withdrawn",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.WITHDRAWN,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
        {
          name: "should accept the message when the Data Submission is Rejected, because it can be resubmitted",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.REJECTED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
      ];

      it.each(coreCasesAcceptedSubmissionStatuses)("$name", runAcceptedCase);

      const coreCasesSenderNameFromFullName = [
        {
          name: "should trim the full name when it has surrounding spaces",
          input: {
            params: BASE_CASE.srfParams,
            context: {
              userInfo: {
                _id: "user-1",
                fullName: "  John Doe  ",
                firstName: "John",
                lastName: "Doe",
              },
            },
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: {
            formatNameCalled: false,
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.now,
              senderName: "John Doe",
              viewed: true,
              attachments: [],
            },
          },
        },
      ];

      it.each(coreCasesSenderNameFromFullName)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.sendMessage(input.params, input.context);
        // Assert
        expect(formatName).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const coreCasesSenderNameFromFormatName = [
        {
          name: "should use the formatted first and last name when the full name is missing",
          input: {
            params: BASE_CASE.srfParams,
            context: { userInfo: { _id: "user-1", firstName: "John", lastName: "Doe" } },
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
            formatNameReturns: "John Doe",
          },
          expected: {
            formatNameCalledWith: [{ _id: "user-1", firstName: "John", lastName: "Doe" }],
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.now,
              senderName: "John Doe",
              viewed: true,
              attachments: [],
            },
          },
        },
        {
          name: "should use the formatted name when the full name is only whitespace",
          input: {
            params: BASE_CASE.srfParams,
            context: {
              userInfo: { _id: "user-1", fullName: "   ", firstName: "Jane", lastName: "" },
            },
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
            formatNameReturns: "Jane",
          },
          expected: {
            formatNameCalledWith: [
              { _id: "user-1", fullName: "   ", firstName: "Jane", lastName: "" },
            ],
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "Hello, **world**!",
              sentAt: BASE_CASE.now,
              senderName: "Jane",
              viewed: true,
              attachments: [],
            },
          },
        },
      ];

      it.each(coreCasesSenderNameFromFormatName)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service.sendMessage(input.params, input.context);
        // Assert
        expect(formatName).toHaveBeenCalledWith(...expected.formatNameCalledWith);
        expect(result).toEqual(expected.result);
      });
    });

    describe("edge cases", () => {
      const edgeCasesAccepted = [
        {
          name: "should accept the message when its length is exactly the maximum",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: "a".repeat(MESSAGE_CONTENT_MAX_LENGTH),
            },
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "a".repeat(MESSAGE_CONTENT_MAX_LENGTH),
              sentAt: BASE_CASE.now,
            },
          },
          expected: {
            createMessageCalledWith: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                senderID: "user-1",
                messageContent: "a".repeat(MESSAGE_CONTENT_MAX_LENGTH),
                sentAt: BASE_CASE.now,
              },
            ],
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "a".repeat(MESSAGE_CONTENT_MAX_LENGTH),
              sentAt: BASE_CASE.now,
              senderName: "John Doe",
              viewed: true,
              attachments: [],
            },
          },
        },
        {
          name: "should store the text exactly as sent when it has leading spaces and trailing newlines",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: "    indented code\n\n",
            },
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "    indented code\n\n",
              sentAt: BASE_CASE.now,
            },
          },
          expected: {
            createMessageCalledWith: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                senderID: "user-1",
                messageContent: "    indented code\n\n",
                sentAt: BASE_CASE.now,
              },
            ],
            result: {
              _id: "msg-1",
              conversationType: "SRF",
              conversationID: "app-1",
              senderID: "user-1",
              sequenceNumber: 1,
              messageContent: "    indented code\n\n",
              sentAt: BASE_CASE.now,
              senderName: "John Doe",
              viewed: true,
              attachments: [],
            },
          },
        },
      ];

      it.each(edgeCasesAccepted)("$name", runAcceptedCase);

      const errorCasesForSession = [
        {
          name: "should throw when the session is not initialized",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            verifyInitializedThrows: ERROR.NOT_LOGGED_IN,
          },
          expected: { error: ERROR.NOT_LOGGED_IN },
        },
      ];

      it.each(errorCasesForSession)("$name", async ({ input, expected }) => {
        // Arrange
        verifySession.mockReturnValue({
          verifyInitialized: jest.fn(() => {
            throw new Error(input.verifyInitializedThrows);
          }),
        });
        // Act + Assert
        await expect(service.sendMessage(input.params, input.context)).rejects.toThrow(
          expected.error
        );
      });

      const errorCases = [
        {
          name: "should throw an invalid-content error when the content is not a string",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: 123,
            },
            context: BASE_CASE.context,
          },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_CONTENT },
        },
        {
          name: "should throw an invalid-content error when the content is null",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: null,
            },
            context: BASE_CASE.context,
          },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_CONTENT },
        },
        {
          name: "should throw an invalid-content error when the params are null",
          input: { params: null, context: BASE_CASE.context },
          expected: { error: ERROR.MESSAGE.INVALID_MESSAGE_CONTENT },
        },
        {
          name: "should throw a too-long error when the content is one character over the maximum",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: "a".repeat(MESSAGE_CONTENT_MAX_LENGTH + 1),
            },
            context: BASE_CASE.context,
          },
          expected: {
            error: replaceErrorString(ERROR.MESSAGE.MESSAGE_TOO_LONG, MESSAGE_CONTENT_MAX_LENGTH),
          },
        },
        {
          name: "should throw the HTML error when the validator reports HTML",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: "HTML_NOT_ALLOWED",
          },
          expected: { error: ERROR.MESSAGE.HTML_NOT_ALLOWED },
        },
        {
          name: "should throw the unsafe-link error when the validator reports an unsafe link",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: "UNSAFE_LINK",
          },
          expected: { error: ERROR.MESSAGE.UNSAFE_LINK },
        },
        {
          name: "should throw the disallowed-characters error when the validator reports disallowed characters",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: "DISALLOWED_CHARACTERS",
          },
          expected: { error: ERROR.MESSAGE.DISALLOWED_CHARACTERS },
        },
        {
          name: "should throw an empty-message error when the content is empty",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: "",
            },
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
          },
          expected: { error: ERROR.MESSAGE.EMPTY_MESSAGE },
        },
        {
          name: "should throw an empty-message error when the content is only whitespace",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: "  \n\t ",
            },
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
          },
          expected: { error: ERROR.MESSAGE.EMPTY_MESSAGE },
        },
        {
          name: "should throw a permission error when the conversation does not exist",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: null,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw the same permission error when the caller may not send",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: false,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
      ];

      it.each(errorCases)("$name", runErrorCase);

      const errorCasesWhenSaveFails = [
        {
          name: "should throw when saving the message fails",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageRejects: "insert failed",
          },
          expected: { error: "insert failed" },
        },
      ];

      it.each(errorCasesWhenSaveFails)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        messageDAO.createMessage.mockRejectedValue(new Error(input.createMessageRejects));
        // Act + Assert
        await expect(service.sendMessage(input.params, input.context)).rejects.toThrow(
          expected.error
        );
      });

      const errorCasesClosedConversations = [
        {
          name: "should throw the not-saved error when the SRF is New",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.NEW,
              pendingConditions: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.NOT_SAVED },
        },
        {
          name: "should throw the permission error, not the not-saved error, when a caller who cannot send targets a New SRF",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.NEW,
              pendingConditions: [],
            },
            _canSendReturns: false,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw an invalid-state error when the SRF is Rejected",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.REJECTED,
              pendingConditions: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the SRF is Approved without pending conditions",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.APPROVED,
              pendingConditions: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the SRF is Approved and pending conditions are missing",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.APPROVED,
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the SRF is Canceled",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.CANCELED,
              pendingConditions: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the SRF is Deleted",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              status: APPLICATION_STATUS.DELETED,
              pendingConditions: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the Data Submission is Completed",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.COMPLETED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the Data Submission is Archived",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.ARCHIVED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the Data Submission is Canceled",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.CANCELED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the Data Submission is Deleted",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "sub-1",
              submitterID: "user-1",
              status: SUBMISSION_STATUS.DELETED,
              studyID: "study-1",
              dataCommons: "CDS",
              collaborators: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
        {
          name: "should throw an invalid-state error when the target has no status",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: {
              _id: "app-1",
              applicantID: "user-1",
              pendingConditions: [],
            },
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.INVALID_STATE },
        },
      ];

      it.each(errorCasesClosedConversations)("$name", runErrorCase);

      const errorCasesFeatureFlags = [
        {
          name: "should throw a feature-disabled error when the SRF messaging flag is off",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            enabledFlags: [FEATURE_FLAGS.DATA_SUBMISSION_MESSAGING],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.FEATURE_DISABLED },
        },
        {
          name: "should throw a feature-disabled error when the Data Submission messaging flag is off",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            enabledFlags: [FEATURE_FLAGS.SRF_MESSAGING],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.submission,
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.FEATURE_DISABLED },
        },
        {
          name: "should throw a feature-disabled error when both flags are off",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            enabledFlags: [],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
          },
          expected: { error: ERROR.MESSAGE.FEATURE_DISABLED },
        },
        {
          name: "should throw a permission error, not a feature-disabled error, when the conversation type is unknown",
          input: {
            params: { ...BASE_CASE.srfParams, conversationType: "UNKNOWN" },
            context: BASE_CASE.context,
            enabledFlags: [],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: null,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
      ];

      it.each(errorCasesFeatureFlags)("$name", runErrorCase);

      const featureFlagCasesNoWork = [
        {
          name: "should not read the conversation or save anything when the flag for its type is off",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            enabledFlags: [],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
          },
        },
      ];

      it.each(featureFlagCasesNoWork)("$name", async ({ input }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await expect(service.sendMessage(input.params, input.context)).rejects.toThrow();
        // Assert
        expect(service._loadConversationTarget).not.toHaveBeenCalled();
        expect(messageDAO.createMessage).not.toHaveBeenCalled();
      });

      const acceptedCasesFlagsIndependent = [
        {
          name: "should send an SRF message when only the SRF flag is on",
          input: {
            params: BASE_CASE.srfParams,
            context: BASE_CASE.context,
            enabledFlags: [FEATURE_FLAGS.SRF_MESSAGING],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
        {
          name: "should send a Data Submission message when only the Data Submission flag is on",
          input: {
            params: BASE_CASE.dsParams,
            context: BASE_CASE.context,
            enabledFlags: [FEATURE_FLAGS.DATA_SUBMISSION_MESSAGING],
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.submission,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedDsMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.dsInsert], result: EXPECTED.dsResult },
        },
      ];

      it.each(acceptedCasesFlagsIndependent)("$name", runAcceptedCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should ignore client-sent sender, time and sequence fields when the params include them",
          input: {
            params: {
              conversationType: BASE_CASE.srfParams.conversationType,
              conversationID: BASE_CASE.srfParams.conversationID,
              messageContent: BASE_CASE.srfParams.messageContent,
              senderID: "attacker",
              sentAt: new Date("2000-01-01T00:00:00.000Z"),
              sequenceNumber: 99,
            },
            context: BASE_CASE.context,
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: { createMessageCalledWith: [EXPECTED.srfInsert], result: EXPECTED.srfResult },
        },
      ];

      it.each(comprehensiveCases)("$name", runAcceptedCase);

      const comprehensiveCasesNotMutated = [
        {
          name: "should not change the params or context it is given",
          input: {
            params: {
              conversationType: "SRF",
              conversationID: "app-1",
              messageContent: "Hello, **world**!",
            },
            context: {
              userInfo: { _id: "user-1", fullName: "John Doe", firstName: "John", lastName: "Doe" },
            },
            validateMarkdownContentReturns: null,
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
            getCurrentTimeReturns: BASE_CASE.now,
            createMessageReturns: BASE_CASE.savedSrfMessage,
          },
          expected: {
            params: {
              conversationType: "SRF",
              conversationID: "app-1",
              messageContent: "Hello, **world**!",
            },
            context: {
              userInfo: { _id: "user-1", fullName: "John Doe", firstName: "John", lastName: "Doe" },
            },
          },
        },
      ];

      it.each(comprehensiveCasesNotMutated)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service.sendMessage(input.params, input.context);
        // Assert
        expect(input.params).toEqual(expected.params);
        expect(input.context).toEqual(expected.context);
      });
    });
  });
});

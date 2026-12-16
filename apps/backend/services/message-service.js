const { APPROVED } = require("../constants/application-constants");
const ERROR = require("../constants/error-constants");
const {
  CONVERSATION_TYPE,
  MESSAGE_CONTENT_MAX_LENGTH,
  MESSAGING_FEATURE_FLAG,
  SRF_MESSAGE_STATUSES,
  DATA_SUBMISSION_TERMINAL_STATUSES,
} = require("../constants/message-constants");
const { USER } = require("../crdc-datahub-database-drivers/constants/user-constants");
const {
  SUBMISSION_REQUEST,
  DATA_SUBMISSION,
} = require("../crdc-datahub-database-drivers/constants/user-permission-constants");
const { getCurrentTime } = require("../crdc-datahub-database-drivers/utility/time-utility");
const MessageDAO = require("../dao/message");
const MessageReadStatusDAO = require("../dao/messageReadStatus");
const SubmissionDAO = require("../dao/submission");
const UserDAO = require("../dao/user");
const { UserScope } = require("../domain/user-scope");
const { formatName } = require("../utility/format-name");
const { validateMarkdownContent } = require("../utility/markdown-content-validator");
const { replaceErrorString } = require("../utility/string-util");
const {
  userScopeCoversSubmission,
  toStudyObjects,
  collaboratorCanEdit,
  Collaborators,
} = require("../utility/submission-access");
const { verifySession } = require("../verifier/user-info-verifier");

/**
 * True when the conversation's status accepts new messages.
 * SRF: open statuses, or Approved while conditions are pending. Data Submission: any non-terminal status.
 * @param {string} conversationType CONVERSATION_TYPE value
 * @param {object} target SRF conversation target or Data Submission document
 * @returns {boolean}
 */
function acceptsMessages(conversationType, target) {
  const status = target?.status;
  if (!status) {
    return false;
  }
  if (conversationType === CONVERSATION_TYPE.SRF) {
    return (
      SRF_MESSAGE_STATUSES.includes(status) ||
      (status === APPROVED && target.pendingConditions?.length > 0)
    );
  }
  return !DATA_SUBMISSION_TERMINAL_STATUSES.includes(status);
}

/**
 * Validates message text. The text is never changed: it is accepted as sent or rejected.
 * @param {*} rawContent Message text from the client
 * @returns {string} The text exactly as sent
 * @throws {Error} When the content is not a string, too long, empty or only whitespace, or contains
 *   raw HTML, an unsafe link or image URL, or control or text-direction characters
 */
function prepareMessageContent(rawContent) {
  if (typeof rawContent !== "string") {
    throw new Error(ERROR.MESSAGE.INVALID_MESSAGE_CONTENT);
  }
  if (rawContent.length > MESSAGE_CONTENT_MAX_LENGTH) {
    throw new Error(replaceErrorString(ERROR.MESSAGE.MESSAGE_TOO_LONG, MESSAGE_CONTENT_MAX_LENGTH));
  }
  // Runs before the emptiness check so a message of only control characters (some of which trim
  // removes) is reported as disallowed characters, not as empty.
  const validationError = validateMarkdownContent(rawContent);
  if (validationError) {
    throw new Error(ERROR.MESSAGE[validationError]);
  }
  if (rawContent.trim().length === 0) {
    throw new Error(ERROR.MESSAGE.EMPTY_MESSAGE);
  }
  return rawContent;
}

class MessageService {
  /**
   * @param {object} authorizationService Resolves permission scopes for a user
   * @param {object} configurationService Reads feature flags
   * @param {object} applicationService Application (SRF) service; provides getConversationTarget
   * @param {SubmissionDAO} [submissionDAO]
   * @param {UserDAO} [userDAO]
   * @param {MessageDAO} [messageDAO]
   * @param {MessageReadStatusDAO} [messageReadStatusDAO]
   */
  constructor(
    authorizationService,
    configurationService,
    applicationService,
    submissionDAO = new SubmissionDAO(),
    userDAO = new UserDAO(),
    messageDAO = new MessageDAO(),
    messageReadStatusDAO = new MessageReadStatusDAO()
  ) {
    this.authorizationService = authorizationService;
    this.configurationService = configurationService;
    this.applicationService = applicationService;
    this.submissionDAO = submissionDAO;
    this.userDAO = userDAO;
    this.messageDAO = messageDAO;
    this.messageReadStatusDAO = messageReadStatusDAO;
  }

  /**
   * GraphQL resolver for sendMessage. Posts a message to an SRF or Data Submission conversation
   * when the caller may send to it and its status accepts messages, then updates read status for
   * every user who can view the conversation.
   * @param {{ conversationType: string, conversationID: string, messageContent: string }} params GraphQL arguments
   * @param {object} context GraphQL context with userInfo
   * @returns {Promise<object>} The saved message, with senderName
   * @throws {Error} When the session is not initialized, the conversation does not exist or the caller
   *   cannot send to it (same error for both), its status does not accept messages, or the content is invalid
   */
  async sendMessage(params, context) {
    verifySession(context).verifyInitialized();
    const { userInfo } = context;
    const { conversationType, conversationID } = params || {};
    await this._verifyEnabled(conversationType);
    // Content checks depend only on the caller's input, so running them before any read reveals
    // nothing about the conversation and avoids database work for invalid messages.
    const messageContent = prepareMessageContent(params?.messageContent);

    const target = await this._loadConversationTarget(conversationType, conversationID);
    if (!target || !(await this._canSend(userInfo, conversationType, target))) {
      throw new Error(ERROR.MESSAGE.INVALID_PERMISSION);
    }
    if (!acceptsMessages(conversationType, target)) {
      throw new Error(ERROR.MESSAGE.INVALID_STATE);
    }

    const message = await this.messageDAO.createMessage({
      conversationType,
      conversationID,
      senderID: userInfo._id,
      messageContent,
      sentAt: getCurrentTime(),
    });

    await this._recordReadStatus(conversationType, target, message);
    return { ...message, senderName: userInfo.fullName?.trim() || formatName(userInfo) };
  }

  /**
   * Rejects the call when messaging is switched off for the conversation type. An unknown type has no
   * flag and is left to the conversation lookup, which rejects it.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @returns {Promise<void>}
   * @throws {Error} FEATURE_DISABLED when the flag for the type is off
   */
  async _verifyEnabled(conversationType) {
    const flag = Object.hasOwn(MESSAGING_FEATURE_FLAG, conversationType)
      ? MESSAGING_FEATURE_FLAG[conversationType]
      : null;
    if (flag && !(await this.configurationService.isFeatureEnabled(flag))) {
      throw new Error(ERROR.MESSAGE.FEATURE_DISABLED);
    }
  }

  /**
   * Loads the SRF or Data Submission a conversation belongs to.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission ID
   * @returns {Promise<object|null>} null when the type is unknown or the record does not exist
   */
  async _loadConversationTarget(conversationType, conversationID) {
    if (!conversationID || typeof conversationID !== "string") {
      return null;
    }
    if (conversationType === CONVERSATION_TYPE.SRF) {
      return this.applicationService.getConversationTarget(conversationID);
    }
    if (conversationType === CONVERSATION_TYPE.DATA_SUBMISSION) {
      return this.submissionDAO.findFirst({ _id: conversationID });
    }
    return null;
  }

  /**
   * True when the user may send to the conversation.
   * @param {object} user Session user
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {object} target SRF conversation target or Data Submission document
   * @returns {Promise<boolean>}
   */
  async _canSend(user, conversationType, target) {
    if (conversationType === CONVERSATION_TYPE.SRF) {
      return this._checkSendMessagePermissions(user, target.applicantID);
    }
    return this._checkSendMessagePermissionsForSubmission(user, target);
  }

  /**
   * Checks whether the user is authorized to send a message as the owner or a reviewer.
   * @param user {{_id: string, role: string, permissions: string[], studies: {_id: string}[], dataCommons: string[]}} - the current user
   * @param applicantID {string} - the applicant the message concerns
   * @returns {Promise<boolean>} true if the user has permission to send a message, false otherwise
   */
  async _checkSendMessagePermissions(user, applicantID) {
    // Applicant case: submission_request:view with own or all scope, and user is the applicant
    const viewScopes = await this.authorizationService.getPermissionScope(
      user,
      SUBMISSION_REQUEST.VIEW
    );
    const viewScope = UserScope.create(viewScopes);
    const isOwner =
      Boolean(applicantID) &&
      user?._id === applicantID &&
      !viewScope.isNoneScope() &&
      (viewScope.isOwnScope() || viewScope.isAllScope());
    if (isOwner) {
      return true;
    }

    // Reviewer case: submission_request:review with all scope (none scope is a denial)
    const reviewScopes = await this.authorizationService.getPermissionScope(
      user,
      SUBMISSION_REQUEST.REVIEW
    );
    const reviewScope = UserScope.create(reviewScopes);
    return !reviewScope.isNoneScope() && reviewScope.isAllScope();
  }

  /**
   * Checks whether the user may send to a Data Submission conversation: the owner with view
   * access, a collaborator with edit access, or a user whose data_submission:review scope covers it.
   * Users with only data_submission:view cannot send.
   * @param {object} user Session user
   * @param {object} submission Data Submission document
   * @returns {Promise<boolean>}
   */
  async _checkSendMessagePermissionsForSubmission(user, submission) {
    if (!user?._id || !submission) {
      return false;
    }
    if (submission.submitterID === user._id && (await this._canViewSubmission(user, submission))) {
      return true;
    }
    const editableCollaboratorIDs = Collaborators.createCollaborators(
      submission.collaborators
    ).getEditableCollaboratorIDs();
    if (editableCollaboratorIDs.includes(user._id) && collaboratorCanEdit(user, submission)) {
      return true;
    }
    return this._hasSubmissionScope(user, DATA_SUBMISSION.REVIEW, submission);
  }

  /**
   * True when the user's data_submission:view scope covers the submission.
   * @param {object} user User with _id, role, permissions, studies and dataCommons
   * @param {object} submission Data Submission document
   * @returns {Promise<boolean>}
   */
  async _canViewSubmission(user, submission) {
    return this._hasSubmissionScope(user, DATA_SUBMISSION.VIEW, submission);
  }

  /**
   * True when the user's scope for a data_submission permission is not none and covers the submission.
   * @param {object} user User with _id, role, permissions, studies and dataCommons
   * @param {string} permission DATA_SUBMISSION permission name
   * @param {object} submission Data Submission document
   * @returns {Promise<boolean>}
   */
  async _hasSubmissionScope(user, permission, submission) {
    const normalizedUser = { ...user, studies: toStudyObjects(user.studies) };
    const scope = UserScope.create(
      await this.authorizationService.getPermissionScope(normalizedUser, permission)
    );
    return (
      !scope.isNoneScope() &&
      userScopeCoversSubmission(
        user._id,
        scope,
        normalizedUser.studies,
        user.dataCommons,
        submission
      )
    );
  }

  /**
   * Updates read status for a newly saved message. Failures are logged, not thrown: the message is
   * already saved and immutable, so reporting a failed send would invite a duplicate.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {object} target SRF conversation target or Data Submission document
   * @param {object} message The saved message
   * @returns {Promise<void>}
   */
  async _recordReadStatus(conversationType, target, message) {
    try {
      const viewerIDs = await this._listViewerIDs(conversationType, target);
      await this.messageReadStatusDAO.recordNewMessage(
        conversationType,
        message.conversationID,
        message.senderID,
        viewerIDs,
        message.sequenceNumber,
        message.sentAt
      );
    } catch (error) {
      console.error("MessageService: failed to update read status for a sent message", {
        error: error?.message,
        conversationType,
        conversationID: message?.conversationID,
        messageID: message?._id,
        sequenceNumber: message?.sequenceNumber,
      });
    }
  }

  /**
   * IDs of the active users who can currently view the conversation.
   * SRF: users with submission_request:view all scope, plus the owner with own scope.
   * Data Submission: users whose data_submission:view scope covers it, plus collaborators with edit access.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {object} target SRF conversation target or Data Submission document
   * @returns {Promise<string[]>}
   */
  async _listViewerIDs(conversationType, target) {
    if (conversationType === CONVERSATION_TYPE.SRF) {
      const candidates = await this.userDAO.findActiveViewerCandidates(SUBMISSION_REQUEST.VIEW, {
        ownerID: target.applicantID,
      });
      const allowed = await Promise.all(
        candidates.map(async (candidate) => {
          const scope = UserScope.create(
            await this.authorizationService.getPermissionScope(candidate, SUBMISSION_REQUEST.VIEW)
          );
          if (scope.isNoneScope()) {
            return false;
          }
          return (
            scope.isAllScope() ||
            (scope.isOwnScope() &&
              Boolean(target.applicantID) &&
              candidate._id === target.applicantID)
          );
        })
      );
      return candidates.filter((candidate, index) => allowed[index]).map((c) => c._id);
    }

    const candidates = await this.userDAO.findActiveViewerCandidates(DATA_SUBMISSION.VIEW, {
      ownerID: target.submitterID,
      studyID: target.studyID,
      dataCommons: target.dataCommons,
    });
    const allowed = await Promise.all(
      candidates.map((candidate) => this._canViewSubmission(candidate, target))
    );
    const viewerIDs = candidates.filter((candidate, index) => allowed[index]).map((c) => c._id);

    const collaboratorIDs = Collaborators.createCollaborators(
      target.collaborators
    ).getEditableCollaboratorIDs();
    if (collaboratorIDs.length > 0) {
      const collaborators = await this.userDAO.findManyByIds(collaboratorIDs);
      collaborators
        .filter(
          (user) => user?.userStatus === USER.STATUSES.ACTIVE && collaboratorCanEdit(user, target)
        )
        .forEach((user) => viewerIDs.push(user._id));
    }
    return [...new Set(viewerIDs)];
  }

  async getMessage(messageID) {
    if (!messageID || typeof messageID !== "string") {
      throw new Error("MessageID cannot be null");
    }
    return this.messageDAO.findById(messageID);
  }
}

module.exports = MessageService;

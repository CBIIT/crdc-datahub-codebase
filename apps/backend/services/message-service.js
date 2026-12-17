const { APPROVED, NEW } = require("../constants/application-constants");
const ERROR = require("../constants/error-constants");
const {
  CONVERSATION_TYPE,
  MESSAGE_CONTENT_MAX_LENGTH,
  MESSAGE_READ_ONLY_REASON,
  MESSAGES_PAGE_SIZE_MAX,
  MESSAGING_FEATURE_FLAG,
  SRF_MESSAGE_STATUSES,
  DATA_SUBMISSION_TERMINAL_STATUSES,
  UNREAD_ACCESS_CHECK_BATCH_SIZE,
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

/**
 * Converts GraphQL pagination arguments to a page, applying the defaults when they are missing.
 * @param {number} [first] Messages to return, 0 to MESSAGES_PAGE_SIZE_MAX
 * @param {number} [offset] Messages to skip, 0 or more
 * @returns {{ skip: number, limit: number }}
 * @throws {Error} INVALID_PAGINATION when either value is out of range or not an integer
 */
function parsePagination(first, offset) {
  const limit = first ?? MESSAGES_PAGE_SIZE_MAX;
  const skip = offset ?? 0;
  const validLimit = Number.isInteger(limit) && limit >= 0 && limit <= MESSAGES_PAGE_SIZE_MAX;
  const validSkip = Number.isInteger(skip) && skip >= 0;
  if (!validLimit || !validSkip) {
    throw new Error(ERROR.MESSAGE.INVALID_PAGINATION);
  }
  return { skip, limit };
}

/**
 * Whether the caller can send to the conversation now, and why not.
 * @param {string} conversationType CONVERSATION_TYPE value
 * @param {object} target SRF conversation target or Data Submission document
 * @param {boolean} hasSendPermission True when the caller may send to this conversation
 * @returns {{ canSend: boolean, readOnlyReason: string|null }}
 */
function getSendState(conversationType, target, hasSendPermission) {
  if (conversationType === CONVERSATION_TYPE.SRF && target?.status === NEW) {
    return { canSend: false, readOnlyReason: MESSAGE_READ_ONLY_REASON.NOT_SAVED };
  }
  if (!acceptsMessages(conversationType, target)) {
    return { canSend: false, readOnlyReason: MESSAGE_READ_ONLY_REASON.CLOSED };
  }
  if (hasSendPermission !== true) {
    return { canSend: false, readOnlyReason: MESSAGE_READ_ONLY_REASON.VIEW_ONLY };
  }
  return { canSend: true, readOnlyReason: null };
}

/**
 * True when the user has read the message. The user's own messages and conversations without a
 * read-status row count as read.
 * @param {object} message Message document
 * @param {string} userID Caller's user ID
 * @param {object|null} readStatus The user's read-status row for the conversation
 * @returns {boolean}
 */
function isViewed(message, userID, readStatus) {
  if (message.senderID === userID || !readStatus) {
    return true;
  }
  return message.sequenceNumber <= (readStatus.lastReadSequenceNumber ?? 0);
}

/**
 * Builds the GraphQL Message from a message document. Attachment storage keys are left out.
 * @param {object} message Message document
 * @param {string|null} senderName Sender's display name
 * @param {boolean} viewed True when the caller has read the message
 * @returns {object}
 */
function toMessageResponse(message, senderName, viewed) {
  return {
    _id: message._id,
    conversationType: message.conversationType,
    conversationID: message.conversationID,
    senderID: message.senderID,
    senderName,
    sequenceNumber: message.sequenceNumber,
    messageContent: message.messageContent,
    sentAt: message.sentAt,
    viewed,
    attachments: (message.attachments ?? []).map(({ _id, fileName, fileSizeBytes }) => ({
      _id,
      fileName,
      fileSizeBytes,
    })),
  };
}

/**
 * The sequence number to mark read: the latest when none is requested, otherwise the request,
 * capped at the latest.
 * @param {number|null|undefined} requested Client-supplied number
 * @param {number} latestSequenceNumber Highest sequence number in the conversation
 * @returns {number}
 * @throws {Error} INVALID_SEQUENCE_NUMBER when the request is not a whole number, 0 or more
 */
function resolveSeenSequenceNumber(requested, latestSequenceNumber) {
  if (requested === null || requested === undefined) {
    return latestSequenceNumber;
  }
  if (!Number.isInteger(requested) || requested < 0) {
    throw new Error(ERROR.MESSAGE.INVALID_SEQUENCE_NUMBER);
  }
  return Math.min(requested, latestSequenceNumber);
}

/**
 * The last read sequence number of a read-status row, 0 when there is none.
 * @param {object|null|undefined} readStatus The user's read-status row
 * @returns {number}
 */
function getLastReadSequenceNumber(readStatus) {
  const lastRead = readStatus?.lastReadSequenceNumber;
  return typeof lastRead === "number" && !Number.isNaN(lastRead) ? lastRead : 0;
}

/**
 * True when the user owns the SRF and has submission_request:view own or all scope.
 * @param {UserScope} viewScope The user's submission_request:view scope
 * @param {string} userID The user's ID
 * @param {string|null|undefined} applicantID The SRF's applicant
 * @returns {boolean}
 */
function isSrfOwner(viewScope, userID, applicantID) {
  return (
    Boolean(applicantID) &&
    userID === applicantID &&
    !viewScope.isNoneScope() &&
    (viewScope.isOwnScope() || viewScope.isAllScope())
  );
}

/**
 * True when the user has submission_request:review all scope (none scope is a denial).
 * @param {UserScope} reviewScope The user's submission_request:review scope
 * @returns {boolean}
 */
function isSrfReviewer(reviewScope) {
  return !reviewScope.isNoneScope() && reviewScope.isAllScope();
}

/**
 * True when the user's submission_request:view scope lets them see the SRF: all scope, or own scope
 * when they are the applicant.
 * @param {UserScope} viewScope The user's submission_request:view scope
 * @param {string} userID The user's ID
 * @param {string|null|undefined} applicantID The SRF's applicant
 * @returns {boolean}
 */
function hasSrfViewAccess(viewScope, userID, applicantID) {
  if (viewScope.isNoneScope()) {
    return false;
  }
  if (viewScope.isAllScope()) {
    return true;
  }
  return viewScope.isOwnScope() && Boolean(applicantID) && userID === applicantID;
}

/**
 * True when the user can read the SRF conversation: a reviewer, or anyone with view access to the
 * SRF (which includes the owner).
 * @param {UserScope} viewScope The user's submission_request:view scope
 * @param {UserScope} reviewScope The user's submission_request:review scope
 * @param {string} userID The user's ID
 * @param {string|null|undefined} applicantID The SRF's applicant
 * @returns {boolean}
 */
function canReadSrf(viewScope, reviewScope, userID, applicantID) {
  return isSrfReviewer(reviewScope) || hasSrfViewAccess(viewScope, userID, applicantID);
}

class MessageService {
  // Pure helpers exposed on the instance so a caller or test can replace them on one service.
  _parsePagination = parsePagination;

  _getSendState = getSendState;

  _isViewed = isViewed;

  _toMessageResponse = toMessageResponse;

  _resolveSeenSequenceNumber = resolveSeenSequenceNumber;

  _getLastReadSequenceNumber = getLastReadSequenceNumber;

  _canReadSrf = canReadSrf;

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
    // Permission was checked just above, so the only reasons left are the conversation's status.
    const { canSend, readOnlyReason } = this._getSendState(conversationType, target, true);
    if (!canSend) {
      throw new Error(readOnlyReason);
    }

    const message = await this.messageDAO.createMessage({
      conversationType,
      conversationID,
      senderID: userInfo._id,
      messageContent,
      sentAt: getCurrentTime(),
    });

    await this._recordReadStatus(conversationType, target, message);
    return {
      ...message,
      senderName: userInfo.fullName?.trim() || formatName(userInfo),
      viewed: true,
      attachments: [],
    };
  }

  /**
   * GraphQL resolver for getMessages. Returns one page of a conversation's messages, oldest first,
   * with the total, the caller's unread count and whether the caller can send now.
   * @param {{ conversationType: string, conversationID: string, first?: number, offset?: number }} params GraphQL arguments
   * @param {object} context GraphQL context with userInfo
   * @returns {Promise<{ total: number, unreadCount: number, canSend: boolean, readOnlyReason: string|null, srfSequenceNumber: number|null, messages: object[] }>}
   * @throws {Error} When the session is not initialized, messaging is off, the pagination is invalid,
   *   or the conversation does not exist or the caller cannot read it (same error for both)
   */
  async getMessages(params, context) {
    verifySession(context).verifyInitialized();
    const { userInfo } = context;
    const { conversationType, conversationID, first, offset } = params || {};
    await this._verifyEnabled(conversationType);
    const page = this._parsePagination(first, offset);
    const { target, hasSendPermission } = await this._authorizeRead(
      userInfo,
      conversationType,
      conversationID
    );

    const [messages, total, readStatus] = await Promise.all([
      this.messageDAO.listByConversation(conversationType, conversationID, page),
      this.messageDAO.countByConversation(conversationType, conversationID),
      this.messageReadStatusDAO.findByUserAndConversation(
        userInfo._id,
        conversationType,
        conversationID
      ),
    ]);
    const names = await this._loadSenderNames(messages.map((m) => m.senderID));
    const { canSend, readOnlyReason } = this._getSendState(
      conversationType,
      target,
      hasSendPermission
    );
    const unreadCount = await this._loadUnreadCount(
      conversationType,
      conversationID,
      userInfo._id,
      readStatus
    );
    const responses = messages.map((m) =>
      this._toMessageResponse(
        m,
        names.get(m.senderID) ?? null,
        this._isViewed(m, userInfo._id, readStatus)
      )
    );
    const srfSequenceNumber =
      conversationType === CONVERSATION_TYPE.SRF ? (target.sequenceNumber ?? null) : null;
    return { total, unreadCount, canSend, readOnlyReason, srfSequenceNumber, messages: responses };
  }

  /**
   * GraphQL resolver for getMessageByID. Returns one message when the caller can read its conversation.
   * @param {{ _id: string }} params GraphQL arguments
   * @param {object} context GraphQL context with userInfo
   * @returns {Promise<object>} The message with senderName, viewed and attachments
   * @throws {Error} When the session is not initialized, the ID is missing, messaging is off for every
   *   type, or the message does not exist, its type's messaging is off, or the caller cannot read its
   *   conversation (same error for those three)
   */
  async getMessageByID(params, context) {
    verifySession(context).verifyInitialized();
    const { userInfo } = context;
    await this._verifyAnyEnabled();
    const message = await this.getMessage(params?._id);
    if (!message) {
      throw new Error(ERROR.MESSAGE.INVALID_PERMISSION);
    }
    const { conversationType, conversationID } = message;
    // Reported like a missing message, so the error does not reveal that the ID exists.
    if (!(await this._isEnabled(conversationType))) {
      throw new Error(ERROR.MESSAGE.INVALID_PERMISSION);
    }
    await this._authorizeRead(userInfo, conversationType, conversationID);
    const readStatus = await this.messageReadStatusDAO.findByUserAndConversation(
      userInfo._id,
      conversationType,
      conversationID
    );
    const names = await this._loadSenderNames([message.senderID]);
    return this._toMessageResponse(
      message,
      names.get(message.senderID) ?? null,
      this._isViewed(message, userInfo._id, readStatus)
    );
  }

  /**
   * GraphQL resolver for markMessagesViewed. Marks a conversation read up to a sequence number
   * (default: all) for the caller.
   * @param {{ conversationType: string, conversationID: string, latestSeenSequenceNumber?: number }} params GraphQL arguments
   * @param {object} context GraphQL context with userInfo
   * @returns {Promise<number>} Messages from other users newly marked as viewed
   * @throws {Error} When the session is not initialized, messaging is off, the caller cannot read the
   *   conversation, or the sequence number is invalid
   */
  async markMessagesViewed(params, context) {
    verifySession(context).verifyInitialized();
    const { userInfo } = context;
    const { conversationType, conversationID, latestSeenSequenceNumber } = params || {};
    await this._verifyEnabled(conversationType);
    await this._authorizeRead(userInfo, conversationType, conversationID);
    const readStatus = await this.messageReadStatusDAO.findByUserAndConversation(
      userInfo._id,
      conversationType,
      conversationID
    );
    if (!readStatus) {
      return 0;
    }
    const latest = await this.messageDAO.getLatestSequenceNumber(conversationType, conversationID);
    const resolved = this._resolveSeenSequenceNumber(latestSeenSequenceNumber, latest);
    // The previous mark comes from the write itself, so concurrent calls never count the same
    // messages twice.
    const { found, previousLastReadSequenceNumber: previous } =
      await this.messageReadStatusDAO.markRead(
        userInfo._id,
        conversationType,
        conversationID,
        resolved,
        getCurrentTime()
      );
    if (!found || resolved <= previous) {
      return 0;
    }
    return this.messageDAO.countUnreadInRange(
      conversationType,
      conversationID,
      userInfo._id,
      previous,
      resolved
    );
  }

  /**
   * GraphQL resolver for getUnreadMessageSummary. Whether the caller has an unread message in a
   * conversation they can still read; this is the login indicator. getUnreadMessages says which
   * conversations and messages.
   * @param {object} params GraphQL arguments (none)
   * @param {object} context GraphQL context with userInfo
   * @returns {Promise<{ hasUnread: boolean }>}
   */
  async getUnreadMessageSummary(params, context) {
    verifySession(context).verifyInitialized();
    return { hasUnread: await this._hasUnreadConversation(context.userInfo) };
  }

  /**
   * GraphQL resolver for getUnreadMessages. One page of the caller's unread messages across all
   * conversations, newest first, with the exact total.
   * @param {{ first?: number, offset?: number }} params GraphQL arguments
   * @param {object} context GraphQL context with userInfo
   * @returns {Promise<{ total: number, messages: object[] }>}
   * @throws {Error} When the session is not initialized or the pagination is invalid
   */
  async getUnreadMessages(params, context) {
    verifySession(context).verifyInitialized();
    const { userInfo } = context;
    const page = this._parsePagination(params?.first, params?.offset);
    const conversations = await this._loadUnreadConversations(userInfo);
    if (conversations.length === 0) {
      return { total: 0, messages: [] };
    }
    const scopes = conversations.map(
      ({ conversationType, conversationID, afterSequenceNumber }) => ({
        conversationType,
        conversationID,
        afterSequenceNumber,
      })
    );
    const [total, messages] = await Promise.all([
      this.messageDAO.countUnreadForConversations(userInfo._id, scopes),
      this.messageDAO.listUnreadForUser(userInfo._id, scopes, page),
    ]);
    const names = await this._loadSenderNames(messages.map((m) => m.senderID));
    return {
      total,
      messages: messages.map((m) =>
        this._toMessageResponse(m, names.get(m.senderID) ?? null, false)
      ),
    };
  }

  /**
   * The caller's conversations that have unread messages, before any access check. Every
   * read-status row of a type whose messaging is on is a candidate, whatever its `viewed` flag or
   * sequence numbers say, and the messages decide which of them have unread ones. This way a row
   * left stale by a failed read-status write cannot hide a conversation.
   * @param {object} user Session user
   * @returns {Promise<{ conversationType: string, conversationID: string, afterSequenceNumber: number }[]>}
   *   afterSequenceNumber is the last message the user has read
   */
  async _findUnreadConversations(user) {
    const rows = (await this.messageReadStatusDAO.listByUser(user._id)) ?? [];
    const types = [...new Set(rows.map((row) => row.conversationType))];
    const enabledTypes = new Set();
    await Promise.all(
      types.map(async (type) => {
        if (await this._isEnabled(type)) {
          enabledTypes.add(type);
        }
      })
    );
    const scopes = rows
      .filter((row) => enabledTypes.has(row.conversationType))
      .map((row) => ({
        conversationType: row.conversationType,
        conversationID: row.conversationID,
        afterSequenceNumber: this._getLastReadSequenceNumber(row),
      }));
    if (scopes.length === 0) {
      return [];
    }
    const found = (await this.messageDAO.listConversationsWithUnread(user._id, scopes)) ?? [];
    const afterByConversation = new Map(
      scopes.map(({ conversationType, conversationID, afterSequenceNumber }) => [
        `${conversationType}:${conversationID}`,
        afterSequenceNumber,
      ])
    );
    return found.map(({ conversationType, conversationID }) => ({
      conversationType,
      conversationID,
      afterSequenceNumber: afterByConversation.get(`${conversationType}:${conversationID}`),
    }));
  }

  /**
   * The caller's conversations with unread messages that they can still read. A conversation whose
   * access check fails is logged and left out.
   * @param {object} user Session user
   * @returns {Promise<{ conversationType: string, conversationID: string, afterSequenceNumber: number }[]>}
   */
  async _loadUnreadConversations(user) {
    const found = await this._findUnreadConversations(user);
    if (found.length === 0) {
      return [];
    }
    const readable = await this._filterReadableConversations(user, found);
    return found.filter((_, index) => readable[index]);
  }

  /**
   * True when the caller has unread messages in at least one conversation they can still read.
   * Access is checked a slice of conversations at a time and stops at the first slice with a
   * readable one, so a typical user costs one small check.
   * @param {object} user Session user
   * @returns {Promise<boolean>}
   */
  async _hasUnreadConversation(user) {
    const found = await this._findUnreadConversations(user);
    // Each slice is checked only after the previous one had no readable conversation
    const hasReadableFrom = async (start) => {
      if (start >= found.length) {
        return false;
      }
      const slice = found.slice(start, start + UNREAD_ACCESS_CHECK_BATCH_SIZE);
      const readable = await this._filterReadableConversations(user, slice);
      return readable.includes(true) || hasReadableFrom(start + UNREAD_ACCESS_CHECK_BATCH_SIZE);
    };
    return hasReadableFrom(0);
  }

  /**
   * Whether the user can read each conversation, in entry order. SRF conversations are checked
   * together and so are Data Submission conversations: each type looks up the user's scopes once and
   * reads its records in one query. A failed check is logged and its conversations count as unreadable.
   * @param {object} user Session user
   * @param {{ conversationType: string, conversationID: string }[]} entries Conversations to check
   * @returns {Promise<boolean[]>}
   */
  async _filterReadableConversations(user, entries) {
    const idsOfType = (type) =>
      entries
        .filter((entry) => entry.conversationType === type)
        .map((entry) => entry.conversationID);
    const readableOfType = async (type, label, check) => {
      const ids = idsOfType(type);
      if (ids.length === 0) {
        return new Set();
      }
      try {
        return await check(user, ids);
      } catch (error) {
        console.error(`Failed to check access to ${label} conversations with unread messages:`, {
          error: error.message,
          conversationCount: ids.length,
        });
        return new Set();
      }
    };
    const [readableSrfIDs, readableSubmissionIDs] = await Promise.all([
      readableOfType(CONVERSATION_TYPE.SRF, "SRF", (u, ids) =>
        this._readableSrfConversations(u, ids)
      ),
      readableOfType(CONVERSATION_TYPE.DATA_SUBMISSION, "Data Submission", (u, ids) =>
        this._readableSubmissionConversations(u, ids)
      ),
    ]);
    return entries.map((entry) =>
      entry.conversationType === CONVERSATION_TYPE.SRF
        ? readableSrfIDs.has(entry.conversationID)
        : readableSubmissionIDs.has(entry.conversationID)
    );
  }

  /**
   * The SRF conversations the user can read, out of the given ones. Looks up the user's SRF view and
   * review scopes once and the SRF owners in one read; SRFs that no longer exist are left out.
   * @param {object} user Session user
   * @param {string[]} conversationIDs SRF (application revision) IDs
   * @returns {Promise<Set<string>>}
   */
  async _readableSrfConversations(user, conversationIDs) {
    if (!conversationIDs?.length) {
      return new Set();
    }
    const [viewScopes, reviewScopes] = await Promise.all([
      this._getPermissionScope(user, SUBMISSION_REQUEST.VIEW),
      this._getPermissionScope(user, SUBMISSION_REQUEST.REVIEW),
    ]);
    const viewScope = UserScope.create(viewScopes);
    const reviewScope = UserScope.create(reviewScopes);
    const viewCanGrant =
      !viewScope.isNoneScope() && (viewScope.isAllScope() || viewScope.isOwnScope());
    if (!viewCanGrant && !isSrfReviewer(reviewScope)) {
      return new Set();
    }
    const applicants = await this.applicationService.getConversationApplicants(conversationIDs);
    return new Set(
      conversationIDs.filter(
        (id) =>
          applicants.has(id) &&
          this._canReadSrf(viewScope, reviewScope, user?._id, applicants.get(id))
      )
    );
  }

  /**
   * The Data Submission conversations the user can read, out of the given ones. Reads the
   * submissions in one query, with only the fields the access check uses, and shares one scope
   * lookup per permission across all of them. Submissions that no longer exist are left out. A check
   * that throws is logged and leaves out only its own submission.
   * @param {object} user Session user
   * @param {string[]} conversationIDs Data Submission IDs
   * @returns {Promise<Set<string>>}
   * @throws {Error} When the submissions cannot be read
   */
  async _readableSubmissionConversations(user, conversationIDs) {
    if (!conversationIDs?.length) {
      return new Set();
    }
    const submissions =
      (await this.submissionDAO.findMany(
        { _id: { $in: [...new Set(conversationIDs)] } },
        {
          projection: { _id: 1, submitterID: 1, studyID: 1, dataCommons: 1, collaborators: 1 },
        }
      )) ?? [];
    const memo = new Map();
    const readable = await Promise.all(
      submissions.map(async (submission) => {
        try {
          return (
            (await this._canReadTarget(
              user,
              CONVERSATION_TYPE.DATA_SUBMISSION,
              submission,
              memo
            )) === true
          );
        } catch (error) {
          console.error("Failed to check access to a Data Submission conversation:", {
            error: error.message,
            conversationID: submission._id,
          });
          return false;
        }
      })
    );
    return new Set(
      submissions.filter((_, index) => readable[index]).map((submission) => submission._id)
    );
  }

  /**
   * The user's scopes for a permission. With a memo, each permission is looked up once and the
   * result reused; a memo must only ever hold one user's scopes and should live for one check.
   * @param {object} user User whose scopes are resolved
   * @param {string} permission Permission name
   * @param {Map<string, Promise<object[]>>} [memo] Lookups already made for this user
   * @returns {Promise<object[]>}
   */
  async _getPermissionScope(user, permission, memo) {
    if (!memo) {
      return this.authorizationService.getPermissionScope(user, permission);
    }
    if (!memo.has(permission)) {
      memo.set(permission, this.authorizationService.getPermissionScope(user, permission));
    }
    return memo.get(permission);
  }

  /**
   * True when the user can read a conversation whose target is already loaded: anyone who can send,
   * plus users with view access.
   * @param {object} user Session user
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {object|null|undefined} target SRF conversation target or Data Submission document
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>} false when there is no target
   */
  async _canReadTarget(user, conversationType, target, memo) {
    if (!target) {
      return false;
    }
    if (await this._canSend(user, conversationType, target, memo)) {
      return true;
    }
    return this._hasViewPermission(user, conversationType, target, memo);
  }

  /**
   * True when messaging is on for the conversation type. An unknown type is off.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @returns {Promise<boolean>}
   */
  async _isEnabled(conversationType) {
    if (!Object.hasOwn(MESSAGING_FEATURE_FLAG, conversationType)) {
      return false;
    }
    return (
      (await this.configurationService.isFeatureEnabled(
        MESSAGING_FEATURE_FLAG[conversationType]
      )) === true
    );
  }

  /**
   * Rejects the call when messaging is switched off for every conversation type. Used before the
   * conversation type is known.
   * @returns {Promise<void>}
   * @throws {Error} FEATURE_DISABLED when no conversation type has messaging on
   */
  async _verifyAnyEnabled() {
    const enabled = await Promise.all(
      Object.keys(MESSAGING_FEATURE_FLAG).map((type) => this._isEnabled(type))
    );
    if (!enabled.includes(true)) {
      throw new Error(ERROR.MESSAGE.FEATURE_DISABLED);
    }
  }

  /**
   * Loads the conversation and checks that the user may read it: anyone who can send, plus users
   * with view access.
   * @param {object} user Session user
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission ID
   * @returns {Promise<{ target: object, hasSendPermission: boolean }>}
   * @throws {Error} INVALID_PERMISSION when the conversation does not exist or the user cannot read it
   */
  async _authorizeRead(user, conversationType, conversationID) {
    const target = await this._loadConversationTarget(conversationType, conversationID);
    if (!target) {
      throw new Error(ERROR.MESSAGE.INVALID_PERMISSION);
    }
    const memo = new Map();
    if (await this._canSend(user, conversationType, target, memo)) {
      return { target, hasSendPermission: true };
    }
    if (!(await this._hasViewPermission(user, conversationType, target, memo))) {
      throw new Error(ERROR.MESSAGE.INVALID_PERMISSION);
    }
    return { target, hasSendPermission: false };
  }

  /**
   * True when the user has view access to the conversation.
   * @param {object} user Session user
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {object} target SRF conversation target or Data Submission document
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>}
   */
  async _hasViewPermission(user, conversationType, target, memo) {
    if (conversationType === CONVERSATION_TYPE.SRF) {
      return this._checkViewMessagePermissions(user, target.applicantID, memo);
    }
    return this._canViewSubmission(user, target, memo);
  }

  /**
   * True when the user's submission_request:view scope lets them see the SRF: all scope, or own
   * scope when they are the applicant.
   * @param {object} user Session user
   * @param {string} applicantID The SRF's applicant
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>}
   */
  async _checkViewMessagePermissions(user, applicantID, memo) {
    const viewScope = UserScope.create(
      await this._getPermissionScope(user, SUBMISSION_REQUEST.VIEW, memo)
    );
    return hasSrfViewAccess(viewScope, user?._id, applicantID);
  }

  /**
   * Number of messages from other users after the last one the user read. Counted from the messages
   * rather than the read-status row, which can be stale when a read-status write failed.
   * A user without a read-status row has nothing unread.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission ID
   * @param {string} userID Caller's user ID
   * @param {object|null} readStatus The user's read-status row for the conversation
   * @returns {Promise<number>}
   */
  async _loadUnreadCount(conversationType, conversationID, userID, readStatus) {
    if (!readStatus) {
      return 0;
    }
    return this.messageDAO.countUnreadForUser(
      conversationType,
      conversationID,
      userID,
      this._getLastReadSequenceNumber(readStatus)
    );
  }

  /**
   * Display names of message senders. Users not found are left out of the Map.
   * @param {string[]} senderIDs Sender IDs; empty values and repeats are ignored
   * @returns {Promise<Map<string, string|null>>}
   */
  async _loadSenderNames(senderIDs) {
    const ids = [...new Set(senderIDs.filter(Boolean))];
    const names = new Map();
    if (ids.length === 0) {
      return names;
    }
    const users = await this.userDAO.findManyByIds(ids);
    users
      .filter((user) => user && ids.includes(user._id))
      .forEach((user) => {
        names.set(user._id, user.fullName?.trim() || formatName(user) || null);
      });
    return names;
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
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>}
   */
  async _canSend(user, conversationType, target, memo) {
    if (conversationType === CONVERSATION_TYPE.SRF) {
      return this._checkSendMessagePermissions(user, target.applicantID, memo);
    }
    return this._checkSendMessagePermissionsForSubmission(user, target, memo);
  }

  /**
   * Checks whether the user is authorized to send a message as the owner or a reviewer.
   * @param user {{_id: string, role: string, permissions: string[], studies: {_id: string}[], dataCommons: string[]}} - the current user
   * @param applicantID {string} - the applicant the message concerns
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>} true if the user has permission to send a message, false otherwise
   */
  async _checkSendMessagePermissions(user, applicantID, memo) {
    const viewScope = UserScope.create(
      await this._getPermissionScope(user, SUBMISSION_REQUEST.VIEW, memo)
    );
    if (isSrfOwner(viewScope, user?._id, applicantID)) {
      return true;
    }
    const reviewScope = UserScope.create(
      await this._getPermissionScope(user, SUBMISSION_REQUEST.REVIEW, memo)
    );
    return isSrfReviewer(reviewScope);
  }

  /**
   * Checks whether the user may send to a Data Submission conversation: the owner with view
   * access, a collaborator with edit access, or a user whose data_submission:review scope covers it.
   * Users with only data_submission:view cannot send.
   * @param {object} user Session user
   * @param {object} submission Data Submission document
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>}
   */
  async _checkSendMessagePermissionsForSubmission(user, submission, memo) {
    if (!user?._id || !submission) {
      return false;
    }
    if (
      submission.submitterID === user._id &&
      (await this._canViewSubmission(user, submission, memo))
    ) {
      return true;
    }
    const editableCollaboratorIDs = Collaborators.createCollaborators(
      submission.collaborators
    ).getEditableCollaboratorIDs();
    if (editableCollaboratorIDs.includes(user._id) && collaboratorCanEdit(user, submission)) {
      return true;
    }
    return this._hasSubmissionScope(user, DATA_SUBMISSION.REVIEW, submission, memo);
  }

  /**
   * True when the user's data_submission:view scope covers the submission.
   * @param {object} user User with _id, role, permissions, studies and dataCommons
   * @param {object} submission Data Submission document
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>}
   */
  async _canViewSubmission(user, submission, memo) {
    return this._hasSubmissionScope(user, DATA_SUBMISSION.VIEW, submission, memo);
  }

  /**
   * True when the user's scope for a data_submission permission is not none and covers the submission.
   * @param {object} user User with _id, role, permissions, studies and dataCommons
   * @param {string} permission DATA_SUBMISSION permission name
   * @param {object} submission Data Submission document
   * @param {Map} [memo] Scope lookups already made for this user in the current check
   * @returns {Promise<boolean>}
   */
  async _hasSubmissionScope(user, permission, submission, memo) {
    const normalizedUser = { ...user, studies: toStudyObjects(user.studies) };
    const scope = UserScope.create(
      await this._getPermissionScope(normalizedUser, permission, memo)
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

  /**
   * Loads one message by ID.
   * @param {string} messageID Message _id
   * @returns {Promise<object|null>} null when no message has the ID
   * @throws {Error} INVALID_MESSAGE_ID when the ID is missing or not a string
   */
  async getMessage(messageID) {
    if (!messageID || typeof messageID !== "string") {
      throw new Error(ERROR.MESSAGE.INVALID_MESSAGE_ID);
    }
    return this.messageDAO.findById(messageID);
  }
}

module.exports = MessageService;

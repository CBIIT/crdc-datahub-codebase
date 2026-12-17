const APPLICATION_STATUS = require("./application-constants");
const ERROR = require("./error-constants");
const { FEATURE_FLAGS } = require("./feature-flag-constants");
const SUBMISSION_STATUS = require("./submission-constants");

const CONVERSATION_TYPE = Object.freeze({
  SRF: "SRF",
  DATA_SUBMISSION: "DATA_SUBMISSION",
});

/** @type {readonly string[]} */
const CONVERSATION_TYPES = Object.freeze(Object.values(CONVERSATION_TYPE));

/**
 * The feature flag that turns messaging on for each conversation type.
 * @type {Readonly<Object<string, string>>}
 */
const MESSAGING_FEATURE_FLAG = Object.freeze({
  [CONVERSATION_TYPE.SRF]: FEATURE_FLAGS.SRF_MESSAGING,
  [CONVERSATION_TYPE.DATA_SUBMISSION]: FEATURE_FLAGS.DATA_SUBMISSION_MESSAGING,
});

/** Maximum message length in characters. */
const MESSAGE_CONTENT_MAX_LENGTH = 50000;

/**
 * URL schemes allowed in message links. Relative URLs are also allowed.
 * @type {readonly string[]}
 */
const MESSAGE_LINK_SCHEMES = Object.freeze(["http", "https", "mailto"]);

/**
 * URL schemes allowed in message images. Relative URLs are also allowed.
 * @type {readonly string[]}
 */
const MESSAGE_IMAGE_SCHEMES = Object.freeze(["http", "https"]);

/**
 * SRF statuses that accept new messages. New is excluded because an SRF must be saved first.
 * Approved is excluded here because it accepts messages only while conditions are pending; the
 * service checks that.
 * @type {readonly string[]}
 */
const SRF_MESSAGE_STATUSES = Object.freeze([
  APPLICATION_STATUS.IN_PROGRESS,
  APPLICATION_STATUS.INQUIRED,
  APPLICATION_STATUS.IN_REVISION,
  APPLICATION_STATUS.SUBMITTED,
  APPLICATION_STATUS.IN_REVIEW,
  APPLICATION_STATUS.REOPENED,
]);

/**
 * Data Submission statuses that no user action leads out of (submissionActionMap); conversations are
 * read-only in these. Every other status accepts messages.
 * @type {readonly string[]}
 */
const DATA_SUBMISSION_TERMINAL_STATUSES = Object.freeze([
  SUBMISSION_STATUS.COMPLETED,
  SUBMISSION_STATUS.ARCHIVED,
  SUBMISSION_STATUS.CANCELED,
  SUBMISSION_STATUS.DELETED,
]);

/** Most messages returned in one page. */
const MESSAGES_PAGE_SIZE_MAX = 100;

/**
 * How many conversations with unread messages are access-checked together when looking for the
 * first one the user can read. Keeps the common case to one small check and stops at the first
 * readable conversation.
 */
const UNREAD_ACCESS_CHECK_BATCH_SIZE = 20;

/**
 * Why the caller cannot send to a conversation they can read.
 * @type {Readonly<Object<string, string>>}
 */
const MESSAGE_READ_ONLY_REASON = Object.freeze({
  NOT_SAVED: ERROR.MESSAGE.NOT_SAVED,
  CLOSED: ERROR.MESSAGE.INVALID_STATE,
  VIEW_ONLY: "You have view-only access to this conversation.",
});

module.exports = {
  CONVERSATION_TYPE,
  MESSAGES_PAGE_SIZE_MAX,
  UNREAD_ACCESS_CHECK_BATCH_SIZE,
  MESSAGE_READ_ONLY_REASON,
  CONVERSATION_TYPES,
  MESSAGING_FEATURE_FLAG,
  MESSAGE_CONTENT_MAX_LENGTH,
  MESSAGE_LINK_SCHEMES,
  MESSAGE_IMAGE_SCHEMES,
  SRF_MESSAGE_STATUSES,
  DATA_SUBMISSION_TERMINAL_STATUSES,
};

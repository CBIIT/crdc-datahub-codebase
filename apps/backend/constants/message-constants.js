const APPLICATION_STATUS = require("./application-constants");
const SUBMISSION_STATUS = require("./submission-constants");

const CONVERSATION_TYPE = Object.freeze({
  SRF: "SRF",
  DATA_SUBMISSION: "DATA_SUBMISSION",
});

/** @type {readonly string[]} */
const CONVERSATION_TYPES = Object.freeze(Object.values(CONVERSATION_TYPE));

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

module.exports = {
  CONVERSATION_TYPE,
  CONVERSATION_TYPES,
  MESSAGE_CONTENT_MAX_LENGTH,
  MESSAGE_LINK_SCHEMES,
  MESSAGE_IMAGE_SCHEMES,
  SRF_MESSAGE_STATUSES,
  DATA_SUBMISSION_TERMINAL_STATUSES,
};

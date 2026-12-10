const CONVERSATION_TYPE = Object.freeze({
  SRF: "SRF",
  DATA_SUBMISSION: "DATA_SUBMISSION",
});

/** @type {readonly string[]} */
const CONVERSATION_TYPES = Object.freeze(Object.values(CONVERSATION_TYPE));

module.exports = { CONVERSATION_TYPE, CONVERSATION_TYPES };

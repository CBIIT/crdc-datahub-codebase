const FEATURE_FLAGS_CONFIG_TYPE = "FEATURE_FLAGS";

/**
 * The feature flags used to toggle features.
 *
 * @example await configurationService.isFeatureEnabled(FEATURE_FLAGS.MAINTENANCE_MODE);
 */
const FEATURE_FLAGS = Object.freeze({
  // Permanent
  MAINTENANCE_MODE: "isMaintenanceMode",
  CHATBOT: "isChatBotEnabled",

  // Release
  NETRIAS: "isNetriasEnabled",
  SRF_INQUIRE_WITHOUT_COMMENT: "isSRFInquireWithoutCommentEnabled_4007",
  SRF_MESSAGING: "isSRFMessagingEnabled_3896",
  DATA_SUBMISSION_MESSAGING: "isDataSubmissionMessagingEnabled_3897",
  SRF_IMPORT_RESET: "isSRFImportResetEnabled_3928",
});

/**
 * Every feature flag turned off.
 *
 * @type {Readonly<Object<string, boolean>>}
 */
const DEFAULT_FEATURE_FLAGS = Object.freeze(
  Object.fromEntries(Object.values(FEATURE_FLAGS).map((flag) => [flag, false]))
);

module.exports = Object.freeze({
  FEATURE_FLAGS_CONFIG_TYPE,
  FEATURE_FLAGS,
  DEFAULT_FEATURE_FLAGS,
});

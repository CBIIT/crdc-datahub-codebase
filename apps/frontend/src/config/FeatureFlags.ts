/**
 * The feature flags used to toggle features.
 */
export const FEATURE_FLAGS = Object.freeze({
  // Permanent
  MAINTENANCE_MODE: "isMaintenanceMode",
  CHATBOT: "isChatBotEnabled",

  // Release
  NETRIAS: "isNetriasEnabled",
  SRF_INQUIRE_WITHOUT_COMMENT: "isSRFInquireWithoutCommentEnabled_4007",
  SRF_MESSAGING: "isSRFMessagingEnabled_3896",
  DATA_SUBMISSION_MESSAGING: "isDataSubmissionMessagingEnabled_3897",
  SRF_IMPORT_RESET: "isSRFImportResetEnabled_3928",
} as const);

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[keyof typeof FEATURE_FLAGS];

export type FeatureFlags = Readonly<Record<FeatureFlagKey, boolean>>;

export const FEATURE_FLAG_KEYS: readonly FeatureFlagKey[] = Object.values(FEATURE_FLAGS);

/**
 * Every feature flag turned off.
 */
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = Object.freeze(
  Object.fromEntries(FEATURE_FLAG_KEYS.map((key) => [key, false]))
) as FeatureFlags;

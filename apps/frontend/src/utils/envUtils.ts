import { FEATURE_FLAG_KEYS, FeatureFlagKey, FeatureFlags } from "@/config/FeatureFlags";

import env from "../env";

import { isRecord } from "./jsonUtils";
import { Logger } from "./logger";

/**
 * A regular expression to match the release version from the build tag.
 *
 * @see {@link parseReleaseVersion} for a usage example.
 */
export const ReleaseRegex = /^(\d{1,4}\.\d{1,4}\.\d{1,4}).*/;

/**
 * Safely parse the release version from the environment variable.
 * If it is not set, return an empty string.
 *
 * @note This utility expects the current tag to be defined as `X.X.X.buildNumber`.
 * @note This is the version of the running build. The version displayed in the footer
 *   is read from the static content repository instead, see {@link useReleaseVersion}.
 * @see {@link AppEnv.VITE_FE_VERSION}
 * @returns The parsed release version or "N/A" if not set.
 */
export const parseReleaseVersion = (): string => {
  const { VITE_FE_VERSION } = env || {};

  if (!VITE_FE_VERSION || typeof VITE_FE_VERSION !== "string") {
    Logger.error("parseReleaseVersion: VITE_FE_VERSION is not set or is not a string");
    return "N/A";
  }

  if (!ReleaseRegex.test(VITE_FE_VERSION)) {
    Logger.error(
      `parseReleaseVersion: VITE_FE_VERSION is not in the expected format: ${VITE_FE_VERSION}`
    );
    return "N/A";
  }

  const splitVersion = VITE_FE_VERSION.match(ReleaseRegex);
  if (!splitVersion || splitVersion.length < 2 || !splitVersion[1]) {
    Logger.error(
      `parseReleaseVersion: Unable to get release version from build tag: ${VITE_FE_VERSION}`
    );
    return "N/A";
  }

  return splitVersion[1];
};

/**
 * Builds the URL of a static content document for the current deployment tier.
 *
 * @param path The path of the document within the static content repository.
 * @returns The URL to the document on the branch matching the deployment tier.
 * @note Logs an error and defaults to prod if the tier is missing or invalid.
 */
export const buildStaticContentUrl = (path: string): string => {
  const { VITE_DEV_TIER } = env || {};

  if (typeof VITE_DEV_TIER !== "string" || !/^[a-z0-9]+$/.test(VITE_DEV_TIER)) {
    Logger.error("buildStaticContentUrl: VITE_DEV_TIER is missing or invalid", { VITE_DEV_TIER });
    return `https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/prod/${path}`;
  }

  return `https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/${VITE_DEV_TIER}/${path}`;
};

/**
 * A utility to determine the correct base URL for the CRDC Data commons domain.
 *
 * @returns The base URL as a string.
 */
export const getCRDCBaseUrl = (): string => {
  const { VITE_DEV_TIER } = env || {};
  const lowerTiers: string[] = ["dev", "dev2", "qa", "qa2"];

  if (VITE_DEV_TIER && lowerTiers.includes(VITE_DEV_TIER.toLowerCase())) {
    return "https://datacommons-dev.cancer.gov/";
  }

  return "https://datacommons.cancer.gov/";
};

/**
 * Builds the complete set of feature flags.
 *
 * @param {unknown} rawFlags The raw flags returned by the API
 * @returns {FeatureFlags} A frozen object containing every feature flag
 */
export const resolveFeatureFlags = (rawFlags?: unknown): FeatureFlags => {
  const flags = isRecord(rawFlags) ? rawFlags : {};

  const entries = FEATURE_FLAG_KEYS.map((key): [FeatureFlagKey, boolean] => [
    key,
    flags[key] === true,
  ]);

  return Object.freeze(Object.fromEntries(entries)) as FeatureFlags;
};

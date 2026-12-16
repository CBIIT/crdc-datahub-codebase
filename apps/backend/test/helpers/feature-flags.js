/**
 * Turns on only the listed feature flags on a mocked configuration service. Every other flag is off.
 *
 * @example setEnabledFeatureFlags(mockConfigurationService, [FEATURE_FLAGS.SRF_MESSAGING]);
 * @param {object} configurationService The mocked configuration service
 * @param {string[]} [enabledFlags] The flags to turn on
 */
const setEnabledFeatureFlags = (configurationService, enabledFlags = []) => {
  configurationService.isFeatureEnabled = jest.fn(async (flag) => enabledFlags.includes(flag));
};

module.exports = { setEnabledFeatureFlags };

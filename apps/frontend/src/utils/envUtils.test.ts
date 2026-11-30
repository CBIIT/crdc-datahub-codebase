import * as utils from "./envUtils";

describe("parseReleaseVersion cases", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it("should return the correct version when VITE_FE_VERSION is valid", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: "3.1.0.472",
        },
      };
    });

    const { parseReleaseVersion } = await import("./envUtils");
    expect(parseReleaseVersion()).toBe("3.1.0");
  });

  it.each<[version: string, expected: string]>([
    // Real tags
    ["3.1.0", "3.1.0.405"],
    ["3.0.0", "3.0.0.402"],
    ["2.1.0", "2.1.0.339"],
    ["2.0.0", "2.0.0.213"],
    ["1.0.1", "1.0.1.180"],
    // Future proofing
    ["10.0.1", "10.0.1.1293"],
    ["24.19.11", "24.19.11.3456"],
    ["9999.0.9999", "9999.0.9999.9999"],
  ])(
    "should correctly parse the release version of %p from the value of %p",
    async (expected, version) => {
      vi.doMock("../env", async () => {
        const actual = await vi.importActual<typeof import("../env")>("../env");
        return {
          default: {
            ...actual.default,
            VITE_FE_VERSION: version,
          },
        };
      });

      const { parseReleaseVersion } = await import("./envUtils");
      expect(parseReleaseVersion()).toBe(expected);
    }
  );

  it("should return N/A when VITE_FE_VERSION is not set", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: undefined,
        },
      };
    });

    const { parseReleaseVersion } = await import("./envUtils");

    expect(parseReleaseVersion()).toBe("N/A");
  });

  it("should return N/A when VITE_FE_VERSION is not a string", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: 0 as unknown as string, // Mocking invalid type for test
        },
      };
    });
    const { parseReleaseVersion } = await import("./envUtils");

    expect(parseReleaseVersion()).toBe("N/A");
  });

  it("should return N/A when VITE_FE_VERSION is not in the expected format (1/3)", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: "invalid",
        },
      };
    });
    const { parseReleaseVersion } = await import("./envUtils");

    expect(parseReleaseVersion()).toBe("N/A");
  });

  it("should return N/A when VITE_FE_VERSION is not in the expected format (2/3)", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: "mvp-2.213",
        },
      };
    });
    const { parseReleaseVersion } = await import("./envUtils");

    expect(parseReleaseVersion()).toBe("N/A");
  });

  it("should return N/A when VITE_FE_VERSION is not in the expected format (3/3)", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: "test-branch.214",
        },
      };
    });
    const { parseReleaseVersion } = await import("./envUtils");

    expect(parseReleaseVersion()).toBe("N/A");
  });

  it("should return N/A when unable to get release version from build tag", async () => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_FE_VERSION: "0.0.0.000", // This is valid, but we want to force an error below
        },
      };
    });

    // NOTE: Vitest does not allow vi.spyOn combined with vi.doMock
    // so we must override the String.prototype.match method directly
    // eslint-disable-next-line no-extend-native
    String.prototype.match = vi.fn(() => null);

    const { parseReleaseVersion } = await import("./envUtils");

    expect(parseReleaseVersion()).toBe("N/A");
  });
});

describe("buildReleaseNotesUrl cases", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it.each([
    ["prod", "prod"],
    ["dev2", "dev2"],
    ["QA2", "qa2"],
    [" DEV2 ", "dev2"],
  ])("should select the matching branch for tier %s", async (tier, branch) => {
    vi.doMock("../env", () => ({
      default: { VITE_DEV_TIER: tier },
    }));

    const { buildReleaseNotesUrl } = await import("./envUtils");

    expect(buildReleaseNotesUrl()).toBe(
      `https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/${branch}/content/release-notes.md`
    );
  });

  it.each([undefined, "", "not-a-build-tag", "3.7.0.123"])(
    "should ignore the invalid application deployment tier %s",
    async (tier) => {
      vi.doMock("../env", () => ({
        default: { VITE_DEV_TIER: tier },
      }));
      const { Logger } = await import("./logger");
      vi.spyOn(Logger, "error").mockImplementation(() => {});

      const { buildReleaseNotesUrl } = await import("./envUtils");

      expect(buildReleaseNotesUrl()).toBe(
        "https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/prod/content/release-notes.md"
      );
    }
  );

  it.each([undefined, "", "   ", 0, "dev/../../prod", "dev?ref=prod", "dev-2"])(
    "should log an error and fall back to prod for missing or invalid tier %s",
    async (tier) => {
      vi.doMock("../env", () => ({ default: { VITE_DEV_TIER: tier } }));

      const { buildReleaseNotesUrl } = await import("./envUtils");
      const { Logger } = await import("./logger");
      const logError = vi.spyOn(Logger, "error").mockImplementation(() => {});

      expect(buildReleaseNotesUrl()).toBe(
        "https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/prod/content/release-notes.md"
      );
      expect(logError).toHaveBeenCalledWith(
        "buildReleaseNotesUrl: VITE_DEV_TIER is missing or invalid",
        { VITE_DEV_TIER: tier }
      );
    }
  );
});

describe("getCRDCBaseUrl cases", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it.each<[envValue: string | undefined, expectedUrl: string]>([
    // LOWER
    ["dev", "https://datacommons-dev.cancer.gov/"],
    ["dev2", "https://datacommons-dev.cancer.gov/"],
    ["qa", "https://datacommons-dev.cancer.gov/"],
    ["qa2", "https://datacommons-dev.cancer.gov/"],
    ["DEV", "https://datacommons-dev.cancer.gov/"],
    ["QA", "https://datacommons-dev.cancer.gov/"],
    // PROD
    ["stage", "https://datacommons.cancer.gov/"],
    ["prod", "https://datacommons.cancer.gov/"],
    [undefined, "https://datacommons.cancer.gov/"],
    ["", "https://datacommons.cancer.gov/"],
    ["invalid", "https://datacommons.cancer.gov/"],
  ])("should return the correct base URL for the tier '%s'", async (envValue, expectedUrl) => {
    vi.doMock("../env", async () => {
      const actual = await vi.importActual<typeof import("../env")>("../env");
      return {
        default: {
          ...actual.default,
          VITE_DEV_TIER: envValue,
        },
      };
    });

    const { getCRDCBaseUrl } = await import("./envUtils");
    expect(getCRDCBaseUrl()).toBe(expectedUrl);
  });
});

describe("resolveFeatureFlags cases", () => {
  it("should use the flags provided", () => {
    const flags = utils.resolveFeatureFlags({
      isMaintenanceMode: true,
      isChatBotEnabled: true,
      isNetriasEnabled: false,
    });

    expect(flags).toMatchObject({
      isMaintenanceMode: true,
      isChatBotEnabled: true,
      isNetriasEnabled: false,
    });
  });

  it("should turn off a flag omitted from the input", () => {
    const flags = utils.resolveFeatureFlags({ isMaintenanceMode: true, isChatBotEnabled: true });

    expect(flags).toMatchObject({ isNetriasEnabled: false });
  });

  it.each<unknown>(["true", 1, null])("should turn off a flag that is %j", (value) => {
    const flags = utils.resolveFeatureFlags({
      isMaintenanceMode: true,
      isChatBotEnabled: true,
      isNetriasEnabled: value,
    });

    expect(flags).toMatchObject({ isNetriasEnabled: false });
  });

  it.each<unknown>([null, undefined])(
    "should turn off every flag when the input is %j",
    (input) => {
      const flags = utils.resolveFeatureFlags(input);

      expect(flags).toEqual({
        isMaintenanceMode: false,
        isChatBotEnabled: false,
        isNetriasEnabled: false,
      });
    }
  );

  it("should ignore flags not registered in the feature flags config", () => {
    const flags = utils.resolveFeatureFlags({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
      isRetiredFlag: true,
    });

    expect(flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
  });

  it("should return a frozen object", () => {
    const flags = utils.resolveFeatureFlags({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });

    expect(Object.isFrozen(flags)).toBe(true);
  });
});

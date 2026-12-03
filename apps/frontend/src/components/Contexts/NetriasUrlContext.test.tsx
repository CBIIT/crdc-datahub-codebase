import { FC, useMemo } from "react";

import { DEFAULT_FEATURE_FLAGS } from "@/config/FeatureFlags";
import env from "@/env";
import { act, renderHook, waitFor } from "@/test-utils";
import { Logger } from "@/utils/logger";

import { FeatureFlagsContext, FeatureFlagsCtxState } from "./FeatureFlagsContext";
import { NetriasUrlProvider, useNetriasUrl } from "./NetriasUrlContext";

const mockFetch = vi.fn<typeof fetch>();
const netriasUrl = "https://netrias.example.org/check?source=crdc#start";

const TestParent: FC<{ enabled?: boolean; children: React.ReactNode }> = ({
  enabled = true,
  children,
}) => {
  const value = useMemo<FeatureFlagsCtxState>(
    () => ({
      status: "LOADED",
      flags: { ...DEFAULT_FEATURE_FLAGS, isNetriasEnabled: enabled },
    }),
    [enabled]
  );

  return (
    <FeatureFlagsContext.Provider value={value}>
      <NetriasUrlProvider>{children}</NetriasUrlProvider>
    </FeatureFlagsContext.Provider>
  );
};

describe("NetriasUrlContext", () => {
  let originalTier: AppEnv["VITE_DEV_TIER"];

  beforeEach(() => {
    originalTier = env.VITE_DEV_TIER;
    env.VITE_DEV_TIER = "dev2";
    mockFetch.mockReset();
    mockFetch.mockImplementation(() => Promise.resolve(new Response(` ${netriasUrl}\n`)));
    vi.stubGlobal("fetch", mockFetch);
    vi.spyOn(Logger, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    env.VITE_DEV_TIER = originalTier;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("should load the tier configuration and retain the URL across rerenders", async () => {
    const { result, rerender } = renderHook(() => useNetriasUrl(), { wrapper: TestParent });

    expect(result.current).toBeUndefined();
    expect(mockFetch).toHaveBeenCalledWith(
      "https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/dev2/config/netrias-url.txt",
      { signal: expect.any(AbortSignal) }
    );

    await waitFor(() => expect(result.current).toBe(netriasUrl));
    rerender();
    expect(result.current).toBe(netriasUrl);
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it("should wait for NETRIAS to be enabled before loading", async () => {
    let enabled = false;
    const { result, rerender } = renderHook(() => useNetriasUrl(), {
      wrapper: ({ children }) => <TestParent enabled={enabled}>{children}</TestParent>,
    });

    expect(result.current).toBeUndefined();
    expect(mockFetch).not.toHaveBeenCalled();
    enabled = true;
    rerender();
    await waitFor(() => expect(result.current).toBe(netriasUrl));
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it.each(["http://netrias.example.org", "ftp://netrias.example.org", "not a URL", ""])(
    "should log and reject an invalid HTTPS URL: %s",
    async (value) => {
      mockFetch.mockImplementation(() => Promise.resolve(new Response(value)));
      const { result } = renderHook(() => useNetriasUrl(), { wrapper: TestParent });

      await waitFor(() =>
        expect(Logger.error).toHaveBeenCalledWith(
          "NetriasUrlProvider: Unable to load the pre-submission check URL",
          expect.any(Error)
        )
      );
      expect(result.current).toBeUndefined();
    }
  );

  it.each(["network", "HTTP"])(
    "should log %s failures and leave the URL unavailable",
    async (failure) => {
      if (failure === "network") {
        mockFetch.mockRejectedValue(new Error("Network error"));
      } else {
        mockFetch.mockResolvedValue(new Response("Not found", { status: 404 }));
      }
      const { result } = renderHook(() => useNetriasUrl(), { wrapper: TestParent });

      await waitFor(() =>
        expect(Logger.error).toHaveBeenCalledWith(
          "NetriasUrlProvider: Unable to load the pre-submission check URL",
          expect.any(Error)
        )
      );
      expect(result.current).toBeUndefined();
    }
  );

  it("should cancel an unfinished request when unmounted without logging an error", async () => {
    mockFetch.mockImplementation(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          options.signal.addEventListener("abort", () => reject(new Error("Aborted")));
        })
    );
    const { unmount } = renderHook(() => useNetriasUrl(), { wrapper: TestParent });

    await act(async () => unmount());

    expect(Logger.error).not.toHaveBeenCalled();
  });
});

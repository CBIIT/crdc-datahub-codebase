import { renderHook, waitFor } from "@/test-utils";
import { Logger } from "@/utils";

import useReleaseVersion from "./useReleaseVersion";

vi.mock("../env", async () => {
  const actual = await vi.importActual<typeof import("../env")>("../env");
  return {
    ...actual,
    default: { ...actual.default, VITE_DEV_TIER: "dev2" },
  };
});

const versionUrl =
  "https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/dev2/config/version.json";

const mockResponse = (body: unknown, init: { ok?: boolean; status?: number } = {}) => ({
  ok: init.ok ?? true,
  status: init.status ?? 200,
  json: vi.fn().mockResolvedValue(body),
});

describe("useReleaseVersion", () => {
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse({ version: "3.7.2" }));
    logError = vi.spyOn(Logger, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should return N/A until the version has been retrieved", async () => {
    let resolve: (response: ReturnType<typeof mockResponse>) => void;
    global.fetch = vi.fn().mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );

    const { result } = renderHook(() => useReleaseVersion());

    expect(result.current).toBe("N/A");

    resolve(mockResponse({ version: "3.7.2" }));

    await waitFor(() => expect(result.current).toBe("3.7.2"));
    expect(logError).not.toHaveBeenCalled();
  });

  it("should fetch the version document for the tier", async () => {
    const { result } = renderHook(() => useReleaseVersion());

    await waitFor(() => expect(result.current).toBe("3.7.2"));
    expect(global.fetch).toHaveBeenCalledWith(versionUrl, {
      method: "GET",
      cache: "no-cache",
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    ["  3.7.2 \n", "3.7.2"],
    ["3.7.2.1", "3.7.2.1"],
    ["3.7.2-rc1", "3.7.2-rc1"],
    ["v3", "v3"],
    ["not a version", "not a version"],
  ])("should not enforce a version format for %j", async (version, expected) => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse({ version }));

    const { result } = renderHook(() => useReleaseVersion());

    await waitFor(() => expect(result.current).toBe(expected));
  });

  it.each<[description: string, body: unknown]>([
    ["an empty object", {}],
    ["a null document", null],
    ["an array document", [{ version: "3.7.2" }]],
    ["a string document", "3.7.2"],
    ["a null version", { version: null }],
    ["a numeric version", { version: 3 }],
    ["an object version", { version: { major: 3 } }],
    ["an empty version", { version: "" }],
    ["a blank version", { version: "  \n " }],
  ])("should stay N/A and log an error for %s", async (_, body) => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse(body));

    const { result } = renderHook(() => useReleaseVersion());

    await waitFor(() => expect(logError).toHaveBeenCalledTimes(1));
    expect(result.current).toBe("N/A");
  });

  it.each([204, 404, 429, 500, 503])(
    "should stay N/A and log an error for an HTTP %s response",
    async (status) => {
      global.fetch = vi
        .fn()
        .mockResolvedValue(mockResponse({ version: "3.7.2" }, { ok: status < 300, status }));

      const { result } = renderHook(() => useReleaseVersion());

      await waitFor(() => expect(logError).toHaveBeenCalledTimes(1));
      expect(result.current).toBe("N/A");
    }
  );

  it("should stay N/A and log an error if the document is not valid JSON", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token < in JSON")),
    });

    const { result } = renderHook(() => useReleaseVersion());

    await waitFor(() => expect(logError).toHaveBeenCalledTimes(1));
    expect(result.current).toBe("N/A");
  });

  it("should stay N/A and log an error if the request fails", async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const { result } = renderHook(() => useReleaseVersion());

    await waitFor(() => expect(logError).toHaveBeenCalledTimes(1));
    expect(result.current).toBe("N/A");
  });

  it("should only fetch once across re-renders", async () => {
    const { result, rerender } = renderHook(() => useReleaseVersion());

    await waitFor(() => expect(result.current).toBe("3.7.2"));
    rerender();
    rerender();

    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("should abort the request on unmount without logging an error", async () => {
    global.fetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(new DOMException("The request was aborted.", "AbortError"))
          );
        })
    );

    const { unmount } = renderHook(() => useReleaseVersion());
    const { signal } = vi.mocked(global.fetch).mock.calls[0][1];

    expect(signal.aborted).toBe(false);

    unmount();

    expect(signal.aborted).toBe(true);

    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(logError).not.toHaveBeenCalled();
  });
});

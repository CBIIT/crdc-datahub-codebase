import { InMemoryCache } from "@apollo/client";
import { MockedProvider, MockedResponse } from "@apollo/client/testing";

import { GET_FEATURE_FLAGS, Response as GetFeatureFlagsResp } from "@/graphql/getFeatureFlags";
import { renderHook, waitFor } from "@/test-utils";
import { Logger } from "@/utils/logger";

import { FeatureFlagsProvider, useFeatureFlag, useFeatureFlags } from "./FeatureFlagsContext";

vi.mock("@/utils/logger", () => ({
  Logger: {
    error: vi.fn(),
  },
}));

const allFlagsOnMock: MockedResponse<GetFeatureFlagsResp> = {
  request: { query: GET_FEATURE_FLAGS },
  result: {
    data: {
      getFeatureFlags: { isMaintenanceMode: true, isChatBotEnabled: true, isNetriasEnabled: true },
    },
  },
};

const onlyChatBotOnMock: MockedResponse<GetFeatureFlagsResp> = {
  request: { query: GET_FEATURE_FLAGS },
  result: {
    data: {
      getFeatureFlags: {
        isMaintenanceMode: false,
        isChatBotEnabled: true,
        isNetriasEnabled: false,
      },
    },
  },
};

const noFlagsMock: MockedResponse<GetFeatureFlagsResp> = {
  request: { query: GET_FEATURE_FLAGS },
  result: { data: { getFeatureFlags: null } },
};

const networkErrorMock: MockedResponse<GetFeatureFlagsResp> = {
  request: { query: GET_FEATURE_FLAGS },
  error: new Error("Network error"),
};

describe("FeatureFlagsContext > useFeatureFlags", () => {
  it("should throw an exception when used outside of a FeatureFlagsProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => {
      renderHook(() => useFeatureFlags());
    }).toThrow("useFeatureFlags cannot be used outside of the FeatureFlagsProvider component");

    consoleErrorSpy.mockRestore();
  });

  it("should keep every flag off while the flags are loading", () => {
    const { result } = renderHook(() => useFeatureFlags(), {
      wrapper: ({ children }) => (
        <MockedProvider mocks={[allFlagsOnMock]}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    expect(result.current).toEqual({
      status: "LOADING",
      flags: { isMaintenanceMode: false, isChatBotEnabled: false, isNetriasEnabled: false },
    });
  });

  it("should use the flags returned by the API", async () => {
    const { result } = renderHook(() => useFeatureFlags(), {
      wrapper: ({ children }) => (
        <MockedProvider mocks={[allFlagsOnMock]}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    await waitFor(() => expect(result.current.status).toBe("LOADED"));
    expect(result.current.flags).toEqual({
      isMaintenanceMode: true,
      isChatBotEnabled: true,
      isNetriasEnabled: true,
    });
  });

  it("should keep every flag off when the request fails", async () => {
    const { result } = renderHook(() => useFeatureFlags(), {
      wrapper: ({ children }) => (
        <MockedProvider mocks={[networkErrorMock]}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    await waitFor(() => expect(result.current.status).toBe("ERROR"));
    expect(result.current.flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
  });

  it("should turn every flag off when the request fails after flags were cached", async () => {
    const cache = new InMemoryCache({ addTypename: false });
    cache.writeQuery({
      query: GET_FEATURE_FLAGS,
      data: {
        getFeatureFlags: {
          isMaintenanceMode: true,
          isChatBotEnabled: true,
          isNetriasEnabled: true,
        },
      },
    });

    const { result } = renderHook(() => useFeatureFlags(), {
      wrapper: ({ children }) => (
        <MockedProvider cache={cache} mocks={[networkErrorMock]} addTypename={false}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    await waitFor(() => expect(result.current.status).toBe("ERROR"));
    expect(result.current.flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
  });

  it("should keep every flag off when the API returns no flags", async () => {
    const { result } = renderHook(() => useFeatureFlags(), {
      wrapper: ({ children }) => (
        <MockedProvider mocks={[noFlagsMock]}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    await waitFor(() => expect(result.current.status).toBe("ERROR"));
    expect(result.current.flags).toEqual({
      isMaintenanceMode: false,
      isChatBotEnabled: false,
      isNetriasEnabled: false,
    });
  });

  it("should log an error when the request fails", async () => {
    const { result } = renderHook(() => useFeatureFlags(), {
      wrapper: ({ children }) => (
        <MockedProvider mocks={[networkErrorMock]}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    await waitFor(() => expect(result.current.status).toBe("ERROR"));
    expect(Logger.error).toHaveBeenCalledWith(
      "FeatureFlagsProvider: Unable to fetch feature flags. Using defaults.",
      expect.any(Error)
    );
  });
});

describe("FeatureFlagsContext > useFeatureFlag", () => {
  it("should return the value of the requested flag", async () => {
    const { result } = renderHook(() => useFeatureFlag("isChatBotEnabled"), {
      wrapper: ({ children }) => (
        <MockedProvider mocks={[onlyChatBotOnMock]}>
          <FeatureFlagsProvider>{children}</FeatureFlagsProvider>
        </MockedProvider>
      ),
    });

    await waitFor(() => expect(result.current).toBe(true));
  });
});

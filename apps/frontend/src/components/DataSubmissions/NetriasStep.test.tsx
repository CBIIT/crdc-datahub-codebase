import React, { FC, useMemo } from "react";
import { axe } from "vitest-axe";

import {
  FeatureFlagsContext,
  FeatureFlagsCtxState,
} from "@/components/Contexts/FeatureFlagsContext";
import { NetriasUrlProvider } from "@/components/Contexts/NetriasUrlContext";
import { DEFAULT_FEATURE_FLAGS, FeatureFlags } from "@/config/FeatureFlags";
import { render } from "@/test-utils";

import NetriasStep from "./NetriasStep";

const netriasUrl = "https://netrias.example.org/check";
const mockFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockImplementation(() => Promise.resolve(new Response(netriasUrl)));
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

type TestParentProps = {
  flags?: Partial<FeatureFlags>;
  children: React.ReactNode;
};

const TestParent: FC<TestParentProps> = ({ flags = {}, children }) => {
  const value = useMemo<FeatureFlagsCtxState>(
    () => ({ status: "LOADED", flags: { ...DEFAULT_FEATURE_FLAGS, ...flags } }),
    [flags]
  );

  return (
    <FeatureFlagsContext.Provider value={value}>
      <NetriasUrlProvider>{children}</NetriasUrlProvider>
    </FeatureFlagsContext.Provider>
  );
};

describe("Accessibility", () => {
  it("should not have accessibility violations", async () => {
    const { container, findByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(await findByRole("link", { name: "Pre-Submission Check" })).toBeEnabled();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  it("should open the link in a new tab", async () => {
    const { findByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(await findByRole("link", { name: "Pre-Submission Check" })).toHaveAttribute(
      "target",
      "_blank"
    );
  });

  it("should prevent the new tab from accessing the opener or referrer", async () => {
    const { findByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(await findByRole("link", { name: "Pre-Submission Check" })).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    );
  });

  it("should have alternative text for the image", () => {
    const { getByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(getByRole("img")).toHaveAttribute("aria-label", "Netrias step star icon");
  });

  it("should disable the action until the URL is available", () => {
    mockFetch.mockImplementation(() => new Promise<Response>(() => {}));
    const { getByRole, queryByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(getByRole("button", { name: "Pre-Submission Check" })).toBeDisabled();
    expect(queryByRole("link", { name: "Pre-Submission Check" })).not.toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it("should display the Netrias step title", () => {
    const { getByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(getByRole("heading", { name: "Optional Pre-Submission check" })).toBeInTheDocument();
  });

  it("should describe the Netrias step description", () => {
    const { getByText } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(
      getByText(
        "The Pre-submission check is an optional activity to check whether your data meets CRDC data standards and uses the required controlled vocabulary, prior to starting the submission."
      )
    ).toBeInTheDocument();
  });

  it("should link to the pre-submission check", async () => {
    const { findByRole } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(await findByRole("link", { name: "Pre-Submission Check" })).toHaveAttribute(
      "href",
      netriasUrl
    );
  });

  it("should hide the Netrias step if the flag changes", async () => {
    const { container, findByRole, rerender } = render(
      <TestParent flags={{ isNetriasEnabled: true }}>
        <NetriasStep />
      </TestParent>
    );

    expect(await findByRole("link", { name: "Pre-Submission Check" })).toBeInTheDocument();

    rerender(
      <TestParent flags={{ isNetriasEnabled: false }}>
        <NetriasStep />
      </TestParent>
    );

    expect(container).toBeEmptyDOMElement();
  });
});

import { axe } from "vitest-axe";

import { FeatureFlagsContext } from "@/components/Contexts/FeatureFlagsContext";
import FeatureGate from "@/components/FeatureGate";
import { DEFAULT_FEATURE_FLAGS } from "@/config/FeatureFlags";
import { render, waitFor } from "@/test-utils";

import ChatBot from "./index";

const { mockLoadChatBot, mockChatBotModule } = vi.hoisted(() => {
  const mockLoadChatBot = vi.fn();

  const mockChatBotModule = () => {
    mockLoadChatBot();

    return { default: () => "Chat Controller" };
  };

  return { mockLoadChatBot, mockChatBotModule };
});

vi.mock("./Controller", mockChatBotModule);

const pageModules = { ChatBot, FeatureGate, FeatureFlagsContext };

const renderChatBot = (isEnabled: boolean, modules = pageModules) =>
  render(
    <modules.FeatureFlagsContext.Provider
      value={{ status: "LOADED", flags: { ...DEFAULT_FEATURE_FLAGS, isChatBotEnabled: isEnabled } }}
    >
      <modules.FeatureGate flag="isChatBotEnabled">
        <modules.ChatBot />
      </modules.FeatureGate>
    </modules.FeatureFlagsContext.Provider>
  );

const loadPageModules = async (): Promise<typeof pageModules> => {
  vi.resetModules();
  vi.doMock("./Controller", mockChatBotModule);
  mockLoadChatBot.mockClear();

  return {
    ChatBot: (await import("./index")).default,
    FeatureGate: (await import("@/components/FeatureGate")).default,
    FeatureFlagsContext: (await import("@/components/Contexts/FeatureFlagsContext"))
      .FeatureFlagsContext,
  };
};

describe("Accessibility", async () => {
  it("should have no accessibility violations", async () => {
    const { container } = render(<ChatBot />);

    await waitFor(async () => {
      expect(await axe(container)).toHaveNoViolations();
    });
  });
});

describe("Basic Functionality", () => {
  it("should render without crashing", () => {
    expect(() => render(<ChatBot />)).not.toThrow();
  });

  it("should show the chatbot", async () => {
    const { findByText } = render(<ChatBot />);

    expect(await findByText("Chat Controller")).toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it("should not download the chatbot code when the feature is off", async () => {
    const modules = await loadPageModules();

    const { queryByText } = renderChatBot(false, modules);

    expect(queryByText("Chat Controller")).not.toBeInTheDocument();
    expect(mockLoadChatBot).not.toHaveBeenCalled();
  });

  it("should download the chatbot code once the feature is on", async () => {
    const modules = await loadPageModules();

    const { findByText } = renderChatBot(true, modules);

    expect(await findByText("Chat Controller")).toBeInTheDocument();
    expect(mockLoadChatBot).toHaveBeenCalledTimes(1);
  });
});

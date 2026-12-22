import { render, renderHook } from "@/test-utils";

import { ChatBotProvider, useChatBotContext } from "./ChatBotContext";

describe("ChatBotContext > ChatBotProvider", () => {
  it("should render children without crashing", () => {
    const { getByText } = render(
      <ChatBotProvider>
        <div>Test Child</div>
      </ChatBotProvider>
    );

    expect(getByText("Test Child")).toBeInTheDocument();
  });

  it("should render with default props", () => {
    const { result } = renderHook(() => useChatBotContext(), {
      wrapper: ({ children }) => <ChatBotProvider>{children}</ChatBotProvider>,
    });

    expect(result.current.knowledgeBaseUrl).toBe("");
  });

  it("should render with custom knowledgeBaseUrl", () => {
    const { result } = renderHook(() => useChatBotContext(), {
      wrapper: ({ children }) => (
        <ChatBotProvider knowledgeBaseUrl="https://api.example.com/chat">
          {children}
        </ChatBotProvider>
      ),
    });

    expect(result.current.knowledgeBaseUrl).toBe("https://api.example.com/chat");
  });
});

describe("ChatBotContext > useChatBotContext", () => {
  it("should throw error when used outside provider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => {
      renderHook(() => useChatBotContext());
    }).toThrow("useChatBotContext must be used within ChatBotProvider");

    consoleErrorSpy.mockRestore();
  });

  it("should return context value when used inside provider", () => {
    const { result } = renderHook(() => useChatBotContext(), {
      wrapper: ({ children }) => (
        <ChatBotProvider knowledgeBaseUrl="https://test.com">{children}</ChatBotProvider>
      ),
    });

    expect(result.current).toEqual({ knowledgeBaseUrl: "https://test.com" });
  });

  it("should return same object reference when props don't change", () => {
    const { result, rerender } = renderHook(() => useChatBotContext(), {
      wrapper: ({ children }) => (
        <ChatBotProvider knowledgeBaseUrl="https://same.com">{children}</ChatBotProvider>
      ),
    });

    const firstValue = result.current;
    rerender();
    const secondValue = result.current;

    expect(firstValue).toBe(secondValue);
  });

  it("should return new object reference when knowledgeBaseUrl changes", () => {
    const Wrapper = ({ url, children }: { url: string; children: React.ReactNode }) => (
      <ChatBotProvider knowledgeBaseUrl={url}>{children}</ChatBotProvider>
    );

    const { result } = renderHook(() => useChatBotContext(), {
      wrapper: ({ children }) => <Wrapper url="https://first.com">{children}</Wrapper>,
    });

    const firstValue = result.current;

    const { result: result2 } = renderHook(() => useChatBotContext(), {
      wrapper: ({ children }) => <Wrapper url="https://second.com">{children}</Wrapper>,
    });

    expect(firstValue).not.toBe(result2.current);
    expect(result2.current.knowledgeBaseUrl).toBe("https://second.com");
  });
});

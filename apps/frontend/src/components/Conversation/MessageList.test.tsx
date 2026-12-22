import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";

import * as FloatingWindowModule from "@/components/FloatingWindow";
import { fireEvent, render } from "@/test-utils";

import MessageList from "./MessageList";

vi.mock("@/components/FloatingWindow", () => ({
  useFloatingWindowContext: vi.fn(),
}));

const mockUseFloatingWindowContext = vi.mocked(FloatingWindowModule.useFloatingWindowContext);

const defaultContext = {
  config: {
    height: { collapsed: 368, min: 368 },
    width: { default: 400, min: 400, expanded: 420 },
  },
  isFullscreen: false,
  windowRef: { current: null },
  heightPx: 600,
  widthPx: 384,
  x: 0,
  y: 0,
  isExpanded: true,
  isMinimized: false,
  isOpen: true,
  onDragStop: vi.fn(),
  onResizeStop: vi.fn(),
  onToggleExpand: vi.fn(),
  onToggleFullscreen: vi.fn(),
  onMinimize: vi.fn(),
  openWindow: vi.fn(),
  isConfirmingClose: false,
  onRequestClose: vi.fn(),
  onConfirmClose: vi.fn(),
  onCancelClose: vi.fn(),
};

describe("Accessibility", () => {
  beforeEach(() => {
    Element.prototype.scrollTo = vi.fn();
    vi.clearAllMocks();
    mockUseFloatingWindowContext.mockReturnValue(defaultContext);
  });

  it("should have no accessibility violations", async () => {
    const { container } = render(
      <MessageList scrollDependencies={[]}>
        <p>Message</p>
      </MessageList>
    );

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  beforeEach(() => {
    Element.prototype.scrollTo = vi.fn();
    vi.clearAllMocks();
    mockUseFloatingWindowContext.mockReturnValue(defaultContext);
  });

  it("should render its children", () => {
    const { getByText } = render(
      <MessageList scrollDependencies={[]}>
        <p>Message</p>
      </MessageList>
    );

    expect(getByText("Message")).toBeInTheDocument();
  });

  it("should smooth scroll to the bottom when a scroll dependency changes", () => {
    const { rerender } = render(<MessageList scrollDependencies={["a"]} />);
    vi.mocked(Element.prototype.scrollTo).mockClear();

    rerender(<MessageList scrollDependencies={["b"]} />);

    expect(Element.prototype.scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "smooth" })
    );
  });

  it("should not scroll when scroll dependencies are unchanged", () => {
    const { rerender } = render(<MessageList scrollDependencies={["a"]} />);
    vi.mocked(Element.prototype.scrollTo).mockClear();

    rerender(<MessageList scrollDependencies={["a"]} />);

    expect(Element.prototype.scrollTo).not.toHaveBeenCalled();
  });

  it("should scroll the conversation panel in fullscreen", () => {
    mockUseFloatingWindowContext.mockReturnValue({ ...defaultContext, isFullscreen: true });

    const { getByTestId } = render(
      <div data-testid="scroll-root" data-conversation-scroll-container="">
        <div>
          <MessageList scrollDependencies={[]} />
        </div>
      </div>
    );

    expect(Element.prototype.scrollTo).toHaveBeenCalled();
    expect(vi.mocked(Element.prototype.scrollTo).mock.contexts).toContain(
      getByTestId("scroll-root")
    );
  });

  it("shows a jump button away from the latest message and hides it when the bottom is reached", () => {
    const { getByText, getByRole, queryByRole } = render(
      <MessageList scrollDependencies={[]} showJumpToLatest>
        <p>Latest message</p>
      </MessageList>
    );
    const list = getByText("Latest message").parentElement.parentElement;
    Object.defineProperties(list, {
      scrollHeight: { value: 500 },
      clientHeight: { value: 200 },
    });
    const name = "Jump to latest message";

    list.scrollTop = 299.5;
    fireEvent.scroll(list);
    expect(queryByRole("button", { name })).not.toBeInTheDocument();

    list.scrollTop = 50;
    fireEvent.scroll(list);
    userEvent.click(getByRole("button", { name }));
    expect(Element.prototype.scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: "smooth" });

    list.scrollTop = 300;
    fireEvent.scroll(list);
    expect(queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("jumps to the end of the panel in fullscreen so the reply form is in view", () => {
    mockUseFloatingWindowContext.mockReturnValue({ ...defaultContext, isFullscreen: true });

    const { getByTestId, getByRole, getByText, queryByRole } = render(
      <div data-testid="scroll-root" data-conversation-scroll-container="">
        <div>
          <div>
            <MessageList scrollDependencies={[]} showJumpToLatest>
              <p>Latest message</p>
            </MessageList>
          </div>
        </div>
        <div>Composer</div>
      </div>
    );
    const panel = getByTestId("scroll-root");
    const content = getByText("Latest message").parentElement;
    Object.defineProperties(panel, {
      scrollHeight: { value: 900 },
      clientHeight: { value: 200 },
    });
    vi.spyOn(content, "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, 0, 400, 500 - panel.scrollTop)
    );
    panel.scrollTop = 100;
    fireEvent.scroll(panel);

    const name = "Jump to latest message";
    userEvent.click(getByRole("button", { name }));
    expect(Element.prototype.scrollTo).toHaveBeenLastCalledWith({ top: 900, behavior: "smooth" });
    expect(vi.mocked(Element.prototype.scrollTo).mock.contexts.at(-1)).toBe(panel);

    panel.scrollTop = 700;
    fireEvent.scroll(panel);
    expect(queryByRole("button", { name })).not.toBeInTheDocument();
  });
});

import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import { Box, IconButton, styled } from "@mui/material";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { useFloatingWindowContext } from "@/components/FloatingWindow";

const MessagesContainer = styled(Box, {
  shouldForwardProp: (prop) => prop !== "isExpanded" && prop !== "isFullscreen",
})<{ isExpanded?: boolean; isFullscreen?: boolean }>(({ isExpanded, isFullscreen }) => ({
  flex: isFullscreen ? "none" : 1,
  overflowY: isFullscreen ? "visible" : "auto",
  paddingInline: "24.5px",
  paddingTop: isExpanded ? "25px" : 0,
  marginTop: 0,
  marginRight: isFullscreen ? 0 : "10px",
  overscrollBehavior: "contain",
  ...(!isFullscreen && {
    "&::-webkit-scrollbar": {
      width: "7px",
    },
    "&::-webkit-scrollbar-track": {
      background: "transparent",
    },
    "&::-webkit-scrollbar-thumb": {
      background: "#7C7C7C",
      borderRadius: "4px",
    },
  }),
}));

const JumpControl = styled("div")({
  position: "sticky",
  bottom: 0,
  height: 0,
  display: "flex",
  justifyContent: "center",
});

const JumpButton = styled(IconButton)({
  position: "absolute",
  bottom: "12px",
  width: "40px",
  height: "40px",
  color: "#083A50",
  backgroundColor: "#FFFFFF",
  border: "1px solid #CCDCE3",
  boxShadow: "0 2px 6px rgba(8, 58, 80, 0.18)",
  opacity: 0,
  visibility: "hidden",
  pointerEvents: "none",
  transform: "translateY(8px)",
  transition: "opacity 160ms ease, transform 160ms ease, visibility 160ms",
  '&[aria-hidden="false"]': {
    opacity: 1,
    visibility: "visible",
    pointerEvents: "auto",
    transform: "translateY(0)",
    transitionDelay: "0ms",
  },
  "&:hover": {
    backgroundColor: "#DDF4F4",
  },
  "&.Mui-focusVisible": {
    outline: "2px solid #005EA2",
    outlineOffset: "2px",
  },
  "@media (prefers-reduced-motion: reduce)": {
    transition: "none",
  },
});

export type Props = {
  /**
   * Values that trigger a smooth scroll to the bottom when they change.
   */
  scrollDependencies: React.DependencyList;
  /**
   * Shows a control for returning to the latest message after scrolling up.
   */
  showJumpToLatest?: boolean;
  className?: string;
  /**
   * The list content.
   */
  children?: React.ReactNode;
};

/**
 * Scrollable message container that keeps the latest content in view.
 */
const MessageList = ({
  scrollDependencies,
  showJumpToLatest = false,
  className,
  children,
}: Props): JSX.Element => {
  const { isExpanded, isFullscreen } = useFloatingWindowContext();
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [canJumpToLatest, setCanJumpToLatest] = useState(false);

  /**
   * Gets the current scroll container based on view mode.
   */
  const getScrollContainer = useCallback((): HTMLElement | null => {
    const element = messagesContainerRef.current;
    if (!element) {
      return null;
    }

    if (isFullscreen) {
      return element.closest<HTMLElement>("[data-conversation-scroll-container]");
    }
    return element;
  }, [isFullscreen]);

  const getDistanceToLatest = useCallback(
    (container: HTMLElement, content: HTMLElement): number => {
      if (isFullscreen) {
        const viewportBottom =
          container.getBoundingClientRect().top + container.clientTop + container.clientHeight;
        return content.getBoundingClientRect().bottom - viewportBottom;
      }

      return container.scrollHeight - container.clientHeight - container.scrollTop;
    },
    [isFullscreen]
  );

  useEffect(() => {
    const container = getScrollContainer();
    if (!container) {
      return;
    }

    container.scrollTop = container.scrollHeight;
  }, [isFullscreen, isExpanded]);

  useEffect(() => {
    const container = getScrollContainer();
    if (!container) {
      return;
    }

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, scrollDependencies);

  useEffect(() => {
    const container = getScrollContainer();
    const content = contentRef.current;
    if (!showJumpToLatest || !container || !content) {
      return undefined;
    }

    const updateVisibility = () => setCanJumpToLatest(getDistanceToLatest(container, content) > 1);
    updateVisibility();
    container.addEventListener("scroll", updateVisibility, { passive: true });

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateVisibility);
      observer.observe(container);
      observer.observe(content);
    }

    return () => {
      container.removeEventListener("scroll", updateVisibility);
      observer?.disconnect();
    };
  }, [getDistanceToLatest, getScrollContainer, showJumpToLatest]);

  const jumpToLatest = (): void => {
    const container = getScrollContainer();
    if (!container) {
      return;
    }

    messagesContainerRef.current?.focus({ preventScroll: true });
    container.scrollTo({
      top: container.scrollHeight,
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };

  return (
    <MessagesContainer
      ref={messagesContainerRef}
      className={className}
      isExpanded={isExpanded}
      isFullscreen={isFullscreen}
      tabIndex={showJumpToLatest ? -1 : undefined}
    >
      {showJumpToLatest ? (
        <>
          <div ref={contentRef}>{children}</div>
          <JumpControl>
            <JumpButton
              aria-label="Jump to latest message"
              aria-hidden={!canJumpToLatest}
              tabIndex={canJumpToLatest ? 0 : -1}
              onClick={jumpToLatest}
            >
              <ArrowDownwardRoundedIcon fontSize="small" />
            </JumpButton>
          </JumpControl>
        </>
      ) : (
        children
      )}
    </MessagesContainer>
  );
};

export default React.memo<Props>(MessageList);

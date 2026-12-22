import { Typography, styled } from "@mui/material";
import { FC } from "react";

import MailIcon from "@/assets/icons/mail_icon.svg?react";
import { useLauncherItem } from "@/components/Contexts/LauncherContext";
import { FloatingWindow, useFloatingWindowContext } from "@/components/FloatingWindow";

import { useMessagingContext } from "./context/MessagingContext";
import MessagingConversation from "./MessagingConversation";

const TITLE = "Message CRDC Staff";

const StyledWindow = styled(FloatingWindow)({
  backgroundColor: "#FFFFFF !important",
  borderRadius: "12px 0 0 12px !important",
  boxShadow: "0px 25px 50px -12px rgba(0, 0, 0, 0.25) !important",
  '&[data-expanded="true"]': {
    borderLeft: "0 !important",
  },
  '&[data-fullscreen="true"]': {
    borderRadius: "0 !important",
  },
  "& .FloatingWindow-actions": {
    backgroundColor: "rgba(198, 198, 198, 0.2) !important",
  },
});

const StyledTitleBar = styled("div")({
  display: "flex",
  alignItems: "center",
  gap: "12px",
  flexShrink: 0,
  padding: "20px 24px 18px 31px",
  background: "linear-gradient(182.52deg, #006374 2.11%, #13AA84 128.23%)",
  color: "#FFFFFF",
});

const StyledTitle = styled(Typography)({
  fontWeight: 700,
  fontSize: "19px",
  lineHeight: "19px",
}) as typeof Typography;

/**
 * The messaging window and the launcher item that opens it.
 */
const MessagingWindow: FC = () => {
  const { isOpen, isMinimized, isFullscreen, openWindow, onMinimize } = useFloatingWindowContext();
  const { unreadCount } = useMessagingContext();
  const isActive = isOpen && !isMinimized;

  useLauncherItem({
    id: "messaging",
    label: TITLE,
    icon: MailIcon,
    gradient: "linear-gradient(180deg, #006374 0%, #13AA84 100%)",
    order: 2,
    hasBadge: !isActive && unreadCount > 0,
    isActive,
    isFullscreen: isActive && isFullscreen,
    onClick: isActive ? onMinimize : openWindow,
  });

  if (!isOpen) {
    return null;
  }

  return (
    <StyledWindow id="messaging-window" overlayHeader>
      <StyledTitleBar>
        <MailIcon width={22} height={18} aria-hidden="true" />
        <StyledTitle component="h2">{TITLE}</StyledTitle>
      </StyledTitleBar>
      <MessagingConversation />
    </StyledWindow>
  );
};

export default MessagingWindow;

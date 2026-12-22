import { Typography, styled } from "@mui/material";
import { FC, useCallback, useState } from "react";

import { ConversationPanel } from "@/components/Conversation";

import { useMessagingContext } from "./context/MessagingContext";
import { useMessageDraft } from "./hooks/useMessageDraft";
import MessageComposer from "./MessageComposer";
import MessageThread from "./MessageThread";

const StyledPanel = styled(ConversationPanel)({
  flex: 1,
  minHeight: 0,
  height: "auto !important",
  gap: "20px",
  padding: "15px 24px 16px",
  overflowY: "auto !important" as never,
  background: "#FFFFFF !important",
  border: "0 !important",
  borderRadius: "0 !important",
  boxShadow: "none !important",
  backdropFilter: "none !important",
  "& > .MuiContainer-root": {
    gap: "20px",
  },
});

const StyledNotice = styled("div")({
  padding: "10px 12px",
  border: "1px solid #D9D9D9",
  borderRadius: "8px",
  fontSize: "13px",
  lineHeight: "18px",
  color: "#156071",
  "& strong": {
    display: "block",
    color: "#083A50",
  },
  "& a": {
    color: "inherit",
    fontWeight: 700,
  },
});

const StyledReadOnlyNote = styled(Typography)({
  fontSize: "12px",
  lineHeight: "16px",
  textAlign: "center",
  color: "#6A6A6A",
});

const StyledReceipt = styled("p")({
  margin: 0,
  fontStyle: "italic",
  fontSize: "16px",
  lineHeight: "22px",
  textAlign: "center",
  color: "#1B8369",
  outline: "none",
});

/**
 * The content of the messaging window, below its title bar.
 */
const MessagingConversation: FC = () => {
  const { messages, status, canSend, readOnlyNote } = useMessagingContext();
  const draft = useMessageDraft();
  const [isFirstMessageReceived, setIsFirstMessageReceived] = useState(false);
  const isNewConversation = status === "ready" && !messages.length;

  const handleSent = useCallback((): void => {
    setIsFirstMessageReceived(isNewConversation);
  }, [isNewConversation]);

  if (isFirstMessageReceived) {
    return (
      <StyledPanel>
        <StyledReceipt ref={(element) => element?.focus()} tabIndex={-1}>
          Your message has been received. You will be notified by email when a response is posted on
          the portal.
        </StyledReceipt>
      </StyledPanel>
    );
  }

  return (
    <StyledPanel>
      <StyledNotice>
        <strong>Staffed by a CRDC team member</strong>
        Expect a response within 5 business days. For urgent matters, email the{" "}
        <a href="mailto:NCICRDCHelpDesk@mail.nih.gov">CRDC Help Desk</a>.
      </StyledNotice>
      {(!canSend || !isNewConversation) && <MessageThread />}
      {canSend && <MessageComposer draft={draft} onSent={handleSent} />}
      {!canSend && <StyledReadOnlyNote>{readOnlyNote}</StyledReadOnlyNote>}
    </StyledPanel>
  );
};

export default MessagingConversation;

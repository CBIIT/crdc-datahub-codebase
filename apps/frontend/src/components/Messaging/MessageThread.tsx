import { Collapse, Skeleton, Typography, styled } from "@mui/material";
import dayjs from "dayjs";
import { useSnackbar } from "notistack";
import { FC, memo } from "react";
import { TransitionGroup } from "react-transition-group";

import { MessageList } from "@/components/Conversation";
import { useFloatingWindowContext } from "@/components/FloatingWindow";
import MiddleTruncate from "@/components/MiddleTruncate";
import RichTextViewer from "@/components/RichTextViewer";

import AttachmentList from "./AttachmentList";
import type { AttachmentListItem } from "./AttachmentList";
import { MessagingSubject, useMessagingContext } from "./context/MessagingContext";

type SenderRole = "Submitter" | "CRDC Staff";

const HEADINGS: Record<ConversationType, string> = {
  SRF: "Submission request conversation",
  DATA_SUBMISSION: "Data submission conversation",
};

/**
 * The width of the body of each placeholder message, so they don't all look the same.
 */
const SKELETON_BODY_WIDTHS = ["60%", "35%", "75%"];

const StyledHeading = styled(Typography)({
  marginBottom: "5px",
  fontWeight: 700,
  fontSize: "19px",
  lineHeight: "19px",
  color: "#083A50",
}) as typeof Typography;

const StyledText = styled(Typography)({
  fontSize: "14px",
  lineHeight: "18px",
  color: "#6A6A6A",
});

const StyledStatusText = styled(StyledText)({
  padding: "24px 0",
  fontSize: "12px",
  lineHeight: "16px",
  textAlign: "center",
});

const StyledThread = styled("div")({
  display: "flex",
  flexDirection: "column",
  flex: "1 0 220px",
  '&[data-fullscreen="false"]': {
    minHeight: 0,
  },
  '&[data-awaiting-reply="true"] > :last-child': {
    borderTop: 0,
    borderRadius: "0 0 8px 8px",
  },
});

const StyledNewConversation = styled("div")({
  padding: "5px 10px",
  backgroundColor: "#DDF4F4",
  border: "1px solid #AEAEAE",
  borderRadius: "8px 8px 0 0",
  fontStyle: "italic",
  fontSize: "12px",
  lineHeight: "16px",
  textAlign: "center",
  color: "#303030",
});

const StyledList = styled(MessageList)({
  flex: 1,
  minHeight: 0,
  margin: 0,
  paddingInline: "10px",
  paddingTop: 0,
  border: "1px solid #AEAEAE",
  borderRadius: "8px",
  "&::-webkit-scrollbar-thumb": {
    background: "#CCDCE3",
  },
});

const StyledMessages = styled("ol")({
  margin: 0,
  padding: 0,
  listStyle: "none",
});

const StyledMessage = styled("div")({
  padding: "10px",
  borderBottom: "0.5px solid #D9D9D9",
  color: "#0A6A52",
  '&[data-sender-role="CRDC Staff"]': {
    backgroundColor: "#DDF4F4",
    color: "#005EA2",
  },
});

const StyledMessageHeader = styled("div")({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "12px",
  marginBottom: "5px",
  fontWeight: 500,
  fontSize: "14px",
  lineHeight: "16px",
});

const StyledSender = styled("div")({
  display: "flex",
  flex: 1,
  minWidth: 0,
  whiteSpace: "pre",
});

const StyledSenderName = styled(MiddleTruncate)({
  fontWeight: 700,
});

const StyledSentAt = styled("div")({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  flexShrink: 0,
  fontWeight: 400,
  fontSize: "12px",
  color: "#6A6A6A",
  "& span": {
    fontSize: "10px",
    textTransform: "uppercase",
  },
});

const StyledMessageBody = styled(RichTextViewer)({
  fontSize: "14px",
  lineHeight: "20px",
  color: "#083A50",
  "& li": {
    lineHeight: "20px",
  },
});

const StyledSkeletonMessage = styled("div")({
  padding: "10px",
  borderBottom: "0.5px solid #D9D9D9",
  "& .MuiSkeleton-root": {
    fontSize: "14px",
    lineHeight: "20px",
  },
});

const StyledAttachments = styled("div")({
  marginTop: "4px",
});

/**
 * Converts a message attachment to an item of the attachment list.
 *
 * @param {MessageAttachment} attachment The message attachment.
 * @returns {AttachmentListItem} The list item.
 */
const toAttachmentListItem = (attachment: MessageAttachment): AttachmentListItem => ({
  id: attachment._id,
  name: attachment.fileName,
  sizeBytes: attachment.fileSizeBytes,
});

/**
 * Formats when a message was sent.
 *
 * @param {string} sentAt The ISO 8601 date the message was sent.
 * @returns {string} The formatted date, e.g. "Today, 9:14 AM" or "Oct 21, 2026, 9:14 AM".
 */
const formatSentAt = (sentAt: string): string => {
  const date = dayjs(sentAt);
  const day = date.isSame(dayjs(), "day") ? "Today" : date.format("MMM D, YYYY");

  return `${day}, ${date.format("h:mm A")}`;
};

/**
 * Finds which side of the conversation a message is from.
 *
 * @param {Message} message The message.
 * @param {MessagingSubject} subject The record the conversation is about.
 * @returns {SenderRole} "Submitter" for the owner of the record and its collaborators, otherwise "CRDC Staff".
 */
const getSenderRole = (message: Message, subject: MessagingSubject): SenderRole =>
  subject.submitterIDs.includes(message.senderID) ? "Submitter" : "CRDC Staff";

/**
 * Brings a message that was just added to the conversation into view.
 *
 * @param {HTMLElement} node The element of the message.
 * @returns {void}
 */
const showNewMessage = (node: HTMLElement): void => {
  node.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
};

/**
 * The history of the conversation in the messaging window.
 */
const MessageThread: FC = () => {
  const { subject, messages, status, srfSequenceNumber, downloadAttachment } =
    useMessagingContext();
  const { isFullscreen } = useFloatingWindowContext();
  const { enqueueSnackbar } = useSnackbar();

  const firstSender = messages.length ? getSenderRole(messages[0], subject) : null;
  const isAwaitingReply =
    messages.length > 0 &&
    messages.every((message) => getSenderRole(message, subject) === firstSender);

  const handleDownload = (attachment: MessageAttachment): void => {
    downloadAttachment(attachment).catch(() => {
      enqueueSnackbar("Unable to download the file. Please try again.", { variant: "error" });
    });
  };

  return (
    <>
      <div>
        <StyledHeading component="h3">{HEADINGS[subject.type]}</StyledHeading>
        <StyledText>
          Review the latest messages with CRDC staff before sending your next reply.
        </StyledText>
      </div>

      <StyledThread data-fullscreen={isFullscreen} data-awaiting-reply={isAwaitingReply}>
        {isAwaitingReply && <StyledNewConversation>New Conversation</StyledNewConversation>}
        <StyledList scrollDependencies={[messages.length]} showJumpToLatest={messages.length > 0}>
          {messages.length > 0 && (
            <TransitionGroup component={StyledMessages} aria-label="Messages">
              {messages.map((message) => {
                const senderRole = getSenderRole(message, subject);
                const senderName = message.senderName || "Unknown User";

                return (
                  <Collapse key={message._id} component="li" onEntered={showNewMessage}>
                    <StyledMessage data-sender-role={senderRole}>
                      <StyledMessageHeader>
                        <StyledSender>
                          <span>{`${senderRole}: `}</span>
                          <StyledSenderName text={senderName} endLength={4} />
                        </StyledSender>
                        <StyledSentAt>
                          <time dateTime={message.sentAt}>{formatSentAt(message.sentAt)}</time>
                          {Boolean(srfSequenceNumber) && (
                            <span>{`SRF Seq#: ${srfSequenceNumber}`}</span>
                          )}
                        </StyledSentAt>
                      </StyledMessageHeader>
                      <StyledMessageBody content={message.messageContent} />
                      {message.attachments.length > 0 && (
                        <StyledAttachments>
                          <AttachmentList
                            label={`Files attached by ${senderName}`}
                            items={message.attachments.map(toAttachmentListItem)}
                            onDownload={(id) =>
                              handleDownload(message.attachments.find((file) => file._id === id))
                            }
                          />
                        </StyledAttachments>
                      )}
                    </StyledMessage>
                  </Collapse>
                );
              })}
            </TransitionGroup>
          )}
          {status === "loading" && !messages.length && (
            <div role="status" aria-label="Loading messages">
              {SKELETON_BODY_WIDTHS.map((width) => (
                <StyledSkeletonMessage key={width}>
                  <Skeleton variant="text" width="45%" />
                  <Skeleton variant="text" width={width} />
                </StyledSkeletonMessage>
              ))}
            </div>
          )}
          {status === "error" && !messages.length && (
            <StyledStatusText>
              Unable to load the conversation. Please try again later.
            </StyledStatusText>
          )}
          {status === "ready" && !messages.length && (
            <StyledStatusText>No messages yet.</StyledStatusText>
          )}
        </StyledList>
      </StyledThread>
    </>
  );
};

export default memo(MessageThread);

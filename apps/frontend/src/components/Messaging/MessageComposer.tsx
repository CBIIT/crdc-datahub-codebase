import { ApolloError } from "@apollo/client";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import { LoadingButton } from "@mui/lab";
import { Collapse, IconButton, Stack, Typography, styled } from "@mui/material";
import { useSnackbar } from "notistack";
import { ChangeEvent, FC, useCallback, useMemo, useRef } from "react";
import { TransitionGroup } from "react-transition-group";

import RichTextEditor from "@/components/RichTextEditor";
import type { RichTextEditorHandle } from "@/components/RichTextEditor";
import { getPlainTextLength } from "@/components/RichTextEditor/utils/markdown/markdownSerializer";
import StyledLabel from "@/components/StyledFormComponents/StyledLabel";
import {
  ATTACHMENT_FILE_TYPES,
  ATTACHMENT_FORMAT_NAMES,
  MAX_ATTACHMENT_COUNT,
  MAX_ATTACHMENT_SIZE_MB,
  MAX_MESSAGE_LENGTH,
} from "@/schemas/Messaging";

import AttachmentList from "./AttachmentList";
import type { AttachmentListItem } from "./AttachmentList";
import type { MessageDraft } from "./hooks/useMessageDraft";

const SEND_ERROR = "Unable to send your message. Please try again.";
const EDITOR_TOOLBAR_HEIGHT_PX = 45;
const EDITOR_BODY_HEIGHT_PX = 95;

const StyledText = styled(Typography)({
  fontSize: "12px",
  lineHeight: "16px",
  color: "#6A6A6A",
});

const StyledEditorFrame = styled("div")({
  border: "1px solid #6B7294",
  borderRadius: "8px",
  overflow: "hidden",
  "&:focus-within": {
    borderColor: "#209D7D",
    boxShadow:
      "2px 2px 4px 0px rgba(38, 184, 147, 0.10), -1px -1px 6px 0px rgba(38, 184, 147, 0.20)",
  },
});

const StyledEditorSpace = styled("div")({
  minHeight: `${EDITOR_TOOLBAR_HEIGHT_PX + EDITOR_BODY_HEIGHT_PX}px`,
});

const StyledEditor = styled(RichTextEditor)({
  marginTop: 0,
  width: "100%",
  borderRadius: 0,
  "&, &:hover, &:focus-within": {
    border: 0,
    boxShadow: "none",
  },
  "& [data-testid='rich-text-editor-toolbar']": {
    boxSizing: "border-box",
    height: `${EDITOR_TOOLBAR_HEIGHT_PX}px`,
    backgroundColor: "#F8F9FA",
    borderBottomColor: "#6B7294",
  },
  "& [data-slate-editor]": {
    width: "100%",
    minWidth: 0,
    maxWidth: "100%",
    height: `${EDITOR_BODY_HEIGHT_PX}px`,
    minHeight: `${EDITOR_BODY_HEIGHT_PX}px !important`,
    maxHeight: `${EDITOR_BODY_HEIGHT_PX}px`,
    resize: "none",
    fontSize: "15px",
    lineHeight: "22px",
    color: "#083A50",
  },
});

const StyledCounter = styled(StyledText)({
  padding: "5px 12px 6px",
  borderTop: "1px solid #D9D9D9",
  backgroundColor: "#F8F9FA",
  '&[data-over-limit="true"]': {
    color: "#B50909",
  },
});

const StyledSendButton = styled(LoadingButton)({
  height: "44px",
  fontSize: "16px",
  letterSpacing: "0.32px",
});

const StyledAttachmentHeader = styled("div")({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  columnGap: "8px",
});

const StyledAttachmentHint = styled(StyledText)({
  flex: "1 1 260px",
  fontSize: "12px",
  lineHeight: "16px",
  color: "#929296",
});

const StyledAttachmentNoticeSpacing = styled("div")({
  paddingTop: "8px",
});

const StyledAttachmentNotice = styled("p")({
  margin: 0,
  padding: "10px 12px",
  backgroundColor: "#FBD9D9",
  border: "1px solid #D65219",
  borderRadius: "8px",
  fontSize: "14px",
  lineHeight: "20px",
  color: "#303030",
  overflowWrap: "anywhere",
});

/**
 * Gets the reason a message was not sent.
 *
 * @param {unknown} error What sending the message was rejected with.
 * @returns {string} The reason to show the user.
 */
const getSendError = (error: unknown): string =>
  (error instanceof ApolloError && error.graphQLErrors[0]?.message?.trim()) || SEND_ERROR;

type Props = {
  /**
   * The message being written.
   */
  draft: MessageDraft;
  /**
   * Called once the message has been sent.
   */
  onSent?: () => void;
};

/**
 * The form for writing and sending a message.
 */
const MessageComposer: FC<Props> = ({ draft, onSent }) => {
  const { status, body, attachments, fileNotices, canSend } = draft;
  const { changeBody, addFiles, removeFile, send } = draft;
  const { enqueueSnackbar } = useSnackbar();
  const editorRef = useRef<RichTextEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const textLength = getPlainTextLength(body);
  const isUploading = attachments.some((attachment) => attachment.status === "uploading");

  const handleEditorRef = useCallback((editor: RichTextEditorHandle | null): void => {
    editorRef.current = editor;
    editor?.focus();
  }, []);

  const attachedItems = useMemo<AttachmentListItem[]>(
    () =>
      attachments.map(({ id, file, status: uploadStatus }) => ({
        id,
        name: file.name,
        sizeBytes: file.size,
        status: uploadStatus,
      })),
    [attachments]
  );

  const handleChooseFiles = (): void => {
    fileInputRef.current?.click();
  };

  const handleFilesChange = (event: ChangeEvent<HTMLInputElement>): void => {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const handleSend = async (): Promise<void> => {
    try {
      await send();
    } catch (error) {
      enqueueSnackbar(getSendError(error), { variant: "error" });
      return;
    }

    editorRef.current?.reset();
    editorRef.current?.focus();
    onSent?.();
  };

  return (
    <>
      <Stack spacing="10px">
        <Stack spacing="6px">
          <StyledLabel>Reply to Staff</StyledLabel>
          <StyledEditorFrame>
            <StyledEditorSpace>
              {status !== "loading" && (
                <StyledEditor
                  ref={handleEditorRef}
                  value={body}
                  onChange={changeBody}
                  placeholder="Describe your question or issue in detail."
                  aria-label="Reply to Staff"
                />
              )}
            </StyledEditorSpace>
            <StyledCounter data-over-limit={textLength > MAX_MESSAGE_LENGTH}>
              {`${textLength} / ${MAX_MESSAGE_LENGTH} Characters`}
            </StyledCounter>
          </StyledEditorFrame>
        </Stack>
        <div>
          <StyledAttachmentHeader>
            <Stack direction="row" alignItems="center" gap="2px">
              <StyledLabel htmlFor="messaging-attachments" sx={{ mb: 0 }}>
                File attachment
              </StyledLabel>
              <IconButton
                size="small"
                color="inherit"
                aria-label="Attach files"
                onClick={handleChooseFiles}
              >
                <AttachFileIcon fontSize="small" />
              </IconButton>
            </Stack>
            <StyledAttachmentHint>
              {`Maximum file size: ${MAX_ATTACHMENT_SIZE_MB} MB and max quantity of ${MAX_ATTACHMENT_COUNT} files. Accepted formats: ${ATTACHMENT_FORMAT_NAMES.join(
                ", "
              )}. Do not send data files through messaging.`}
            </StyledAttachmentHint>
          </StyledAttachmentHeader>
          <input
            id="messaging-attachments"
            ref={fileInputRef}
            type="file"
            accept={ATTACHMENT_FILE_TYPES.join(",")}
            onChange={handleFilesChange}
            multiple
            hidden
          />
          <AttachmentList label="Attached files" items={attachedItems} onRemove={removeFile} />
          <TransitionGroup role="alert">
            {fileNotices.map((notice) => (
              <Collapse key={notice}>
                <StyledAttachmentNoticeSpacing>
                  <StyledAttachmentNotice>{notice}</StyledAttachmentNotice>
                </StyledAttachmentNoticeSpacing>
              </Collapse>
            ))}
          </TransitionGroup>
        </div>
      </Stack>

      <Stack spacing="12px">
        <StyledSendButton
          variant="contained"
          color="success"
          disabled={!canSend}
          loading={status === "sending"}
          onClick={handleSend}
        >
          {isUploading ? "Uploading files..." : "Send Message"}
        </StyledSendButton>
        <StyledText align="center">
          Response expected within 5 business days.
          <br />
          Not monitored for emergencies.
        </StyledText>
      </Stack>
    </>
  );
};

export default MessageComposer;

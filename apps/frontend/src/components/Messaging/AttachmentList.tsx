import CloseIcon from "@mui/icons-material/Close";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import { CircularProgress, Collapse, Fade, IconButton, styled } from "@mui/material";
import { FC, memo } from "react";
import { TransitionGroup } from "react-transition-group";

import FileIcon from "@/assets/icons/attached_file_icon.svg?react";
import DownloadIcon from "@/assets/icons/download_icon.svg?react";
import MiddleTruncate from "@/components/MiddleTruncate";

import { describeFile } from "./utils/attachmentUtils";

const StyledList = styled("ul")({
  margin: 0,
  padding: 0,
  listStyle: "none",
});

const StyledItemSpacing = styled("div")({
  paddingTop: "8px",
});

const StyledItem = styled("div")({
  display: "flex",
  alignItems: "center",
  gap: "20px",
  padding: "6px 20px",
  backgroundColor: "#FFFFFF",
  border: "1px solid #D9D9D9",
  borderRadius: "8px",
  transition: "border-color 150ms ease-out",
  "&:hover": {
    borderColor: "#AEAEAE",
  },
});

const StyledStatus = styled("div")({
  display: "grid",
  placeItems: "center",
  flexShrink: 0,
  "& > *": {
    gridArea: "1 / 1",
  },
  width: "24px",
  height: "27px",
  color: "#929296",
  "& .MuiCircularProgress-root": {
    color: "#0A6A52",
  },
  '&[data-status="failed"]': {
    color: "#B50909",
  },
});

const StyledFileIcon = styled("span")({
  display: "flex",
});

const StyledDetails = styled("div")({
  flex: 1,
  minWidth: 0,
});

const StyledName = styled(MiddleTruncate)({
  fontWeight: 700,
  fontSize: "14px",
  lineHeight: "19px",
  color: "#083A50",
});

const StyledDescription = styled("div")({
  fontWeight: 400,
  fontSize: "12px",
  lineHeight: "16px",
  color: "#6A6A6A",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  '&[data-status="failed"]': {
    color: "#B50909",
  },
});

const StyledActionButton = styled(IconButton)({
  flexShrink: 0,
  marginRight: "-8px",
  color: "#44627C",
  "& svg": {
    width: "14px",
    height: "14px",
  },
});

export type AttachmentListItem = {
  /**
   * A unique identifier for the file within the list.
   */
  id: string;
  name: string;
  sizeBytes: number;
  /**
   * Where the file is in being uploaded.
   */
  status?: MessageDraftAttachment["status"];
};

type Props = {
  /**
   * The name of the list.
   */
  label: string;
  /**
   * The attachment items.
   */
  items: AttachmentListItem[];
  /**
   * Called with the item's identifier to remove it.
   */
  onRemove?: (id: string) => void;
  /**
   * Called with the item's identifier to download it.
   */
  onDownload?: (id: string) => void;
};

/**
 * Describes a file by its upload status, or by its type and size once it is uploaded.
 *
 * @param {AttachmentListItem} item The file.
 * @returns {string} The description, e.g. "Uploading..." or "PDF • 1.2 MB".
 */
const describeItem = ({ name, sizeBytes, status }: AttachmentListItem): string => {
  if (status === "uploading") {
    return "Uploading...";
  }
  if (status === "failed") {
    return "Upload failed. Remove the file and attach it again.";
  }

  return describeFile(name, sizeBytes);
};

/**
 * A list of files attached to a message, each shown with its name, type, and size.
 */
const AttachmentList: FC<Props> = ({ label, items, onRemove, onDownload }) => (
  <TransitionGroup component={StyledList} aria-label={label}>
    {items.map((item) => (
      <Collapse key={item.id} component="li">
        <StyledItemSpacing>
          <StyledItem>
            <StyledStatus data-status={item.status}>
              <Fade in={item.status === "uploading"} unmountOnExit>
                <CircularProgress size={22} thickness={5} aria-label={`Uploading ${item.name}`} />
              </Fade>
              <Fade in={item.status === "failed"} unmountOnExit>
                <ErrorOutlineIcon aria-hidden="true" />
              </Fade>
              <Fade in={item.status !== "uploading" && item.status !== "failed"} unmountOnExit>
                <StyledFileIcon>
                  <FileIcon aria-hidden="true" />
                </StyledFileIcon>
              </Fade>
            </StyledStatus>
            <StyledDetails>
              <StyledName text={item.name} />
              <StyledDescription data-status={item.status} aria-live="polite">
                {describeItem(item)}
              </StyledDescription>
            </StyledDetails>
            {onDownload && (
              <StyledActionButton
                size="small"
                aria-label={`Download ${item.name}`}
                onClick={() => onDownload(item.id)}
              >
                <DownloadIcon aria-hidden="true" />
              </StyledActionButton>
            )}
            {onRemove && (
              <StyledActionButton
                size="small"
                aria-label={`Remove ${item.name}`}
                onClick={() => onRemove(item.id)}
              >
                <CloseIcon />
              </StyledActionButton>
            )}
          </StyledItem>
        </StyledItemSpacing>
      </Collapse>
    ))}
  </TransitionGroup>
);

export default memo<Props>(AttachmentList);

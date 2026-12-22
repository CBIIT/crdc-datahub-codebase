/**
 * The type of record a conversation belongs to.
 */
type ConversationType = "SRF" | "DATA_SUBMISSION";

type MessageAttachment = {
  _id: string;
  fileName: string;
  fileSizeBytes: number;
};

/**
 * A message in a Submission Request or Data Submission conversation.
 */
type Message = {
  _id: string;
  senderID: string;
  /**
   * The sender's display name. `null` when the sender can't be found.
   */
  senderName: string | null;
  /**
   * The position of the message in its conversation, starting at 1.
   *
   * @note This is not the SRF Seq#.
   */
  sequenceNumber: number;
  /**
   * The message as Markdown.
   */
  messageContent: string;
  /**
   * When the message was sent, as an ISO 8601 string.
   */
  sentAt: string;
  attachments: MessageAttachment[];
};

/**
 * A file attached to the message being written.
 */
type MessageDraftAttachment = import("@/schemas/Messaging").DraftAttachment;

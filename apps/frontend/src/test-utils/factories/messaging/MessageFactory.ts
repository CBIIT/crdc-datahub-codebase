import { Factory } from "../Factory";

/**
 * Base message object
 */
export const baseMessage: Message = {
  _id: "",
  senderID: "",
  senderName: "",
  sequenceNumber: 1,
  messageContent: "",
  sentAt: "",
  attachments: [],
};

/**
 * Message factory for creating message instances
 */
export const messageFactory = new Factory<Message>((overrides) => ({
  ...baseMessage,
  ...overrides,
}));

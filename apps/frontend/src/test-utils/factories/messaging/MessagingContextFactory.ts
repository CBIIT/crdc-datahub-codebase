import type { MessagingContextValue } from "@/components/Messaging/context/MessagingContext";

import { Factory } from "../Factory";

/**
 * Base messaging context value
 */
export const baseMessagingContext: MessagingContextValue = {
  subject: { type: "SRF", id: "", submitterIDs: [] },
  messages: [],
  status: "ready",
  canSend: true,
  readOnlyNote: "",
  srfSequenceNumber: undefined,
  unreadCount: 0,
  sendMessage: async () => {},
  uploadAttachment: async () => {},
  downloadAttachment: async () => {},
};

/**
 * Messaging context factory for creating messaging context values
 */
export const messagingContextFactory = new Factory<MessagingContextValue>((overrides) => ({
  ...baseMessagingContext,
  ...overrides,
}));

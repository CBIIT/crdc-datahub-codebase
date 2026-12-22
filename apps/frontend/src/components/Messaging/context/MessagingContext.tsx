import { FC, ReactNode, createContext, useContext, useMemo } from "react";

import { useFloatingWindowContext } from "@/components/FloatingWindow";

import { Conversation, useConversation } from "../hooks/useConversation";
import { downloadAttachment, uploadAttachment } from "../utils/attachmentUtils";

export type MessagingSubject = {
  /**
   * The type of record the conversation is about.
   */
  type: ConversationType;
  /**
   * The `_id` of the record.
   */
  id: string;
  /**
   * The users who take part in the conversation as submitters.
   */
  submitterIDs: string[];
};

export type MessagingContextValue = Omit<Conversation, "canSend" | "readOnlyReason"> & {
  /**
   * The record the conversation is about.
   */
  subject: MessagingSubject;
  /**
   * Whether the current user can send a message now.
   */
  canSend: boolean;
  /**
   * Why the current user can't send a message. Only meaningful when they can't.
   */
  readOnlyNote: string;
  /**
   * Uploads a file attached to the message being written.
   */
  uploadAttachment: (file: File, signal: AbortSignal) => Promise<void>;
  /**
   * Downloads a file attached to a message.
   */
  downloadAttachment: (attachment: MessageAttachment) => Promise<void>;
};

export const MessagingContext = createContext<MessagingContextValue | null>(null);

/**
 * Provides the conversation that the messaging window is about.
 *
 * @returns {MessagingContextValue} The conversation and the functions to take part in it.
 */
export const useMessagingContext = (): MessagingContextValue => {
  const context = useContext(MessagingContext);

  if (!context) {
    throw new Error("useMessagingContext must be used within MessagingProvider");
  }

  return context;
};

export type MessagingProviderProps = {
  /**
   * The record the conversation is about.
   */
  subject: MessagingSubject;
  /**
   * Whether the current user's permissions allow sending messages.
   */
  canSend: boolean;
  /**
   * Whether the the conversation is closed to new messages.
   */
  isReadOnly: boolean;
  children: ReactNode;
};

/**
 * Retrieves the conversation of a record and shares it with the messaging window.
 */
export const MessagingProvider: FC<MessagingProviderProps> = ({
  subject,
  canSend,
  isReadOnly,
  children,
}) => {
  const { isOpen, isMinimized } = useFloatingWindowContext();
  const conversation = useConversation(subject.type, subject.id, isOpen && !isMinimized);

  const value = useMemo<MessagingContextValue>(() => {
    const { canSend: canSendNow, readOnlyReason, ...rest } = conversation;
    const defaultReadOnlyNote = isReadOnly
      ? "This conversation is closed."
      : "You can view this conversation, but you can't reply.";

    return {
      ...rest,
      subject,
      canSend: canSendNow ?? (canSend && !isReadOnly),
      readOnlyNote: readOnlyReason ?? defaultReadOnlyNote,
      uploadAttachment,
      downloadAttachment,
    };
  }, [conversation, subject, canSend, isReadOnly]);

  return <MessagingContext.Provider value={value}>{children}</MessagingContext.Provider>;
};

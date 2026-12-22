import { useMutation, useQuery } from "@apollo/client";
import { useCallback, useEffect, useMemo } from "react";

import { GET_MESSAGES, MARK_MESSAGES_VIEWED, SEND_MESSAGE } from "@/graphql";
import { Logger } from "@/utils/logger";

/**
 * The most messages the messaging API returns at once.
 */
const PAGE_SIZE = 100;

/**
 * How often an open conversation checks for new messages.
 */
export const OPEN_POLL_INTERVAL_MS = 30 * 1000;

/**
 * How often a closed conversation checks for unread messages.
 */
export const CLOSED_POLL_INTERVAL_MS = 60 * 1000;

const BACKEND_CONTEXT = { clientName: "backend" };
const NO_MESSAGES: Message[] = [];

const isPageHidden = (): boolean => document.hidden;

export type Conversation = {
  /**
   * The messages retrieved so far, oldest first.
   */
  messages: Message[];
  /**
   * Whether every message of the conversation has been retrieved.
   */
  status: "loading" | "error" | "ready";
  /**
   * Whether the messaging API allows the user to send a message now.
   */
  canSend?: boolean;
  /**
   * Why the messaging API does not allow the user to send a message, when it does not.
   */
  readOnlyReason?: string;
  /**
   * The SRF Seq# of the conversation. Not set for Data Submission conversations.
   */
  srfSequenceNumber?: number;
  /**
   * The number of messages the user has not read.
   */
  unreadCount: number;
  /**
   * Sends a message. Resolves once the messaging API has accepted it.
   */
  sendMessage: (body: string, files: File[]) => Promise<void>;
};

/**
 * Provides the conversation of a record through the messaging API.
 *
 * @param {ConversationType} conversationType The type of record the conversation belongs to.
 * @param {string} conversationID The `_id` of the record.
 * @param {boolean} isOpen Whether the user is looking at the conversation.
 * @returns {Conversation} The conversation and the function to send a message.
 */
export const useConversation = (
  conversationType: ConversationType,
  conversationID: string,
  isOpen: boolean
): Conversation => {
  const { data } = useQuery(GET_MESSAGES, {
    variables: { conversationType, conversationID },
    fetchPolicy: "cache-only",
  });
  const conversation = data?.getMessages;
  const messages = conversation?.messages ?? NO_MESSAGES;

  const { error, refetch } = useQuery(GET_MESSAGES, {
    variables: {
      conversationType,
      conversationID,
      first: isOpen ? PAGE_SIZE : 0,
      offset: messages.length,
    },
    context: BACKEND_CONTEXT,
    fetchPolicy: "network-only",
    refetchWritePolicy: "merge",
    pollInterval: isOpen ? OPEN_POLL_INTERVAL_MS : CLOSED_POLL_INTERVAL_MS,
    skipPollAttempt: isPageHidden,
  });

  const [send] = useMutation(SEND_MESSAGE, { context: BACKEND_CONTEXT });
  const [markViewed] = useMutation(MARK_MESSAGES_VIEWED, { context: BACKEND_CONTEXT });

  const isRetrieved = Boolean(conversation) && messages.length >= conversation.total;
  const latestSequenceNumber = messages[messages.length - 1]?.sequenceNumber;
  const hasUnreadInView = isOpen && isRetrieved && conversation.unreadCount > 0;

  useEffect(() => {
    if (!hasUnreadInView) {
      return;
    }

    markViewed({
      variables: {
        conversationType,
        conversationID,
        latestSeenSequenceNumber: latestSequenceNumber,
      },
    })
      .then(() => refetch())
      .catch((e) => Logger.error("Unable to mark the messages as read.", e));
  }, [
    hasUnreadInView,
    latestSequenceNumber,
    conversationType,
    conversationID,
    markViewed,
    refetch,
  ]);

  const sendMessage = useCallback(
    async (body: string): Promise<void> => {
      // TODO: Send the attached files once the messaging API accepts them
      await send({ variables: { conversationType, conversationID, messageContent: body } });

      refetch().catch((e) => Logger.error("Unable to retrieve the sent message.", e));
    },
    [send, refetch, conversationType, conversationID]
  );

  let status: Conversation["status"] = "loading";
  if (isRetrieved) {
    status = "ready";
  } else if (error) {
    status = "error";
  }

  const { canSend, readOnlyReason, srfSequenceNumber, unreadCount = 0 } = conversation ?? {};

  return useMemo<Conversation>(
    () => ({
      messages,
      status,
      canSend,
      readOnlyReason: readOnlyReason ?? undefined,
      srfSequenceNumber: srfSequenceNumber ?? undefined,
      unreadCount,
      sendMessage,
    }),
    [messages, status, canSend, readOnlyReason, srfSequenceNumber, unreadCount, sendMessage]
  );
};

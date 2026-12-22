import { FieldPolicy, TypedDocumentNode } from "@apollo/client";
import gql from "graphql-tag";

export const GET_MESSAGES: TypedDocumentNode<GetMessagesResp, GetMessagesInput> = gql`
  query getMessages(
    $conversationType: ConversationType!
    $conversationID: ID!
    $first: Int
    $offset: Int
  ) {
    getMessages(
      conversationType: $conversationType
      conversationID: $conversationID
      first: $first
      offset: $offset
    ) {
      total
      unreadCount
      canSend
      readOnlyReason
      srfSequenceNumber
      messages {
        _id
        senderID
        senderName
        sequenceNumber
        messageContent
        sentAt
        attachments {
          _id
          fileName
          fileSizeBytes
        }
      }
    }
  }
`;

export type GetMessagesInput = {
  conversationType: ConversationType;
  /**
   * The `_id` of the Submission Request or Data Submission.
   */
  conversationID: string;
  /**
   * The number of messages to return, from 0 to 100.
   */
  first?: number;
  /**
   * The number of messages to skip, counted from the oldest.
   */
  offset?: number;
};

export type GetMessagesResp = {
  getMessages: {
    /**
     * The number of messages in the conversation, not just in this page.
     */
    total: number;
    /**
     * The number of messages the current user has not read.
     */
    unreadCount: number;
    /**
     * Whether the current user can send a message now.
     */
    canSend: boolean;
    /**
     * Why the current user can't send a message. `null` when they can.
     */
    readOnlyReason: string | null;
    /**
     * The SRF Seq# of the conversation. `null` for Data Submission conversations.
     */
    srfSequenceNumber: number | null;
    /**
     * The messages in this page, oldest first.
     */
    messages: Message[];
  };
};

type CachedConversation = Omit<GetMessagesResp["getMessages"], "messages"> & {
  messages: unknown[];
};

/**
 * Combines multiple paginated results for a conversation into a single cached record.
 */
export const getMessagesFieldPolicy: FieldPolicy<CachedConversation> = {
  keyArgs: ["conversationType", "conversationID"],
  merge(existing, incoming, { args }) {
    const messages = existing ? [...existing.messages] : [];
    messages.splice(args?.offset ?? 0, incoming.messages.length, ...incoming.messages);

    return { ...incoming, messages };
  },
};

import { TypedDocumentNode } from "@apollo/client";
import gql from "graphql-tag";

export const MARK_MESSAGES_VIEWED: TypedDocumentNode<
  MarkMessagesViewedResp,
  MarkMessagesViewedInput
> = gql`
  mutation markMessagesViewed(
    $conversationType: ConversationType!
    $conversationID: ID!
    $latestSeenSequenceNumber: Int
  ) {
    markMessagesViewed(
      conversationType: $conversationType
      conversationID: $conversationID
      latestSeenSequenceNumber: $latestSeenSequenceNumber
    )
  }
`;

export type MarkMessagesViewedInput = {
  conversationType: ConversationType;
  /**
   * The `_id` of the Submission Request or Data Submission.
   */
  conversationID: string;
  /**
   * The sequence number of the latest message the user has seen. Marks every message when omitted.
   */
  latestSeenSequenceNumber?: number;
};

export type MarkMessagesViewedResp = {
  /**
   * The number of messages newly marked as viewed.
   */
  markMessagesViewed: number;
};

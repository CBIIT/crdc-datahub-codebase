import { TypedDocumentNode } from "@apollo/client";
import gql from "graphql-tag";

export const SEND_MESSAGE: TypedDocumentNode<SendMessageResp, SendMessageInput> = gql`
  mutation sendMessage(
    $conversationType: ConversationType!
    $conversationID: ID!
    $messageContent: String!
  ) {
    sendMessage(
      conversationType: $conversationType
      conversationID: $conversationID
      messageContent: $messageContent
    ) {
      _id
    }
  }
`;

export type SendMessageInput = {
  conversationType: ConversationType;
  /**
   * The `_id` of the Submission Request or Data Submission.
   */
  conversationID: string;
  /**
   * The message as Markdown. Raw HTML is rejected.
   */
  messageContent: string;
};

export type SendMessageResp = {
  sendMessage: Pick<Message, "_id">;
};

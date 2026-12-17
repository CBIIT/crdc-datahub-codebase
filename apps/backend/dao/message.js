const MessageModel = require("../mongoose/models/message");

const MongooseGenericDAO = require("./mongoose-generic");

const MAX_SEQUENCE_ATTEMPTS = 3;
const DUPLICATE_KEY_CODE = 11000;

/**
 * One query clause per conversation: messages from other users after the given sequence number.
 * @param {string} userID The reader
 * @param {{ conversationType: string, conversationID: string, afterSequenceNumber: number }[]} conversations
 * @returns {object[]}
 */
function unreadClauses(userID, conversations) {
  return conversations.map(({ conversationType, conversationID, afterSequenceNumber }) => ({
    conversationType,
    conversationID,
    senderID: { $ne: userID },
    sequenceNumber: { $gt: afterSequenceNumber },
  }));
}

/**
 * Mongoose-backed DAO for conversation messages.
 */
class MessageDAO extends MongooseGenericDAO {
  constructor() {
    super(MessageModel);
  }

  /**
   * Messages in one conversation, oldest first.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @param {{ skip?: number, limit?: number }} [page] Only the keys given are applied
   * @returns {Promise<object[]>}
   */
  async listByConversation(conversationType, conversationID, page = {}) {
    const options = { sort: { sequenceNumber: 1 } };
    if (page.skip !== undefined) {
      options.skip = page.skip;
    }
    if (page.limit !== undefined) {
      options.limit = page.limit;
    }
    return this.findMany({ conversationType, conversationID }, options);
  }

  /**
   * Number of messages in one conversation.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @returns {Promise<number>}
   */
  async countByConversation(conversationType, conversationID) {
    return this.count({ conversationType, conversationID });
  }

  /**
   * Number of messages from other users after a sequence number in one conversation.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @param {string} userID The reader; their own messages are not counted
   * @param {number} afterSequenceNumber Count messages with a higher sequence number
   * @returns {Promise<number>}
   */
  async countUnreadForUser(conversationType, conversationID, userID, afterSequenceNumber) {
    return this.count({
      conversationType,
      conversationID,
      senderID: { $ne: userID },
      sequenceNumber: { $gt: afterSequenceNumber },
    });
  }

  /**
   * Highest sequence number in one conversation, 0 when it has no messages.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @returns {Promise<number>}
   */
  async getLatestSequenceNumber(conversationType, conversationID) {
    const latest = await this.findFirst(
      { conversationType, conversationID },
      { sort: { sequenceNumber: -1 }, projection: { sequenceNumber: 1 } }
    );
    return latest?.sequenceNumber ?? 0;
  }

  /**
   * Number of messages from other users after one sequence number and up to another.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @param {string} userID The reader; their own messages are not counted
   * @param {number} afterSequenceNumber Exclusive lower bound
   * @param {number} throughSequenceNumber Inclusive upper bound
   * @returns {Promise<number>}
   */
  async countUnreadInRange(
    conversationType,
    conversationID,
    userID,
    afterSequenceNumber,
    throughSequenceNumber
  ) {
    return this.count({
      conversationType,
      conversationID,
      senderID: { $ne: userID },
      sequenceNumber: { $gt: afterSequenceNumber, $lte: throughSequenceNumber },
    });
  }

  /**
   * Number of messages from other users after each given conversation's sequence number.
   * @param {string} userID The reader; their own messages are not counted
   * @param {{ conversationType: string, conversationID: string, afterSequenceNumber: number }[]} conversations
   * @returns {Promise<number>} 0 without a query when there are no conversations
   */
  async countUnreadForConversations(userID, conversations) {
    if (!conversations?.length) {
      return 0;
    }
    return this.count({ $or: unreadClauses(userID, conversations) });
  }

  /**
   * The conversations, out of the given ones, that have at least one message from another user after
   * the conversation's sequence number. Counted from the messages themselves, so it does not depend
   * on read-status rows being up to date.
   * @param {string} userID The reader; their own messages do not count
   * @param {{ conversationType: string, conversationID: string, afterSequenceNumber: number }[]} conversations
   * @returns {Promise<{ conversationType: string, conversationID: string }[]>} No particular order;
   *   [] without a query when there are no conversations
   */
  async listConversationsWithUnread(userID, conversations) {
    if (!conversations?.length) {
      return [];
    }
    return this.aggregate([
      { $match: { $or: unreadClauses(userID, conversations) } },
      {
        $group: {
          _id: { conversationType: "$conversationType", conversationID: "$conversationID" },
        },
      },
      {
        $project: {
          _id: 0,
          conversationType: "$_id.conversationType",
          conversationID: "$_id.conversationID",
        },
      },
    ]);
  }

  /**
   * Messages from other users after each given conversation's sequence number, newest first.
   * @param {string} userID The reader; their own messages are not included
   * @param {{ conversationType: string, conversationID: string, afterSequenceNumber: number }[]} conversations
   * @param {{ skip?: number, limit?: number }} [page] Only the keys given are applied
   * @returns {Promise<object[]>} [] without a query when there are no conversations
   */
  async listUnreadForUser(userID, conversations, page = {}) {
    if (!conversations?.length) {
      return [];
    }
    const options = { sort: { sentAt: -1, sequenceNumber: -1, _id: -1 } };
    if (page.skip !== undefined) {
      options.skip = page.skip;
    }
    if (page.limit !== undefined) {
      options.limit = page.limit;
    }
    return this.findMany({ $or: unreadClauses(userID, conversations) }, options);
  }

  /**
   * Next message sequence number for a conversation: 1 when it has no messages, otherwise latest + 1.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @returns {Promise<number>}
   */
  async getNextSequenceNumber(conversationType, conversationID) {
    const latest = await this.findFirst(
      { conversationType, conversationID },
      { sort: { sequenceNumber: -1 }, projection: { sequenceNumber: 1 } }
    );
    return (latest?.sequenceNumber ?? 0) + 1;
  }

  /**
   * Inserts a message, with any attachments, using the next sequence number for its conversation.
   * Attachments are stored in the same write as the message (upload-first): pass only files whose
   * upload and size were verified server-side. An empty attachments array is not stored.
   * Retries with a fresh number when a concurrent insert took the number (duplicate key).
   * @param {object} message Message fields without sequenceNumber
   * @param {{ fileName: string, fileSizeBytes: number, s3Key: string }[]} [message.attachments] Verified attachments
   * @returns {Promise<object>} The inserted message
   * @throws {Error} When the insert fails (including attachment validation), or every attempt hits a duplicate
   */
  async createMessage(message) {
    const { attachments, ...fields } = message;
    const document = attachments?.length ? { ...fields, attachments } : fields;
    return this._insertWithNextSequence(document, 1);
  }

  /**
   * Reads the next sequence number and inserts the message with it. When a concurrent insert took
   * the number (duplicate key), tries again with a fresh number, up to MAX_SEQUENCE_ATTEMPTS in all.
   * @param {object} document Message fields without sequenceNumber
   * @param {number} attempt This attempt's number, starting at 1
   * @returns {Promise<object>} The inserted message
   * @throws {Error} When the insert fails, or the last attempt hits a duplicate
   */
  async _insertWithNextSequence(document, attempt) {
    const sequenceNumber = await this.getNextSequenceNumber(
      document.conversationType,
      document.conversationID
    );
    try {
      const result = await this.model.create({ ...document, sequenceNumber });
      return this._mapDoc(result);
    } catch (error) {
      if (error?.code === DUPLICATE_KEY_CODE && attempt < MAX_SEQUENCE_ATTEMPTS) {
        return this._insertWithNextSequence(document, attempt + 1);
      }
      console.error(`MessageDAO.createMessage failed for ${this._modelName}:`, {
        error: error.message,
        code: error.code,
        attempt,
        stack: error.stack,
      });
      throw new Error(`Failed to create ${this._modelName}`);
    }
  }
}

module.exports = MessageDAO;

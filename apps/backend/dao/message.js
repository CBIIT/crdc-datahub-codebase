const MessageModel = require("../mongoose/models/message");

const MongooseGenericDAO = require("./mongoose-generic");

const MAX_SEQUENCE_ATTEMPTS = 3;
const DUPLICATE_KEY_CODE = 11000;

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
    /* eslint-disable no-await-in-loop, no-continue -- retries must run sequentially with a freshly queried sequenceNumber */
    for (let attempt = 1; attempt <= MAX_SEQUENCE_ATTEMPTS; attempt += 1) {
      const sequenceNumber = await this.getNextSequenceNumber(
        message.conversationType,
        message.conversationID
      );
      try {
        const result = await this.model.create({ ...document, sequenceNumber });
        return this._mapDoc(result);
      } catch (error) {
        if (error?.code === DUPLICATE_KEY_CODE && attempt < MAX_SEQUENCE_ATTEMPTS) {
          continue;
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
    /* eslint-enable no-await-in-loop, no-continue */
    throw new Error(`Failed to create ${this._modelName}`);
  }
}

module.exports = MessageDAO;

const MessageReadStatusModel = require("../mongoose/models/message-read-status");

const MongooseGenericDAO = require("./mongoose-generic");

/**
 * Mongoose-backed DAO for per-user conversation read status records.
 */
class MessageReadStatusDAO extends MongooseGenericDAO {
  constructor() {
    super(MessageReadStatusModel);
  }

  /**
   * Read-status record for one user and one conversation.
   * @param {string} userID User ID
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @returns {Promise<object|null>}
   */
  async findByUserAndConversation(userID, conversationType, conversationID) {
    return this.findFirst({ userID, conversationType, conversationID });
  }

  /**
   * All conversation read-status records for a user, newest message first.
   * @param {string} userID User ID
   * @returns {Promise<object[]>}
   */
  async listByUser(userID) {
    return this.findMany({ userID }, { sort: { latestMessageAt: -1 } });
  }

  /**
   * True when the user has at least one conversation with unread messages.
   * @param {string} userID User ID
   * @returns {Promise<boolean>}
   */
  async hasUnread(userID) {
    const unread = await this.findFirst({ userID, viewed: false }, { projection: { _id: 1 } });
    return Boolean(unread);
  }

  /**
   * All user read-status records for one conversation.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @returns {Promise<object[]>}
   */
  async listByConversation(conversationType, conversationID) {
    return this.findMany({ conversationType, conversationID });
  }
}

module.exports = MessageReadStatusDAO;

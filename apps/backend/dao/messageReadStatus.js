const { v4: uuidv4 } = require("uuid");

const MessageReadStatusModel = require("../mongoose/models/message-read-status");

const MongooseGenericDAO = require("./mongoose-generic");

const DUPLICATE_KEY_CODE = 11000;

/**
 * True when a write error is caused only by duplicate keys (code 11000).
 * @param {Error & { code?: number, writeErrors?: { code?: number }[] }} error Write error
 * @returns {boolean}
 */
function isDuplicateKeyOnly(error) {
  const writeErrors = Array.isArray(error?.writeErrors) ? error.writeErrors : [];
  if (writeErrors.length > 0) {
    return writeErrors.every((writeError) => writeError?.code === DUPLICATE_KEY_CODE);
  }
  return error?.code === DUPLICATE_KEY_CODE;
}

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

  /**
   * Records a newly sent message in the read-status rows of the sender and of every current viewer.
   * Each user gets two writes, in order:
   * 1. an upsert that raises the sequence numbers with $max (a new viewer row starts with
   *    lastReadSequenceNumber = sequenceNumber - 1, so only the new message is unread);
   * 2. a conditional update that flips `viewed` only while it still holds: a viewer becomes unviewed
   *    only if their last read is older than this message, and the sender becomes viewed only if no
   *    newer message has reached their row.
   * Because the sequence numbers only grow, concurrent sends in any order leave every row with
   * viewed === (lastReadSequenceNumber >= latestSequenceNumber). Rows of users who can no longer view
   * the conversation are left unchanged. A batch that fails only on duplicate keys (a concurrent
   * first insert on the unique { userID, conversationType, conversationID } index) is retried once;
   * every write is idempotent.
   * @param {string} conversationType CONVERSATION_TYPE value
   * @param {string} conversationID SRF or Data Submission conversation ID
   * @param {string} senderID User ID of the sender
   * @param {string[]} viewerIDs User IDs who can currently view the conversation
   * @param {number} sequenceNumber The new message's sequenceNumber
   * @param {Date} sentAt The new message's sentAt
   * @returns {Promise<{ modified: number, upserted: number }>}
   * @throws {Error} When a write fails for any reason other than one retried duplicate key
   */
  async recordNewMessage(
    conversationType,
    conversationID,
    senderID,
    viewerIDs,
    sequenceNumber,
    sentAt
  ) {
    const latest = { latestSequenceNumber: sequenceNumber, latestMessageAt: sentAt };
    const rowFilter = (userID) => ({ userID, conversationType, conversationID });
    const viewerOps = [...new Set(viewerIDs || [])]
      .filter((userID) => userID && userID !== senderID)
      .flatMap((userID) => [
        {
          updateOne: {
            filter: rowFilter(userID),
            update: {
              $max: latest,
              $setOnInsert: {
                _id: uuidv4(),
                lastReadSequenceNumber: sequenceNumber - 1,
                lastReadAt: null,
                viewed: false,
              },
            },
            upsert: true,
          },
        },
        {
          updateOne: {
            filter: {
              ...rowFilter(userID),
              viewed: true,
              // $lt does not match null, the schema default for a row that was never read.
              $or: [
                { lastReadSequenceNumber: { $lt: sequenceNumber } },
                { lastReadSequenceNumber: null },
              ],
            },
            update: { $set: { viewed: false } },
          },
        },
      ]);
    const senderOps = [
      {
        updateOne: {
          filter: rowFilter(senderID),
          update: {
            $max: { ...latest, lastReadSequenceNumber: sequenceNumber, lastReadAt: sentAt },
            $setOnInsert: { _id: uuidv4(), viewed: true },
          },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: {
            ...rowFilter(senderID),
            viewed: false,
            latestSequenceNumber: { $lte: sequenceNumber },
          },
          update: { $set: { viewed: true } },
        },
      },
    ];
    try {
      const result = await this._bulkWriteWithRetry([...viewerOps, ...senderOps]);
      return {
        modified: result?.modifiedCount ?? 0,
        upserted: result?.upsertedCount ?? 0,
      };
    } catch (error) {
      console.error(`MessageReadStatusDAO.recordNewMessage failed for ${this._modelName}:`, {
        error: error.message,
        code: error.code,
        conversationType,
        conversationID,
        sequenceNumber,
        stack: error.stack,
      });
      throw new Error(`Failed to update many ${this._modelName}`);
    }
  }

  /**
   * Runs the writes in order, retrying the whole batch once when the only failures are duplicate
   * keys from a concurrent first insert of the same row. Ordered, so each user's upsert runs before
   * their conditional update.
   * @param {object[]} operations bulkWrite updateOne operations
   * @returns {Promise<object>} The bulkWrite result
   */
  async _bulkWriteWithRetry(operations) {
    try {
      return await this.model.bulkWrite(operations, { ordered: true });
    } catch (error) {
      if (!isDuplicateKeyOnly(error)) {
        throw error;
      }
      return this.model.bulkWrite(operations, { ordered: true });
    }
  }
}

module.exports = MessageReadStatusDAO;

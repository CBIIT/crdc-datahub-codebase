const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const { CONVERSATION_TYPES } = require("../../constants/message-constants");
const {
  MESSAGE_READ_STATUS_COLLECTION,
} = require("../../crdc-datahub-database-drivers/database-constants");

/**
 * Mongoose schema for per-user conversation read status in the messageReadStatus collection.
 */
const messageReadStatusSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => uuidv4(),
    },
    userID: {
      type: String,
      required: true,
    },
    conversationType: {
      type: String,
      required: true,
      enum: CONVERSATION_TYPES,
    },
    conversationID: {
      type: String,
      required: true,
    },
    viewed: {
      type: Boolean,
      required: true,
      default: false,
    },
    latestSequenceNumber: {
      type: Number,
      default: null,
    },
    lastReadSequenceNumber: {
      type: Number,
      default: null,
    },
    latestMessageAt: {
      type: Date,
    },
    lastReadAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: MESSAGE_READ_STATUS_COLLECTION,
    timestamps: false,
    versionKey: false,
  }
);

const MessageReadStatusModel =
  mongoose.models.MessageReadStatus || mongoose.model("MessageReadStatus", messageReadStatusSchema);

module.exports = MessageReadStatusModel;

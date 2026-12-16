const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const { CONVERSATION_TYPES } = require("../../constants/message-constants");
const { MESSAGE_COLLECTION } = require("../../crdc-datahub-database-drivers/database-constants");

/**
 * Embedded schema for file attachments. Written only in the message insert, after the
 * files have uploaded and been verified (upload-first), so a message never exists without its files.
 */
const messageAttachmentSchema = new mongoose.Schema({
  _id: {
    type: String,
    default: () => uuidv4(),
    immutable: true,
  },
  fileName: {
    type: String,
    required: true,
    immutable: true,
  },
  fileSizeBytes: {
    type: Number,
    required: true,
    immutable: true,
  },
  s3Key: {
    type: String,
    required: true,
    immutable: true,
  },
});

/**
 * Mongoose schema for messages in the messages collection.
 */
const messageSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => uuidv4(),
    },
    conversationID: {
      type: String,
      required: true,
      immutable: true,
    },
    conversationType: {
      type: String,
      required: true,
      enum: CONVERSATION_TYPES,
      immutable: true,
    },
    senderID: {
      type: String,
      required: true,
      immutable: true,
    },
    sequenceNumber: {
      type: Number,
      required: true,
      min: 1,
      immutable: true,
    },
    messageContent: {
      type: String,
      required: true,
      immutable: true,
    },
    sentAt: {
      type: Date,
      required: true,
      immutable: true,
    },
    attachments: {
      type: [messageAttachmentSchema],
      default: undefined,
      immutable: true,
    },
  },
  {
    collection: MESSAGE_COLLECTION,
    timestamps: false,
    versionKey: false,
  }
);

const MessageModel = mongoose.models.Message || mongoose.model("Message", messageSchema);

module.exports = MessageModel;

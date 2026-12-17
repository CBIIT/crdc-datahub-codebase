const { CONVERSATION_TYPE } = require("../../../constants/message-constants");
const MessageReadStatusModel = require("../../../mongoose/models/message-read-status");

const validReadStatusFields = () => ({
  userID: "user-1",
  conversationType: CONVERSATION_TYPE.DATA_SUBMISSION,
  conversationID: "sub-1",
});

describe("MessageReadStatus mongoose schema", () => {
  it("validates a valid read-status document and applies defaults", async () => {
    const doc = new MessageReadStatusModel(validReadStatusFields());
    await expect(doc.validate()).resolves.toBeUndefined();
    expect(typeof doc._id).toBe("string");
    expect(doc.viewed).toBe(false);
    expect(doc.latestSequenceNumber).toBeNull();
    expect(doc.lastReadSequenceNumber).toBeNull();
    expect(doc.lastReadAt).toBeNull();
  });

  it("reports each missing required field", async () => {
    const doc = new MessageReadStatusModel({});
    let error;
    try {
      await doc.validate();
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error.errors.userID).toBeDefined();
    expect(error.errors.conversationType).toBeDefined();
    expect(error.errors.conversationID).toBeDefined();
  });

  it("rejects an unknown conversationType", async () => {
    const doc = new MessageReadStatusModel({
      ...validReadStatusFields(),
      conversationType: "INVALID",
    });
    let error;
    try {
      await doc.validate();
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error.errors.conversationType).toBeDefined();
  });
});

const { CONVERSATION_TYPE } = require("../../../constants/message-constants");
const MessageModel = require("../../../mongoose/models/message");

const validMessageFields = () => ({
  conversationID: "conv-1",
  conversationType: CONVERSATION_TYPE.SRF,
  senderID: "user-1",
  sequenceNumber: 1,
  messageContent: "<p>Hello</p>",
  sentAt: new Date("2026-12-10T12:00:00Z"),
});

describe("Message mongoose schema", () => {
  it("validates a valid SRF message", async () => {
    const doc = new MessageModel(validMessageFields());
    await expect(doc.validate()).resolves.toBeUndefined();
    expect(typeof doc._id).toBe("string");
  });

  it("reports each missing required field", async () => {
    const doc = new MessageModel({});
    let error;
    try {
      await doc.validate();
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error.errors.conversationID).toBeDefined();
    expect(error.errors.conversationType).toBeDefined();
    expect(error.errors.senderID).toBeDefined();
    expect(error.errors.sequenceNumber).toBeDefined();
    expect(error.errors.messageContent).toBeDefined();
    expect(error.errors.sentAt).toBeDefined();
  });

  it("rejects an unknown conversationType", async () => {
    const doc = new MessageModel({
      ...validMessageFields(),
      conversationType: "UNKNOWN",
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

  it("rejects a sequenceNumber below 1", async () => {
    const doc = new MessageModel({
      ...validMessageFields(),
      sequenceNumber: 0,
    });
    let error;
    try {
      await doc.validate();
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error.errors.sequenceNumber).toBeDefined();
  });

  it("assigns a string _id to each attachment", async () => {
    const doc = new MessageModel({
      ...validMessageFields(),
      attachments: [
        {
          fileName: "report.pdf",
          fileSizeBytes: 1024,
          s3Key: "messages/conv-1/report.pdf",
        },
      ],
    });
    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.attachments).toHaveLength(1);
    expect(typeof doc.attachments[0]._id).toBe("string");
    expect(doc.attachments[0]._id.length).toBeGreaterThan(0);
  });

  it("leaves attachments absent when not provided", () => {
    const doc = new MessageModel(validMessageFields());
    expect(doc.attachments).toBeUndefined();
  });

  it("rejects an attachment missing required metadata", async () => {
    const doc = new MessageModel({
      ...validMessageFields(),
      attachments: [{ fileName: "report.pdf" }],
    });
    let error;
    try {
      await doc.validate();
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error.errors["attachments.0.fileSizeBytes"]).toBeDefined();
    expect(error.errors["attachments.0.s3Key"]).toBeDefined();
  });

  describe("attachment immutability", () => {
    const replacement = [{ fileName: "evil.exe", fileSizeBytes: 1, s3Key: "evil" }];
    let driverUpdateMany;
    let driverFindOneAndUpdate;

    beforeEach(() => {
      driverUpdateMany = jest
        .spyOn(MessageModel.collection, "updateMany")
        .mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
      driverFindOneAndUpdate = jest
        .spyOn(MessageModel.collection, "findOneAndUpdate")
        .mockResolvedValue(null);
      jest.spyOn(MessageModel.collection, "findOne").mockResolvedValue(null);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("drops an updateMany that replaces the whole attachments array", async () => {
      await MessageModel.updateMany({ _id: "m1" }, { $set: { attachments: replacement } });
      expect(driverUpdateMany).not.toHaveBeenCalled();
    });

    it("drops an updateMany that changes a nested attachment field", async () => {
      await MessageModel.updateMany({ _id: "m1" }, { $set: { "attachments.0.s3Key": "evil" } });
      expect(driverUpdateMany).not.toHaveBeenCalled();
    });

    it("drops an update by id that replaces the whole attachments array", async () => {
      await MessageModel.findByIdAndUpdate("m1", { $set: { attachments: replacement } }).lean();
      expect(driverFindOneAndUpdate).not.toHaveBeenCalled();
    });

    it("drops an update by id that changes a nested attachment field", async () => {
      await MessageModel.findByIdAndUpdate("m1", {
        $set: { "attachments.0.fileName": "evil" },
      }).lean();
      expect(driverFindOneAndUpdate).not.toHaveBeenCalled();
    });
  });
});

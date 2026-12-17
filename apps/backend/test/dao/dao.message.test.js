const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageDAO = require("../../dao/message");
const MongooseGenericDAO = require("../../dao/mongoose-generic");
const MessageModel = require("../../mongoose/models/message");

describe("MessageDAO", () => {
  let messageDAO;

  beforeEach(() => {
    messageDAO = new MessageDAO();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("initialization", () => {
    it("extends MongooseGenericDAO and uses the Message model", () => {
      expect(messageDAO).toBeInstanceOf(MongooseGenericDAO);
      expect(messageDAO.model).toBe(MessageModel);
      expect(messageDAO.model.modelName).toBe("Message");
    });
  });

  describe("listByConversation", () => {
    it("filters by conversationType and conversationID and sorts by sequenceNumber ascending", async () => {
      const findManySpy = jest.spyOn(messageDAO, "findMany").mockResolvedValue([]);
      await messageDAO.listByConversation(CONVERSATION_TYPE.SRF, "app-1");

      expect(findManySpy).toHaveBeenCalledWith(
        { conversationType: CONVERSATION_TYPE.SRF, conversationID: "app-1" },
        { sort: { sequenceNumber: 1 } }
      );
    });
  });

  describe("getNextSequenceNumber", () => {
    it("returns 1 when the conversation has no messages", async () => {
      const findFirstSpy = jest.spyOn(messageDAO, "findFirst").mockResolvedValue(null);

      await expect(messageDAO.getNextSequenceNumber(CONVERSATION_TYPE.SRF, "app-1")).resolves.toBe(
        1
      );

      expect(findFirstSpy).toHaveBeenCalledWith(
        { conversationType: CONVERSATION_TYPE.SRF, conversationID: "app-1" },
        { sort: { sequenceNumber: -1 }, projection: { sequenceNumber: 1 } }
      );
    });

    it("returns latest sequenceNumber + 1 when messages exist", async () => {
      jest.spyOn(messageDAO, "findFirst").mockResolvedValue({ sequenceNumber: 4 });

      await expect(
        messageDAO.getNextSequenceNumber(CONVERSATION_TYPE.DATA_SUBMISSION, "sub-1")
      ).resolves.toBe(5);
    });
  });

  describe("createMessage", () => {
    const baseMessage = {
      conversationType: CONVERSATION_TYPE.SRF,
      conversationID: "app-1",
      senderID: "user-1",
      messageContent: "Hello",
      sentAt: new Date("2026-12-10T12:00:00Z"),
    };

    it("retries with a fresh sequence number after a duplicate-key error", async () => {
      const seqSpy = jest
        .spyOn(messageDAO, "getNextSequenceNumber")
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2);
      const dupError = Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
      const createSpy = jest
        .spyOn(messageDAO.model, "create")
        .mockRejectedValueOnce(dupError)
        .mockResolvedValueOnce({
          toObject: () => ({ _id: "msg-2", ...baseMessage, sequenceNumber: 2 }),
        });

      const created = await messageDAO.createMessage(baseMessage);

      expect(seqSpy).toHaveBeenCalledTimes(2);
      expect(createSpy).toHaveBeenNthCalledWith(1, { ...baseMessage, sequenceNumber: 1 });
      expect(createSpy).toHaveBeenNthCalledWith(2, { ...baseMessage, sequenceNumber: 2 });
      expect(created).toMatchObject({ _id: "msg-2", id: "msg-2", sequenceNumber: 2 });
    });

    it("rethrows non-duplicate errors without retrying", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      const seqSpy = jest.spyOn(messageDAO, "getNextSequenceNumber").mockResolvedValue(1);
      const createSpy = jest
        .spyOn(messageDAO.model, "create")
        .mockRejectedValue(new Error("connection lost"));

      await expect(messageDAO.createMessage(baseMessage)).rejects.toThrow(
        "Failed to create Message"
      );

      expect(seqSpy).toHaveBeenCalledTimes(1);
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    it("stores verified attachments in the same insert as the message", async () => {
      jest.spyOn(messageDAO, "getNextSequenceNumber").mockResolvedValue(1);
      const attachments = [
        { fileName: "notes.txt", fileSizeBytes: 512, s3Key: "messages/app-1/notes.txt" },
      ];
      const createSpy = jest
        .spyOn(messageDAO.model, "create")
        .mockImplementation(async (doc) => ({ toObject: () => ({ _id: "msg-1", ...doc }) }));

      const created = await messageDAO.createMessage({ ...baseMessage, attachments });

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(createSpy).toHaveBeenCalledWith({ ...baseMessage, attachments, sequenceNumber: 1 });
      expect(created.attachments).toEqual(attachments);
    });

    it("does not store an empty attachments array", async () => {
      jest.spyOn(messageDAO, "getNextSequenceNumber").mockResolvedValue(1);
      const createSpy = jest
        .spyOn(messageDAO.model, "create")
        .mockImplementation(async (doc) => ({ toObject: () => ({ _id: "msg-1", ...doc }) }));

      await messageDAO.createMessage({ ...baseMessage, attachments: [] });

      expect(createSpy.mock.calls[0][0]).not.toHaveProperty("attachments");
    });
  });
});

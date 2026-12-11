const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageReadStatusDAO = require("../../dao/messageReadStatus");
const MongooseGenericDAO = require("../../dao/mongoose-generic");
const MessageReadStatusModel = require("../../mongoose/models/message-read-status");

describe("MessageReadStatusDAO", () => {
  let dao;

  beforeEach(() => {
    dao = new MessageReadStatusDAO();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("initialization", () => {
    it("extends MongooseGenericDAO and uses the MessageReadStatus model", () => {
      expect(dao).toBeInstanceOf(MongooseGenericDAO);
      expect(dao.model).toBe(MessageReadStatusModel);
      expect(dao.model.modelName).toBe("MessageReadStatus");
    });
  });

  describe("findByUserAndConversation", () => {
    it("queries by userID, conversationType, and conversationID", async () => {
      const findFirstSpy = jest.spyOn(dao, "findFirst").mockResolvedValue(null);

      await dao.findByUserAndConversation("user-1", CONVERSATION_TYPE.SRF, "app-1");

      expect(findFirstSpy).toHaveBeenCalledWith({
        userID: "user-1",
        conversationType: CONVERSATION_TYPE.SRF,
        conversationID: "app-1",
      });
    });
  });

  describe("listByUser", () => {
    it("filters by userID and sorts by latestMessageAt descending", async () => {
      const findManySpy = jest.spyOn(dao, "findMany").mockResolvedValue([]);

      await dao.listByUser("user-1");

      expect(findManySpy).toHaveBeenCalledWith(
        { userID: "user-1" },
        { sort: { latestMessageAt: -1 } }
      );
    });
  });

  describe("hasUnread", () => {
    it("returns true when an unviewed row exists", async () => {
      const findFirstSpy = jest.spyOn(dao, "findFirst").mockResolvedValue({ _id: "rs-1" });

      await expect(dao.hasUnread("user-1")).resolves.toBe(true);

      expect(findFirstSpy).toHaveBeenCalledWith(
        { userID: "user-1", viewed: false },
        { projection: { _id: 1 } }
      );
    });

    it("returns false when no unviewed row exists", async () => {
      jest.spyOn(dao, "findFirst").mockResolvedValue(null);

      await expect(dao.hasUnread("user-1")).resolves.toBe(false);
    });
  });

  describe("listByConversation", () => {
    it("filters by conversationType and conversationID", async () => {
      const findManySpy = jest.spyOn(dao, "findMany").mockResolvedValue([]);

      await dao.listByConversation(CONVERSATION_TYPE.DATA_SUBMISSION, "sub-1");

      expect(findManySpy).toHaveBeenCalledWith({
        conversationType: CONVERSATION_TYPE.DATA_SUBMISSION,
        conversationID: "sub-1",
      });
    });
  });
});

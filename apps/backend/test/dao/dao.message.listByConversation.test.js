const MessageDAO = require("../../dao/message");

describe("MessageDAO", () => {
  let messageDAO;

  beforeAll(() => {
    messageDAO = new MessageDAO();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("listByConversation", () => {
    const BASE_CASE = {
      conversationType: "SRF",
      conversationID: "app-1",
      page: { skip: 0, limit: 100 },
      filter: { conversationType: "SRF", conversationID: "app-1" },
      messages: [
        { _id: "msg-1", sequenceNumber: 1 },
        { _id: "msg-2", sequenceNumber: 2 },
      ],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(messageDAO, "findMany").mockResolvedValue(input.findManyReturns);
      // Act
      const result = await messageDAO.listByConversation(...input.args);
      // Assert
      expect(messageDAO.findMany).toHaveBeenCalledWith(...expected.findManyCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the page sorted by sequenceNumber ascending when a page is given",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, BASE_CASE.page],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [
              BASE_CASE.filter,
              { sort: { sequenceNumber: 1 }, skip: 0, limit: 100 },
            ],
            result: BASE_CASE.messages,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should sort by sequenceNumber only when no page is given",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [BASE_CASE.filter, { sort: { sequenceNumber: 1 } }],
            result: BASE_CASE.messages,
          },
        },
        {
          name: "should pass skip and limit through when the page is in the middle of the conversation",
          input: {
            args: ["DATA_SUBMISSION", "sub-1", { skip: 40, limit: 20 }],
            findManyReturns: [],
          },
          expected: {
            findManyCalledWith: [
              { conversationType: "DATA_SUBMISSION", conversationID: "sub-1" },
              { sort: { sequenceNumber: 1 }, skip: 40, limit: 20 },
            ],
            result: [],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should pass a limit of 0 through when the page asks for no messages",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, { skip: 0, limit: 0 }],
            findManyReturns: [],
          },
          expected: {
            findManyCalledWith: [
              BASE_CASE.filter,
              { sort: { sequenceNumber: 1 }, skip: 0, limit: 0 },
            ],
            result: [],
          },
        },
        {
          name: "should sort by sequenceNumber only when the page is an empty object",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, {}],
            findManyReturns: BASE_CASE.messages,
          },
          expected: {
            findManyCalledWith: [BASE_CASE.filter, { sort: { sequenceNumber: 1 } }],
            result: BASE_CASE.messages,
          },
        },
        {
          name: "should pass only skip when the page has no limit",
          input: {
            args: [BASE_CASE.conversationType, BASE_CASE.conversationID, { skip: 5 }],
            findManyReturns: [],
          },
          expected: {
            findManyCalledWith: [BASE_CASE.filter, { sort: { sequenceNumber: 1 }, skip: 5 }],
            result: [],
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

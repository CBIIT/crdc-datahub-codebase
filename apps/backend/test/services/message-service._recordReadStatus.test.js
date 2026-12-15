const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let messageReadStatusDAO;

  beforeAll(() => {
    // Database write; the DAO has its own tests
    messageReadStatusDAO = { recordNewMessage: jest.fn() };
    service = new MessageService({}, {}, {}, {}, {}, {}, messageReadStatusDAO);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_recordReadStatus", () => {
    const BASE_CASE = {
      target: {
        _id: "app-1",
        applicantID: "owner-1",
        status: "In Progress",
        pendingConditions: [],
      },
      message: {
        _id: "msg-1",
        conversationType: "SRF",
        conversationID: "app-1",
        senderID: "owner-1",
        sequenceNumber: 2,
        messageContent: "Hi",
        sentAt: new Date("2026-12-14T12:00:00.000Z"),
      },
      viewerIDs: ["owner-1", "admin-1"],
    };

    const runRecordedCase = async ({ input, expected }) => {
      // Arrange
      // Same-class collaborator has its own tests; only the wiring is tested here
      jest.spyOn(service, "_listViewerIDs").mockResolvedValue(input._listViewerIDsReturns);
      messageReadStatusDAO.recordNewMessage.mockResolvedValue(input.recordNewMessageReturns);
      // Act
      const result = await service._recordReadStatus(...input.args);
      // Assert
      expect(service._listViewerIDs).toHaveBeenCalledWith(...expected._listViewerIDsCalledWith);
      expect(messageReadStatusDAO.recordNewMessage).toHaveBeenCalledWith(
        ...expected.recordNewMessageCalledWith
      );
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should record the message for the conversation's viewers when the viewer list loads",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.target, BASE_CASE.message],
            _listViewerIDsReturns: BASE_CASE.viewerIDs,
            recordNewMessageReturns: { modified: 1, upserted: 1 },
          },
          expected: {
            _listViewerIDsCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.target],
            recordNewMessageCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "owner-1",
              BASE_CASE.viewerIDs,
              2,
              BASE_CASE.message.sentAt,
            ],
            result: undefined,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runRecordedCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should record the message with an empty viewer list when nobody else can view",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.target, BASE_CASE.message],
            _listViewerIDsReturns: [],
            recordNewMessageReturns: { modified: 0, upserted: 1 },
          },
          expected: {
            _listViewerIDsCalledWith: [CONVERSATION_TYPE.SRF, BASE_CASE.target],
            recordNewMessageCalledWith: [
              CONVERSATION_TYPE.SRF,
              "app-1",
              "owner-1",
              [],
              2,
              BASE_CASE.message.sentAt,
            ],
            result: undefined,
          },
        },
      ];

      it.each(coreCases)("$name", runRecordedCase);

      const coreCasesWhenViewerListFails = [
        {
          name: "should resolve without recording when the viewer list fails to load",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.target, BASE_CASE.message],
            _listViewerIDsRejects: "viewer lookup failed",
          },
          expected: { recordNewMessageCalled: false, result: undefined },
        },
      ];

      it.each(coreCasesWhenViewerListFails)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborator has its own tests; here it only fails
        jest
          .spyOn(service, "_listViewerIDs")
          .mockRejectedValue(new Error(input._listViewerIDsRejects));
        // Silences the failure log, which is not part of this assertion
        jest.spyOn(console, "error").mockImplementation(() => {});
        // Act
        const result = await service._recordReadStatus(...input.args);
        // Assert
        expect(messageReadStatusDAO.recordNewMessage).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const coreCasesWhenRecordFails = [
        {
          name: "should resolve when recording the read status fails",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.target, BASE_CASE.message],
            _listViewerIDsReturns: BASE_CASE.viewerIDs,
            recordNewMessageRejects: "write failed",
          },
          expected: { result: undefined },
        },
      ];

      it.each(coreCasesWhenRecordFails)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborator has its own tests; only the wiring is tested here
        jest.spyOn(service, "_listViewerIDs").mockResolvedValue(input._listViewerIDsReturns);
        messageReadStatusDAO.recordNewMessage.mockRejectedValue(
          new Error(input.recordNewMessageRejects)
        );
        // Silences the failure log, which is not part of this assertion
        jest.spyOn(console, "error").mockImplementation(() => {});
        // Act
        const result = await service._recordReadStatus(...input.args);
        // Assert
        expect(result).toBe(expected.result);
      });
    });
  });
});

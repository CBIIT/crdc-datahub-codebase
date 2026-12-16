const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_canReadConversation", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      conversationType: "SRF",
      conversationID: "app-1",
      target: {
        _id: "app-1",
        applicantID: "user-1",
        status: "In Progress",
        pendingConditions: [],
      },
      submission: { _id: "sub-1", submitterID: "user-1", status: "In Progress" },
    };

    // Collaborators have their own unit tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      jest
        .spyOn(service, "_loadConversationTarget")
        .mockResolvedValue(input._loadConversationTargetReturns);
      if (input._loadConversationTargetRejects) {
        service._loadConversationTarget.mockRejectedValue(
          new Error(input._loadConversationTargetRejects)
        );
      }
      jest.spyOn(service, "_canSend").mockResolvedValue(input._canSendReturns);
      if (input._canSendRejects) {
        service._canSend.mockRejectedValue(new Error(input._canSendRejects));
      }
      jest.spyOn(service, "_hasViewPermission").mockResolvedValue(input._hasViewPermissionReturns);
      if (input._hasViewPermissionRejects) {
        service._hasViewPermission.mockRejectedValue(new Error(input._hasViewPermissionRejects));
      }
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._canReadConversation(...input.args);
      // Assert
      expect(service._loadConversationTarget).toHaveBeenCalledWith(
        ...expected._loadConversationTargetCalledWith
      );
      if (expected._canSendCalledWith) {
        expect(service._canSend).toHaveBeenCalledWith(...expected._canSendCalledWith);
      } else {
        expect(service._canSend).not.toHaveBeenCalled();
      }
      if (expected._hasViewPermissionCalledWith) {
        expect(service._hasViewPermission).toHaveBeenCalledWith(
          ...expected._hasViewPermissionCalledWith
        );
      } else {
        expect(service._hasViewPermission).not.toHaveBeenCalled();
      }
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true without a view check when the user can send",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendReturns: true,
          },
          expected: {
            _loadConversationTargetCalledWith: ["SRF", "app-1"],
            _canSendCalledWith: [BASE_CASE.user, "SRF", BASE_CASE.target, expect.any(Map)],
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return true when the user cannot send but can view",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _loadConversationTargetCalledWith: ["SRF", "app-1"],
            _canSendCalledWith: [BASE_CASE.user, "SRF", BASE_CASE.target, expect.any(Map)],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "SRF",
              BASE_CASE.target,
              expect.any(Map),
            ],
            result: true,
          },
        },
        {
          name: "should return false when the user can neither send nor view",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendReturns: false,
            _hasViewPermissionReturns: false,
          },
          expected: {
            _loadConversationTargetCalledWith: ["SRF", "app-1"],
            _canSendCalledWith: [BASE_CASE.user, "SRF", BASE_CASE.target, expect.any(Map)],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "SRF",
              BASE_CASE.target,
              expect.any(Map),
            ],
            result: false,
          },
        },
        {
          name: "should check Data Submission conversations the same way",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", "sub-1"],
            _loadConversationTargetReturns: BASE_CASE.submission,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _loadConversationTargetCalledWith: ["DATA_SUBMISSION", "sub-1"],
            _canSendCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.submission,
              expect.any(Map),
            ],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.submission,
              expect.any(Map),
            ],
            result: true,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the conversation does not exist",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: null,
          },
          expected: { _loadConversationTargetCalledWith: ["SRF", "app-1"], result: false },
        },
        {
          name: "should return false when the target is undefined",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: undefined,
          },
          expected: { _loadConversationTargetCalledWith: ["SRF", "app-1"], result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the conversation lookup fails",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetRejects: "lookup failed",
          },
          expected: { error: "lookup failed" },
        },
        {
          name: "should throw when the send check fails",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendRejects: "scope failed",
          },
          expected: { error: "scope failed" },
        },
        {
          name: "should throw when the view check fails",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendReturns: false,
            _hasViewPermissionRejects: "scope failed",
          },
          expected: { error: "scope failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._canReadConversation(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should pass the user and target through unchanged",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: { userIsSame: true, targetIsSame: true },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._canReadConversation(...input.args);
        // Assert
        const [sendUser, , sendTarget] = service._canSend.mock.calls[0];
        const [viewUser, , viewTarget] = service._hasViewPermission.mock.calls[0];
        expect(sendUser === input.args[0] && viewUser === input.args[0]).toBe(expected.userIsSame);
        expect(
          sendTarget === input._loadConversationTargetReturns &&
            viewTarget === input._loadConversationTargetReturns
        ).toBe(expected.targetIsSame);
      });

      const memoCases = [
        {
          name: "should give the send check and the view check the same scope memo",
          input: {
            args: [BASE_CASE.user, BASE_CASE.conversationType, BASE_CASE.conversationID],
            _loadConversationTargetReturns: BASE_CASE.target,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: { memoIsMap: true, memoIsShared: true },
        },
      ];

      it.each(memoCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._canReadConversation(...input.args);
        // Assert
        const sendMemo = service._canSend.mock.calls[0][3];
        const viewMemo = service._hasViewPermission.mock.calls[0][3];
        expect(sendMemo instanceof Map).toBe(expected.memoIsMap);
        expect(sendMemo === viewMemo).toBe(expected.memoIsShared);
      });
    });
  });
});

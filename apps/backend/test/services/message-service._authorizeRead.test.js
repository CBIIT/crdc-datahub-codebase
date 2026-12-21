const ERROR = require("../../constants/error-constants");
const { CONVERSATION_TYPE } = require("../../constants/message-constants");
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

  describe("_authorizeRead", () => {
    const BASE_CASE = {
      user: { _id: "user-1", role: "Submitter" },
      srfTarget: {
        _id: "app-1",
        applicantID: "user-1",
        status: "In Progress",
        pendingConditions: [],
      },
      submission: { _id: "sub-1", submitterID: "user-1", status: "In Progress" },
    };

    // Same-class collaborators have their own tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      jest
        .spyOn(service, "_loadConversationTarget")
        .mockResolvedValue(input._loadConversationTargetReturns);
      jest.spyOn(service, "_canSend").mockResolvedValue(input._canSendReturns);
      jest.spyOn(service, "_hasViewPermission").mockResolvedValue(input._hasViewPermissionReturns);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the target with send permission and skip the view check when the user can send",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: true,
          },
          expected: {
            _loadConversationTargetCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            _canSendCalledWith: [
              BASE_CASE.user,
              CONVERSATION_TYPE.SRF,
              BASE_CASE.srfTarget,
              expect.any(Map),
            ],
            _hasViewPermissionCalled: false,
            result: { target: BASE_CASE.srfTarget, hasSendPermission: true },
          },
        },
      ];

      it.each(goldenPathCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._authorizeRead(...input.args);
        // Assert
        expect(service._loadConversationTarget).toHaveBeenCalledWith(
          ...expected._loadConversationTargetCalledWith
        );
        expect(service._canSend).toHaveBeenCalledWith(...expected._canSendCalledWith);
        expect(service._hasViewPermission).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return the target without send permission when the user can only view",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _loadConversationTargetCalledWith: [CONVERSATION_TYPE.SRF, "app-1"],
            _canSendCalledWith: [
              BASE_CASE.user,
              CONVERSATION_TYPE.SRF,
              BASE_CASE.srfTarget,
              expect.any(Map),
            ],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              CONVERSATION_TYPE.SRF,
              BASE_CASE.srfTarget,
              expect.any(Map),
            ],
            result: { target: BASE_CASE.srfTarget, hasSendPermission: false },
          },
        },
        {
          name: "should pass the Data Submission type and ID through",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.DATA_SUBMISSION, "sub-1"],
            _loadConversationTargetReturns: BASE_CASE.submission,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _loadConversationTargetCalledWith: [CONVERSATION_TYPE.DATA_SUBMISSION, "sub-1"],
            _canSendCalledWith: [
              BASE_CASE.user,
              CONVERSATION_TYPE.DATA_SUBMISSION,
              BASE_CASE.submission,
              expect.any(Map),
            ],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              CONVERSATION_TYPE.DATA_SUBMISSION,
              BASE_CASE.submission,
              expect.any(Map),
            ],
            result: { target: BASE_CASE.submission, hasSendPermission: false },
          },
        },
      ];

      it.each(coreCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._authorizeRead(...input.args);
        // Assert
        expect(service._loadConversationTarget).toHaveBeenCalledWith(
          ...expected._loadConversationTargetCalledWith
        );
        expect(service._canSend).toHaveBeenCalledWith(...expected._canSendCalledWith);
        expect(service._hasViewPermission).toHaveBeenCalledWith(
          ...expected._hasViewPermissionCalledWith
        );
        expect(result).toEqual(expected.result);
      });
    });

    describe("edge cases", () => {
      const errorCases = [
        {
          name: "should throw when the conversation does not exist",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: null,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw when the user can neither send nor view",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: false,
            _hasViewPermissionReturns: false,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
        {
          name: "should throw when the target is undefined",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: undefined,
          },
          expected: { error: ERROR.MESSAGE.INVALID_PERMISSION },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._authorizeRead(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should pass the same user object to every check",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: { user: BASE_CASE.user },
        },
      ];

      it.each(comprehensiveCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        await service._authorizeRead(...input.args);
        // Assert
        expect(service._canSend.mock.calls[0][0]).toBe(expected.user);
        expect(service._hasViewPermission.mock.calls[0][0]).toBe(expected.user);
      });

      const memoCases = [
        {
          name: "should give the send check and the view check the same scope memo",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, "app-1"],
            _loadConversationTargetReturns: BASE_CASE.srfTarget,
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
        await service._authorizeRead(...input.args);
        // Assert
        const sendMemo = service._canSend.mock.calls[0][3];
        const viewMemo = service._hasViewPermission.mock.calls[0][3];
        expect(sendMemo instanceof Map).toBe(expected.memoIsMap);
        expect(sendMemo === viewMemo).toBe(expected.memoIsShared);
      });
    });
  });
});

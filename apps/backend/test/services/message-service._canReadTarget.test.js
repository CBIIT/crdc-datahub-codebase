const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Every collaborator is a same-class method replaced per case
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_canReadTarget", () => {
    const BASE_CASE = {
      user: { _id: "user-1" },
      dsTarget: { _id: "sub-1", submitterID: "user-2", studyID: "study-1" },
      srfTarget: { _id: "app-1", applicantID: "user-2" },
      memo: new Map(),
    };

    // Collaborators have their own unit tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      if (input._canSendRejects) {
        jest.spyOn(service, "_canSend").mockRejectedValue(new Error(input._canSendRejects));
      } else {
        jest.spyOn(service, "_canSend").mockResolvedValue(input._canSendReturns);
      }
      if (input._hasViewPermissionRejects) {
        jest
          .spyOn(service, "_hasViewPermission")
          .mockRejectedValue(new Error(input._hasViewPermissionRejects));
      } else {
        jest
          .spyOn(service, "_hasViewPermission")
          .mockResolvedValue(input._hasViewPermissionReturns);
      }
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._canReadTarget(...input.args);
      // Assert
      expect(service._canSend).toHaveBeenCalledTimes(1);
      expect(service._canSend).toHaveBeenCalledWith(...expected._canSendCalledWith);
      if (expected._hasViewPermissionCalledWith) {
        expect(service._hasViewPermission).toHaveBeenCalledTimes(1);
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
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, BASE_CASE.memo],
            _canSendReturns: true,
          },
          expected: {
            _canSendCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.dsTarget,
              BASE_CASE.memo,
            ],
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return the view check result when the user cannot send and can view",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, BASE_CASE.memo],
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _canSendCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.dsTarget,
              BASE_CASE.memo,
            ],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.dsTarget,
              BASE_CASE.memo,
            ],
            result: true,
          },
        },
        {
          name: "should return false when the user can neither send nor view",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, BASE_CASE.memo],
            _canSendReturns: false,
            _hasViewPermissionReturns: false,
          },
          expected: {
            _canSendCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.dsTarget,
              BASE_CASE.memo,
            ],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.dsTarget,
              BASE_CASE.memo,
            ],
            result: false,
          },
        },
        {
          name: "should pass the SRF type and target through to both checks",
          input: {
            args: [BASE_CASE.user, "SRF", BASE_CASE.srfTarget, BASE_CASE.memo],
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _canSendCalledWith: [BASE_CASE.user, "SRF", BASE_CASE.srfTarget, BASE_CASE.memo],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "SRF",
              BASE_CASE.srfTarget,
              BASE_CASE.memo,
            ],
            result: true,
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesWithoutChecks = [
        {
          name: "should return false without checks when the target is null",
          input: { args: [BASE_CASE.user, "DATA_SUBMISSION", null, BASE_CASE.memo] },
          expected: { result: false },
        },
        {
          name: "should return false without checks when the target is undefined",
          input: { args: [BASE_CASE.user, "DATA_SUBMISSION", undefined, BASE_CASE.memo] },
          expected: { result: false },
        },
      ];

      it.each(edgeCasesWithoutChecks)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators({ _canSendReturns: true, _hasViewPermissionReturns: true });
        // Act
        const result = await service._canReadTarget(...input.args);
        // Assert
        expect(service._canSend).not.toHaveBeenCalled();
        expect(service._hasViewPermission).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const edgeCases = [
        {
          name: "should pass an undefined memo through",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, undefined],
            _canSendReturns: false,
            _hasViewPermissionReturns: true,
          },
          expected: {
            _canSendCalledWith: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, undefined],
            _hasViewPermissionCalledWith: [
              BASE_CASE.user,
              "DATA_SUBMISSION",
              BASE_CASE.dsTarget,
              undefined,
            ],
            result: true,
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the send check fails",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, BASE_CASE.memo],
            _canSendRejects: "scope lookup failed",
          },
          expected: { error: "scope lookup failed" },
        },
        {
          name: "should throw when the view check fails",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.dsTarget, BASE_CASE.memo],
            _canSendReturns: false,
            _hasViewPermissionRejects: "scope lookup failed",
          },
          expected: { error: "scope lookup failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act + Assert
        await expect(service._canReadTarget(...input.args)).rejects.toThrow(expected.error);
      });
    });
  });
});

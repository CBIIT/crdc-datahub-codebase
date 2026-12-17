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

  describe("_canSend", () => {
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
        .spyOn(service, "_checkSendMessagePermissions")
        .mockResolvedValue(input._checkSendMessagePermissionsReturns);
      jest
        .spyOn(service, "_checkSendMessagePermissionsForSubmission")
        .mockResolvedValue(input._checkSendMessagePermissionsForSubmissionReturns);
    };

    const runSrfCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._canSend(...input.args);
      // Assert
      expect(service._checkSendMessagePermissions).toHaveBeenCalledWith(
        ...expected._checkSendMessagePermissionsCalledWith
      );
      expect(service._checkSendMessagePermissionsForSubmission).not.toHaveBeenCalled();
      expect(result).toBe(expected.result);
    };

    const runDataSubmissionCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._canSend(...input.args);
      // Assert
      expect(service._checkSendMessagePermissionsForSubmission).toHaveBeenCalledWith(
        ...expected._checkSendMessagePermissionsForSubmissionCalledWith
      );
      expect(service._checkSendMessagePermissions).not.toHaveBeenCalled();
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCasesForSRF = [
        {
          name: "should use the SRF check with the applicant ID when the type is SRF",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            _checkSendMessagePermissionsReturns: true,
          },
          expected: {
            _checkSendMessagePermissionsCalledWith: [BASE_CASE.user, "user-1", undefined],
            _checkSendMessagePermissionsForSubmissionCalled: false,
            result: true,
          },
        },
      ];

      it.each(goldenPathCasesForSRF)("$name", runSrfCase);
    });

    describe("core", () => {
      const coreCasesForSRF = [
        {
          name: "should return false when the SRF check denies",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            _checkSendMessagePermissionsReturns: false,
          },
          expected: {
            _checkSendMessagePermissionsCalledWith: [BASE_CASE.user, "user-1", undefined],
            _checkSendMessagePermissionsForSubmissionCalled: false,
            result: false,
          },
        },
      ];

      it.each(coreCasesForSRF)("$name", runSrfCase);

      const coreCasesForDataSubmission = [
        {
          name: "should use the Data Submission check with the submission when the type is DATA_SUBMISSION",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            _checkSendMessagePermissionsForSubmissionReturns: true,
          },
          expected: {
            _checkSendMessagePermissionsForSubmissionCalledWith: [
              BASE_CASE.user,
              BASE_CASE.submission,
              undefined,
            ],
            _checkSendMessagePermissionsCalled: false,
            result: true,
          },
        },
        {
          name: "should return false when the Data Submission check denies",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            _checkSendMessagePermissionsForSubmissionReturns: false,
          },
          expected: {
            _checkSendMessagePermissionsForSubmissionCalledWith: [
              BASE_CASE.user,
              BASE_CASE.submission,
              undefined,
            ],
            _checkSendMessagePermissionsCalled: false,
            result: false,
          },
        },
      ];

      it.each(coreCasesForDataSubmission)("$name", runDataSubmissionCase);
    });

    describe("edge cases", () => {
      const edgeCasesForOtherTypes = [
        {
          name: "should use the Data Submission check when the type is not SRF",
          input: {
            args: [BASE_CASE.user, "OTHER", BASE_CASE.submission],
            _checkSendMessagePermissionsForSubmissionReturns: false,
          },
          expected: {
            _checkSendMessagePermissionsForSubmissionCalledWith: [
              BASE_CASE.user,
              BASE_CASE.submission,
              undefined,
            ],
            _checkSendMessagePermissionsCalled: false,
            result: false,
          },
        },
      ];

      it.each(edgeCasesForOtherTypes)("$name", runDataSubmissionCase);

      const errorCases = [
        {
          name: "should throw when the SRF check fails",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            _checkSendMessagePermissionsRejects: "srf failed",
          },
          expected: { error: "srf failed" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborator has its own tests; here it only fails
        jest
          .spyOn(service, "_checkSendMessagePermissions")
          .mockRejectedValue(new Error(input._checkSendMessagePermissionsRejects));
        // Act + Assert
        await expect(service._canSend(...input.args)).rejects.toThrow(expected.error);
      });
    });

    describe("scope memo", () => {
      const memoCases = [
        {
          name: "should pass the memo to the SRF check",
          input: {
            args: [BASE_CASE.user, "SRF", BASE_CASE.srfTarget],
            method: "_checkSendMessagePermissions",
          },
          expected: { memoIndex: 2 },
        },
        {
          name: "should pass the memo to the Data Submission check",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission],
            method: "_checkSendMessagePermissionsForSubmission",
          },
          expected: { memoIndex: 2 },
        },
      ];

      it.each(memoCases)("$name", async ({ input, expected }) => {
        // Arrange
        jest.spyOn(service, "_checkSendMessagePermissions").mockResolvedValue(true);
        jest.spyOn(service, "_checkSendMessagePermissionsForSubmission").mockResolvedValue(true);
        const memo = new Map();
        // Act
        await service._canSend(...input.args, memo);
        // Assert
        expect(service[input.method].mock.calls[0][expected.memoIndex]).toBe(memo);
      });
    });
  });
});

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

  describe("_hasViewPermission", () => {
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
        .spyOn(service, "_checkViewMessagePermissions")
        .mockResolvedValue(input._checkViewMessagePermissionsReturns);
      jest.spyOn(service, "_canViewSubmission").mockResolvedValue(input._canViewSubmissionReturns);
    };

    const runSrfCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._hasViewPermission(...input.args);
      // Assert
      expect(service._checkViewMessagePermissions).toHaveBeenCalledWith(
        ...expected._checkViewMessagePermissionsCalledWith
      );
      expect(service._canViewSubmission).not.toHaveBeenCalled();
      expect(result).toBe(expected.result);
    };

    const runDataSubmissionCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._hasViewPermission(...input.args);
      // Assert
      expect(service._canViewSubmission).toHaveBeenCalledWith(
        ...expected._canViewSubmissionCalledWith
      );
      expect(service._checkViewMessagePermissions).not.toHaveBeenCalled();
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the SRF view check passes",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            _checkViewMessagePermissionsReturns: true,
          },
          expected: {
            _checkViewMessagePermissionsCalledWith: [BASE_CASE.user, "user-1", undefined],
            _canViewSubmissionCalled: false,
            result: true,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runSrfCase);
    });

    describe("core", () => {
      const coreCasesSrf = [
        {
          name: "should return false when the SRF view check fails",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            _checkViewMessagePermissionsReturns: false,
          },
          expected: {
            _checkViewMessagePermissionsCalledWith: [BASE_CASE.user, "user-1", undefined],
            _canViewSubmissionCalled: false,
            result: false,
          },
        },
      ];

      it.each(coreCasesSrf)("$name", runSrfCase);

      const coreCasesDataSubmission = [
        {
          name: "should return true when the Data Submission view check passes",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            _canViewSubmissionReturns: true,
          },
          expected: {
            _canViewSubmissionCalledWith: [BASE_CASE.user, BASE_CASE.submission, undefined],
            _checkViewMessagePermissionsCalled: false,
            result: true,
          },
        },
        {
          name: "should return false when the Data Submission view check fails",
          input: {
            args: [BASE_CASE.user, CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            _canViewSubmissionReturns: false,
          },
          expected: {
            _canViewSubmissionCalledWith: [BASE_CASE.user, BASE_CASE.submission, undefined],
            _checkViewMessagePermissionsCalled: false,
            result: false,
          },
        },
      ];

      it.each(coreCasesDataSubmission)("$name", runDataSubmissionCase);
    });

    describe("edge cases", () => {
      const edgeCasesSrf = [
        {
          name: "should pass an undefined applicant ID when the SRF target has none",
          input: {
            args: [
              BASE_CASE.user,
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                status: BASE_CASE.srfTarget.status,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
            ],
            _checkViewMessagePermissionsReturns: false,
          },
          expected: {
            _checkViewMessagePermissionsCalledWith: [BASE_CASE.user, undefined, undefined],
            _canViewSubmissionCalled: false,
            result: false,
          },
        },
      ];

      it.each(edgeCasesSrf)("$name", runSrfCase);

      const edgeCasesDataSubmission = [
        {
          name: "should use the Data Submission check when the conversation type is unknown",
          input: {
            args: [BASE_CASE.user, "OTHER", BASE_CASE.submission],
            _canViewSubmissionReturns: false,
          },
          expected: {
            _canViewSubmissionCalledWith: [BASE_CASE.user, BASE_CASE.submission, undefined],
            _checkViewMessagePermissionsCalled: false,
            result: false,
          },
        },
      ];

      it.each(edgeCasesDataSubmission)("$name", runDataSubmissionCase);
    });

    describe("scope memo", () => {
      const memoCases = [
        {
          name: "should pass the memo to the SRF view check",
          input: {
            args: [BASE_CASE.user, "SRF", BASE_CASE.srfTarget],
            method: "_checkViewMessagePermissions",
          },
          expected: { memoIndex: 2 },
        },
        {
          name: "should pass the memo to the Data Submission view check",
          input: {
            args: [BASE_CASE.user, "DATA_SUBMISSION", BASE_CASE.submission],
            method: "_canViewSubmission",
          },
          expected: { memoIndex: 2 },
        },
      ];

      it.each(memoCases)("$name", async ({ input, expected }) => {
        // Arrange
        jest.spyOn(service, "_checkViewMessagePermissions").mockResolvedValue(true);
        jest.spyOn(service, "_canViewSubmission").mockResolvedValue(true);
        const memo = new Map();
        // Act
        await service._hasViewPermission(...input.args, memo);
        // Assert
        expect(service[input.method].mock.calls[0][expected.memoIndex]).toBe(memo);
      });
    });
  });
});

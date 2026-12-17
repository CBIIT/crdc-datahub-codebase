const { COLLABORATOR_PERMISSIONS } = require("../../constants/submission-constants");
const {
  DATA_SUBMISSION,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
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

  describe("_checkSendMessagePermissionsForSubmission", () => {
    const BASE_CASE = {
      owner: { _id: "user-1", role: "Submitter", studies: [{ _id: "study-1" }], dataCommons: [] },
      editor: { _id: "user-2", role: "Submitter", studies: [{ _id: "study-1" }], dataCommons: [] },
      demotedEditor: {
        _id: "user-2",
        role: "User",
        studies: [{ _id: "study-1" }],
        dataCommons: [],
      },
      offStudyEditor: {
        _id: "user-2",
        role: "Submitter",
        studies: [{ _id: "study-2" }],
        dataCommons: [],
      },
      legacyEditor: { _id: "user-2", role: "Submitter", studies: ["study-1"], dataCommons: [] },
      noAccess: {
        _id: "user-3",
        role: "Submitter",
        studies: [{ _id: "study-1" }],
        dataCommons: [],
      },
      reviewer: {
        _id: "user-9",
        role: "Federal Lead",
        studies: [{ _id: "study-1" }],
        dataCommons: [],
      },
      submission: {
        _id: "sub-1",
        submitterID: "user-1",
        studyID: "study-1",
        dataCommons: "CDS",
        status: "In Progress",
        collaborators: [
          {
            collaboratorID: "user-2",
            collaboratorName: "Two",
            permission: COLLABORATOR_PERMISSIONS.CAN_EDIT,
          },
          {
            collaboratorID: "user-3",
            collaboratorName: "Three",
            permission: COLLABORATOR_PERMISSIONS.NO_ACCESS,
          },
        ],
      },
    };

    // Same-class collaborators have their own tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      jest.spyOn(service, "_canViewSubmission").mockResolvedValue(input._canViewSubmissionReturns);
      jest
        .spyOn(service, "_hasSubmissionScope")
        .mockResolvedValue(input._hasSubmissionScopeReturns);
    };

    const runReviewDecidesCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await service._checkSendMessagePermissionsForSubmission(...input.args);
      // Assert
      expect(service._hasSubmissionScope).toHaveBeenCalledWith(
        ...expected._hasSubmissionScopeCalledWith
      );
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCasesWhenOwnerCanView = [
        {
          name: "should return true without checking review when the owner can view the submission",
          input: { args: [BASE_CASE.owner, BASE_CASE.submission], _canViewSubmissionReturns: true },
          expected: {
            _canViewSubmissionCalledWith: [BASE_CASE.owner, BASE_CASE.submission, undefined],
            _hasSubmissionScopeCalled: false,
            result: true,
          },
        },
      ];

      it.each(goldenPathCasesWhenOwnerCanView)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._checkSendMessagePermissionsForSubmission(...input.args);
        // Assert
        expect(service._canViewSubmission).toHaveBeenCalledWith(
          ...expected._canViewSubmissionCalledWith
        );
        expect(service._hasSubmissionScope).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });
    });

    describe("core", () => {
      const coreCasesWhenCollaborator = [
        {
          name: "should return true without checking scopes when the user is a Can Edit collaborator",
          input: { args: [BASE_CASE.editor, BASE_CASE.submission] },
          expected: {
            _canViewSubmissionCalled: false,
            _hasSubmissionScopeCalled: false,
            result: true,
          },
        },
        {
          name: "should return true without checking scopes when a Can Edit collaborator's study assignment is a legacy study ID",
          input: { args: [BASE_CASE.legacyEditor, BASE_CASE.submission] },
          expected: {
            _canViewSubmissionCalled: false,
            _hasSubmissionScopeCalled: false,
            result: true,
          },
        },
      ];

      it.each(coreCasesWhenCollaborator)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._checkSendMessagePermissionsForSubmission(...input.args);
        // Assert
        expect(service._canViewSubmission).not.toHaveBeenCalled();
        expect(service._hasSubmissionScope).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const coreCasesWhenReviewDecides = [
        {
          name: "should return true when a non-owner, non-collaborator has a review scope that covers the submission",
          input: {
            args: [BASE_CASE.reviewer, BASE_CASE.submission],
            _hasSubmissionScopeReturns: true,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.reviewer,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: true,
          },
        },
        {
          name: "should return false when a non-owner, non-collaborator has no review scope for the submission",
          input: {
            args: [BASE_CASE.reviewer, BASE_CASE.submission],
            _hasSubmissionScopeReturns: false,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.reviewer,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: false,
          },
        },
        {
          name: "should return false when a No Access collaborator has no review scope",
          input: {
            args: [BASE_CASE.noAccess, BASE_CASE.submission],
            _hasSubmissionScopeReturns: false,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.noAccess,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: false,
          },
        },
        {
          name: "should fall back to the review check when the owner has lost view access",
          input: {
            args: [BASE_CASE.owner, BASE_CASE.submission],
            _canViewSubmissionReturns: false,
            _hasSubmissionScopeReturns: true,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.owner,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: true,
          },
        },
        {
          name: "should return false when the owner has lost view access and has no review scope",
          input: {
            args: [BASE_CASE.owner, BASE_CASE.submission],
            _canViewSubmissionReturns: false,
            _hasSubmissionScopeReturns: false,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.owner,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: false,
          },
        },
        {
          name: "should use the review check and return true when a Can Edit collaborator is no longer a Submitter but has review scope",
          input: {
            args: [BASE_CASE.demotedEditor, BASE_CASE.submission],
            _hasSubmissionScopeReturns: true,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.demotedEditor,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: true,
          },
        },
        {
          name: "should return false when a Can Edit collaborator is no longer a Submitter and has no review scope",
          input: {
            args: [BASE_CASE.demotedEditor, BASE_CASE.submission],
            _hasSubmissionScopeReturns: false,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.demotedEditor,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: false,
          },
        },
        {
          name: "should return false when a Can Edit collaborator is no longer assigned to the study and has no review scope",
          input: {
            args: [BASE_CASE.offStudyEditor, BASE_CASE.submission],
            _hasSubmissionScopeReturns: false,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.offStudyEditor,
              DATA_SUBMISSION.REVIEW,
              BASE_CASE.submission,
              undefined,
            ],
            result: false,
          },
        },
      ];

      it.each(coreCasesWhenReviewDecides)("$name", runReviewDecidesCase);
    });

    describe("edge cases", () => {
      const edgeCasesWhenReviewDecides = [
        {
          name: "should use the review check when the submission has no collaborators list",
          input: {
            args: [
              BASE_CASE.reviewer,
              {
                _id: "sub-1",
                submitterID: "user-1",
                studyID: "study-1",
                dataCommons: "CDS",
                status: "In Progress",
              },
            ],
            _hasSubmissionScopeReturns: true,
          },
          expected: {
            _hasSubmissionScopeCalledWith: [
              BASE_CASE.reviewer,
              DATA_SUBMISSION.REVIEW,
              {
                _id: "sub-1",
                submitterID: "user-1",
                studyID: "study-1",
                dataCommons: "CDS",
                status: "In Progress",
              },
              undefined,
            ],
            result: true,
          },
        },
      ];

      it.each(edgeCasesWhenReviewDecides)("$name", runReviewDecidesCase);

      const edgeCasesWhenNothingIsChecked = [
        {
          name: "should return false without checking when the user is null",
          input: { args: [null, BASE_CASE.submission] },
          expected: {
            _canViewSubmissionCalled: false,
            _hasSubmissionScopeCalled: false,
            result: false,
          },
        },
        {
          name: "should return false without checking when the user has no _id",
          input: { args: [{ role: "Submitter" }, BASE_CASE.submission] },
          expected: {
            _canViewSubmissionCalled: false,
            _hasSubmissionScopeCalled: false,
            result: false,
          },
        },
        {
          name: "should return false without checking when the submission is null",
          input: { args: [BASE_CASE.owner, null] },
          expected: {
            _canViewSubmissionCalled: false,
            _hasSubmissionScopeCalled: false,
            result: false,
          },
        },
      ];

      it.each(edgeCasesWhenNothingIsChecked)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await service._checkSendMessagePermissionsForSubmission(...input.args);
        // Assert
        expect(service._canViewSubmission).not.toHaveBeenCalled();
        expect(service._hasSubmissionScope).not.toHaveBeenCalled();
        expect(result).toBe(expected.result);
      });

      const errorCasesWhenViewCheckFails = [
        {
          name: "should throw when the owner's view check fails",
          input: {
            args: [BASE_CASE.owner, BASE_CASE.submission],
            _canViewSubmissionRejects: "view failed",
          },
          expected: { error: "view failed" },
        },
      ];

      it.each(errorCasesWhenViewCheckFails)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborator has its own tests; here it only fails
        jest
          .spyOn(service, "_canViewSubmission")
          .mockRejectedValue(new Error(input._canViewSubmissionRejects));
        // Act + Assert
        await expect(
          service._checkSendMessagePermissionsForSubmission(...input.args)
        ).rejects.toThrow(expected.error);
      });

      const errorCasesWhenReviewCheckFails = [
        {
          name: "should throw when the review check fails",
          input: {
            args: [BASE_CASE.reviewer, BASE_CASE.submission],
            _hasSubmissionScopeRejects: "review failed",
          },
          expected: { error: "review failed" },
        },
      ];

      it.each(errorCasesWhenReviewCheckFails)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborator has its own tests; here it only fails
        jest
          .spyOn(service, "_hasSubmissionScope")
          .mockRejectedValue(new Error(input._hasSubmissionScopeRejects));
        // Act + Assert
        await expect(
          service._checkSendMessagePermissionsForSubmission(...input.args)
        ).rejects.toThrow(expected.error);
      });
    });

    describe("scope memo", () => {
      const memoCases = [
        {
          name: "should pass the memo to the owner's view check",
          input: {
            args: [BASE_CASE.owner, BASE_CASE.submission],
            _canViewSubmissionReturns: true,
            method: "_canViewSubmission",
          },
          expected: { memoIndex: 2 },
        },
        {
          name: "should pass the memo to the review scope check",
          input: {
            args: [BASE_CASE.reviewer, BASE_CASE.submission],
            _canViewSubmissionReturns: false,
            method: "_hasSubmissionScope",
          },
          expected: { memoIndex: 3 },
        },
      ];

      it.each(memoCases)("$name", async ({ input, expected }) => {
        // Arrange
        jest
          .spyOn(service, "_canViewSubmission")
          .mockResolvedValue(input._canViewSubmissionReturns);
        jest.spyOn(service, "_hasSubmissionScope").mockResolvedValue(true);
        const memo = new Map();
        // Act
        await service._checkSendMessagePermissionsForSubmission(...input.args, memo);
        // Assert
        expect(service[input.method].mock.calls[0][expected.memoIndex]).toBe(memo);
      });
    });
  });
});

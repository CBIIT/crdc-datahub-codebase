const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const { COLLABORATOR_PERMISSIONS } = require("../../constants/submission-constants");
const { USER } = require("../../crdc-datahub-database-drivers/constants/user-constants");
const {
  SUBMISSION_REQUEST,
  DATA_SUBMISSION,
} = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let authorizationService;
  let userDAO;

  beforeAll(() => {
    // Scope resolution reads PBAC configuration; it has its own tests
    authorizationService = { getPermissionScope: jest.fn() };
    // Database reads; the DAO has its own tests
    userDAO = { findActiveViewerCandidates: jest.fn(), findManyByIds: jest.fn() };
    service = new MessageService(authorizationService, {}, {}, {}, userDAO, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_listViewerIDs", () => {
    const BASE_CASE = {
      srfTarget: {
        _id: "app-1",
        applicantID: "owner-1",
        status: "In Progress",
        pendingConditions: [],
      },
      submission: {
        _id: "sub-1",
        submitterID: "owner-1",
        studyID: "study-1",
        dataCommons: "CDS",
        status: "In Progress",
        collaborators: [
          {
            collaboratorID: "editor-1",
            collaboratorName: "Ed",
            permission: COLLABORATOR_PERMISSIONS.CAN_EDIT,
          },
          {
            collaboratorID: "blocked-1",
            collaboratorName: "Bo",
            permission: COLLABORATOR_PERMISSIONS.NO_ACCESS,
          },
        ],
      },
      owner: { _id: "owner-1", role: "Submitter" },
      admin: { _id: "admin-1", role: "Admin" },
      otherSubmitter: { _id: "sub-2", role: "Submitter" },
      own: [{ scope: "own", scopeValues: [] }],
      all: [{ scope: "all", scopeValues: [] }],
      none: [{ scope: "none", scopeValues: [] }],
      study: [{ scope: "study", scopeValues: [] }],
    };

    const runSrfCase = async ({ input, expected }) => {
      // Arrange
      userDAO.findActiveViewerCandidates.mockResolvedValue(input.findActiveViewerCandidatesReturns);
      authorizationService.getPermissionScope.mockImplementation(
        async (user) => input.scopesByUserID[user._id]
      );
      // Act
      const result = await service._listViewerIDs(...input.args);
      // Assert
      expect(userDAO.findActiveViewerCandidates).toHaveBeenCalledWith(
        ...expected.findActiveViewerCandidatesCalledWith
      );
      expect(authorizationService.getPermissionScope.mock.calls).toEqual(
        expected.getPermissionScopeCalls
      );
      expect(result).toEqual(expected.result);
    };

    // Same-class collaborator has its own tests; only the wiring is tested here
    const arrangeDataSubmission = (input) => {
      userDAO.findActiveViewerCandidates.mockResolvedValue(input.findActiveViewerCandidatesReturns);
      jest
        .spyOn(service, "_canViewSubmission")
        .mockImplementation(async (user) => input.canViewByUserID[user._id]);
      userDAO.findManyByIds.mockResolvedValue(input.findManyByIdsReturns);
    };

    const runDataSubmissionCase = async ({ input, expected }) => {
      // Arrange
      arrangeDataSubmission(input);
      // Act
      const result = await service._listViewerIDs(...input.args);
      // Assert
      expect(userDAO.findActiveViewerCandidates).toHaveBeenCalledWith(
        ...expected.findActiveViewerCandidatesCalledWith
      );
      expect(service._canViewSubmission.mock.calls).toEqual(expected._canViewSubmissionCalls);
      expect(userDAO.findManyByIds).toHaveBeenCalledWith(...expected.findManyByIdsCalledWith);
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCasesForSRF = [
        {
          name: "should return the owner and the all-scope users when the conversation is an SRF",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner, BASE_CASE.admin],
            scopesByUserID: { "owner-1": BASE_CASE.own, "admin-1": BASE_CASE.all },
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [SUBMISSION_REQUEST.VIEW, { ownerID: "owner-1" }],
            getPermissionScopeCalls: [
              [BASE_CASE.owner, SUBMISSION_REQUEST.VIEW],
              [BASE_CASE.admin, SUBMISSION_REQUEST.VIEW],
            ],
            result: ["owner-1", "admin-1"],
          },
        },
      ];

      it.each(goldenPathCasesForSRF)("$name", runSrfCase);
    });

    describe("core", () => {
      const coreCasesForSRF = [
        {
          name: "should drop a non-owner with own scope when the conversation is an SRF",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            findActiveViewerCandidatesReturns: [BASE_CASE.otherSubmitter],
            scopesByUserID: { "sub-2": BASE_CASE.own },
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [SUBMISSION_REQUEST.VIEW, { ownerID: "owner-1" }],
            getPermissionScopeCalls: [[BASE_CASE.otherSubmitter, SUBMISSION_REQUEST.VIEW]],
            result: [],
          },
        },
        {
          name: "should drop a candidate with the none scope",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            findActiveViewerCandidatesReturns: [BASE_CASE.admin],
            scopesByUserID: { "admin-1": BASE_CASE.none },
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [SUBMISSION_REQUEST.VIEW, { ownerID: "owner-1" }],
            getPermissionScopeCalls: [[BASE_CASE.admin, SUBMISSION_REQUEST.VIEW]],
            result: [],
          },
        },
        {
          name: "should drop a candidate with study scope, which does not apply to SRFs",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            findActiveViewerCandidatesReturns: [BASE_CASE.admin],
            scopesByUserID: { "admin-1": BASE_CASE.study },
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [SUBMISSION_REQUEST.VIEW, { ownerID: "owner-1" }],
            getPermissionScopeCalls: [[BASE_CASE.admin, SUBMISSION_REQUEST.VIEW]],
            result: [],
          },
        },
      ];

      it.each(coreCasesForSRF)("$name", runSrfCase);

      const coreCasesForDataSubmission = [
        {
          name: "should return candidates who can view plus active Can Edit collaborators when the conversation is a Data Submission",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner, BASE_CASE.admin],
            canViewByUserID: { "owner-1": true, "admin-1": true },
            findManyByIdsReturns: [
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "Submitter",
                studies: [{ _id: "study-1" }],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [
              [BASE_CASE.owner, BASE_CASE.submission],
              [BASE_CASE.admin, BASE_CASE.submission],
            ],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1", "admin-1", "editor-1"],
          },
        },
        {
          name: "should drop candidates who cannot view the Data Submission",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner, BASE_CASE.otherSubmitter],
            canViewByUserID: { "owner-1": true, "sub-2": false },
            findManyByIdsReturns: [],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [
              [BASE_CASE.owner, BASE_CASE.submission],
              [BASE_CASE.otherSubmitter, BASE_CASE.submission],
            ],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1"],
          },
        },
        {
          name: "should leave out an inactive Can Edit collaborator",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            canViewByUserID: { "owner-1": true },
            findManyByIdsReturns: [{ _id: "editor-1", userStatus: USER.STATUSES.INACTIVE }],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [[BASE_CASE.owner, BASE_CASE.submission]],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1"],
          },
        },
        {
          name: "should list a user once when a collaborator is also a viewing candidate",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [{ _id: "editor-1", role: "Submitter" }],
            canViewByUserID: { "editor-1": true },
            findManyByIdsReturns: [
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "Submitter",
                studies: [{ _id: "study-1" }],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [
              [{ _id: "editor-1", role: "Submitter" }, BASE_CASE.submission],
            ],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["editor-1"],
          },
        },
        {
          name: "should leave out an active Can Edit collaborator who is no longer a Submitter",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            canViewByUserID: { "owner-1": true },
            findManyByIdsReturns: [
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "User",
                studies: [{ _id: "study-1" }],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [[BASE_CASE.owner, BASE_CASE.submission]],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1"],
          },
        },
        {
          name: "should leave out an active Can Edit collaborator who is no longer assigned to the study",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            canViewByUserID: { "owner-1": true },
            findManyByIdsReturns: [
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "Submitter",
                studies: [{ _id: "study-2" }],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [[BASE_CASE.owner, BASE_CASE.submission]],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1"],
          },
        },
        {
          name: "should list an active Can Edit collaborator whose study assignment is a legacy study ID",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            canViewByUserID: { "owner-1": true },
            findManyByIdsReturns: [
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "Submitter",
                studies: ["study-1"],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [[BASE_CASE.owner, BASE_CASE.submission]],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1", "editor-1"],
          },
        },
        {
          name: "should still list a former collaborator whose own view scope covers the submission",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [
              BASE_CASE.owner,
              { _id: "editor-1", role: "Federal Lead" },
            ],
            canViewByUserID: { "owner-1": true, "editor-1": true },
            findManyByIdsReturns: [
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "Federal Lead",
                studies: [{ _id: "study-1" }],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [
              [BASE_CASE.owner, BASE_CASE.submission],
              [{ _id: "editor-1", role: "Federal Lead" }, BASE_CASE.submission],
            ],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["owner-1", "editor-1"],
          },
        },
      ];

      it.each(coreCasesForDataSubmission)("$name", runDataSubmissionCase);

      const coreCasesForDataSubmissionWithoutEditors = [
        {
          name: "should not look up collaborators when none can edit",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: "sub-1",
                submitterID: "owner-1",
                studyID: "study-1",
                dataCommons: "CDS",
                status: "In Progress",
                collaborators: [BASE_CASE.submission.collaborators[1]],
              },
            ],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            canViewByUserID: { "owner-1": true },
          },
          expected: { findManyByIdsCalled: false, result: ["owner-1"] },
        },
        {
          name: "should not look up collaborators when the submission has no collaborators list",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: "sub-1",
                submitterID: "owner-1",
                studyID: "study-1",
                dataCommons: "CDS",
                status: "In Progress",
              },
            ],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            canViewByUserID: { "owner-1": true },
          },
          expected: { findManyByIdsCalled: false, result: ["owner-1"] },
        },
      ];

      it.each(coreCasesForDataSubmissionWithoutEditors)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeDataSubmission(input);
        // Act
        const result = await service._listViewerIDs(...input.args);
        // Assert
        expect(userDAO.findManyByIds).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });
    });

    describe("edge cases", () => {
      const edgeCasesForSRF = [
        {
          name: "should return an empty list when there are no SRF candidates",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            findActiveViewerCandidatesReturns: [],
            scopesByUserID: {},
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [SUBMISSION_REQUEST.VIEW, { ownerID: "owner-1" }],
            getPermissionScopeCalls: [],
            result: [],
          },
        },
        {
          name: "should drop an own-scope candidate when the SRF has no applicant ID",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              { _id: "app-1", status: "In Progress", pendingConditions: [] },
            ],
            findActiveViewerCandidatesReturns: [BASE_CASE.owner],
            scopesByUserID: { "owner-1": BASE_CASE.own },
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [SUBMISSION_REQUEST.VIEW, { ownerID: undefined }],
            getPermissionScopeCalls: [[BASE_CASE.owner, SUBMISSION_REQUEST.VIEW]],
            result: [],
          },
        },
      ];

      it.each(edgeCasesForSRF)("$name", runSrfCase);

      const edgeCasesForDataSubmission = [
        {
          name: "should skip null users returned by the collaborator lookup",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [],
            canViewByUserID: {},
            findManyByIdsReturns: [
              null,
              {
                _id: "editor-1",
                userStatus: USER.STATUSES.ACTIVE,
                role: "Submitter",
                studies: [{ _id: "study-1" }],
              },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [],
            findManyByIdsCalledWith: [["editor-1"]],
            result: ["editor-1"],
          },
        },
        {
          name: "should leave out an active Can Edit collaborator with no study assignments",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [],
            canViewByUserID: {},
            findManyByIdsReturns: [
              { _id: "editor-1", userStatus: USER.STATUSES.ACTIVE, role: "Submitter" },
            ],
          },
          expected: {
            findActiveViewerCandidatesCalledWith: [
              DATA_SUBMISSION.VIEW,
              { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            ],
            _canViewSubmissionCalls: [],
            findManyByIdsCalledWith: [["editor-1"]],
            result: [],
          },
        },
      ];

      it.each(edgeCasesForDataSubmission)("$name", runDataSubmissionCase);

      const errorCasesWhenCandidateQueryFails = [
        {
          name: "should throw when the candidate query fails",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget],
            findActiveViewerCandidatesRejects: "query failed",
          },
          expected: { error: "query failed" },
        },
      ];

      it.each(errorCasesWhenCandidateQueryFails)("$name", async ({ input, expected }) => {
        // Arrange
        userDAO.findActiveViewerCandidates.mockRejectedValue(
          new Error(input.findActiveViewerCandidatesRejects)
        );
        // Act + Assert
        await expect(service._listViewerIDs(...input.args)).rejects.toThrow(expected.error);
      });

      const errorCasesWhenCollaboratorLookupFails = [
        {
          name: "should throw when the collaborator lookup fails",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission],
            findActiveViewerCandidatesReturns: [],
            canViewByUserID: {},
            findManyByIdsRejects: "lookup failed",
          },
          expected: { error: "lookup failed" },
        },
      ];

      it.each(errorCasesWhenCollaboratorLookupFails)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeDataSubmission(input);
        userDAO.findManyByIds.mockRejectedValue(new Error(input.findManyByIdsRejects));
        // Act + Assert
        await expect(service._listViewerIDs(...input.args)).rejects.toThrow(expected.error);
      });
    });
  });
});

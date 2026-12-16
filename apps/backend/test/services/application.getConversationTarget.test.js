const { APPROVED, IN_REVIEW } = require("../../constants/application-constants");
const { Application } = require("../../services/application");

describe("Application", () => {
  let app;

  beforeAll(() => {
    app = new Application();
    // Database read; the constructor builds its own DAO, so it is replaced on the instance
    app.applicationDAO = { findById: jest.fn() };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("getConversationTarget", () => {
    const BASE_CASE = {
      applicationID: "app-1",
      application: {
        _id: "app-1",
        applicantID: "owner-1",
        status: IN_REVIEW,
        studyName: "Study One",
        sequenceNumber: 2,
        history: [],
      },
      approvedApplication: {
        _id: "app-1",
        applicantID: "owner-1",
        status: APPROVED,
        studyName: "Study One",
        sequenceNumber: 2,
        history: [],
      },
    };

    // Same-class collaborators have their own tests; only the wiring is tested here
    const arrangeCollaborators = (input) => {
      app.applicationDAO.findById.mockResolvedValue(input.findByIdReturns);
      jest
        .spyOn(app, "_isApprovedApplication")
        .mockReturnValue(input._isApprovedApplicationReturns);
      jest
        .spyOn(app, "_computeConditionalApprovalFields")
        .mockResolvedValue(input._computeConditionalApprovalFieldsReturns);
    };

    const runNotApprovedCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await app.getConversationTarget(input.applicationID);
      // Assert
      expect(app.applicationDAO.findById).toHaveBeenCalledWith(...expected.findByIdCalledWith);
      expect(app._isApprovedApplication).toHaveBeenCalledWith(
        ...expected._isApprovedApplicationCalledWith
      );
      expect(app._computeConditionalApprovalFields).not.toHaveBeenCalled();
      expect(result).toEqual(expected.result);
    };

    const runApprovedCase = async ({ input, expected }) => {
      // Arrange
      arrangeCollaborators(input);
      // Act
      const result = await app.getConversationTarget(input.applicationID);
      // Assert
      expect(app.applicationDAO.findById).toHaveBeenCalledWith(...expected.findByIdCalledWith);
      expect(app._isApprovedApplication).toHaveBeenCalledWith(
        ...expected._isApprovedApplicationCalledWith
      );
      expect(app._computeConditionalApprovalFields).toHaveBeenCalledWith(
        ...expected._computeConditionalApprovalFieldsCalledWith
      );
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCasesWhenNotApproved = [
        {
          name: "should return the owner, status and no pending conditions when the SRF is not Approved",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: BASE_CASE.application,
            _isApprovedApplicationReturns: false,
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [BASE_CASE.application],
            _computeConditionalApprovalFieldsCalled: false,
            result: {
              _id: "app-1",
              applicantID: "owner-1",
              status: IN_REVIEW,
              sequenceNumber: 2,
              pendingConditions: [],
            },
          },
        },
      ];

      it.each(goldenPathCasesWhenNotApproved)("$name", runNotApprovedCase);
    });

    describe("core", () => {
      const coreCasesWhenApproved = [
        {
          name: "should return the pending conditions when the SRF is Approved with conditions",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: BASE_CASE.approvedApplication,
            _isApprovedApplicationReturns: true,
            _computeConditionalApprovalFieldsReturns: {
              conditional: true,
              pendingConditions: ["Pending dbGaP ID"],
            },
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [BASE_CASE.approvedApplication],
            _computeConditionalApprovalFieldsCalledWith: ["Study One"],
            result: {
              _id: "app-1",
              applicantID: "owner-1",
              status: APPROVED,
              sequenceNumber: 2,
              pendingConditions: ["Pending dbGaP ID"],
            },
          },
        },
        {
          name: "should return no pending conditions when the SRF is Approved without conditions",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: BASE_CASE.approvedApplication,
            _isApprovedApplicationReturns: true,
            _computeConditionalApprovalFieldsReturns: { conditional: false, pendingConditions: [] },
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [BASE_CASE.approvedApplication],
            _computeConditionalApprovalFieldsCalledWith: ["Study One"],
            result: {
              _id: "app-1",
              applicantID: "owner-1",
              status: APPROVED,
              sequenceNumber: 2,
              pendingConditions: [],
            },
          },
        },
      ];

      it.each(coreCasesWhenApproved)("$name", runApprovedCase);
    });

    describe("edge cases", () => {
      const edgeCasesWhenApproved = [
        {
          name: "should return no pending conditions when the conditional fields have none",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: BASE_CASE.approvedApplication,
            _isApprovedApplicationReturns: true,
            _computeConditionalApprovalFieldsReturns: {},
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [BASE_CASE.approvedApplication],
            _computeConditionalApprovalFieldsCalledWith: ["Study One"],
            result: {
              _id: "app-1",
              applicantID: "owner-1",
              status: APPROVED,
              sequenceNumber: 2,
              pendingConditions: [],
            },
          },
        },
        {
          name: "should return no pending conditions when the pending conditions are null",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: BASE_CASE.approvedApplication,
            _isApprovedApplicationReturns: true,
            _computeConditionalApprovalFieldsReturns: {
              conditional: false,
              pendingConditions: null,
            },
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [BASE_CASE.approvedApplication],
            _computeConditionalApprovalFieldsCalledWith: ["Study One"],
            result: {
              _id: "app-1",
              applicantID: "owner-1",
              status: APPROVED,
              sequenceNumber: 2,
              pendingConditions: [],
            },
          },
        },
      ];

      it.each(edgeCasesWhenApproved)("$name", runApprovedCase);

      const edgeCasesWhenNotApproved = [
        {
          name: "should return an undefined applicant ID when the stored SRF has none",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: { _id: "app-1", status: IN_REVIEW, studyName: "Study One" },
            _isApprovedApplicationReturns: false,
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [
              { _id: "app-1", status: IN_REVIEW, studyName: "Study One" },
            ],
            _computeConditionalApprovalFieldsCalled: false,
            result: {
              _id: "app-1",
              applicantID: undefined,
              status: IN_REVIEW,
              sequenceNumber: 1,
              pendingConditions: [],
            },
          },
        },
      ];

      it.each(edgeCasesWhenNotApproved)("$name", runNotApprovedCase);

      const edgeCasesWhenNoSequenceNumber = [
        {
          name: "should return sequence number 1 when the stored SRF has none",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: { _id: "app-1", applicantID: "owner-1", status: IN_REVIEW },
            _isApprovedApplicationReturns: false,
          },
          expected: {
            findByIdCalledWith: [BASE_CASE.applicationID],
            _isApprovedApplicationCalledWith: [
              { _id: "app-1", applicantID: "owner-1", status: IN_REVIEW },
            ],
            result: {
              _id: "app-1",
              applicantID: "owner-1",
              status: IN_REVIEW,
              sequenceNumber: 1,
              pendingConditions: [],
            },
          },
        },
      ];

      it.each(edgeCasesWhenNoSequenceNumber)("$name", runNotApprovedCase);

      const edgeCasesWhenNotFound = [
        {
          name: "should return null when the SRF does not exist",
          input: { applicationID: "missing", findByIdReturns: null },
          expected: {
            findByIdCalledWith: ["missing"],
            _isApprovedApplicationCalled: false,
            result: null,
          },
        },
      ];

      it.each(edgeCasesWhenNotFound)("$name", async ({ input, expected }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await app.getConversationTarget(input.applicationID);
        // Assert
        expect(app.applicationDAO.findById).toHaveBeenCalledWith(...expected.findByIdCalledWith);
        expect(app._isApprovedApplication).not.toHaveBeenCalled();
        expect(result).toBeNull();
      });

      const edgeCasesWhenNoID = [
        {
          name: "should return null without reading when the ID is null",
          input: { applicationID: null },
          expected: { findByIdCalled: false, _isApprovedApplicationCalled: false, result: null },
        },
        {
          name: "should return null without reading when the ID is an empty string",
          input: { applicationID: "" },
          expected: { findByIdCalled: false, _isApprovedApplicationCalled: false, result: null },
        },
      ];

      it.each(edgeCasesWhenNoID)("$name", async ({ input }) => {
        // Arrange
        arrangeCollaborators(input);
        // Act
        const result = await app.getConversationTarget(input.applicationID);
        // Assert
        expect(app.applicationDAO.findById).not.toHaveBeenCalled();
        expect(app._isApprovedApplication).not.toHaveBeenCalled();
        expect(result).toBeNull();
      });

      const errorCasesWhenReadFails = [
        {
          name: "should throw when reading the SRF fails",
          input: { applicationID: BASE_CASE.applicationID, findByIdRejects: "read failed" },
          expected: { error: "read failed" },
        },
      ];

      it.each(errorCasesWhenReadFails)("$name", async ({ input, expected }) => {
        // Arrange
        app.applicationDAO.findById.mockRejectedValue(new Error(input.findByIdRejects));
        // Act + Assert
        await expect(app.getConversationTarget(input.applicationID)).rejects.toThrow(
          expected.error
        );
      });

      const errorCasesWhenConditionsFail = [
        {
          name: "should throw when computing the conditional fields fails",
          input: {
            applicationID: BASE_CASE.applicationID,
            findByIdReturns: BASE_CASE.approvedApplication,
            _isApprovedApplicationReturns: true,
            _computeConditionalApprovalFieldsRejects: "study lookup failed",
          },
          expected: { error: "study lookup failed" },
        },
      ];

      it.each(errorCasesWhenConditionsFail)("$name", async ({ input, expected }) => {
        // Arrange
        // Same-class collaborators have their own tests; only the wiring is tested here
        app.applicationDAO.findById.mockResolvedValue(input.findByIdReturns);
        jest
          .spyOn(app, "_isApprovedApplication")
          .mockReturnValue(input._isApprovedApplicationReturns);
        jest
          .spyOn(app, "_computeConditionalApprovalFields")
          .mockRejectedValue(new Error(input._computeConditionalApprovalFieldsRejects));
        // Act + Assert
        await expect(app.getConversationTarget(input.applicationID)).rejects.toThrow(
          expected.error
        );
      });
    });
  });
});

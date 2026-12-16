const { USER } = require("../../crdc-datahub-database-drivers/constants/user-constants");
const { collaboratorCanEdit } = require("../../utility/submission-access");

describe("submission-access", () => {
  beforeAll(() => {
    // Pure function with no setup; present to keep the house structure.
  });

  describe("collaboratorCanEdit", () => {
    const BASE_CASE = {
      user: { _id: "user-2", role: USER.ROLES.SUBMITTER, studies: [{ _id: "study-1" }] },
      submission: { _id: "sub-1", submitterID: "user-1", studyID: "study-1", dataCommons: "CDS" },
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = collaboratorCanEdit(input.user, input.submission);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the user is a Submitter assigned to the submission's study",
          input: { user: BASE_CASE.user, submission: BASE_CASE.submission },
          expected: { result: true },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return false when the user is no longer a Submitter",
          input: {
            user: {
              _id: BASE_CASE.user._id,
              role: USER.ROLES.USER,
              studies: BASE_CASE.user.studies,
            },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user is a Federal Lead",
          input: {
            user: {
              _id: BASE_CASE.user._id,
              role: USER.ROLES.FEDERAL_LEAD,
              studies: BASE_CASE.user.studies,
            },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user is no longer assigned to the study",
          input: {
            user: {
              _id: BASE_CASE.user._id,
              role: BASE_CASE.user.role,
              studies: [{ _id: "study-2" }],
            },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the study assignment is a legacy study ID",
          input: {
            user: { _id: BASE_CASE.user._id, role: BASE_CASE.user.role, studies: ["study-1"] },
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when the user is assigned to All studies",
          input: {
            user: { _id: BASE_CASE.user._id, role: BASE_CASE.user.role, studies: [{ _id: "All" }] },
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when the study object uses the id key",
          input: {
            user: {
              _id: BASE_CASE.user._id,
              role: BASE_CASE.user.role,
              studies: [{ id: "study-1" }],
            },
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the user is null",
          input: { user: null, submission: BASE_CASE.submission },
          expected: { result: false },
        },
        {
          name: "should return false when the submission is null",
          input: { user: BASE_CASE.user, submission: null },
          expected: { result: false },
        },
        {
          name: "should return false when the user has no studies field",
          input: {
            user: { _id: BASE_CASE.user._id, role: BASE_CASE.user.role },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has an empty study list",
          input: {
            user: { _id: BASE_CASE.user._id, role: BASE_CASE.user.role, studies: [] },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has no role",
          input: {
            user: { _id: BASE_CASE.user._id, studies: BASE_CASE.user.studies },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the role differs only in case",
          input: {
            user: { _id: BASE_CASE.user._id, role: "submitter", studies: BASE_CASE.user.studies },
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the submission has no study ID",
          input: {
            user: BASE_CASE.user,
            submission: {
              _id: BASE_CASE.submission._id,
              submitterID: BASE_CASE.submission.submitterID,
              dataCommons: BASE_CASE.submission.dataCommons,
            },
          },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCasesWhenInputKept = [
        {
          name: "should not change the user or the submission",
          input: {
            user: { _id: "user-2", role: "Submitter", studies: ["study-1"] },
            submission: BASE_CASE.submission,
          },
          expected: {
            userAfterCall: { _id: "user-2", role: "Submitter", studies: ["study-1"] },
            submissionAfterCall: BASE_CASE.submission,
          },
        },
      ];

      it.each(comprehensiveCasesWhenInputKept)("$name", ({ input, expected }) => {
        // Arrange
        const user = structuredClone(input.user);
        const submission = structuredClone(input.submission);
        // Act
        collaboratorCanEdit(user, submission);
        // Assert
        expect(user).toEqual(expected.userAfterCall);
        expect(submission).toEqual(expected.submissionAfterCall);
      });
    });
  });
});

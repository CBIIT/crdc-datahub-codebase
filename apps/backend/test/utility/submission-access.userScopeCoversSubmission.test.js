const { UserScope } = require("../../domain/user-scope");
const { userScopeCoversSubmission } = require("../../utility/submission-access");

describe("submission-access", () => {
  beforeAll(() => {
    // Pure function with no setup; present to keep the house structure.
  });

  describe("userScopeCoversSubmission", () => {
    const BASE_CASE = {
      userID: "user-1",
      studies: [{ _id: "study-1" }],
      dataCommons: ["CDS"],
      ownSubmission: {
        _id: "sub-1",
        submitterID: "user-1",
        studyID: "study-1",
        dataCommons: "CDS",
      },
      otherSubmission: {
        _id: "sub-2",
        submitterID: "user-2",
        studyID: "study-1",
        dataCommons: "CDS",
      },
      offStudySubmission: {
        _id: "sub-3",
        submitterID: "user-2",
        studyID: "study-2",
        dataCommons: "CDS",
      },
      offEverythingSubmission: {
        _id: "sub-4",
        submitterID: "user-2",
        studyID: "study-2",
        dataCommons: "ICDC",
      },
      all: { scope: "all", scopeValues: [] },
      own: { scope: "own", scopeValues: [] },
      study: { scope: "study", scopeValues: [] },
      dc: { scope: "DC", scopeValues: [] },
      role: { scope: "role", scopeValues: [] },
      none: { scope: "none", scopeValues: [] },
    };

    const runCase = ({ input, expected }) => {
      // Arrange
      // UserScope is a real value object built from the plain scope list
      const userScope = UserScope.create(input.scopes);
      // Act
      const result = userScopeCoversSubmission(
        input.userID,
        userScope,
        input.studies,
        input.dataCommons,
        input.submission
      );
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the user has the all scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.all],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return true when the user has own scope and is the submitter",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.own],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.ownSubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has own scope and is not the submitter",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.own],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the user has study scope and is assigned to the study",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has study scope and is not assigned to the study",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the user has DC scope and the data commons matches",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has DC scope and the data commons does not match",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offEverythingSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has only the role scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.role],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.ownSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has the none scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.none],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.ownSubmission,
          },
          expected: { result: false },
        },
      ];

      it.each(coreCases)("$name", runCase);

      const coreCasesForCombinedScopes = [
        {
          name: "should return true when a non-owner with own and study scope is assigned to the study",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.own, BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when a non-owner with own and study scope is not assigned to the study",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.own, BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the owner with own and study scope is not assigned to the study",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.own, BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: {
              _id: "sub-5",
              submitterID: BASE_CASE.userID,
              studyID: "study-2",
              dataCommons: "CDS",
            },
          },
          expected: { result: true },
        },
        {
          name: "should return true when study and DC scope miss on study but match on data commons",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study, BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when study and DC scope match on study but miss on data commons",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study, BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: {
              _id: "sub-6",
              submitterID: "user-2",
              studyID: "study-1",
              dataCommons: "ICDC",
            },
          },
          expected: { result: true },
        },
        {
          name: "should return false when study and DC scope miss on both",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study, BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offEverythingSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when a non-owner with own and DC scope matches on data commons",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.own, BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when role and study scope match on study",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.role, BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the none scope is granted alongside a matching study scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.none, BASE_CASE.study],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the none scope is granted alongside the all scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.all, BASE_CASE.none],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: false },
        },
      ];

      it.each(coreCasesForCombinedScopes)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the submission is null",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.all],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: null,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the submission is undefined",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.all],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: undefined,
          },
          expected: { result: false },
        },
        {
          name: "should return false when no scope is granted",
          input: {
            userID: BASE_CASE.userID,
            scopes: [],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.ownSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the study assignment is a legacy study ID",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: ["study-1"],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when the study assignment is the legacy All value",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: ["All"],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when the user is assigned to All studies",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: [{ _id: "All" }],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.offStudySubmission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has study scope and no studies",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: null,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has DC scope and the data commons list is null",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: null,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the data commons is a string instead of a list",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.dc],
            studies: BASE_CASE.studies,
            dataCommons: "CDS",
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when own scope has no user ID and the submission has no submitter",
          input: {
            userID: null,
            scopes: [BASE_CASE.own],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: { _id: "sub-7", studyID: "study-1", dataCommons: "CDS" },
          },
          expected: { result: false },
        },
        {
          name: "should return false when a none scope with values is the only scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [{ scope: "none", scopeValues: ["x"] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.ownSubmission,
          },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should return the same result when the combined scopes are listed in the other order",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study, BASE_CASE.own],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true },
        },
      ];

      it.each(comprehensiveCases)("$name", runCase);

      const comprehensiveCasesWhenInputKept = [
        {
          name: "should not change the user's studies when they are legacy IDs",
          input: {
            userID: BASE_CASE.userID,
            scopes: [BASE_CASE.study],
            studies: ["study-1"],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.otherSubmission,
          },
          expected: { result: true, studiesAfterCall: ["study-1"] },
        },
      ];

      it.each(comprehensiveCasesWhenInputKept)("$name", ({ input, expected }) => {
        // Arrange
        // UserScope is a real value object built from the plain scope list
        const userScope = UserScope.create(input.scopes);
        const studies = structuredClone(input.studies);
        // Act
        const result = userScopeCoversSubmission(
          input.userID,
          userScope,
          studies,
          input.dataCommons,
          input.submission
        );
        // Assert
        expect(result).toBe(expected.result);
        expect(studies).toEqual(expected.studiesAfterCall);
      });
    });
  });
});

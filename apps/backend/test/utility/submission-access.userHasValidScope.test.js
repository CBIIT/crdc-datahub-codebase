const { UserScope } = require("../../domain/user-scope");
const { userHasValidScope } = require("../../utility/submission-access");

describe("submission-access", () => {
  beforeAll(() => {
    // Pure function with no setup; present to keep the house structure.
  });

  describe("userHasValidScope", () => {
    const BASE_CASE = {
      userID: "user-1",
      studies: [{ _id: "study-1" }],
      dataCommons: ["CDS"],
      submission: { _id: "sub-1", submitterID: "user-1", studyID: "study-1", dataCommons: "CDS" },
    };

    const runCase = ({ input, expected }) => {
      // Arrange
      // UserScope is a real value object built from the plain scope list
      const userScope = UserScope.create(input.scopes);
      // Act
      const result = userHasValidScope(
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
            scopes: [{ scope: "all", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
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
            scopes: [{ scope: "own", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has own scope and is not the submitter",
          input: {
            userID: "user-2",
            scopes: [{ scope: "own", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the user has study scope and is assigned the submission's study",
          input: {
            userID: "user-2",
            scopes: [{ scope: "study", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has study scope and is not assigned the submission's study",
          input: {
            userID: "user-2",
            scopes: [{ scope: "study", scopeValues: [] }],
            studies: [{ _id: "study-2" }],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return true when the user has study scope and is assigned All studies",
          input: {
            userID: "user-2",
            scopes: [{ scope: "study", scopeValues: [] }],
            studies: [{ _id: "All" }],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
        {
          name: "should return true when the user has DC scope and is assigned the submission's data commons",
          input: {
            userID: "user-2",
            scopes: [{ scope: "DC", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: true },
        },
        {
          name: "should return false when the user has DC scope and is not assigned the submission's data commons",
          input: {
            userID: "user-2",
            scopes: [{ scope: "DC", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: ["ICDC"],
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has the none scope",
          input: {
            userID: BASE_CASE.userID,
            scopes: [{ scope: "none", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the submission is null",
          input: {
            userID: BASE_CASE.userID,
            scopes: [{ scope: "all", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: null,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has study scope and no studies",
          input: {
            userID: "user-2",
            scopes: [{ scope: "study", scopeValues: [] }],
            studies: null,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has study scope and an empty studies list",
          input: {
            userID: "user-2",
            scopes: [{ scope: "study", scopeValues: [] }],
            studies: [],
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has DC scope and data commons is a string, not an array",
          input: {
            userID: "user-2",
            scopes: [{ scope: "DC", scopeValues: [] }],
            studies: BASE_CASE.studies,
            dataCommons: "CDS",
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
        {
          name: "should return false when the user has no scopes",
          input: {
            userID: BASE_CASE.userID,
            scopes: [],
            studies: BASE_CASE.studies,
            dataCommons: BASE_CASE.dataCommons,
            submission: BASE_CASE.submission,
          },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCasesNotMutated = [
        {
          name: "should not change the studies, data commons or submission it is given",
          input: {
            userID: "user-2",
            scopes: [{ scope: "study", scopeValues: [] }],
            studies: [{ _id: "study-1" }],
            dataCommons: ["CDS"],
            submission: {
              _id: "sub-1",
              submitterID: "user-1",
              studyID: "study-1",
              dataCommons: "CDS",
            },
          },
          expected: {
            result: true,
            studies: [{ _id: "study-1" }],
            dataCommons: ["CDS"],
            submission: {
              _id: "sub-1",
              submitterID: "user-1",
              studyID: "study-1",
              dataCommons: "CDS",
            },
          },
        },
      ];

      it.each(comprehensiveCasesNotMutated)("$name", ({ input, expected }) => {
        // Arrange
        // UserScope is a real value object built from the plain scope list
        const userScope = UserScope.create(input.scopes);
        // Act
        const result = userHasValidScope(
          input.userID,
          userScope,
          input.studies,
          input.dataCommons,
          input.submission
        );
        // Assert
        expect(result).toBe(expected.result);
        expect(input.studies).toEqual(expected.studies);
        expect(input.dataCommons).toEqual(expected.dataCommons);
        expect(input.submission).toEqual(expected.submission);
      });
    });
  });
});

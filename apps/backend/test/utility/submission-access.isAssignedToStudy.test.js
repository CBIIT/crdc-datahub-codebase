const { isAssignedToStudy } = require("../../utility/submission-access");

describe("submission-access", () => {
  beforeAll(() => {
    // Pure function with no setup; present to keep the house structure.
  });

  describe("isAssignedToStudy", () => {
    const BASE_CASE = {
      studies: [{ _id: "study-1" }],
      studyID: "study-1",
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = isAssignedToStudy(input.studies, input.studyID);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true when the user is assigned to the study",
          input: { studies: BASE_CASE.studies, studyID: BASE_CASE.studyID },
          expected: { result: true },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return false when the user is assigned to a different study",
          input: { studies: BASE_CASE.studies, studyID: "study-2" },
          expected: { result: false },
        },
        {
          name: "should return true when the user is assigned to All studies",
          input: { studies: [{ _id: "All" }], studyID: "study-2" },
          expected: { result: true },
        },
        {
          name: "should return true when the assignment is a legacy study ID",
          input: { studies: ["study-1"], studyID: BASE_CASE.studyID },
          expected: { result: true },
        },
        {
          name: "should return true when the assignment is the legacy All value",
          input: { studies: ["All"], studyID: "study-2" },
          expected: { result: true },
        },
        {
          name: "should return true when the study object uses the id key",
          input: { studies: [{ id: "study-1" }], studyID: BASE_CASE.studyID },
          expected: { result: true },
        },
        {
          name: "should return true when the study is not the first assignment",
          input: { studies: [{ _id: "study-2" }, { _id: "study-1" }], studyID: BASE_CASE.studyID },
          expected: { result: true },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false when the studies are null",
          input: { studies: null, studyID: BASE_CASE.studyID },
          expected: { result: false },
        },
        {
          name: "should return false when the studies are empty",
          input: { studies: [], studyID: BASE_CASE.studyID },
          expected: { result: false },
        },
        {
          name: "should return false when the study ID is null",
          input: { studies: BASE_CASE.studies, studyID: null },
          expected: { result: false },
        },
        {
          name: "should return false when the study ID is an empty string",
          input: { studies: BASE_CASE.studies, studyID: "" },
          expected: { result: false },
        },
        {
          name: "should return false when a study object has no ID and the study ID is undefined",
          input: { studies: [{ studyName: "x" }], studyID: undefined },
          expected: { result: false },
        },
        {
          name: "should return true when the user has All studies and the study ID is missing",
          input: { studies: [{ _id: "All" }], studyID: undefined },
          expected: { result: true },
        },
        {
          name: "should return false when the study ID differs only in case",
          input: { studies: BASE_CASE.studies, studyID: "Study-1" },
          expected: { result: false },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

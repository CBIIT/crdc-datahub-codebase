const { toStudyObjects } = require("../../utility/submission-access");

describe("submission-access", () => {
  beforeAll(() => {
    // Pure function with no setup; present to keep the house structure.
  });

  describe("toStudyObjects", () => {
    const BASE_CASE = {
      legacyStudies: ["study-1", "study-2"],
      objectStudies: [{ _id: "study-1" }, { _id: "study-2" }],
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = toStudyObjects(input.studies);
      // Assert
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return study objects when the studies are legacy study IDs",
          input: { studies: BASE_CASE.legacyStudies },
          expected: { result: BASE_CASE.objectStudies },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should keep the studies unchanged when they are already objects",
          input: { studies: BASE_CASE.objectStudies },
          expected: { result: BASE_CASE.objectStudies },
        },
        {
          name: "should convert only the strings when the list mixes IDs and objects",
          input: { studies: ["study-1", { _id: "study-2" }] },
          expected: { result: BASE_CASE.objectStudies },
        },
        {
          name: "should convert the legacy All value to an object",
          input: { studies: ["All"] },
          expected: { result: [{ _id: "All" }] },
        },
        {
          name: "should keep an object that uses the id key",
          input: { studies: [{ id: "study-1" }] },
          expected: { result: [{ id: "study-1" }] },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty list when the studies are null",
          input: { studies: null },
          expected: { result: [] },
        },
        {
          name: "should return an empty list when the studies are undefined",
          input: { studies: undefined },
          expected: { result: [] },
        },
        {
          name: "should return an empty list when the studies are empty",
          input: { studies: [] },
          expected: { result: [] },
        },
        {
          name: "should return an empty list when the studies are a string instead of a list",
          input: { studies: "study-1" },
          expected: { result: [] },
        },
        {
          name: "should return an empty list when the studies are an object instead of a list",
          input: { studies: {} },
          expected: { result: [] },
        },
        {
          name: "should drop null, undefined and empty-string entries",
          input: { studies: [null, "study-1", undefined, ""] },
          expected: { result: [{ _id: "study-1" }] },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCasesWhenInputKept = [
        {
          name: "should not change the input list when converting legacy IDs",
          input: { studies: ["study-1", "study-2"] },
          expected: { inputAfterCall: ["study-1", "study-2"] },
        },
      ];

      it.each(comprehensiveCasesWhenInputKept)("$name", ({ input, expected }) => {
        // Arrange
        const studies = structuredClone(input.studies);
        // Act
        toStudyObjects(studies);
        // Assert
        expect(studies).toEqual(expected.inputAfterCall);
      });
    });
  });
});

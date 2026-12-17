const ApplicationDAO = require("../../dao/application");

describe("ApplicationDAO", () => {
  let dao;

  beforeAll(() => {
    dao = new ApplicationDAO();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("findApplicantIDsByIds", () => {
    const BASE_CASE = {
      ids: ["app-1", "app-2"],
      rows: [
        { _id: "app-1", applicantID: "owner-1" },
        { _id: "app-2", applicantID: "owner-2" },
      ],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      // Database read; the generic DAO has its own tests
      jest.spyOn(dao, "findMany").mockResolvedValue(input.findManyReturns);
      // Act
      const result = await dao.findApplicantIDsByIds(input.ids);
      // Assert
      if (expected.findManyCalledWith) {
        expect(dao.findMany).toHaveBeenCalledWith(...expected.findManyCalledWith);
      } else {
        expect(dao.findMany).not.toHaveBeenCalled();
      }
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should read only the ID and applicant of the given applications",
          input: { ids: BASE_CASE.ids, findManyReturns: BASE_CASE.rows },
          expected: {
            findManyCalledWith: [
              { _id: ["app-1", "app-2"] },
              { projection: { _id: 1, applicantID: 1 } },
            ],
            result: [
              { _id: "app-1", applicantID: "owner-1" },
              { _id: "app-2", applicantID: "owner-2" },
            ],
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return only the applications that exist",
          input: { ids: ["app-1", "app-missing"], findManyReturns: [BASE_CASE.rows[0]] },
          expected: {
            findManyCalledWith: [
              { _id: ["app-1", "app-missing"] },
              { projection: { _id: 1, applicantID: 1 } },
            ],
            result: [{ _id: "app-1", applicantID: "owner-1" }],
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty list without a query when the list is empty",
          input: { ids: [], findManyReturns: BASE_CASE.rows },
          expected: { result: [] },
        },
        {
          name: "should return an empty list without a query when the list is missing",
          input: { ids: undefined, findManyReturns: BASE_CASE.rows },
          expected: { result: [] },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the read fails",
          input: { ids: BASE_CASE.ids, findManyRejects: "Failed to find many Application" },
          expected: { error: "Failed to find many Application" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        jest.spyOn(dao, "findMany").mockRejectedValue(new Error(input.findManyRejects));
        // Act + Assert
        await expect(dao.findApplicantIDsByIds(input.ids)).rejects.toThrow(expected.error);
      });
    });
  });
});

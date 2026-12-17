const { Application } = require("../../services/application");

describe("Application", () => {
  let app;

  beforeAll(() => {
    app = new Application();
    // Database read; the constructor builds its own DAO, so it is replaced on the instance
    app.applicationDAO = { findApplicantIDsByIds: jest.fn() };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("getConversationApplicants", () => {
    const BASE_CASE = {
      applicationIDs: ["app-1", "app-2"],
      rows: [
        { _id: "app-1", applicantID: "owner-1" },
        { _id: "app-2", applicantID: "owner-2" },
      ],
    };

    const runCase = async ({ input, expected }) => {
      // Arrange
      app.applicationDAO.findApplicantIDsByIds.mockResolvedValue(
        input.findApplicantIDsByIdsReturns
      );
      // Act
      const result = await app.getConversationApplicants(input.applicationIDs);
      // Assert
      if (expected.findApplicantIDsByIdsCalledWith) {
        expect(app.applicationDAO.findApplicantIDsByIds).toHaveBeenCalledWith(
          ...expected.findApplicantIDsByIdsCalledWith
        );
      } else {
        expect(app.applicationDAO.findApplicantIDsByIds).not.toHaveBeenCalled();
      }
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should map each existing SRF to its applicant",
          input: {
            applicationIDs: BASE_CASE.applicationIDs,
            findApplicantIDsByIdsReturns: BASE_CASE.rows,
          },
          expected: {
            findApplicantIDsByIdsCalledWith: [["app-1", "app-2"]],
            result: new Map([
              ["app-1", "owner-1"],
              ["app-2", "owner-2"],
            ]),
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should leave out an SRF that does not exist",
          input: {
            applicationIDs: ["app-1", "app-missing"],
            findApplicantIDsByIdsReturns: [BASE_CASE.rows[0]],
          },
          expected: {
            findApplicantIDsByIdsCalledWith: [["app-1", "app-missing"]],
            result: new Map([["app-1", "owner-1"]]),
          },
        },
        {
          name: "should keep an SRF without an applicant, with a null applicant",
          input: {
            applicationIDs: ["app-1"],
            findApplicantIDsByIdsReturns: [{ _id: "app-1" }],
          },
          expected: {
            findApplicantIDsByIdsCalledWith: [["app-1"]],
            result: new Map([["app-1", null]]),
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty Map without a read when the list is empty",
          input: { applicationIDs: [], findApplicantIDsByIdsReturns: BASE_CASE.rows },
          expected: { result: new Map() },
        },
        {
          name: "should return an empty Map when the read returns null",
          input: { applicationIDs: ["app-1"], findApplicantIDsByIdsReturns: null },
          expected: { findApplicantIDsByIdsCalledWith: [["app-1"]], result: new Map() },
        },
      ];

      it.each(edgeCases)("$name", runCase);

      const errorCases = [
        {
          name: "should throw when the read fails",
          input: {
            applicationIDs: BASE_CASE.applicationIDs,
            findApplicantIDsByIdsRejects: "Failed to find many Application",
          },
          expected: { error: "Failed to find many Application" },
        },
      ];

      it.each(errorCases)("$name", async ({ input, expected }) => {
        // Arrange
        app.applicationDAO.findApplicantIDsByIds.mockRejectedValue(
          new Error(input.findApplicantIDsByIdsRejects)
        );
        // Act + Assert
        await expect(app.getConversationApplicants(input.applicationIDs)).rejects.toThrow(
          expected.error
        );
      });
    });
  });
});

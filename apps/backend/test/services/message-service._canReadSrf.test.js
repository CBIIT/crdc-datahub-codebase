const { UserScope } = require("../../domain/user-scope");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Pure helper; no dependency is used
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_canReadSrf", () => {
    const BASE_CASE = {
      userID: "user-1",
      applicantID: "user-1",
      own: UserScope.create([{ scope: "own", scopeValues: [] }]),
      all: UserScope.create([{ scope: "all", scopeValues: [] }]),
      none: UserScope.create([{ scope: "none", scopeValues: [] }]),
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._canReadSrf(
        input.viewScope,
        input.reviewScope,
        input.userID,
        input.applicantID
      );
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return true for the owner with view own scope",
          input: {
            viewScope: BASE_CASE.own,
            reviewScope: BASE_CASE.none,
            userID: BASE_CASE.userID,
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: true },
        },
        {
          name: "should return true for a non-owner with view all scope",
          input: {
            viewScope: BASE_CASE.all,
            reviewScope: BASE_CASE.none,
            userID: "user-9",
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: true },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return true for a non-owner with review all scope and no view scope",
          input: {
            viewScope: BASE_CASE.none,
            reviewScope: BASE_CASE.all,
            userID: "user-9",
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: true },
        },
        {
          name: "should return false for a non-owner with view own scope",
          input: {
            viewScope: BASE_CASE.own,
            reviewScope: BASE_CASE.none,
            userID: "user-9",
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: false },
        },
        {
          name: "should return false for the owner with view none scope",
          input: {
            viewScope: BASE_CASE.none,
            reviewScope: BASE_CASE.none,
            userID: BASE_CASE.userID,
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: false },
        },
        {
          name: "should return true for the owner with view all scope",
          input: {
            viewScope: BASE_CASE.all,
            reviewScope: BASE_CASE.none,
            userID: BASE_CASE.userID,
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: true },
        },
        {
          name: "should return false for a non-owner with review own scope and view own scope",
          input: {
            viewScope: BASE_CASE.own,
            reviewScope: BASE_CASE.own,
            userID: "user-9",
            applicantID: BASE_CASE.applicantID,
          },
          expected: { result: false },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return false for view own scope when the SRF has no applicant",
          input: {
            viewScope: BASE_CASE.own,
            reviewScope: BASE_CASE.none,
            userID: BASE_CASE.userID,
            applicantID: null,
          },
          expected: { result: false },
        },
        {
          name: "should return false for view own scope when the user ID is missing",
          input: {
            viewScope: BASE_CASE.own,
            reviewScope: BASE_CASE.none,
            userID: undefined,
            applicantID: undefined,
          },
          expected: { result: false },
        },
        {
          name: "should return true for view all scope when the SRF has no applicant",
          input: {
            viewScope: BASE_CASE.all,
            reviewScope: BASE_CASE.none,
            userID: BASE_CASE.userID,
            applicantID: null,
          },
          expected: { result: true },
        },
        {
          name: "should return true for review all scope when the SRF has no applicant",
          input: {
            viewScope: BASE_CASE.none,
            reviewScope: BASE_CASE.all,
            userID: BASE_CASE.userID,
            applicantID: null,
          },
          expected: { result: true },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });
  });
});

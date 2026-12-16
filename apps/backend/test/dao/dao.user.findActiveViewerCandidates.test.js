const { USER } = require("../../crdc-datahub-database-drivers/constants/user-constants");
const USER_PERMISSION_CONSTANTS = require("../../crdc-datahub-database-drivers/constants/user-permission-constants");
const UserDAO = require("../../dao/user");

describe("UserDAO", () => {
  let userDAO;

  beforeAll(() => {
    userDAO = new UserDAO();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("findActiveViewerCandidates", () => {
    const BASE_CASE = {
      srfPermission: USER_PERMISSION_CONSTANTS.SUBMISSION_REQUEST.VIEW,
      dsPermission: USER_PERMISSION_CONSTANTS.DATA_SUBMISSION.VIEW,
      target: { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
      candidates: [
        {
          _id: "user-1",
          role: "Admin",
          permissions: ["data_submission:view:all"],
          studies: [],
          dataCommons: [],
        },
      ],
      projection: { projection: { _id: 1, role: 1, permissions: 1, studies: 1, dataCommons: 1 } },
    };
    // Written out in full so the expected query is visible: both study formats, with "All"
    const STUDY_OR_ALL_CLAUSE = {
      $or: [
        { "studies._id": { $in: ["study-1", "All"] } },
        {
          $expr: {
            $gt: [
              {
                $size: {
                  $filter: {
                    input: { $ifNull: ["$studies", []] },
                    as: "s",
                    cond: {
                      $and: [
                        { $eq: [{ $type: "$$s" }, "string"] },
                        { $in: ["$$s", ["study-1", "All"]] },
                      ],
                    },
                  },
                },
              },
              0,
            ],
          },
        },
      ],
    };

    const runQueryShapeCase = async ({ input, expected }) => {
      // Arrange
      // findMany is the generic-DAO database read; the method under test builds its query
      jest.spyOn(userDAO, "findMany").mockResolvedValue(input.findManyReturns);
      // Act
      const result = await userDAO.findActiveViewerCandidates(input.permission, input.target);
      // Assert
      const [filter, options] = userDAO.findMany.mock.calls[0];
      expect(filter.userStatus).toBe(expected.userStatus);
      expect(filter.$or.length).toBe(expected.orClauseCount);
      expect(filter.$or).toEqual(expect.arrayContaining(expected.orClausesInclude));
      expect(options).toEqual(expected.options);
      expect(result).toEqual(expected.result);
    };

    const runPermissionRegexCase = async ({ input, expected }) => {
      // Arrange
      // findMany is the generic-DAO database read; the method under test builds its query
      jest.spyOn(userDAO, "findMany").mockResolvedValue([]);
      // Act
      await userDAO.findActiveViewerCandidates(input.permission, input.target);
      // Assert
      const [filter] = userDAO.findMany.mock.calls[0];
      expect(new RegExp(filter.permissions.$regex).test(input.stored)).toBe(expected.matches);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should query active users with the permission and add owner, study and data commons clauses when a Data Submission target is given",
          input: {
            permission: BASE_CASE.dsPermission,
            target: BASE_CASE.target,
            findManyReturns: BASE_CASE.candidates,
          },
          expected: {
            userStatus: USER.STATUSES.ACTIVE,
            orClauseCount: 4,
            orClausesInclude: [{ _id: "owner-1" }, STUDY_OR_ALL_CLAUSE, { dataCommons: "CDS" }],
            options: BASE_CASE.projection,
            result: BASE_CASE.candidates,
          },
        },
      ];

      it.each(goldenPathCases)("$name", runQueryShapeCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should add only the owner clause besides the all-scope clause when an SRF target is given",
          input: {
            permission: BASE_CASE.srfPermission,
            target: { ownerID: BASE_CASE.target.ownerID },
            findManyReturns: [],
          },
          expected: {
            userStatus: USER.STATUSES.ACTIVE,
            orClauseCount: 2,
            orClausesInclude: [{ _id: "owner-1" }],
            options: BASE_CASE.projection,
            result: [],
          },
        },
        {
          name: "should add no study clause when the target has no study ID",
          input: {
            permission: BASE_CASE.dsPermission,
            target: {
              ownerID: BASE_CASE.target.ownerID,
              dataCommons: BASE_CASE.target.dataCommons,
            },
            findManyReturns: [],
          },
          expected: {
            userStatus: USER.STATUSES.ACTIVE,
            orClauseCount: 3,
            orClausesInclude: [{ _id: "owner-1" }, { dataCommons: "CDS" }],
            options: BASE_CASE.projection,
            result: [],
          },
        },
        {
          name: "should add no data commons clause when the target has no data commons",
          input: {
            permission: BASE_CASE.dsPermission,
            target: { ownerID: BASE_CASE.target.ownerID, studyID: BASE_CASE.target.studyID },
            findManyReturns: [],
          },
          expected: {
            userStatus: USER.STATUSES.ACTIVE,
            orClauseCount: 3,
            orClausesInclude: [{ _id: "owner-1" }, STUDY_OR_ALL_CLAUSE],
            options: BASE_CASE.projection,
            result: [],
          },
        },
        {
          name: "should keep only the all-scope clause when the target is omitted",
          input: {
            permission: BASE_CASE.srfPermission,
            target: undefined,
            findManyReturns: [],
          },
          expected: {
            userStatus: USER.STATUSES.ACTIVE,
            orClauseCount: 1,
            orClausesInclude: [],
            options: BASE_CASE.projection,
            result: [],
          },
        },
      ];

      it.each(coreCases)("$name", runQueryShapeCase);

      const coreCasesPermissionRegex = [
        {
          name: "should require the permission when the stored value has no scope",
          input: { permission: BASE_CASE.srfPermission, stored: "submission_request:view" },
          expected: { matches: true },
        },
        {
          name: "should require the permission when the stored value has the all scope",
          input: { permission: BASE_CASE.srfPermission, stored: "submission_request:view:all" },
          expected: { matches: true },
        },
        {
          name: "should require the permission when the stored value has the own scope",
          input: { permission: BASE_CASE.srfPermission, stored: "submission_request:view:own" },
          expected: { matches: true },
        },
        {
          name: "should not match a longer permission name that starts with the same text",
          input: { permission: BASE_CASE.srfPermission, stored: "submission_request:viewer" },
          expected: { matches: false },
        },
        {
          name: "should not match a permission name joined with an underscore",
          input: { permission: BASE_CASE.srfPermission, stored: "submission_request:view_all" },
          expected: { matches: false },
        },
        {
          name: "should not match when the permission appears after another prefix",
          input: {
            permission: BASE_CASE.srfPermission,
            stored: "data_submission:submission_request:view",
          },
          expected: { matches: false },
        },
      ];

      it.each(coreCasesPermissionRegex)("$name", runPermissionRegexCase);

      const coreCasesAllOrUnscopedRegex = [
        {
          name: "should treat the all scope as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:all" },
          expected: { matches: true },
        },
        {
          name: "should treat a scope list ending in all as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:own+all" },
          expected: { matches: true },
        },
        {
          name: "should treat a scope list starting with all as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:all+own" },
          expected: { matches: true },
        },
        {
          name: "should treat a capitalized All scope as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:All" },
          expected: { matches: true },
        },
        {
          name: "should treat an unscoped legacy permission as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view" },
          expected: { matches: true },
        },
        {
          name: "should not treat the own scope as all-scope",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:own" },
          expected: { matches: false },
        },
        {
          name: "should not treat the study scope as all-scope",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:study" },
          expected: { matches: false },
        },
        {
          name: "should not treat the DC scope as all-scope",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:DC" },
          expected: { matches: false },
        },
        {
          name: "should not treat a scope that only contains the letters all as all-scope",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:small" },
          expected: { matches: false },
        },
        {
          name: "should not treat an empty scope as unscoped",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view:" },
          expected: { matches: false },
        },
        {
          name: "should not treat a longer permission name as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:viewer" },
          expected: { matches: false },
        },
        {
          name: "should not treat a permission joined with an underscore as a candidate",
          input: { permission: BASE_CASE.dsPermission, stored: "data_submission:view_all" },
          expected: { matches: false },
        },
      ];

      it.each(coreCasesAllOrUnscopedRegex)("$name", async ({ input, expected }) => {
        // Arrange
        // findMany is the generic-DAO database read; the method under test builds its query
        jest.spyOn(userDAO, "findMany").mockResolvedValue([]);
        // Act
        await userDAO.findActiveViewerCandidates(input.permission, BASE_CASE.target);
        // Assert
        const [filter] = userDAO.findMany.mock.calls[0];
        const clause = filter.$or.find((orClause) => orClause.permissions);
        const regex = new RegExp(clause.permissions.$regex, clause.permissions.$options);
        expect(regex.test(input.stored)).toBe(expected.matches);
      });
    });

    describe("edge cases", () => {
      const edgeCasesNoQuery = [
        {
          name: "should return an empty array without querying when the permission is an empty string",
          input: { permission: "", target: BASE_CASE.target },
          expected: { result: [], findManyCalled: false },
        },
        {
          name: "should return an empty array without querying when the permission is undefined",
          input: { permission: undefined, target: BASE_CASE.target },
          expected: { result: [], findManyCalled: false },
        },
      ];

      it.each(edgeCasesNoQuery)("$name", async ({ input, expected }) => {
        // Arrange
        // findMany is the generic-DAO database read; it must not run here
        jest.spyOn(userDAO, "findMany").mockResolvedValue([]);
        // Act
        const result = await userDAO.findActiveViewerCandidates(input.permission, input.target);
        // Assert
        expect(result).toEqual(expected.result);
        expect(userDAO.findMany).not.toHaveBeenCalled();
      });
    });

    describe("comprehensive", () => {
      const comprehensiveCasesRegexEscaping = [
        {
          name: "should treat a dot in the permission literally when building the regex",
          input: { permission: "a.b:view", stored: "axb:view" },
          expected: { matches: false },
        },
      ];

      it.each(comprehensiveCasesRegexEscaping)("$name", runPermissionRegexCase);

      const comprehensiveCasesNotMutated = [
        {
          name: "should not change the target it is given",
          input: {
            permission: BASE_CASE.dsPermission,
            target: { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" },
            findManyReturns: [],
          },
          expected: { target: { ownerID: "owner-1", studyID: "study-1", dataCommons: "CDS" } },
        },
      ];

      it.each(comprehensiveCasesNotMutated)("$name", async ({ input, expected }) => {
        // Arrange
        // findMany is the generic-DAO database read; the method under test builds its query
        jest.spyOn(userDAO, "findMany").mockResolvedValue(input.findManyReturns);
        // Act
        await userDAO.findActiveViewerCandidates(input.permission, input.target);
        // Assert
        expect(input.target).toEqual(expected.target);
      });
    });
  });
});

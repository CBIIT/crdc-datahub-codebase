const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;
  let applicationService;
  let submissionDAO;

  beforeAll(() => {
    // Another service's read; it has its own tests
    applicationService = { getConversationTarget: jest.fn() };
    // Database read; the DAO has its own tests
    submissionDAO = { findFirst: jest.fn() };
    service = new MessageService({}, {}, applicationService, submissionDAO, {}, {}, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe("_loadConversationTarget", () => {
    const BASE_CASE = {
      srfID: "app-1",
      submissionID: "sub-1",
      srfTarget: {
        _id: "app-1",
        applicantID: "user-1",
        status: "In Progress",
        pendingConditions: [],
      },
      submission: {
        _id: "sub-1",
        submitterID: "user-1",
        status: "In Progress",
        studyID: "study-1",
        dataCommons: "CDS",
        collaborators: [],
      },
    };

    const runSrfCase = async ({ input, expected }) => {
      // Arrange
      applicationService.getConversationTarget.mockResolvedValue(
        input.getConversationTargetReturns
      );
      // Act
      const result = await service._loadConversationTarget(...input.args);
      // Assert
      expect(applicationService.getConversationTarget).toHaveBeenCalledWith(
        ...expected.getConversationTargetCalledWith
      );
      expect(submissionDAO.findFirst).not.toHaveBeenCalled();
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCasesForSRF = [
        {
          name: "should return the SRF target from the application service when the type is SRF",
          input: {
            args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfID],
            getConversationTargetReturns: BASE_CASE.srfTarget,
          },
          expected: {
            getConversationTargetCalledWith: [BASE_CASE.srfID],
            findFirstCalled: false,
            result: BASE_CASE.srfTarget,
          },
        },
      ];

      it.each(goldenPathCasesForSRF)("$name", runSrfCase);
    });

    describe("core", () => {
      const coreCasesForDataSubmission = [
        {
          name: "should return the submission from the submission DAO when the type is DATA_SUBMISSION",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submissionID],
            findFirstReturns: BASE_CASE.submission,
          },
          expected: {
            findFirstCalledWith: [{ _id: BASE_CASE.submissionID }],
            getConversationTargetCalled: false,
            result: BASE_CASE.submission,
          },
        },
        {
          name: "should return null when the submission does not exist",
          input: {
            args: [CONVERSATION_TYPE.DATA_SUBMISSION, "missing"],
            findFirstReturns: null,
          },
          expected: {
            findFirstCalledWith: [{ _id: "missing" }],
            getConversationTargetCalled: false,
            result: null,
          },
        },
      ];

      it.each(coreCasesForDataSubmission)("$name", async ({ input, expected }) => {
        // Arrange
        submissionDAO.findFirst.mockResolvedValue(input.findFirstReturns);
        // Act
        const result = await service._loadConversationTarget(...input.args);
        // Assert
        expect(submissionDAO.findFirst).toHaveBeenCalledWith(...expected.findFirstCalledWith);
        expect(applicationService.getConversationTarget).not.toHaveBeenCalled();
        expect(result).toEqual(expected.result);
      });

      const coreCasesForSRF = [
        {
          name: "should return null when the SRF does not exist",
          input: {
            args: [CONVERSATION_TYPE.SRF, "missing"],
            getConversationTargetReturns: null,
          },
          expected: {
            getConversationTargetCalledWith: ["missing"],
            findFirstCalled: false,
            result: null,
          },
        },
      ];

      it.each(coreCasesForSRF)("$name", runSrfCase);
    });

    describe("edge cases", () => {
      const edgeCasesNothingLoaded = [
        {
          name: "should return null without loading when the conversation type is unknown",
          input: { args: ["OTHER", BASE_CASE.srfID] },
          expected: { result: null, getConversationTargetCalled: false, findFirstCalled: false },
        },
        {
          name: "should return null without loading when the conversation ID is null",
          input: { args: [CONVERSATION_TYPE.SRF, null] },
          expected: { result: null, getConversationTargetCalled: false, findFirstCalled: false },
        },
        {
          name: "should return null without loading when the conversation ID is an empty string",
          input: { args: [CONVERSATION_TYPE.DATA_SUBMISSION, ""] },
          expected: { result: null, getConversationTargetCalled: false, findFirstCalled: false },
        },
        {
          name: "should return null without loading when the conversation ID is not a string",
          input: { args: [CONVERSATION_TYPE.SRF, 42] },
          expected: { result: null, getConversationTargetCalled: false, findFirstCalled: false },
        },
      ];

      it.each(edgeCasesNothingLoaded)("$name", async ({ input }) => {
        // Act
        const result = await service._loadConversationTarget(...input.args);
        // Assert
        expect(result).toBeNull();
        expect(applicationService.getConversationTarget).not.toHaveBeenCalled();
        expect(submissionDAO.findFirst).not.toHaveBeenCalled();
      });
    });
  });
});

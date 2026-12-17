const APPLICATION_STATUS = require("../../constants/application-constants");
const { CONVERSATION_TYPE } = require("../../constants/message-constants");
const SUBMISSION_STATUS = require("../../constants/submission-constants");
const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_getSendState", () => {
    const BASE_CASE = {
      srfTarget: {
        _id: "app-1",
        applicantID: "user-1",
        status: APPLICATION_STATUS.IN_PROGRESS,
        pendingConditions: [],
      },
      submission: { _id: "sub-1", submitterID: "user-1", status: SUBMISSION_STATUS.IN_PROGRESS },
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._getSendState(...input.args);
      // Assert
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should allow sending when the SRF is open and the user may send",
          input: { args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true] },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the Data Submission is open and the user may send",
          input: { args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission, true] },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCasesSrfStatuses = [
        {
          name: "should allow sending when the SRF is In Progress",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.IN_PROGRESS,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the SRF is Inquired",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.INQUIRED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the SRF is In Revision",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.IN_REVISION,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the SRF is Submitted",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.SUBMITTED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the SRF is In Review",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.IN_REVIEW,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the SRF is Reopened",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.REOPENED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the SRF is Approved with pending conditions",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.APPROVED,
                pendingConditions: ["pendingModelChange"],
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should report the conversation as closed when the SRF is Approved without pending conditions",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.APPROVED,
                pendingConditions: [],
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the SRF is Rejected",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.REJECTED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the SRF is Canceled",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.CANCELED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the SRF is Deleted",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.DELETED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report that the SRF must be saved when the SRF is New",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.NEW,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can be sent after the Submission Request is saved.",
            },
          },
        },
      ];

      it.each(coreCasesSrfStatuses)("$name", runCase);

      const coreCasesSubmissionStatuses = [
        {
          name: "should allow sending when the Data Submission is New",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.NEW,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the Data Submission is Submitted",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.SUBMITTED,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the Data Submission is Released",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.RELEASED,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the Data Submission is Withdrawn",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.WITHDRAWN,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should allow sending when the Data Submission is Rejected",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.REJECTED,
              },
              true,
            ],
          },
          expected: { result: { canSend: true, readOnlyReason: null } },
        },
        {
          name: "should report the conversation as closed when the Data Submission is Completed",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.COMPLETED,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the Data Submission is Archived",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.ARCHIVED,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the Data Submission is Canceled",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.CANCELED,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the Data Submission is Deleted",
          input: {
            args: [
              CONVERSATION_TYPE.DATA_SUBMISSION,
              {
                _id: BASE_CASE.submission._id,
                submitterID: BASE_CASE.submission.submitterID,
                status: SUBMISSION_STATUS.DELETED,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
      ];

      it.each(coreCasesSubmissionStatuses)("$name", runCase);

      const coreCasesPermission = [
        {
          name: "should report view-only access when the SRF is open and the user may not send",
          input: { args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, false] },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
            },
          },
        },
        {
          name: "should report view-only access when the Data Submission is open and the user may not send",
          input: { args: [CONVERSATION_TYPE.DATA_SUBMISSION, BASE_CASE.submission, false] },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
            },
          },
        },
      ];

      it.each(coreCasesPermission)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should report the conversation as closed rather than view-only when both apply",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.REJECTED,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              false,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report that the SRF must be saved rather than view-only when both apply",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.NEW,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              false,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can be sent after the Submission Request is saved.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the target has no status",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                pendingConditions: BASE_CASE.srfTarget.pendingConditions,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when the target is null",
          input: { args: [CONVERSATION_TYPE.DATA_SUBMISSION, null, true] },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: "should report the conversation as closed when an Approved SRF has null pending conditions",
          input: {
            args: [
              CONVERSATION_TYPE.SRF,
              {
                _id: BASE_CASE.srfTarget._id,
                applicantID: BASE_CASE.srfTarget.applicantID,
                status: APPLICATION_STATUS.APPROVED,
                pendingConditions: null,
              },
              true,
            ],
          },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "Messages can no longer be sent for this conversation.",
            },
          },
        },
        {
          name: 'should report view-only access when hasSendPermission is the string "true"',
          input: { args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, "true"] },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
            },
          },
        },
        {
          name: "should report view-only access when hasSendPermission is 1",
          input: { args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, 1] },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
            },
          },
        },
        {
          name: "should report view-only access when hasSendPermission is undefined",
          input: { args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, undefined] },
          expected: {
            result: {
              canSend: false,
              readOnlyReason: "You have view-only access to this conversation.",
            },
          },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify the target",
          input: { args: [CONVERSATION_TYPE.SRF, BASE_CASE.srfTarget, true] },
          expected: { targetAfter: structuredClone(BASE_CASE.srfTarget) },
        },
      ];

      it.each(comprehensiveCases)("$name", ({ input, expected }) => {
        // Act
        service._getSendState(...input.args);
        // Assert
        expect(input.args[1]).toEqual(expected.targetAfter);
      });
    });
  });
});

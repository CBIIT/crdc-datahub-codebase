import { applicantFactory } from "@/factories/application/ApplicantFactory";
import { applicationFactory } from "@/factories/application/ApplicationFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { collaboratorFactory } from "@/factories/submission/CollaboratorFactory";
import { submissionFactory } from "@/factories/submission/SubmissionFactory";

import * as utils from "./messagingUtils";

const owner: User = userFactory.build({
  _id: "owner-user",
  role: "Submitter",
  permissions: [],
});

const application: Application = applicationFactory.build({
  _id: "application-123",
  status: "In Review",
  applicant: applicantFactory.build({ applicantID: "owner-user" }),
});

const submitter: User = userFactory.build({
  _id: "submitter-user",
  role: "Submitter",
  permissions: ["data_submission:view"],
  studies: [{ _id: "study-1" }],
});

const submission: Submission = submissionFactory.build({
  _id: "submission-123",
  status: "In Progress",
  submitterID: "submitter-user",
  studyID: "study-1",
  dataCommons: "CDS",
  collaborators: [collaboratorFactory.build({ collaboratorID: "collaborator-user" })],
});

const collaborator: User = userFactory.build({
  _id: "collaborator-user",
  role: "Submitter",
  permissions: [],
  studies: [{ _id: "study-1" }],
});

describe("canViewSRFMessages", () => {
  it("should allow the SRF owner to view messages", () => {
    expect(utils.canViewSRFMessages(owner, application)).toBe(true);
  });

  it("should allow a user with submission_request:view permission to view messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["submission_request:view"],
    });

    expect(utils.canViewSRFMessages(user, application)).toBe(true);
  });

  it("should allow a user with submission_request:review permission to view messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["submission_request:review"],
    });

    expect(utils.canViewSRFMessages(user, application)).toBe(true);
  });

  it("should prevent an internal user without the view or review permission from viewing messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Data Commons Personnel",
      permissions: ["submission_request:create"],
    });

    expect(utils.canViewSRFMessages(user, application)).toBe(false);
  });

  it.each<UserRole>(["User", "Submitter"])(
    "should prevent a %s who is not the SRF owner from viewing messages",
    (role) => {
      const user = userFactory.build({
        _id: "other-user",
        role,
        permissions: ["submission_request:view", "submission_request:review"],
      });

      expect(utils.canViewSRFMessages(user, application)).toBe(false);
    }
  );

  it("should prevent viewing messages on an SRF that has not been saved", () => {
    const newApplication = applicationFactory.build({
      _id: "new",
      status: "New",
      applicant: applicantFactory.build({ applicantID: "owner-user" }),
    });

    expect(utils.canViewSRFMessages(owner, newApplication)).toBe(false);
  });

  it("should prevent viewing messages without a user", () => {
    expect(utils.canViewSRFMessages(null, application)).toBe(false);
  });
});

describe("canSendSRFMessages", () => {
  it("should allow the SRF owner to send messages", () => {
    expect(utils.canSendSRFMessages(owner, application)).toBe(true);
  });

  it("should allow a user with submission_request:review permission to send messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["submission_request:review"],
    });

    expect(utils.canSendSRFMessages(user, application)).toBe(true);
  });

  it("should prevent a user with only submission_request:view permission from sending messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["submission_request:view"],
    });

    expect(utils.canSendSRFMessages(user, application)).toBe(false);
  });

  it.each<UserRole>(["User", "Submitter"])(
    "should prevent a %s who is not the SRF owner from sending messages",
    (role) => {
      const user = userFactory.build({
        _id: "other-user",
        role,
        permissions: ["submission_request:view", "submission_request:review"],
      });

      expect(utils.canSendSRFMessages(user, application)).toBe(false);
    }
  );

  it("should prevent sending messages on an SRF that has not been saved", () => {
    const newApplication = applicationFactory.build({
      _id: "new",
      status: "New",
      applicant: applicantFactory.build({ applicantID: "owner-user" }),
    });

    expect(utils.canSendSRFMessages(owner, newApplication)).toBe(false);
  });

  it("should prevent sending messages without a user", () => {
    expect(utils.canSendSRFMessages(null, application)).toBe(false);
  });
});

describe("isSRFConversationClosed", () => {
  it.each<ApplicationStatus>(["Approved", "Rejected"])(
    "should be closed when the status is %s and there are no pending conditions",
    (status) => {
      const app = applicationFactory.build({ status, pendingConditions: [] });

      expect(utils.isSRFConversationClosed(app)).toBe(true);
    }
  );

  it.each<ApplicationStatus>(["Approved", "Rejected"])(
    "should remain open when the status is %s and there are pending conditions",
    (status) => {
      const app = applicationFactory.build({
        status,
        pendingConditions: ["Upload the data use agreement"],
      });

      expect(utils.isSRFConversationClosed(app)).toBe(false);
    }
  );

  it.each<ApplicationStatus>([
    "New",
    "In Progress",
    "Submitted",
    "In Review",
    "Inquired",
    "In Revision",
    "Reopened",
  ])("should remain open when the status is %s", (status) => {
    const app = applicationFactory.build({ status, pendingConditions: [] });

    expect(utils.isSRFConversationClosed(app)).toBe(false);
  });

  it.each<ApplicationStatus>(["Canceled", "Deleted"])(
    "should be closed when the status is %s",
    (status) => {
      const app = applicationFactory.build({ status });

      expect(utils.isSRFConversationClosed(app)).toBe(true);
    }
  );
});

describe("canSendDSMessages", () => {
  it("should allow the submission owner with the view permission to send messages", () => {
    expect(utils.canSendDSMessages(submitter, submission)).toBe(true);
  });

  it("should prevent the submission owner without the view permission from sending messages", () => {
    const user = { ...submitter, permissions: [] };

    expect(utils.canSendDSMessages(user, submission)).toBe(false);
  });

  it("should allow a collaborator with edit access to send messages", () => {
    expect(utils.canSendDSMessages(collaborator, submission)).toBe(true);
  });

  it.each<[string, User, Submission]>([
    [
      "has no access",
      collaborator,
      {
        ...submission,
        collaborators: [
          collaboratorFactory.build({
            collaboratorID: "collaborator-user",
            permission: "No Access",
          }),
        ],
      },
    ],
    ["is not assigned to the study", { ...collaborator, studies: [] }, submission],
    ["is no longer a Submitter", { ...collaborator, role: "User" }, submission],
  ])("should prevent a collaborator who %s from sending messages", (_, user, data) => {
    expect(utils.canSendDSMessages(user, data)).toBe(false);
  });

  it.each<[string, Partial<User>]>([
    ["an Admin", { role: "Admin" }],
    ["a Federal Lead assigned to the study", { role: "Federal Lead", studies: [{ _id: "All" }] }],
    [
      "Data Commons Personnel assigned to the data commons",
      { role: "Data Commons Personnel", dataCommons: ["CDS"] },
    ],
  ])("should allow %s with the review permission to send messages", (_, overrides) => {
    const user = userFactory.build({
      _id: "internal-user",
      permissions: ["data_submission:review"],
      ...overrides,
    });

    expect(utils.canSendDSMessages(user, submission)).toBe(true);
  });

  it("should prevent a reviewer whose review permission does not cover the submission from sending messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Data Commons Personnel",
      permissions: ["data_submission:review"],
      dataCommons: ["ICDC"],
    });

    expect(utils.canSendDSMessages(user, submission)).toBe(false);
  });

  it("should prevent a user with only the view permission from sending messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["data_submission:view"],
    });

    expect(utils.canSendDSMessages(user, submission)).toBe(false);
  });

  it("should prevent sending messages without a user or submission", () => {
    expect(utils.canSendDSMessages(null, submission)).toBe(false);
    expect(utils.canSendDSMessages(submitter, null)).toBe(false);
  });
});

describe("canViewDSMessages", () => {
  it("should allow a user with the view permission to view messages", () => {
    const user = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["data_submission:view"],
    });

    expect(utils.canViewDSMessages(user, submission)).toBe(true);
  });

  it("should allow a user who can send messages to view them", () => {
    expect(utils.canViewDSMessages(collaborator, submission)).toBe(true);
  });

  it("should prevent a user who can't view or send from viewing messages", () => {
    const user = userFactory.build({ _id: "other-user", role: "Submitter", permissions: [] });

    expect(utils.canViewDSMessages(user, submission)).toBe(false);
  });

  it("should prevent viewing messages without a user or submission", () => {
    expect(utils.canViewDSMessages(null, submission)).toBe(false);
    expect(utils.canViewDSMessages(submitter, null)).toBe(false);
  });
});

describe("isDSConversationClosed", () => {
  it.each<SubmissionStatus>(["Completed", "Canceled", "Deleted"])(
    "should close the conversation for a %s submission",
    (status) => {
      expect(utils.isDSConversationClosed({ ...submission, status })).toBe(true);
    }
  );

  it.each<SubmissionStatus>([
    "New",
    "In Progress",
    "Submitted",
    "Released",
    "Withdrawn",
    "Rejected",
  ])("should keep the conversation open for a %s submission", (status) => {
    expect(utils.isDSConversationClosed({ ...submission, status })).toBe(false);
  });

  it("should close the conversation for an archived submission", () => {
    expect(utils.isDSConversationClosed({ ...submission, archived: true })).toBe(true);
  });
});

import { hasPermission } from "../config/AuthPermissions";
import { InternalRoles } from "../config/AuthRoles";

/**
 * Submission request statuses where the review is finished.
 */
const SRFTerminalStatuses: ApplicationStatus[] = ["Approved", "Rejected"];

/**
 * Submission request statuses where the request is no longer active.
 */
const SRFInactiveStatuses: ApplicationStatus[] = ["Canceled", "Deleted"];

/**
 * Checks if the user is the applicant who owns the submission request.
 *
 * @param {User} user The current user.
 * @param {Application} application The submission request.
 * @returns {boolean} `true` if the user owns the submission request, otherwise `false`.
 */
const isSRFOwner = (user: User, application: Application): boolean =>
  Boolean(user?._id) && user._id === application?.applicant?.applicantID;

/**
 * Checks if the submission request has been saved at least once.
 *
 * @param {Application} application The submission request.
 * @returns {boolean} `true` if the submission request has been saved, otherwise `false`.
 */
const isSRFSaved = (application: Application): boolean =>
  Boolean(application?._id) && application._id !== "new" && application.status !== "New";

/**
 * Checks if an internal user has a submission request permission.
 *
 * @param {User} user The current user.
 * @param {"view" | "review"} action The submission request permission to check.
 * @param {Application} application The submission request.
 * @returns {boolean} `true` if the user is internal and has the permission, otherwise `false`.
 */
const hasInternalSRFPermission = (
  user: User,
  action: "view" | "review",
  application: Application
): boolean =>
  InternalRoles.includes(user?.role) &&
  hasPermission(user, "submission_request", action, application);

/**
 * Checks if the user can view the messages on a submission request.
 *
 * @param {User} user The current user.
 * @param {Application} application The submission request.
 * @returns {boolean} `true` if the user can view the messages, otherwise `false`.
 */
export const canViewSRFMessages = (user: User, application: Application): boolean => {
  if (!isSRFSaved(application)) {
    return false;
  }

  if (isSRFOwner(user, application)) {
    return true;
  }

  return (
    hasInternalSRFPermission(user, "view", application) ||
    hasInternalSRFPermission(user, "review", application)
  );
};

/**
 * Checks if the user can send messages on a submission request.
 *
 * @param {User} user The current user.
 * @param {Application} application The submission request.
 * @returns {boolean} `true` if the user can send messages, otherwise `false`.
 */
export const canSendSRFMessages = (user: User, application: Application): boolean => {
  if (!isSRFSaved(application)) {
    return false;
  }

  if (isSRFOwner(user, application)) {
    return true;
  }

  return hasInternalSRFPermission(user, "review", application);
};

/**
 * Checks if a submission request's conversation is closed to new messages.
 *
 * @param {Application} application The submission request.
 * @returns {boolean} `true` if the conversation is read-only, otherwise `false`.
 */
export const isSRFConversationClosed = (application: Application): boolean => {
  if (SRFInactiveStatuses.includes(application?.status)) {
    return true;
  }

  if (!SRFTerminalStatuses.includes(application?.status)) {
    return false;
  }

  return !application?.pendingConditions?.length;
};

/**
 * Data submission statuses that no user action leads out of.
 */
const DSClosedStatuses: SubmissionStatus[] = ["Completed", "Canceled", "Deleted"];

/**
 * Checks if the user is a collaborator who can edit the data submission.
 *
 * @param {User} user The current user.
 * @param {Submission} submission The data submission.
 * @returns {boolean} `true` if the user can edit the submission as a collaborator, otherwise `false`.
 */
const isDSEditCollaborator = (user: User, submission: Submission): boolean => {
  const isCollaborator = submission?.collaborators?.some(
    (collaborator) =>
      collaborator.collaboratorID === user?._id && collaborator.permission === "Can Edit"
  );
  if (!isCollaborator || user?.role !== "Submitter") {
    return false;
  }

  return Boolean(
    user?.studies?.some((study) => study._id === submission.studyID || study._id === "All")
  );
};

/**
 * Checks if the user can send messages on a data submission.
 *
 * @param {User} user The current user.
 * @param {Submission} submission The data submission.
 * @returns {boolean} `true` if the user can send messages, otherwise `false`.
 */
export const canSendDSMessages = (user: User, submission: Submission): boolean => {
  if (!user?._id || !submission?._id) {
    return false;
  }

  const isOwner = user._id === submission.submitterID;
  if (isOwner && hasPermission(user, "data_submission", "view")) {
    return true;
  }

  return (
    isDSEditCollaborator(user, submission) ||
    hasPermission(user, "data_submission", "review", submission)
  );
};

/**
 * Checks if the user can view the messages on a data submission.
 *
 * @param {User} user The current user.
 * @param {Submission} submission The data submission.
 * @returns {boolean} `true` if the user can view the messages, otherwise `false`.
 */
export const canViewDSMessages = (user: User, submission: Submission): boolean => {
  if (!user?._id || !submission?._id) {
    return false;
  }

  return canSendDSMessages(user, submission) || hasPermission(user, "data_submission", "view");
};

/**
 * Checks if a data submission's conversation is closed to new messages.
 *
 * @param {Submission} submission The data submission.
 * @returns {boolean} `true` if the conversation is read-only, otherwise `false`.
 */
export const isDSConversationClosed = (submission: Submission): boolean =>
  Boolean(submission?.archived) || DSClosedStatuses.includes(submission?.status);

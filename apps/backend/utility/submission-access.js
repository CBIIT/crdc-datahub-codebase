const { COLLABORATOR_PERMISSIONS } = require("../constants/submission-constants");
const { USER } = require("../crdc-datahub-database-drivers/constants/user-constants");

const { isAllStudy } = require("./study-utility");

/**
 * Determines if a user has valid access to a submission based on their scope.
 *
 * Validates the following scope types:
 * - all: User has access to all submissions.
 * - own: User has access to their own submissions.
 * - study: User has access to submissions for assigned studies.
 * - dataCommons: User has access to submissions for assigned data commons.
 *
 * @param {string} userID - The ID of the user.
 * @param {Object} userScope - The scope object with methods to check scope type.
 * @param {Array<Object>} userStudies - Array of study objects assigned to the user.
 * @param {Array<string>|*} userDataCommons - Array of data commons IDs assigned to the user; non-arrays are treated as none
 * @param {Object} aSubmission - The submission object to check access for.
 * @returns {boolean} True if the user has valid access to the submission, false otherwise.
 */
const userHasValidScope = (userID, userScope, userStudies, userDataCommons, aSubmission) => {
  if (!aSubmission) return false;

  if (userScope.isAllScope()) {
    return true; // Admin has access to all data submissions.
  }
  if (userScope.isOwnScope()) {
    return aSubmission.submitterID === userID; // Access to own submissions.
  }
  if (userScope.isStudyScope()) {
    const studies = Array.isArray(userStudies) && userStudies.length > 0 ? userStudies : [];
    return (
      isAllStudy(studies) || Boolean(studies.find((study) => study._id === aSubmission.studyID))
    );
  }
  if (userScope.isDCScope()) {
    const dataCommons = Array.isArray(userDataCommons) ? userDataCommons : [];
    return dataCommons.includes(aSubmission.dataCommons); // Access to assigned data commons.
  }
  return false;
};

/**
 * Converts a user's study assignments to study objects. Legacy assignments are plain study ID strings.
 * Null, empty and non-list input yields an empty list; the input is not changed.
 *
 * @param {Array<string|Object>|*} studies - Study assignments
 * @returns {Array<Object>} Study objects
 */
const toStudyObjects = (studies) => {
  if (!Array.isArray(studies)) return [];
  return studies
    .filter((study) => study && (typeof study === "object" || typeof study === "string"))
    .map((study) => (typeof study === "string" ? { _id: study } : study));
};

/**
 * True when the user is assigned to All studies or to the given study.
 *
 * @param {Array<string|Object>|*} studies - Study assignments, as objects or legacy IDs
 * @param {string} studyID - The study to check
 * @returns {boolean}
 */
const isAssignedToStudy = (studies, studyID) => {
  const studyObjects = toStudyObjects(studies);
  if (isAllStudy(studyObjects)) return true;
  return Boolean(studyID) && studyObjects.some((study) => (study._id ?? study.id) === studyID);
};

/**
 * True when the user may still edit as a collaborator: a Submitter assigned to the submission's study.
 *
 * @param {Object} user - The user with role and studies
 * @param {Object} submission - The submission
 * @returns {boolean}
 */
const collaboratorCanEdit = (user, submission) => {
  if (!user || !submission) return false;
  return user.role === USER.ROLES.SUBMITTER && isAssignedToStudy(user.studies, submission.studyID);
};

/**
 * Determines if any of the user's scopes covers a submission. A none scope denies access.
 *
 * @param {string} userID - The ID of the user.
 * @param {Object} userScope - The UserScope of the user.
 * @param {Array<string|Object>} userStudies - Study assignments, as objects or legacy IDs.
 * @param {Array<string>|*} userDataCommons - Data commons assigned to the user; non-arrays are treated as none
 * @param {Object} aSubmission - The submission to check access for.
 * @returns {boolean}
 */
const userScopeCoversSubmission = (
  userID,
  userScope,
  userStudies,
  userDataCommons,
  aSubmission
) => {
  if (!aSubmission || userScope.isNoneScope()) return false;

  if (userScope.isAllScope()) return true;
  if (userScope.isOwnScope() && Boolean(userID) && aSubmission.submitterID === userID) return true;
  if (userScope.isStudyScope() && isAssignedToStudy(userStudies, aSubmission.studyID)) return true;
  if (
    userScope.isDCScope() &&
    Array.isArray(userDataCommons) &&
    userDataCommons.includes(aSubmission.dataCommons)
  ) {
    return true;
  }
  return false;
};

/**
 * Read-only view over a submission's collaborators array.
 */
class Collaborators {
  constructor(collaborators) {
    this.collaborators = collaborators || [];
  }

  static createCollaborators(collaborators) {
    return new Collaborators(collaborators);
  }

  getCollaboratorIDs() {
    return this.collaborators.map((i) => i?.collaboratorID) || [];
  }

  getCollaboratorNames() {
    return this.collaborators.map((i) => i?.collaboratorName) || [];
  }

  getEditableCollaboratorIDs() {
    return (
      Collaborators._getEditableCollaborators(this.collaborators).map((i) => i?.collaboratorID) ||
      []
    );
  }

  static _getEditableCollaborators(collaborators) {
    return collaborators.filter((i) => i?.permission === COLLABORATOR_PERMISSIONS.CAN_EDIT);
  }
}

module.exports = {
  userHasValidScope,
  userScopeCoversSubmission,
  toStudyObjects,
  isAssignedToStudy,
  collaboratorCanEdit,
  Collaborators,
};

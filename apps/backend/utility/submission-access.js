const { COLLABORATOR_PERMISSIONS } = require("../constants/submission-constants");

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

module.exports = { userHasValidScope, Collaborators };

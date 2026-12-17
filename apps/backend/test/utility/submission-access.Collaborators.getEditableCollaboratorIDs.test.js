const { COLLABORATOR_PERMISSIONS } = require("../../constants/submission-constants");
const { Collaborators } = require("../../utility/submission-access");

describe("Collaborators", () => {
  beforeAll(() => {
    // Pure value object with no setup; present to keep the house structure.
  });

  describe("getEditableCollaboratorIDs", () => {
    const BASE_CASE = {
      collaborators: [
        {
          collaboratorID: "user-2",
          collaboratorName: "Two",
          permission: COLLABORATOR_PERMISSIONS.CAN_EDIT,
        },
        {
          collaboratorID: "user-3",
          collaboratorName: "Three",
          permission: COLLABORATOR_PERMISSIONS.NO_ACCESS,
        },
        {
          collaboratorID: "user-4",
          collaboratorName: "Four",
          permission: COLLABORATOR_PERMISSIONS.CAN_EDIT,
        },
      ],
    };

    const runCase = ({ input, expected }) => {
      // Arrange
      const collaborators = Collaborators.createCollaborators(input.collaborators);
      // Act
      const result = collaborators.getEditableCollaboratorIDs();
      // Assert
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return the IDs of collaborators with Can Edit permission when the list is mixed",
          input: { collaborators: BASE_CASE.collaborators },
          expected: { result: ["user-2", "user-4"] },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return an empty array when every collaborator has No Access",
          input: { collaborators: [BASE_CASE.collaborators[1]] },
          expected: { result: [] },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty array when the collaborators list is undefined",
          input: { collaborators: undefined },
          expected: { result: [] },
        },
        {
          name: "should return an empty array when the collaborators list is null",
          input: { collaborators: null },
          expected: { result: [] },
        },
        {
          name: "should return an empty array when the collaborators list is empty",
          input: { collaborators: [] },
          expected: { result: [] },
        },
        {
          name: "should skip null entries when the list contains them",
          input: { collaborators: [null, BASE_CASE.collaborators[0]] },
          expected: { result: ["user-2"] },
        },
        {
          name: "should exclude a collaborator when the permission differs only in case",
          input: {
            collaborators: [
              { collaboratorID: "user-5", collaboratorName: "Five", permission: "can edit" },
            ],
          },
          expected: { result: [] },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should keep the order of the collaborators list when several can edit",
          input: { collaborators: [BASE_CASE.collaborators[2], BASE_CASE.collaborators[0]] },
          expected: { result: ["user-4", "user-2"] },
        },
      ];

      it.each(comprehensiveCases)("$name", runCase);
    });
  });
});

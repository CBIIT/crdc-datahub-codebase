const MessageService = require("../../services/message-service");

describe("MessageService", () => {
  let service;

  beforeAll(() => {
    // Empty objects for the dependencies so no real DAO is built
    service = new MessageService({}, {}, {}, {}, {}, {}, {});
  });

  describe("_toUnreadSummary", () => {
    const BASE_CASE = {
      conversations: [
        {
          conversationType: "SRF",
          conversationID: "app-1",
          unreadCount: 2,
          latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
          afterSequenceNumber: 1,
        },
        {
          conversationType: "DATA_SUBMISSION",
          conversationID: "sub-1",
          unreadCount: 1,
          latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
          afterSequenceNumber: 0,
        },
        {
          conversationType: "SRF",
          conversationID: "app-2",
          unreadCount: 4,
          latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
          afterSequenceNumber: 3,
        },
      ],
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = service._toUnreadSummary(input.conversations);
      // Assert
      expect(result).toEqual(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should total the unread counts and list conversations newest first",
          input: { conversations: BASE_CASE.conversations },
          expected: {
            result: {
              totalUnread: 7,
              conversations: [
                {
                  conversationType: "DATA_SUBMISSION",
                  conversationID: "sub-1",
                  unreadCount: 1,
                  latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                },
                {
                  conversationType: "SRF",
                  conversationID: "app-2",
                  unreadCount: 4,
                  latestUnreadAt: new Date("2026-12-16T13:00:00.000Z"),
                },
                {
                  conversationType: "SRF",
                  conversationID: "app-1",
                  unreadCount: 2,
                  latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                },
              ],
            },
          },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return one conversation when only one is given",
          input: { conversations: [BASE_CASE.conversations[0]] },
          expected: {
            result: {
              totalUnread: 2,
              conversations: [
                {
                  conversationType: "SRF",
                  conversationID: "app-1",
                  unreadCount: 2,
                  latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                },
              ],
            },
          },
        },
        {
          name: "should drop afterSequenceNumber from each conversation",
          input: { conversations: [BASE_CASE.conversations[1]] },
          expected: {
            result: {
              totalUnread: 1,
              conversations: [
                {
                  conversationType: "DATA_SUBMISSION",
                  conversationID: "sub-1",
                  unreadCount: 1,
                  latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                },
              ],
            },
          },
        },
        {
          name: "should keep the input order when two conversations have the same latest time",
          input: {
            conversations: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 1,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 0,
              },
              {
                conversationType: "SRF",
                conversationID: "app-2",
                unreadCount: 1,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
          expected: {
            result: {
              totalUnread: 2,
              conversations: [
                {
                  conversationType: "SRF",
                  conversationID: "app-1",
                  unreadCount: 1,
                  latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                },
                {
                  conversationType: "SRF",
                  conversationID: "app-2",
                  unreadCount: 1,
                  latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                },
              ],
            },
          },
        },
      ];

      it.each(coreCases)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCases = [
        {
          name: "should return an empty summary when there are no conversations",
          input: { conversations: [] },
          expected: { result: { totalUnread: 0, conversations: [] } },
        },
        {
          name: "should return an empty summary when the list is null",
          input: { conversations: null },
          expected: { result: { totalUnread: 0, conversations: [] } },
        },
        {
          name: "should return an empty summary when the list is undefined",
          input: { conversations: undefined },
          expected: { result: { totalUnread: 0, conversations: [] } },
        },
      ];

      it.each(edgeCases)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should not modify or reorder the input",
          input: {
            conversations: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 1,
              },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                unreadCount: 1,
                latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
          expected: {
            conversationsAfter: [
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 2,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 1,
              },
              {
                conversationType: "DATA_SUBMISSION",
                conversationID: "sub-1",
                unreadCount: 1,
                latestUnreadAt: new Date("2026-12-16T14:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
        },
      ];

      it.each(comprehensiveCases)("$name", ({ input, expected }) => {
        // Act
        service._toUnreadSummary(input.conversations);
        // Assert
        expect(input.conversations).toEqual(expected.conversationsAfter);
      });

      const stableOrderCases = [
        {
          name: "should compare times by value when the dates are distinct objects",
          input: {
            conversations: [
              {
                conversationType: "SRF",
                conversationID: "app-2",
                unreadCount: 1,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 0,
              },
              {
                conversationType: "SRF",
                conversationID: "app-1",
                unreadCount: 1,
                latestUnreadAt: new Date("2026-12-16T12:00:00.000Z"),
                afterSequenceNumber: 0,
              },
            ],
          },
          expected: { conversationIDs: ["app-2", "app-1"] },
        },
      ];

      it.each(stableOrderCases)("$name", ({ input, expected }) => {
        // Act
        const result = service._toUnreadSummary(input.conversations);
        // Assert
        expect(result.conversations.map((c) => c.conversationID)).toEqual(expected.conversationIDs);
      });
    });
  });
});

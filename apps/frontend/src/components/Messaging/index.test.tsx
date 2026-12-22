import { InMemoryCache } from "@apollo/client";
import { MockedProvider, MockedResponse } from "@apollo/client/testing";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { FC, useState } from "react";
import { axe } from "vitest-axe";

import { typePolicies } from "@/client";
import { Context as AuthContext } from "@/components/Contexts/AuthContext";
import { authCtxStateFactory } from "@/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { messageFactory } from "@/factories/messaging/MessageFactory";
import {
  GET_MESSAGES,
  MARK_MESSAGES_VIEWED,
  SEND_MESSAGE,
  GetMessagesInput,
  GetMessagesResp,
  MarkMessagesViewedInput,
  MarkMessagesViewedResp,
  SendMessageInput,
  SendMessageResp,
} from "@/graphql";
import { act, render, waitFor, within } from "@/test-utils";
import { sendReply } from "@/test-utils/messaging";

import { LauncherProvider } from "../Contexts/LauncherContext";
import Launcher from "../Launcher";

import Messaging from ".";
import { CLOSED_POLL_INTERVAL_MS, OPEN_POLL_INTERVAL_MS } from "./hooks/useConversation";

vi.mock("@/components/RichTextEditor", () => import("@/test-utils/MockRichTextEditor"));

const RECEIVED_MESSAGE =
  "Your message has been received. You will be notified by email when a response is posted on the portal.";

type Conversation = Omit<GetMessagesResp["getMessages"], "total">;

const submitter = userFactory.build({ _id: "user-1", role: "Submitter" });

const submitterMessage = (sequenceNumber: number, messageContent: string): Message =>
  messageFactory.build({
    _id: `message-${sequenceNumber}`,
    senderID: "user-1",
    senderName: "Jane Doe",
    sequenceNumber,
    messageContent,
    sentAt: "2026-10-21T14:00:00Z",
  });

const staffMessage = (sequenceNumber: number, messageContent: string): Message => ({
  ...submitterMessage(sequenceNumber, messageContent),
  senderID: "staff-1",
  senderName: "Alex Example",
});

const buildConversation = (overrides: Partial<Conversation> = {}): Conversation => ({
  unreadCount: 0,
  canSend: true,
  readOnlyReason: null,
  srfSequenceNumber: 2,
  messages: [],
  ...overrides,
});

const withTypename = <T,>(typename: string, value: T): T => ({ __typename: typename, ...value });

const getMessagesMock = (
  conversation: Conversation,
  onRequest?: (variables: GetMessagesInput) => void
): MockedResponse<GetMessagesResp, GetMessagesInput> => ({
  request: { query: GET_MESSAGES },
  variableMatcher: () => true,
  maxUsageCount: Infinity,
  result: (variables) => {
    onRequest?.(variables);

    return {
      data: {
        getMessages: withTypename("Messages", {
          ...conversation,
          total: conversation.messages.length,
          messages: conversation.messages
            .slice(variables.offset, variables.offset + variables.first)
            .map((message) => withTypename("Message", message)),
        }),
      },
    };
  },
});

/**
 * Accepts a message with the given content and adds it to the conversation.
 */
const sendMessageMock = (
  conversation: Conversation,
  messageContent: string
): MockedResponse<SendMessageResp, SendMessageInput> => ({
  request: {
    query: SEND_MESSAGE,
    variables: { conversationType: "SRF", conversationID: "srf-1", messageContent },
  },
  result: () => {
    const message = submitterMessage(conversation.messages.length + 1, messageContent);
    conversation.messages.push(message);

    return { data: { sendMessage: withTypename("Message", { _id: message._id }) } };
  },
});

/**
 * Marks the conversation as read up to the given message.
 */
const markMessagesViewedMock = (
  conversation: Conversation,
  latestSeenSequenceNumber: number
): MockedResponse<MarkMessagesViewedResp, MarkMessagesViewedInput> => ({
  request: {
    query: MARK_MESSAGES_VIEWED,
    variables: { conversationType: "SRF", conversationID: "srf-1", latestSeenSequenceNumber },
  },
  result: () => ({
    data: { markMessagesViewed: Object.assign(conversation, { unreadCount: 0 }).unreadCount },
  }),
});

type TestParentProps = {
  mocks: MockedResponse[];
  /**
   * Whether the user is on the page of the record the conversation is about.
   */
  isOnRecordPage?: boolean;
  /**
   * Whether the user's permissions allow sending messages.
   */
  canSend?: boolean;
};

const TestParent: FC<TestParentProps> = ({ mocks, isOnRecordPage = true, canSend = true }) => {
  const [cache] = useState(() => new InMemoryCache({ typePolicies }));

  return (
    <MockedProvider mocks={mocks} cache={cache}>
      <AuthContext.Provider value={authCtxStateFactory.build({ user: submitter })}>
        <LauncherProvider>
          {isOnRecordPage && (
            <Messaging
              subject={{ type: "SRF", id: "srf-1", submitterIDs: ["user-1"] }}
              canSend={canSend}
              isReadOnly={false}
            />
          )}
          <Launcher />
        </LauncherProvider>
      </AuthContext.Provider>
    </MockedProvider>
  );
};

/**
 * Renders messaging for a conversation and opens its window from the launcher.
 */
const renderOpenWindow = async (mocks: MockedResponse[]) => {
  const view = render(<TestParent mocks={mocks} />);

  userEvent.click(await view.findByRole("button", { name: /^Message CRDC Staff/ }));
  await waitFor(() => {
    expect(view.getByRole("heading", { name: "Message CRDC Staff" })).toBeInTheDocument();
    expect(view.queryByRole("status", { name: "Loading messages" })).not.toBeInTheDocument();
  });

  return view;
};

const advanceTime = async (ms: number) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms + 100);
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollTo = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Accessibility", () => {
  it("should have no accessibility violations", async () => {
    const conversation = buildConversation({ messages: [submitterMessage(1, "Hello staff")] });
    const { container, findByRole, getByRole } = await renderOpenWindow([
      getMessagesMock(conversation),
    ]);

    await findByRole("textbox", { name: "Reply to Staff" });
    userEvent.click(getByRole("button", { name: "Expand window" }));

    await waitFor(async () => {
      expect(await axe(container)).toHaveNoViolations();
    });
  });
});

describe("Basic Functionality", () => {
  it("should not show the window until it is opened from the launcher", async () => {
    const { findByRole, queryByRole } = render(
      <TestParent mocks={[getMessagesMock(buildConversation())]} />
    );

    expect(await findByRole("button", { name: "Message CRDC Staff" })).toBeInTheDocument();
    expect(queryByRole("heading", { name: "Message CRDC Staff" })).not.toBeInTheDocument();
  });

  it("should open the window from the launcher", async () => {
    const { getByRole } = await renderOpenWindow([getMessagesMock(buildConversation())]);

    expect(getByRole("heading", { name: "Message CRDC Staff" })).toBeInTheDocument();
    expect(getByRole("button", { name: "Message CRDC Staff" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("should minimize the window when the launcher is clicked again", async () => {
    const { getByRole, queryByRole } = await renderOpenWindow([
      getMessagesMock(buildConversation()),
    ]);

    userEvent.click(getByRole("button", { name: "Message CRDC Staff" }));

    expect(queryByRole("heading", { name: "Message CRDC Staff" })).not.toBeInTheDocument();
  });

  it("should show the messages of the conversation", async () => {
    const conversation = buildConversation({
      messages: [submitterMessage(1, "Hello staff"), staffMessage(2, "Hi Jane")],
    });
    const { getByRole } = await renderOpenWindow([getMessagesMock(conversation)]);

    const [message, reply] = within(getByRole("list", { name: "Messages" })).getAllByRole(
      "listitem"
    );

    expect(message).toHaveTextContent("Submitter: Jane Doe");
    expect(message).toHaveTextContent("Hello staff");
    expect(reply).toHaveTextContent("CRDC Staff: Alex Example");
    expect(reply).toHaveTextContent("Hi Jane");
  });

  it("should send a reply and add it to the conversation", async () => {
    const conversation = buildConversation({ messages: [staffMessage(1, "How can we help?")] });
    const { findByText } = await renderOpenWindow([
      getMessagesMock(conversation),
      sendMessageMock(conversation, "I have a question"),
    ]);

    await sendReply("I have a question");

    expect(await findByText("I have a question")).toBeInTheDocument();
  });

  it("should show a dot in the launcher when there are unread messages", async () => {
    const conversation = buildConversation({
      unreadCount: 1,
      messages: [staffMessage(1, "Hi Jane")],
    });
    const { findByRole } = render(<TestParent mocks={[getMessagesMock(conversation)]} />);

    expect(await findByRole("button", { name: "Message CRDC Staff (new)" })).toBeInTheDocument();
  });

  it("should show an error when the conversation can't be loaded", async () => {
    const getMessagesErrorMock: MockedResponse<GetMessagesResp, GetMessagesInput> = {
      request: { query: GET_MESSAGES },
      variableMatcher: () => true,
      maxUsageCount: Infinity,
      error: new Error("Network error"),
    };
    const { findByRole, findByText, queryByText } = render(
      <TestParent mocks={[getMessagesErrorMock]} />
    );

    userEvent.click(await findByRole("button", { name: "Message CRDC Staff" }));

    expect(
      await findByText("Unable to load the conversation. Please try again later.")
    ).toBeInTheDocument();
    expect(queryByText("No messages yet.")).not.toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it("should hide the launcher while the window is fullscreen", async () => {
    const { getByRole, queryByRole } = await renderOpenWindow([
      getMessagesMock(buildConversation()),
    ]);

    userEvent.click(getByRole("button", { name: "Enter full screen" }));

    expect(queryByRole("complementary", { name: "Feature launcher" })).not.toBeInTheDocument();
  });

  it("should keep the message being written when the window goes fullscreen", async () => {
    const { findByRole, getByRole } = await renderOpenWindow([
      getMessagesMock(buildConversation()),
    ]);

    userEvent.type(await findByRole("textbox", { name: "Reply to Staff" }), "Work in progress");
    userEvent.click(getByRole("button", { name: "Enter full screen" }));

    expect(getByRole("textbox", { name: "Reply to Staff" })).toHaveValue("Work in progress");
  });

  it("should remove messaging from the launcher after leaving the record's page", async () => {
    const mocks = [getMessagesMock(buildConversation())];
    const { findByRole, queryByRole, rerender } = render(<TestParent mocks={mocks} />);
    await findByRole("button", { name: "Message CRDC Staff" });

    rerender(<TestParent mocks={mocks} isOnRecordPage={false} />);

    expect(queryByRole("button", { name: "Message CRDC Staff" })).not.toBeInTheDocument();
  });

  it("should show the SRF Seq# of the conversation on each message", async () => {
    const conversation = buildConversation({
      srfSequenceNumber: 3,
      messages: [submitterMessage(1, "Hello staff")],
    });
    const { getByRole } = await renderOpenWindow([getMessagesMock(conversation)]);

    expect(getByRole("list", { name: "Messages" })).toHaveTextContent("SRF Seq#: 3");
  });

  it("should load a conversation that has more than 100 messages", async () => {
    const conversation = buildConversation({
      messages: Array.from({ length: 101 }, (_, index) =>
        submitterMessage(index + 1, `Message ${index + 1}`)
      ),
    });
    const { findByText, getByRole } = await renderOpenWindow([getMessagesMock(conversation)]);

    expect(await findByText("Message 101")).toBeInTheDocument();
    expect(within(getByRole("list", { name: "Messages" })).getAllByRole("listitem")).toHaveLength(
      101
    );
  });

  it("should not load the messages until the window is opened", async () => {
    const onRequest = vi.fn();
    const conversation = buildConversation({ messages: [submitterMessage(1, "Hello staff")] });
    render(<TestParent mocks={[getMessagesMock(conversation, onRequest)]} />);

    await waitFor(() => expect(onRequest).toHaveBeenCalled());

    expect(onRequest).not.toHaveBeenCalledWith(expect.objectContaining({ first: 100 }));
  });

  it("should only load the messages after the ones already loaded", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onRequest = vi.fn();
    const conversation = buildConversation({ messages: [submitterMessage(1, "Hello staff")] });
    await renderOpenWindow([getMessagesMock(conversation, onRequest)]);
    onRequest.mockClear();

    await advanceTime(OPEN_POLL_INTERVAL_MS);

    expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ offset: 1 }));
    expect(onRequest).not.toHaveBeenCalledWith(expect.objectContaining({ offset: 0 }));
  });

  it("should not load the earlier messages again after sending a reply", async () => {
    const onRequest = vi.fn();
    const conversation = buildConversation({ messages: [staffMessage(1, "How can we help?")] });
    const { findByText } = await renderOpenWindow([
      getMessagesMock(conversation, onRequest),
      sendMessageMock(conversation, "I have a question"),
    ]);
    onRequest.mockClear();

    await sendReply("I have a question");
    await findByText("I have a question");

    expect(onRequest).not.toHaveBeenCalledWith(expect.objectContaining({ offset: 0 }));
  });

  it("should check for unread messages every 60 seconds while the window is closed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const conversation = buildConversation();
    const { findByRole } = render(<TestParent mocks={[getMessagesMock(conversation)]} />);
    await findByRole("button", { name: "Message CRDC Staff" });

    conversation.messages.push(staffMessage(1, "Hi Jane"));
    conversation.unreadCount = 1;
    await advanceTime(CLOSED_POLL_INTERVAL_MS);

    expect(await findByRole("button", { name: "Message CRDC Staff (new)" })).toBeInTheDocument();
  });

  it("should check for new messages every 30 seconds while the window is open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const conversation = buildConversation({ messages: [submitterMessage(1, "Hello staff")] });
    const { findByText, queryByText } = await renderOpenWindow([getMessagesMock(conversation)]);

    conversation.messages.push(staffMessage(2, "Hi Jane"));

    expect(queryByText("Hi Jane")).not.toBeInTheDocument();

    await advanceTime(OPEN_POLL_INTERVAL_MS);

    expect(await findByText("Hi Jane")).toBeInTheDocument();
  });

  it("should mark the unread messages as read once the window is opened", async () => {
    const conversation = buildConversation({
      unreadCount: 1,
      messages: [submitterMessage(1, "Hello staff"), staffMessage(2, "Hi Jane")],
    });
    const { findByRole, getByRole } = await renderOpenWindow([
      getMessagesMock(conversation),
      markMessagesViewedMock(conversation, 2),
    ]);

    await waitFor(() => expect(conversation.unreadCount).toBe(0));
    userEvent.click(getByRole("button", { name: "Minimize window" }));

    expect(await findByRole("button", { name: "Message CRDC Staff" })).toBeInTheDocument();
  });

  it("should show the conversation instead of the confirmation after reopening the window", async () => {
    const conversation = buildConversation();
    const { findByRole, findByText, getByRole, queryByText } = await renderOpenWindow([
      getMessagesMock(conversation),
      sendMessageMock(conversation, "Hello staff"),
    ]);

    await sendReply("Hello staff");
    await findByText(RECEIVED_MESSAGE);
    userEvent.click(getByRole("button", { name: "Close window" }));
    userEvent.click(getByRole("button", { name: "Message CRDC Staff" }));

    expect(await findByRole("list", { name: "Messages" })).toHaveTextContent("Hello staff");
    expect(queryByText(RECEIVED_MESSAGE)).not.toBeInTheDocument();
  });

  it("should show the reason the messaging API did not accept a message", async () => {
    const sendMessageErrorMock: MockedResponse<SendMessageResp, SendMessageInput> = {
      request: {
        query: SEND_MESSAGE,
        variables: {
          conversationType: "SRF",
          conversationID: "srf-1",
          messageContent: "<b>Hello staff</b>",
        },
      },
      result: { errors: [new GraphQLError("Messages cannot contain HTML.")] },
    };
    await renderOpenWindow([getMessagesMock(buildConversation()), sendMessageErrorMock]);

    await sendReply("<b>Hello staff</b>");

    await waitFor(() => {
      expect(global.mockEnqueue).toHaveBeenCalledWith("Messages cannot contain HTML.", {
        variant: "error",
      });
    });
  });

  it("should not let the user reply when the messaging API says they can't", async () => {
    const conversation = buildConversation({
      canSend: false,
      readOnlyReason: "Messages can no longer be sent for this conversation.",
      messages: [submitterMessage(1, "Hello staff")],
    });
    const { findByText, queryByRole } = await renderOpenWindow([getMessagesMock(conversation)]);

    expect(
      await findByText("Messages can no longer be sent for this conversation.")
    ).toBeInTheDocument();
    expect(queryByRole("textbox", { name: "Reply to Staff" })).not.toBeInTheDocument();
  });

  it("should use the user's permissions until the messaging API says whether they can reply", async () => {
    const getMessagesLoadingMock: MockedResponse<GetMessagesResp, GetMessagesInput> = {
      ...getMessagesMock(buildConversation()),
      delay: 60 * 1000,
    };
    const { findByRole, findByText, queryByRole } = render(
      <TestParent mocks={[getMessagesLoadingMock]} canSend={false} />
    );

    userEvent.click(await findByRole("button", { name: "Message CRDC Staff" }));

    expect(
      await findByText("You can view this conversation, but you can't reply.")
    ).toBeInTheDocument();
    expect(queryByRole("textbox", { name: "Reply to Staff" })).not.toBeInTheDocument();
  });
});

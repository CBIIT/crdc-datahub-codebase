import { axe } from "vitest-axe";

import { Context as AuthContext } from "@/components/Contexts/AuthContext";
import { FloatingWindowProvider } from "@/components/FloatingWindow";
import { authCtxStateFactory } from "@/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { messageFactory } from "@/factories/messaging/MessageFactory";
import { messagingContextFactory } from "@/factories/messaging/MessagingContextFactory";
import { render, waitFor } from "@/test-utils";
import { sendReply } from "@/test-utils/messaging";

import { MessagingContext, MessagingContextValue } from "./context/MessagingContext";
import MessagingConversation from "./MessagingConversation";
import { deleteDraft, readDraft, writeDraft } from "./utils/draftStorageUtils";

vi.mock("@/components/RichTextEditor", () => import("@/test-utils/MockRichTextEditor"));
vi.mock("./utils/draftStorageUtils");

const CONVERSATION_HEADING = "Submission request conversation";
const RECEIVED_MESSAGE =
  "Your message has been received. You will be notified by email when a response is posted on the portal.";

const windowConfig = {
  height: { collapsed: 700, min: 480 },
  width: { default: 417, min: 417, expanded: 417 },
};

const authState = authCtxStateFactory.build({ user: userFactory.build({ _id: "user-1" }) });

const existingMessage = messageFactory.build({
  _id: "message-1",
  senderID: "user-1",
  senderName: "Jane Doe",
  messageContent: "Do I need to create a submission request first?",
  sentAt: "2026-10-21T14:00:00Z",
});

const renderConversation = (context: Partial<MessagingContextValue> = {}) =>
  render(
    <AuthContext.Provider value={authState}>
      <FloatingWindowProvider config={windowConfig}>
        <MessagingContext.Provider
          value={messagingContextFactory.build({
            subject: { type: "SRF", id: "srf-1", submitterIDs: ["user-1"] },
            sendMessage: vi.fn().mockResolvedValue(undefined),
            ...context,
          })}
        >
          <MessagingConversation />
        </MessagingContext.Provider>
      </FloatingWindowProvider>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollTo = vi.fn();
  vi.mocked(readDraft).mockResolvedValue("");
  vi.mocked(writeDraft).mockResolvedValue();
  vi.mocked(deleteDraft).mockResolvedValue();
});

describe("Accessibility", () => {
  it("should have no accessibility violations", async () => {
    const { container, findByRole } = renderConversation({ messages: [existingMessage] });

    await findByRole("textbox", { name: "Reply to Staff" });

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  it("should show the conversation with the form to reply", async () => {
    const { findByRole, getByRole, getByText } = renderConversation({
      messages: [existingMessage],
    });

    expect(await findByRole("textbox", { name: "Reply to Staff" })).toBeInTheDocument();
    expect(getByRole("heading", { name: CONVERSATION_HEADING })).toBeInTheDocument();
    expect(getByText("Do I need to create a submission request first?")).toBeInTheDocument();
  });

  it("should only show the form when the conversation has no messages", async () => {
    const { findByRole, queryByRole, queryByText } = renderConversation({ messages: [] });

    expect(await findByRole("textbox", { name: "Reply to Staff" })).toBeInTheDocument();
    expect(queryByRole("heading", { name: CONVERSATION_HEADING })).not.toBeInTheDocument();
    expect(queryByText("No messages yet.")).not.toBeInTheDocument();
  });

  it("should confirm that the first message was received", async () => {
    const { findByText } = renderConversation({ messages: [] });

    await sendReply("Hello staff");

    expect(await findByText(RECEIVED_MESSAGE)).toBeInTheDocument();
  });

  it("should not show the form to users who can't send messages", () => {
    const { getByText, queryByRole } = renderConversation({
      messages: [existingMessage],
      canSend: false,
      readOnlyNote: "This conversation is closed.",
    });

    expect(getByText("This conversation is closed.")).toBeInTheDocument();
    expect(queryByRole("textbox", { name: "Reply to Staff" })).not.toBeInTheDocument();
    expect(queryByRole("button", { name: "Send Message" })).not.toBeInTheDocument();
    expect(queryByRole("button", { name: "Attach files" })).not.toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it("should tell the user that messages are not answered right away", async () => {
    const { findByRole, getByText } = renderConversation();

    await findByRole("textbox", { name: "Reply to Staff" });

    expect(getByText("Staffed by a CRDC team member")).toBeInTheDocument();
    expect(getByText(/Expect a response within 5 business days/)).toBeInTheDocument();
  });

  it("should only show the confirmation after the first message is sent", async () => {
    const { findByText, queryByRole, queryByText } = renderConversation({ messages: [] });

    await sendReply("Hello staff");
    await findByText(RECEIVED_MESSAGE);

    expect(queryByText("Staffed by a CRDC team member")).not.toBeInTheDocument();
    expect(queryByRole("textbox", { name: "Reply to Staff" })).not.toBeInTheDocument();
    expect(queryByRole("heading", { name: CONVERSATION_HEADING })).not.toBeInTheDocument();
  });

  it("should move focus to the confirmation so it is announced", async () => {
    const { findByText } = renderConversation({ messages: [] });

    await sendReply("Hello staff");

    expect(await findByText(RECEIVED_MESSAGE)).toHaveFocus();
  });

  it("should keep the form when the first message can't be sent", async () => {
    const sendMessage = vi.fn().mockRejectedValue(new Error("Network error"));
    const { getByRole, queryByText } = renderConversation({ messages: [], sendMessage });

    await sendReply("Hello staff");

    await waitFor(() => expect(global.mockEnqueue).toHaveBeenCalledTimes(1));
    expect(queryByText(RECEIVED_MESSAGE)).not.toBeInTheDocument();
    expect(getByRole("textbox", { name: "Reply to Staff" })).toHaveValue("Hello staff");
  });

  it("should not show the confirmation after replying in an existing conversation", async () => {
    const { findByText, getByRole, queryByText } = renderConversation({
      messages: [existingMessage],
    });

    await sendReply("Thanks");

    expect(await findByText("0 / 5000 Characters")).toBeInTheDocument();
    expect(queryByText(RECEIVED_MESSAGE)).not.toBeInTheDocument();
    expect(getByRole("heading", { name: CONVERSATION_HEADING })).toBeInTheDocument();
  });

  it("should show placeholders instead of the first-message form while the messages are loading", async () => {
    const { findByRole, getByRole } = renderConversation({ status: "loading" });

    expect(await findByRole("textbox", { name: "Reply to Staff" })).toBeInTheDocument();
    expect(getByRole("status", { name: "Loading messages" })).toBeInTheDocument();
    expect(getByRole("heading", { name: CONVERSATION_HEADING })).toBeInTheDocument();
  });

  it("should show an empty conversation to users who can't start one", () => {
    const { getByRole, getByText } = renderConversation({
      messages: [],
      canSend: false,
      readOnlyNote: "You can view this conversation, but you can't reply.",
    });

    expect(getByText("No messages yet.")).toBeInTheDocument();
    expect(getByRole("heading", { name: CONVERSATION_HEADING })).toBeInTheDocument();
    expect(getByText("You can view this conversation, but you can't reply.")).toBeInTheDocument();
  });
});

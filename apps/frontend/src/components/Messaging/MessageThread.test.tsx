import userEvent from "@testing-library/user-event";
import dayjs from "dayjs";
import { axe } from "vitest-axe";

import { FloatingWindowProvider } from "@/components/FloatingWindow";
import { messageFactory } from "@/factories/messaging/MessageFactory";
import { messagingContextFactory } from "@/factories/messaging/MessagingContextFactory";
import { render, waitFor, within } from "@/test-utils";

import { MessagingContext, MessagingContextValue } from "./context/MessagingContext";
import MessageThread from "./MessageThread";

const windowConfig = {
  height: { collapsed: 700, min: 480 },
  width: { default: 417, min: 417, expanded: 417 },
};

const SUBMITTER_ID = "submitter-1";
const STAFF_ID = "staff-1";

const submitterMessage = (overrides: Partial<Message> = {}): Message =>
  messageFactory.build({
    _id: "message-1",
    senderID: SUBMITTER_ID,
    senderName: "Jane Doe",
    sentAt: "2026-10-21T14:00:00Z",
    ...overrides,
  });

const staffMessage = (overrides: Partial<Message> = {}): Message =>
  submitterMessage({ senderID: STAFF_ID, senderName: "Alex Example", ...overrides });

const renderThread = (context: Partial<MessagingContextValue> = {}) =>
  render(
    <FloatingWindowProvider config={windowConfig}>
      <MessagingContext.Provider
        value={messagingContextFactory.build({
          subject: { type: "SRF", id: "srf-1", submitterIDs: [SUBMITTER_ID] },
          ...context,
        })}
      >
        <MessageThread />
      </MessagingContext.Provider>
    </FloatingWindowProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollTo = vi.fn();
});

describe("Accessibility", () => {
  it("should have no accessibility violations", async () => {
    const { container } = renderThread({
      messages: [submitterMessage({ messageContent: "Hello" })],
    });

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  it("should show the messages in the order they were sent", () => {
    const { getAllByRole } = renderThread({
      messages: [
        submitterMessage({ _id: "1", sequenceNumber: 1, messageContent: "First" }),
        staffMessage({ _id: "2", sequenceNumber: 2, messageContent: "Second" }),
      ],
    });

    const [first, second] = getAllByRole("listitem");

    expect(first).toHaveTextContent("First");
    expect(second).toHaveTextContent("Second");
  });

  it("should show who sent each message", () => {
    const { getAllByRole } = renderThread({
      messages: [submitterMessage({ _id: "1" }), staffMessage({ _id: "2" })],
    });

    const [fromSubmitter, fromStaff] = getAllByRole("listitem");

    expect(fromSubmitter).toHaveTextContent("Submitter: Jane Doe");
    expect(fromStaff).toHaveTextContent("CRDC Staff: Alex Example");
  });

  it("should show when each message was sent", () => {
    const { getAllByRole } = renderThread({
      messages: [
        submitterMessage({ _id: "1", sentAt: dayjs("2026-10-21T14:05:00").toISOString() }),
        submitterMessage({ _id: "2", sentAt: dayjs().hour(9).minute(14).toISOString() }),
      ],
    });

    const [earlier, today] = getAllByRole("listitem");

    expect(earlier).toHaveTextContent("Oct 21, 2026, 2:05 PM");
    expect(today).toHaveTextContent("Today, 9:14 AM");
  });

  it("should show a message when the conversation has no messages", () => {
    const { getByText, queryByRole } = renderThread({ messages: [] });

    expect(getByText("No messages yet.")).toBeInTheDocument();
    expect(queryByRole("list", { name: "Messages" })).not.toBeInTheDocument();
  });

  it("should show placeholders while the messages are loading", () => {
    const { getByRole, queryByText } = renderThread({ status: "loading" });

    expect(getByRole("status", { name: "Loading messages" })).toBeInTheDocument();
    expect(queryByText("No messages yet.")).not.toBeInTheDocument();
  });

  it("should show an error when the messages can't be loaded", () => {
    const { getByText, queryByText } = renderThread({ status: "error" });

    expect(
      getByText("Unable to load the conversation. Please try again later.")
    ).toBeInTheDocument();
    expect(queryByText("No messages yet.")).not.toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it.each<[ConversationType, string]>([
    ["SRF", "Submission request conversation"],
    ["DATA_SUBMISSION", "Data submission conversation"],
  ])("should name the conversation after its record type (%s)", (type, heading) => {
    const { getByRole } = renderThread({ subject: { type, id: "record-1", submitterIDs: [] } });

    expect(getByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("should show the SRF Seq# on each message of a submission request", () => {
    const { getByRole } = renderThread({
      srfSequenceNumber: 2,
      messages: [submitterMessage()],
    });

    expect(getByRole("listitem")).toHaveTextContent("SRF Seq#: 2");
  });

  it("should not show an SRF Seq# on the messages of a data submission", () => {
    const { getByRole } = renderThread({
      subject: { type: "DATA_SUBMISSION", id: "ds-1", submitterIDs: [SUBMITTER_ID] },
      srfSequenceNumber: undefined,
      messages: [submitterMessage()],
    });

    expect(getByRole("listitem")).not.toHaveTextContent("SRF Seq#");
  });

  it("should label a collaborator on the record as a Submitter", () => {
    const { getByRole } = renderThread({
      subject: { type: "DATA_SUBMISSION", id: "ds-1", submitterIDs: [SUBMITTER_ID, "collab-1"] },
      messages: [submitterMessage({ senderID: "collab-1", senderName: "John Smith" })],
    });

    expect(getByRole("listitem")).toHaveTextContent("Submitter: John Smith");
  });

  it("should show a placeholder name when the sender can't be found", () => {
    const { getByRole } = renderThread({ messages: [staffMessage({ senderName: null })] });

    expect(getByRole("listitem")).toHaveTextContent("CRDC Staff: Unknown User");
  });

  it("should show the message formatting", () => {
    const { getByRole } = renderThread({
      messages: [
        submitterMessage({
          messageContent: "**Study title** is in the [form](https://example.com)\n\n- Item one",
        }),
      ],
    });

    const message = within(getByRole("list", { name: "Messages" }));

    expect(message.getByText("Study title").tagName).toBe("STRONG");
    expect(message.getByRole("link", { name: "form" })).toHaveAttribute(
      "href",
      "https://example.com/"
    );
    expect(message.getByText("Item one").tagName).toBe("LI");
  });

  it("should not render HTML from a message", () => {
    const { container } = renderThread({
      messages: [
        submitterMessage({
          messageContent: "<script>alert(1)</script><img src=x onerror=alert(1)>Hi",
        }),
      ],
    });

    expect(container.querySelector("script")).not.toBeInTheDocument();
    expect(container.querySelector("img")).not.toBeInTheDocument();
  });

  it("should label the conversation as new until the other side replies", () => {
    const { getByText } = renderThread({
      messages: [submitterMessage({ _id: "1" }), submitterMessage({ _id: "2" })],
    });

    expect(getByText("New Conversation")).toBeInTheDocument();
  });

  it("should not label the conversation as new once the other side has replied", () => {
    const { queryByText } = renderThread({
      messages: [submitterMessage({ _id: "1" }), staffMessage({ _id: "2" })],
    });

    expect(queryByText("New Conversation")).not.toBeInTheDocument();
  });

  it("should list the files attached to a message with their type and size", () => {
    const { getByRole } = renderThread({
      messages: [
        submitterMessage({
          attachments: [
            { _id: "file-1", fileName: "study-metadata.pdf", fileSizeBytes: 1258291 },
            { _id: "file-2", fileName: "README", fileSizeBytes: 2048 },
          ],
        }),
      ],
    });

    const files = within(getByRole("list", { name: "Files attached by Jane Doe" }));
    const [pdf, readme] = files.getAllByRole("listitem");

    expect(pdf).toHaveTextContent("study-metadata.pdf");
    expect(pdf).toHaveTextContent("PDF • 1.2 MB");
    expect(readme).toHaveTextContent("README");
    expect(readme).toHaveTextContent("2 KB");
  });

  it("should not list files for a message without attachments", () => {
    const { queryByRole } = renderThread({ messages: [submitterMessage()] });

    expect(queryByRole("list", { name: /Files attached by/ })).not.toBeInTheDocument();
  });

  it("should download an attached file when its download button is clicked", () => {
    const attachment = { _id: "file-1", fileName: "study-metadata.pdf", fileSizeBytes: 1024 };
    const downloadAttachment = vi.fn().mockResolvedValue(undefined);
    const { getByRole } = renderThread({
      downloadAttachment,
      messages: [submitterMessage({ attachments: [attachment] })],
    });

    userEvent.click(getByRole("button", { name: "Download study-metadata.pdf" }));

    expect(downloadAttachment).toHaveBeenCalledWith(attachment);
  });

  it("should show an error when an attached file can't be downloaded", async () => {
    const downloadAttachment = vi.fn().mockRejectedValue(new Error("Network error"));
    const { getByRole } = renderThread({
      downloadAttachment,
      messages: [
        submitterMessage({
          attachments: [{ _id: "file-1", fileName: "study-metadata.pdf", fileSizeBytes: 1024 }],
        }),
      ],
    });

    userEvent.click(getByRole("button", { name: "Download study-metadata.pdf" }));

    await waitFor(() => {
      expect(global.mockEnqueue).toHaveBeenCalledWith(
        "Unable to download the file. Please try again.",
        { variant: "error" }
      );
    });
  });

  it("should keep the full sender name available when it is too long to fit", () => {
    const senderName = "Jenkins_12940_0325555_with_a_very_long_name";
    const { getByTitle } = renderThread({ messages: [submitterMessage({ senderName })] });

    expect(getByTitle(senderName)).toHaveTextContent(senderName);
  });
});

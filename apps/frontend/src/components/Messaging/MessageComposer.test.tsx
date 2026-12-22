import { ApolloError } from "@apollo/client";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { FC } from "react";
import { axe } from "vitest-axe";

import { Context as AuthContext } from "@/components/Contexts/AuthContext";
import { authCtxStateFactory } from "@/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { messagingContextFactory } from "@/factories/messaging/MessagingContextFactory";
import { act, render, screen, waitFor, within } from "@/test-utils";
import { sendReply } from "@/test-utils/messaging";

import { MessagingContext, MessagingContextValue } from "./context/MessagingContext";
import { useMessageDraft } from "./hooks/useMessageDraft";
import MessageComposer from "./MessageComposer";
import { deleteDraft, readDraft, writeDraft } from "./utils/draftStorageUtils";

vi.mock("@/components/RichTextEditor", () => import("@/test-utils/MockRichTextEditor"));
vi.mock("./utils/draftStorageUtils");

const DRAFT_KEY = "user-1:SRF:srf-1";

const authState = authCtxStateFactory.build({ user: userFactory.build({ _id: "user-1" }) });

const makeFile = (name: string, sizeInMB = 1): File => {
  const file = new File(["content"], name);
  Object.defineProperty(file, "size", { value: sizeInMB * 1024 * 1024 });
  return file;
};

const Composer: FC<{ onSent?: () => void }> = ({ onSent }) => {
  const draft = useMessageDraft();

  return <MessageComposer draft={draft} onSent={onSent} />;
};

const renderComposer = (context: Partial<MessagingContextValue> = {}, onSent?: () => void) =>
  render(
    <AuthContext.Provider value={authState}>
      <MessagingContext.Provider
        value={messagingContextFactory.build({
          subject: { type: "SRF", id: "srf-1", submitterIDs: [] },
          sendMessage: vi.fn().mockResolvedValue(undefined),
          uploadAttachment: vi.fn().mockResolvedValue(undefined),
          ...context,
        })}
      >
        <Composer onSent={onSent} />
      </MessagingContext.Provider>
    </AuthContext.Provider>
  );

const findEditor = () => screen.findByRole("textbox", { name: "Reply to Staff" });

const attachFiles = async (files: File[]): Promise<void> => {
  await findEditor();
  userEvent.upload(screen.getByLabelText("File attachment"), files);
  await waitFor(() => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument());
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readDraft).mockResolvedValue("");
  vi.mocked(writeDraft).mockResolvedValue();
  vi.mocked(deleteDraft).mockResolvedValue();
});

describe("Accessibility", () => {
  it("should have no accessibility violations", async () => {
    const { container } = renderComposer();

    await findEditor();

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  it("should show an editor for writing the message", async () => {
    renderComposer();

    expect(await findEditor()).toBeInTheDocument();
  });

  it("should not allow sending an empty message", async () => {
    const { getByRole } = renderComposer();

    await findEditor();

    expect(getByRole("button", { name: "Send Message" })).toBeDisabled();
  });

  it("should send the message that was written", async () => {
    const sendMessage = vi.fn().mockResolvedValue(undefined);
    renderComposer({ sendMessage });

    await sendReply("Hello staff");

    expect(sendMessage).toHaveBeenCalledWith("Hello staff", []);
  });

  it("should empty the editor after the message is sent", async () => {
    const { getByRole } = renderComposer();

    await sendReply("Hello staff");

    expect(getByRole("textbox", { name: "Reply to Staff" })).toHaveValue("");
  });

  it("should report that the message was sent", async () => {
    const onSent = vi.fn();
    renderComposer({}, onSent);

    await sendReply("Hello staff");

    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it("should keep the message and show an error when it can't be sent", async () => {
    const onSent = vi.fn();
    const sendMessage = vi.fn().mockRejectedValue(new Error("Network error"));
    const { getByRole } = renderComposer({ sendMessage }, onSent);

    await sendReply("Hello staff");

    await waitFor(() => {
      expect(global.mockEnqueue).toHaveBeenCalledWith(
        "Unable to send your message. Please try again.",
        { variant: "error" }
      );
    });
    expect(getByRole("textbox", { name: "Reply to Staff" })).toHaveValue("Hello staff");
    expect(onSent).not.toHaveBeenCalled();
  });

  it("should list the attached files with their type and size", async () => {
    const { getByRole } = renderComposer();

    await attachFiles([makeFile("form.pdf", 1.2), makeFile("scan.png", 50)]);

    const [pdf, png] = within(getByRole("list", { name: "Attached files" })).getAllByRole(
      "listitem"
    );

    expect(pdf).toHaveTextContent("form.pdf");
    expect(pdf).toHaveTextContent("PDF • 1.2 MB");
    expect(png).toHaveTextContent("PNG • 50 MB");
  });

  it("should remove an attached file when its remove button is clicked", async () => {
    const { getByRole, queryByText } = renderComposer();

    await attachFiles([makeFile("form.pdf"), makeFile("notes.docx")]);
    userEvent.click(getByRole("button", { name: "Remove form.pdf" }));

    await waitFor(() => expect(queryByText("form.pdf")).not.toBeInTheDocument());
    expect(getByRole("list", { name: "Attached files" })).toHaveTextContent("notes.docx");
  });
});

describe("Implementation Requirements", () => {
  it("should start with the cursor in the editor", async () => {
    renderComposer();

    expect(await findEditor()).toHaveFocus();
  });

  it("should keep the cursor in the editor after sending", async () => {
    const { getByRole } = renderComposer();

    await sendReply("Hello staff");

    expect(getByRole("textbox", { name: "Reply to Staff" })).toHaveFocus();
  });

  it("should show how many characters of the limit are used", async () => {
    const { findByText } = renderComposer();

    userEvent.type(await findEditor(), "Hello");

    expect(await findByText("5 / 5000 Characters")).toBeInTheDocument();
  });

  it("should not allow sending a message over 5000 characters", async () => {
    const { findByText, getByRole } = renderComposer();

    userEvent.paste(await findEditor(), "a".repeat(5001));

    expect(await findByText("5001 / 5000 Characters")).toBeInTheDocument();
    expect(getByRole("button", { name: "Send Message" })).toBeDisabled();
  });

  it("should show a spinner in the send button while the message is being sent", async () => {
    let finishSending: () => void;
    const sendMessage = () =>
      new Promise<void>((resolve) => {
        finishSending = resolve;
      });
    const { getByRole, queryByRole } = renderComposer({ sendMessage });

    await sendReply("Hello staff");

    const sendButton = getByRole("button", { name: "Send Message" });

    expect(within(sendButton).getByRole("progressbar")).toBeInTheDocument();
    expect(sendButton).toBeDisabled();

    await act(async () => finishSending());

    expect(queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("should show the reason the messaging API did not accept the message", async () => {
    const reason = "Messages cannot contain HTML.";
    const sendMessage = vi
      .fn()
      .mockRejectedValue(new ApolloError({ graphQLErrors: [new GraphQLError(reason)] }));
    renderComposer({ sendMessage });

    await sendReply("<b>Hello staff</b>");

    await waitFor(() => {
      expect(global.mockEnqueue).toHaveBeenCalledWith(reason, { variant: "error" });
    });
  });

  it("should explain which files can be attached", async () => {
    const { getByRole, getByText } = renderComposer();

    await findEditor();

    expect(getByRole("button", { name: "Attach files" })).toBeInTheDocument();
    expect(getByText(/Maximum file size: 50 MB and max quantity of 5 files/)).toBeInTheDocument();
    expect(getByText(/Accepted formats: PDF, DOC, DOCX, PNG, JPG/)).toBeInTheDocument();
    expect(getByText(/Do not send data files through messaging/)).toBeInTheDocument();
  });

  it("should send the attached files with the message", async () => {
    const sendMessage = vi.fn().mockResolvedValue(undefined);
    renderComposer({ sendMessage });

    await attachFiles([makeFile("form.pdf"), makeFile("notes.docx")]);
    await sendReply("See attached");

    expect(sendMessage).toHaveBeenCalledWith("See attached", [
      expect.objectContaining({ name: "form.pdf" }),
      expect.objectContaining({ name: "notes.docx" }),
    ]);
  });

  it("should remove the attached files after the message is sent", async () => {
    const { queryAllByRole } = renderComposer();

    await attachFiles([makeFile("form.pdf")]);
    await sendReply("See attached");

    await waitFor(() => expect(queryAllByRole("listitem")).toHaveLength(0));
  });

  it("should not send a file that was removed", async () => {
    const sendMessage = vi.fn().mockResolvedValue(undefined);
    const { getByRole, queryByText } = renderComposer({ sendMessage });

    await attachFiles([makeFile("form.pdf"), makeFile("notes.docx")]);
    userEvent.click(getByRole("button", { name: "Remove form.pdf" }));
    await waitFor(() => expect(queryByText("form.pdf")).not.toBeInTheDocument());
    await sendReply("See attached");

    expect(sendMessage).toHaveBeenCalledWith("See attached", [
      expect.objectContaining({ name: "notes.docx" }),
    ]);
  });

  it("should not allow sending while a file is uploading", async () => {
    const uploadAttachment = () => new Promise<void>(() => {});
    const { getByLabelText, getByRole, getByText } = renderComposer({ uploadAttachment });

    userEvent.type(await findEditor(), "See attached");
    userEvent.upload(getByLabelText("File attachment"), [makeFile("form.pdf")]);

    expect(getByRole("progressbar", { name: "Uploading form.pdf" })).toBeInTheDocument();
    expect(getByText("Uploading...")).toBeInTheDocument();
    expect(getByRole("button", { name: "Uploading files..." })).toBeDisabled();
  });

  it("should allow sending once the files are uploaded", async () => {
    const { getByRole, getByText } = renderComposer();

    userEvent.type(await findEditor(), "See attached");
    await attachFiles([makeFile("form.pdf")]);

    expect(getByText("PDF • 1 MB")).toBeInTheDocument();
    expect(getByRole("button", { name: "Send Message" })).toBeEnabled();
  });

  it("should not allow sending a message with a file that failed to upload", async () => {
    const uploadAttachment = vi.fn().mockRejectedValue(new Error("Network error"));
    const { findByText, getByRole } = renderComposer({ uploadAttachment });

    userEvent.type(await findEditor(), "See attached");
    await attachFiles([makeFile("form.pdf")]);

    expect(await findByText(/Upload failed/)).toBeInTheDocument();
    expect(getByRole("button", { name: "Send Message" })).toBeDisabled();
  });

  it("should allow sending again once the file that failed to upload is removed", async () => {
    const uploadAttachment = vi.fn().mockRejectedValue(new Error("Network error"));
    const { findByText, getByRole } = renderComposer({ uploadAttachment });

    userEvent.type(await findEditor(), "See attached");
    await attachFiles([makeFile("form.pdf")]);
    await findByText(/Upload failed/);
    userEvent.click(getByRole("button", { name: "Remove form.pdf" }));

    expect(getByRole("button", { name: "Send Message" })).toBeEnabled();
  });

  it("should stop the upload of a file that is removed", async () => {
    const uploadAttachment = vi.fn(
      (_file: File, _signal: AbortSignal) => new Promise<void>(() => {})
    );
    const { getByLabelText, getByRole } = renderComposer({ uploadAttachment });

    await findEditor();
    userEvent.upload(getByLabelText("File attachment"), [makeFile("form.pdf")]);
    userEvent.click(getByRole("button", { name: "Remove form.pdf" }));

    expect(uploadAttachment.mock.calls[0][1].aborted).toBe(true);
  });

  it.each<[string, File[], string]>([
    [
      "not an accepted format",
      [makeFile("setup.exe"), makeFile("form.pdf")],
      "One or more files were not added because only PDF, DOC, DOCX, PNG, and JPG files are accepted.",
    ],
    [
      "over 50 MB",
      [makeFile("photo.png", 50.1), makeFile("form.pdf")],
      "One or more files were not added because the maximum file size is 50 MB.",
    ],
  ])("should not attach a file that is %s", async (_, files, notice) => {
    const { getByRole } = renderComposer();

    await attachFiles(files);

    expect(getByRole("alert")).toHaveTextContent(notice);
    expect(
      within(getByRole("list", { name: "Attached files" })).getAllByRole("listitem")
    ).toHaveLength(1);
    expect(getByRole("list", { name: "Attached files" })).toHaveTextContent("form.pdf");
  });

  it("should not attach more than 5 files", async () => {
    const { getByRole } = renderComposer();

    await attachFiles(Array.from({ length: 6 }, (_, index) => makeFile(`file-${index}.png`)));

    expect(getByRole("alert")).toHaveTextContent(
      "One or more files were not added because a maximum of 5 attachments is allowed per message."
    );
    expect(
      within(getByRole("list", { name: "Attached files" })).getAllByRole("listitem")
    ).toHaveLength(5);
  });

  it("should restore the draft that was saved for the user and record", async () => {
    vi.mocked(readDraft).mockResolvedValue("Draft from earlier");
    renderComposer();

    expect(await findEditor()).toHaveValue("Draft from earlier");
    expect(readDraft).toHaveBeenCalledWith(DRAFT_KEY);
  });

  it("should save data submission drafts separately from submission request drafts", async () => {
    renderComposer({ subject: { type: "DATA_SUBMISSION", id: "ds-1", submitterIDs: [] } });

    await findEditor();

    expect(readDraft).toHaveBeenCalledWith("user-1:DS:ds-1");
  });

  it("should start empty when the saved draft can't be read", async () => {
    vi.mocked(readDraft).mockRejectedValue(new Error("Storage is unavailable"));
    renderComposer();

    expect(await findEditor()).toHaveValue("");
  });

  it("should not read the saved draft when the user can't reply", () => {
    renderComposer({ canSend: false });

    expect(readDraft).not.toHaveBeenCalled();
  });

  it("should save the message as a draft after typing stops", async () => {
    renderComposer();

    userEvent.type(await findEditor(), "Work in progress");

    expect(writeDraft).not.toHaveBeenCalledWith(DRAFT_KEY, "Work in progress");
    await waitFor(() => expect(writeDraft).toHaveBeenCalledWith(DRAFT_KEY, "Work in progress"));
  });

  it("should save the draft right away when the window is closed", async () => {
    const { unmount } = renderComposer();

    userEvent.type(await findEditor(), "Unfinished");
    unmount();

    expect(writeDraft).toHaveBeenCalledWith(DRAFT_KEY, "Unfinished");
  });

  it("should delete the saved draft when the message is emptied", async () => {
    vi.mocked(readDraft).mockResolvedValue("Draft");
    renderComposer();

    userEvent.clear(await findEditor());

    await waitFor(() => expect(deleteDraft).toHaveBeenCalledWith(DRAFT_KEY));
  });

  it("should delete the saved draft once the message is sent", async () => {
    const { unmount } = renderComposer();

    await sendReply("Hello staff");
    unmount();

    expect(deleteDraft).toHaveBeenCalledWith(DRAFT_KEY);
    expect(writeDraft).not.toHaveBeenCalledWith(DRAFT_KEY, "Hello staff");
  });

  it("should keep the saved draft when the message can't be sent", async () => {
    const sendMessage = vi.fn().mockRejectedValue(new Error("Network error"));
    renderComposer({ sendMessage });

    await sendReply("Hello staff");

    await waitFor(() => expect(global.mockEnqueue).toHaveBeenCalledTimes(1));
    expect(deleteDraft).not.toHaveBeenCalled();
  });
});

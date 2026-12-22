import { debounce } from "lodash";
import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { v4 } from "uuid";

import { useAuthContext } from "@/components/Contexts/AuthContext";
import { messageDraftSchema } from "@/schemas/Messaging";
import { Logger } from "@/utils/logger";

import { useMessagingContext } from "../context/MessagingContext";
import { attachFiles } from "../utils/attachmentUtils";
import { deleteDraft, readDraft, writeDraft } from "../utils/draftStorageUtils";

const SAVE_DELAY_MS = 500;

/**
 * Conversation draft key for storage.
 */
const STORAGE_KEY_TYPES: Record<ConversationType, string> = {
  SRF: "SRF",
  DATA_SUBMISSION: "DS",
};

type DraftState = {
  /**
   * Where the draft is in being written and sent.
   */
  status: "loading" | "editing" | "sending";
  /**
   * The Markdown body from the editor.
   */
  body: string;
  attachments: MessageDraftAttachment[];
  /**
   * Notice for why any of the last chosen files were not attached.
   */
  fileNotices: string[];
};

type DraftAction =
  | { type: "loaded"; body: string }
  | { type: "body_changed"; body: string }
  | { type: "files_chosen"; attachments: MessageDraftAttachment[]; notices: string[] }
  | { type: "file_removed"; id: string }
  | { type: "upload_settled"; id: string; status: "uploaded" | "failed" }
  | { type: "send_started" }
  | { type: "send_failed" }
  | { type: "sent" };

const INITIAL_DRAFT: DraftState = {
  status: "loading",
  body: "",
  attachments: [],
  fileNotices: [],
};

/**
 * Manages the message being written.
 *
 * @param {DraftState} state The current draft.
 * @param {DraftAction} action What happened.
 * @returns {DraftState} The next draft.
 */
const draftReducer = (state: DraftState, action: DraftAction): DraftState => {
  switch (action.type) {
    case "loaded":
      return { ...state, status: "editing", body: action.body };
    case "body_changed":
      return state.body === action.body ? state : { ...state, body: action.body };
    case "files_chosen":
      return {
        ...state,
        attachments: [...state.attachments, ...action.attachments],
        fileNotices: action.notices,
      };
    case "file_removed":
      return {
        ...state,
        attachments: state.attachments.filter((attachment) => attachment.id !== action.id),
        fileNotices: [],
      };
    case "upload_settled":
      return {
        ...state,
        attachments: state.attachments.map((attachment) =>
          attachment.id === action.id ? { ...attachment, status: action.status } : attachment
        ),
      };
    case "send_started":
      return { ...state, status: "sending" };
    case "send_failed":
      return { ...state, status: "editing" };
    case "sent":
      return { ...INITIAL_DRAFT, status: "editing" };
    default:
      return state;
  }
};

export type MessageDraft = DraftState & {
  /**
   * Whether the draft can be sent.
   */
  canSend: boolean;
  changeBody: (body: string) => void;
  /**
   * Attaches the chosen files that are accepted and starts uploading them.
   */
  addFiles: (files: File[]) => void;
  /**
   * Removes an attached file, stopping its upload when it is still in progress.
   */
  removeFile: (id: string) => void;
  /**
   * Sends the draft, then empties it and deletes the saved copy.
   * The draft is kept when this rejects.
   */
  send: () => Promise<void>;
};

/**
 * Keeps the message being written in the current conversation, and saves it locally.
 *
 * @note Drafts are saved per user and record. Attached files are not saved.
 * @returns {MessageDraft} The draft and the functions to change it.
 */
export const useMessageDraft = (): MessageDraft => {
  const { user } = useAuthContext();
  const { subject, canSend: canReply, sendMessage, uploadAttachment } = useMessagingContext();
  const [draft, dispatch] = useReducer(draftReducer, INITIAL_DRAFT);
  const storageKey = `${user?._id}:${STORAGE_KEY_TYPES[subject.type]}:${subject.id}`;

  /**
   * The uploads in progress, by attachment identifier, so they can be stopped.
   */
  const uploadsRef = useRef(new Map<string, AbortController>());

  const saveDraft = useMemo(
    () =>
      debounce((body: string): void => {
        const save = body.trim() ? writeDraft(storageKey, body) : deleteDraft(storageKey);

        save.catch((error) => Logger.error("Unable to save the message draft.", error));
      }, SAVE_DELAY_MS),
    [storageKey]
  );

  useEffect(() => {
    if (!canReply) {
      return undefined;
    }

    let isCurrent = true;

    readDraft(storageKey)
      .catch((error) => {
        Logger.error("Unable to read the message draft.", error);
        return "";
      })
      .then((body) => {
        if (isCurrent) {
          dispatch({ type: "loaded", body });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [canReply, storageKey]);

  useEffect(() => {
    const uploads = uploadsRef.current;

    return () => {
      saveDraft.flush();
      uploads.forEach((upload) => upload.abort());
      uploads.clear();
    };
  }, [saveDraft]);

  const changeBody = useCallback(
    (body: string): void => {
      dispatch({ type: "body_changed", body });
      saveDraft(body);
    },
    [saveDraft]
  );

  const addFiles = useCallback(
    (files: File[]): void => {
      const { accepted, notices } = attachFiles(draft.attachments.length, files);
      const attachments = accepted.map<MessageDraftAttachment>((file) => ({
        id: v4(),
        file,
        status: "uploading",
      }));

      dispatch({ type: "files_chosen", attachments, notices });

      attachments.forEach(({ id, file }) => {
        const upload = new AbortController();

        uploadsRef.current.set(id, upload);
        uploadAttachment(file, upload.signal)
          .then(
            () => "uploaded" as const,
            () => "failed" as const
          )
          .then((status) => {
            if (upload.signal.aborted) {
              return;
            }

            uploadsRef.current.delete(id);
            dispatch({ type: "upload_settled", id, status });
          });
      });
    },
    [draft.attachments.length, uploadAttachment]
  );

  const removeFile = useCallback((id: string): void => {
    uploadsRef.current.get(id)?.abort();
    uploadsRef.current.delete(id);
    dispatch({ type: "file_removed", id });
  }, []);

  const send = useCallback(async (): Promise<void> => {
    dispatch({ type: "send_started" });

    try {
      await sendMessage(
        draft.body,
        draft.attachments.map((attachment) => attachment.file)
      );
    } catch (error) {
      dispatch({ type: "send_failed" });
      throw error;
    }

    saveDraft.cancel();
    deleteDraft(storageKey).catch((error) =>
      Logger.error("Unable to delete the message draft.", error)
    );
    dispatch({ type: "sent" });
  }, [draft.body, draft.attachments, sendMessage, saveDraft, storageKey]);

  const canSend = draft.status === "editing" && messageDraftSchema.safeParse(draft).success;

  return { ...draft, canSend, changeBody, addFiles, removeFile, send };
};

import * as z from "zod";

import { getPlainTextLength } from "@/components/RichTextEditor/utils/markdown/markdownSerializer";
import { stripHtmlTags } from "@/utils";

export const MAX_MESSAGE_LENGTH = 5000;
export const MAX_ATTACHMENT_COUNT = 5;
export const MAX_ATTACHMENT_SIZE_MB = 50;

/**
 * The file formats that can be attached.
 */
const ATTACHMENT_FORMATS: Record<string, string[]> = {
  PDF: [".pdf"],
  DOC: [".doc"],
  DOCX: [".docx"],
  PNG: [".png"],
  JPG: [".jpg", ".jpeg"],
};

export const ATTACHMENT_FORMAT_NAMES = Object.keys(ATTACHMENT_FORMATS);
export const ATTACHMENT_FILE_TYPES = Object.values(ATTACHMENT_FORMATS).flat();

export const messageBodySchema = z
  .string()
  .refine((body) => getPlainTextLength(stripHtmlTags(body).trim()) > 0, {
    message: "The message cannot be empty.",
  })
  .refine((body) => getPlainTextLength(body) <= MAX_MESSAGE_LENGTH, {
    message: `The message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
  });

/**
 * A file that can be attached to a message.
 *
 * @note Each message completes the sentence "One or more files were not added because ...".
 */
export const attachmentFileSchema = z
  .instanceof(File)
  .refine((file) => ATTACHMENT_FILE_TYPES.some((type) => file.name.toLowerCase().endsWith(type)), {
    message: `only ${ATTACHMENT_FORMAT_NAMES.slice(0, -1).join(
      ", "
    )}, and ${ATTACHMENT_FORMAT_NAMES.at(-1)} files are accepted`,
  })
  .refine((file) => file.size <= MAX_ATTACHMENT_SIZE_MB * 1024 * 1024, {
    message: `the maximum file size is ${MAX_ATTACHMENT_SIZE_MB} MB`,
  });

/**
 * A file attached to the message being written.
 */
export const draftAttachmentSchema = z.object({
  id: z.string(),
  file: attachmentFileSchema,
  status: z.enum(["uploading", "uploaded", "failed"]),
});

/**
 * A message that is ready to be sent: it has a valid body and every attached file is uploaded.
 */
export const messageDraftSchema = z.object({
  body: messageBodySchema,
  attachments: z
    .array(draftAttachmentSchema.extend({ status: z.literal("uploaded") }))
    .max(MAX_ATTACHMENT_COUNT),
});

/**
 * A draft read from browser storage. Anything that is not text is treated as no draft.
 */
export const savedDraftSchema = z.string().catch("");

export type DraftAttachment = z.infer<typeof draftAttachmentSchema>;

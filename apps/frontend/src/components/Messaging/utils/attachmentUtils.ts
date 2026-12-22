import { MAX_ATTACHMENT_COUNT, attachmentFileSchema } from "@/schemas/Messaging";

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * 1024;
const UPLOAD_DURATION_MS = 1200;

/**
 * Formats a file size for display.
 *
 * @param {number} sizeBytes The file size in bytes.
 * @returns {string} The formatted size, e.g. "1.2 MB".
 */
export const formatFileSize = (sizeBytes: number): string => {
  if (sizeBytes < BYTES_PER_KB) {
    return `${sizeBytes} B`;
  }
  if (sizeBytes < BYTES_PER_MB) {
    return `${Math.round(sizeBytes / BYTES_PER_KB)} KB`;
  }

  return `${Number((sizeBytes / BYTES_PER_MB).toFixed(1))} MB`;
};

/**
 * Describes a file by its type and size.
 *
 * @param {string} fileName The file name, including its extension.
 * @param {number} sizeBytes The file size in bytes.
 * @returns {string} The description, e.g. "PDF • 1.2 MB".
 */
export const describeFile = (fileName: string, sizeBytes: number): string => {
  const extensionStart = fileName.lastIndexOf(".");
  const size = formatFileSize(sizeBytes);

  if (extensionStart <= 0 || extensionStart === fileName.length - 1) {
    return size;
  }

  return `${fileName.slice(extensionStart + 1).toUpperCase()} • ${size}`;
};

/**
 * Finds why a file can't be attached.
 *
 * @param {File} file The chosen file.
 * @param {number} attachedCount The number of files attached so far.
 * @returns {string | null} The reason, or `null` when the file can be attached.
 */
const getRejectionReason = (file: File, attachedCount: number): string | null => {
  const result = attachmentFileSchema.safeParse(file);
  if (!result.success) {
    return result.error.issues[0].message;
  }
  if (attachedCount >= MAX_ATTACHMENT_COUNT) {
    return `a maximum of ${MAX_ATTACHMENT_COUNT} attachments is allowed per message`;
  }

  return null;
};

export type AttachResult = {
  /**
   * The chosen files that were accepted.
   */
  accepted: File[];
  /**
   * One notice for each reason that chosen files were not accepted.
   */
  notices: string[];
};

/**
 * Picks the chosen files that have an accepted type and size, up to the file count limit.
 *
 * @param {number} attachedCount The number of files attached so far.
 * @param {File[]} chosen The chosen files.
 * @returns {AttachResult} The accepted files, and why any chosen files were left out.
 */
export const attachFiles = (attachedCount: number, chosen: File[]): AttachResult => {
  const accepted: File[] = [];
  const reasons = new Set<string>();

  chosen.forEach((file) => {
    const reason = getRejectionReason(file, attachedCount + accepted.length);

    if (reason) {
      reasons.add(reason);
    } else {
      accepted.push(file);
    }
  });

  const notices = Array.from(
    reasons,
    (reason) => `One or more files were not added because ${reason}.`
  );

  return { accepted, notices };
};

/**
 * Pretends to upload a file.
 *
 * TODO: Replace with the upload to the pre-signed URL from the messaging API.
 *
 * @param {File} _file The file to upload.
 * @param {AbortSignal} signal Stops the upload when aborted.
 * @returns {Promise<void>} Rejects when the upload is stopped.
 */
export const uploadAttachment = (_file: File, signal: AbortSignal): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, UPLOAD_DURATION_MS);

    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

/**
 * Downloads a file attached to a message.
 *
 * TODO: Download the file once the messaging API issues download links.
 *
 * @param {MessageAttachment} _attachment The attached file.
 * @returns {Promise<void>} Rejects when the file can't be downloaded.
 */
export const downloadAttachment = (_attachment: MessageAttachment): Promise<void> =>
  Promise.reject(new Error("Attachments can't be downloaded yet."));

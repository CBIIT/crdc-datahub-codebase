import { z } from "zod";

export const SubmissionDataTypeSchema = z.enum(["Metadata Only", "Metadata and Data Files"]);

export type SubmissionDataType = z.infer<typeof SubmissionDataTypeSchema>;

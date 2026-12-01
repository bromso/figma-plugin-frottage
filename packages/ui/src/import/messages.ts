import { TracerFileError } from "@repo/capture-schema";

export const GENERIC_ERROR =
  "Something went wrong importing this file. Nothing was added to your file.";

const MESSAGES = {
  "not-a-tracer-file":
    "This isn't a Tracer file. Capture a page with the extension, then choose its .tracer file.",
  "too-large":
    "This file is too large to import. Tracer opens files up to 256 MB, with up to 64 MB of page data. Try capturing a smaller section.",
  "too-many-nodes": "This page has too many elements to import. Try capturing a smaller section.",
  "too-deep": "This page is nested too deeply to import. Try capturing a smaller section.",
  "invalid-capture": "This file is damaged or incomplete. Capture the page again.",
  "newer-version": "This file needs a newer version of Tracer. Update the plugin and try again.",
  "missing-asset": "This file is missing some of its images. Capture the page again.",
  "corrupt-asset": "This file has damaged images. Capture the page again.",
} as const;

/** Plain sentences only: no codes, paths or parser detail ever reach the user. */
export function messageForError(error: unknown): string {
  if (error instanceof TracerFileError) return MESSAGES[error.code] ?? GENERIC_ERROR;
  return GENERIC_ERROR;
}

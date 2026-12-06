/** Helpers shared by the upload form, the library and its actions. */

export const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;

/**
 * Turns "Northreach, session 3,  northreach" into ["Northreach", "session 3"].
 * Keeps the first spelling of a tag and drops case-insensitive duplicates.
 */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of input.split(",")) {
    const tag = raw.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === MAX_TAGS) break;
  }
  return tags;
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export type Preview = "image" | "text" | "pdf" | "none";

export function previewOf(mime: string): Preview {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("text/")) return "text";
  if (mime === "application/pdf") return "pdf";
  return "none";
}

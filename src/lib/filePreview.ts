export const officeExtensions = new Set([
  "doc",
  "docx",
  "odt",
  "rtf",
  "xls",
  "xlsx",
  "ods",
  "ppt",
  "pptx",
  "odp",
]);

export function fileExtension(name: string, url: string): string {
  const clean = (name || url).split("?")[0].split("#")[0];
  const parts = clean.split(".");
  return parts.length > 1 ? parts.pop()!.toLowerCase() : "";
}

export function officePreviewUrl(url: string): string | null {
  const match = /^\/uploads\/([a-zA-Z0-9][a-zA-Z0-9._-]*)$/.exec(url);
  return match
    ? `/api/files/preview?filename=${encodeURIComponent(match[1])}`
    : null;
}

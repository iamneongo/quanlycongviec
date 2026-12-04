import type { DocumentItem, Task } from "@/types/board";

/** Keep the original file reference and uploader metadata across handoffs. */
export function mergeHandoffDocuments(...groups: DocumentItem[][]): DocumentItem[] {
  const ids = new Set<string>();
  const urls = new Set<string>();
  const result: DocumentItem[] = [];
  for (const document of groups.flat()) {
    if (ids.has(document.id) || (document.url && urls.has(document.url))) continue;
    ids.add(document.id);
    if (document.url) urls.add(document.url);
    result.push(document);
  }
  return result;
}

export function getInheritedDocuments(task: Pick<Task, "documents" | "handoffs">): DocumentItem[] {
  // An explicit empty list means files were removed; do not revive historical files.
  return mergeHandoffDocuments(task.documents ?? (task.handoffs ?? []).flatMap(step => step.documents ?? []));
}

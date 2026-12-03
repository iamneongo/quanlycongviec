const RICH_TEXT_PREFIX = "task-rich-text-v1:";

export type DescriptionNode = {
  type: string;
  text?: string;
  content?: DescriptionNode[];
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
};

export function parseTaskDescription(value: string): DescriptionNode {
  if (value.startsWith(RICH_TEXT_PREFIX)) {
    try {
      const parsed = JSON.parse(value.slice(RICH_TEXT_PREFIX.length)) as DescriptionNode;
      if (parsed?.type === "doc" && Array.isArray(parsed.content)) return parsed;
    } catch {
      // Keep malformed stored text editable instead of losing it.
    }
  }

  return {
    type: "doc",
    content: value.split(/\r?\n/).map((line) => ({
      type: "paragraph",
      ...(line ? { content: [{ type: "text", text: line }] } : {}),
    })),
  };
}

export function serializeTaskDescription(document: unknown, isEmpty: boolean): string {
  return isEmpty ? "" : `${RICH_TEXT_PREFIX}${JSON.stringify(document)}`;
}

export function taskDescriptionPlainText(value: string): string {
  if (!value.startsWith(RICH_TEXT_PREFIX)) return value;

  const collect = (node: DescriptionNode): string => {
    if (node.text) return node.text;
    const children = node.content?.map(collect) ?? [];
    return children.join(node.type === "doc" || node.type.endsWith("List") ? " " : "");
  };
  return collect(parseTaskDescription(value));
}

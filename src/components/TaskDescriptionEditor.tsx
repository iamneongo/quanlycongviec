"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import {
  Bold,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Underline,
} from "lucide-react";
import {
  parseTaskDescription,
  serializeTaskDescription,
} from "@/lib/taskDescription";

type TaskDescriptionEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  compact?: boolean;
  readOnly?: boolean;
};

export default function TaskDescriptionEditor({
  value,
  onChange,
  onFocus,
  onBlur,
  compact = false,
  readOnly = false,
}: TaskDescriptionEditorProps) {
  const callbacks = useRef({ onChange, onFocus, onBlur });
  const currentValue = useRef(value);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    callbacks.current = { onChange, onFocus, onBlur };
  }, [onChange, onFocus, onBlur]);

  const editor = useEditor({
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        link: { openOnClick: false },
      }),
      Placeholder.configure({
        placeholder: "Mô tả nội dung, yêu cầu và kết quả cần đạt...",
      }),
    ],
    content: parseTaskDescription(value),
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        "aria-label": "Mô tả chi tiết công việc",
        class: "task-description-content outline-none",
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      const nextValue = serializeTaskDescription(
        activeEditor.getJSON(),
        activeEditor.isEmpty
      );
      currentValue.current = nextValue;
      callbacks.current.onChange(nextValue);
    },
    onFocus: () => callbacks.current.onFocus?.(),
    onBlur: () => callbacks.current.onBlur?.(),
  });

  useEffect(() => { editor?.setEditable(!readOnly); }, [editor, readOnly]);
  useEffect(() => {
    if (editor && value !== currentValue.current) {
      currentValue.current = value;
      editor.commands.setContent(parseTaskDescription(value), { emitUpdate: false });
    }
  }, [editor, value]);

  const state = useEditorState({
    editor,
    selector: ({ editor: activeEditor }) => ({
      bold: activeEditor?.isActive("bold") ?? false,
      italic: activeEditor?.isActive("italic") ?? false,
      underline: activeEditor?.isActive("underline") ?? false,
      heading: activeEditor?.isActive("heading", { level: 2 }) ?? false,
      bulletList: activeEditor?.isActive("bulletList") ?? false,
      orderedList: activeEditor?.isActive("orderedList") ?? false,
      link: activeEditor?.isActive("link") ?? false,
    }),
  });

  const buttonClass = (active: boolean) =>
    `inline-flex h-7 w-7 items-center justify-center rounded text-[var(--foreground)] transition-colors hover:bg-[var(--notion-hover)] ${
      active ? "bg-[#2383e2]/10 text-[#2383e2]" : ""
    }`;

  const openLinkEditor = () => {
    if (!editor) return;
    setLinkUrl(editor.getAttributes("link").href ?? "");
    setLinkError("");
    setLinkOpen((open) => !open);
  };

  const saveLink = () => {
    if (!editor) return;
    const raw = linkUrl.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkOpen(false);
      return;
    }
    try {
      const url = new URL(/^[a-z]+:/i.test(raw) ? raw : `https://${raw}`);
      if (!["http:", "https:", "mailto:"].includes(url.protocol)) {
        throw new Error("Invalid protocol");
      }
      editor.chain().focus().extendMarkRange("link").setLink({ href: url.href }).run();
      setLinkOpen(false);
      setLinkError("");
    } catch {
      setLinkError("Nhập liên kết http, https hoặc mailto hợp lệ.");
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--notion-border)] bg-[var(--notion-card)] focus-within:border-[#2383e2]">
      {!readOnly && <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--notion-border)] px-2 py-1">
        <button type="button" title="In đậm" aria-label="In đậm" aria-pressed={state?.bold ?? false} className={buttonClass(state?.bold ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold className="h-3.5 w-3.5" /></button>
        <button type="button" title="In nghiêng" aria-label="In nghiêng" aria-pressed={state?.italic ?? false} className={buttonClass(state?.italic ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic className="h-3.5 w-3.5" /></button>
        <button type="button" title="Gạch chân" aria-label="Gạch chân" aria-pressed={state?.underline ?? false} className={buttonClass(state?.underline ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleUnderline().run()}><Underline className="h-3.5 w-3.5" /></button>
        <span className="mx-1 h-4 w-px bg-[var(--notion-border)]" />
        <button type="button" title="Tiêu đề" aria-label="Tiêu đề" aria-pressed={state?.heading ?? false} className={buttonClass(state?.heading ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="h-4 w-4" /></button>
        <button type="button" title="Danh sách dấu chấm" aria-label="Danh sách dấu chấm" aria-pressed={state?.bulletList ?? false} className={buttonClass(state?.bulletList ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List className="h-4 w-4" /></button>
        <button type="button" title="Danh sách đánh số" aria-label="Danh sách đánh số" aria-pressed={state?.orderedList ?? false} className={buttonClass(state?.orderedList ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered className="h-4 w-4" /></button>
        <span className="mx-1 h-4 w-px bg-[var(--notion-border)]" />
        <button type="button" title="Chèn hoặc sửa liên kết" aria-label="Chèn hoặc sửa liên kết" aria-pressed={state?.link ?? false} className={buttonClass(state?.link ?? false)} onMouseDown={(event) => event.preventDefault()} onClick={openLinkEditor}><Link2 className="h-3.5 w-3.5" /></button>
      </div>}
      {!readOnly && linkOpen && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--notion-border)] px-2 py-1.5">
          <input
            type="text"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveLink();
              }
            }}
            placeholder="https://..."
            aria-label="Địa chỉ liên kết"
            className="min-w-0 flex-1 rounded border border-[var(--notion-border)] bg-transparent px-2 py-1 text-[12px] outline-none focus:border-[#2383e2]"
          />
          <button type="button" onClick={saveLink} className="rounded bg-[#2383e2] px-2 py-1 text-[11px] font-medium text-white">Lưu</button>
          <button type="button" onClick={() => setLinkOpen(false)} className="rounded px-2 py-1 text-[11px] text-[var(--notion-muted)]">Hủy</button>
          {linkError && <span className="w-full text-[11px] text-[#b83743]">{linkError}</span>}
        </div>
      )}
      <EditorContent
        editor={editor}
        className={`task-description-editor px-3 py-2.5 text-[13px] leading-relaxed text-[var(--foreground)] ${compact ? "min-h-20" : "min-h-32"}`}
      />
    </div>
  );
}

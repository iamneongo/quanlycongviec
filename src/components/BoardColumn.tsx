"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Column, ColumnColor, Task } from "@/types/board";
import { COLUMN_COLOR_STYLES } from "@/data/initialData";
import { TaskCard } from "@/components/TaskCard";

interface BoardColumnProps {
  column: Column;
  tasks: Task[];
  isFirstColumn?: boolean;
  onTaskClick: (task: Task) => void;
  onQuickAddTask: (columnId: string, title: string, description: string) => void;
  onRenameColumn: (columnId: string, title: string) => void;
  onChangeColumnColor: (columnId: string, color: ColumnColor) => void;
  onDeleteColumn: (columnId: string) => void;
  isOverlay?: boolean;
  canManageColumn?: boolean;
}

const COLOR_OPTIONS: { value: ColumnColor; label: string }[] = [
  { value: "gray", label: "Xám" },
  { value: "blue", label: "Xanh dương" },
  { value: "amber", label: "Vàng cam" },
  { value: "green", label: "Xanh lá" },
  { value: "purple", label: "Tím" },
  { value: "rose", label: "Hồng đỏ" },
];

export function BoardColumn({
  column,
  tasks,
  isFirstColumn = false,
  onTaskClick,
  onQuickAddTask,
  onRenameColumn,
  onChangeColumnColor,
  onDeleteColumn,
  isOverlay = false,
  canManageColumn = true,
}: BoardColumnProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(column.title);

  const addInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: column.id,
    data: {
      type: "Column",
      column,
    },
    disabled: isOverlay || !canManageColumn,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const taskIds = useMemo(() => tasks.map((t) => t.id), [tasks]);
  const colorStyle = COLUMN_COLOR_STYLES[column.color];

  const startEditingTitle = () => {
    if (!canManageColumn) return;
    setTitleDraft(column.title);
    setIsEditingTitle(true);
  };

  useEffect(() => {
    if (isAdding) addInputRef.current?.focus();
  }, [isAdding]);

  useEffect(() => {
    if (isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) {
      setIsAdding(false);
      setNewTaskDescription("");
      return;
    }
    onQuickAddTask(column.id, trimmed, newTaskDescription.trim());
    setNewTaskTitle("");
    setNewTaskDescription("");
    addInputRef.current?.focus();
  };

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== column.title) {
      onRenameColumn(column.id, trimmed);
    } else {
      setTitleDraft(column.title);
    }
    setIsEditingTitle(false);
  };

  if (isDragging && !isOverlay) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="w-[292px] shrink-0 rounded-xl border border-dashed border-[#2383e2]/45 bg-[#2383e2]/[0.04] min-h-[260px]"
      />
    );
  }

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      className={[
        "flex w-[292px] shrink-0 flex-col rounded-xl p-2 transition-colors",
        colorStyle.columnBg,
        isOverlay
          ? "shadow-[0_18px_40px_rgba(15,15,15,0.18)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.6)] ring-1 ring-[#2383e2]/30 rotate-[1deg]"
          : "",
      ].join(" ")}
    >
      {/* Column Header */}
      <div
        {...(isOverlay || !canManageColumn ? {} : attributes)}
        {...(isOverlay || !canManageColumn ? {} : listeners)}
        className="group/col relative flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-2 min-w-0">
          {isEditingTitle ? (
            <input
              ref={titleInputRef}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTitle();
                if (e.key === "Escape") {
                  setTitleDraft(column.title);
                  setIsEditingTitle(false);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-40 rounded bg-[var(--background)] px-2 py-0.5 text-[13px] font-medium text-[var(--foreground)] outline-none ring-1 ring-[#2383e2]"
            />
          ) : (
            <button
              type="button"
              onDoubleClick={startEditingTitle}
              title={canManageColumn ? "Nhấp đúp để đổi tên" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12.5px] font-medium ${colorStyle.badgeBg} ${colorStyle.badgeText}`}
            >
              <span className={`h-2 w-2 rounded-full ${colorStyle.dot}`} />
              <span className="truncate max-w-[165px]">{column.title}</span>
            </button>
          )}
          <span className="text-[12px] font-medium text-[var(--notion-muted)] tabular-nums">
            {tasks.length}
          </span>
        </div>

        {/* Column actions */}
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover/col:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsAdding(true);
            }}
            title="Thêm công việc"
            className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          {canManageColumn && <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              title="Tùy chọn cột"
              className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>

            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-7 z-30 w-48 rounded-lg border border-[var(--notion-border)] bg-[var(--notion-card)] p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    startEditingTitle();
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[var(--notion-muted)]" />
                  Đổi tên cột
                </button>

                <div className="my-1 border-t border-[var(--notion-border)]" />
                <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--notion-muted)]">
                  Màu sắc
                </div>
                <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                  {COLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChangeColumnColor(column.id, opt.value);
                        setMenuOpen(false);
                      }}
                      className={`flex items-center gap-1.5 rounded px-2 py-1 text-[11.5px] hover:bg-[var(--notion-hover)] ${
                        column.color === opt.value ? "font-semibold bg-[var(--notion-hover)]" : ""
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${COLUMN_COLOR_STYLES[opt.value].dot}`}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="my-1 border-t border-[var(--notion-border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDeleteColumn(column.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] text-[#e03e3e] hover:bg-[#fdebec] dark:hover:bg-[#3d2124]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa cột
                </button>
              </div>
            )}
          </div>}
        </div>
      </div>

      {/* Tasks List */}
      <div className="mt-1.5 flex flex-col gap-2 min-h-[60px] px-0.5 pb-1">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map((task, idx) => (
            <TaskCard
              key={task.id}
              task={task}
              dataTour={isFirstColumn && idx === 0 ? "first-task-card" : undefined}
              onClick={onTaskClick}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && !isAdding && (
          <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-[var(--notion-border)] text-[12px] text-[var(--notion-muted)]">
            Kéo thẻ vào đây
          </div>
        )}
      </div>

      {/* Quick Add Task */}
      <div className="mt-1 px-0.5">
        {isAdding ? (
          <form
            onSubmit={handleQuickAddSubmit}
            className="rounded-lg border border-[#2383e2]/60 bg-[var(--notion-card)] p-2 shadow-sm"
          >
            <input
              ref={addInputRef}
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsAdding(false);
                  setNewTaskTitle("");
                  setNewTaskDescription("");
                }
              }}
              placeholder="Nhập tên công việc..."
              className="w-full bg-transparent text-[13px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none"
            />
            <textarea
              value={newTaskDescription}
              onChange={(e) => setNewTaskDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsAdding(false);
                  setNewTaskTitle("");
                  setNewTaskDescription("");
                }
              }}
              rows={3}
              aria-label="Mô tả chi tiết công việc"
              placeholder="Mô tả chi tiết công việc (tùy chọn)..."
              className="mt-2 w-full resize-y rounded-md border border-[var(--notion-border)] bg-transparent px-2 py-1.5 text-[12px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none focus:border-[#2383e2]"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] text-[var(--notion-muted)]">
                Bấm Thêm để lưu • Esc để hủy
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdding(false);
                    setNewTaskTitle("");
                    setNewTaskDescription("");
                  }}
                  className="rounded px-2 py-0.5 text-[11.5px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded bg-[#2383e2] px-2.5 py-0.5 text-[11.5px] font-medium text-white hover:bg-[#1b6ec2]"
                >
                  Thêm
                </button>
              </div>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] text-[var(--notion-muted)] transition-colors hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm công việc
          </button>
        )}
      </div>
    </div>
  );
}

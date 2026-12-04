"use client";

import { holderNames } from "@/lib/assignees";

import React, { useSyncExternalStore } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, CheckSquare, FolderOpen, ArrowRightLeft } from "lucide-react";
import { Task } from "@/types/board";
import { PRIORITY_META } from "@/data/initialData";
import { getTaskRevisionCount } from "@/lib/taskMetrics";

interface TaskCardProps {
  task: Task;
  dataTour?: string;
  onClick?: (task: Task) => void;
  isOverlay?: boolean;
  canDrag?: boolean;
}

function formatDueDate(dateStr?: string) {
  if (!dateStr) return null;
  const date = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

const emptySubscribe = () => () => {};
let cachedTodayMs: number | null = null;
function getClientTodayMs(): number {
  if (cachedTodayMs === null) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    cachedTodayMs = today.getTime();
  }
  return cachedTodayMs;
}

export function TaskCard({
  task,
  dataTour,
  onClick,
  isOverlay = false,
  canDrag = true,
}: TaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: "Task",
      task,
    },
    disabled: isOverlay || !canDrag,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const completedCount = task.subtasks.filter((s) => s.completed).length;
  const totalSubtasks = task.subtasks.length;
  const priorityMeta = PRIORITY_META[task.priority];
  const formattedDate = formatDueDate(task.dueDate);
  const todayMs = useSyncExternalStore(emptySubscribe, getClientTodayMs, () => 0);
  const overdue =
    Boolean(task.dueDate) &&
    todayMs > 0 &&
    new Date(task.dueDate + "T00:00:00").getTime() < todayMs;

  const handoffs = task.handoffs ?? [];
  const activeHandoff =
    handoffs.find((h) => !h.completedAt) ?? handoffs[handoffs.length - 1];
  const currentHolder = holderNames(task).join(", ");
  const isWaitingAccept = Boolean(
    activeHandoff && !activeHandoff.completedAt && !activeHandoff.acceptedAt
  );
  const revisionCount = getTaskRevisionCount(task);

  let heldDaysLabel: string | null = null;
  if (activeHandoff && !activeHandoff.completedAt && todayMs > 0) {
    const startMs = new Date(activeHandoff.startedAt).setHours(0, 0, 0, 0);
    const diffDays = Math.max(0, Math.round((todayMs - startMs) / 86400000));
    heldDaysLabel = diffDays === 0 ? "Hôm nay" : `${diffDays} ngày`;
  }

  if (isDragging && !isOverlay) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="h-[104px] w-full rounded-xl border-2 border-dashed border-[#2383e2]/45 bg-[#2383e2]/[0.05] dark:bg-[#2383e2]/[0.08] transition-all"
      />
    );
  }

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      data-tour={dataTour}
      title={!canDrag ? "Chỉ người tạo công việc được kéo đổi trạng thái" : undefined}
      style={isOverlay ? undefined : style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay ? {} : listeners)}
      onClick={() => onClick?.(task)}
      className={[
        "group relative flex flex-col gap-2.5 rounded-xl border p-3.5 select-none transition-all duration-150",
        "bg-[var(--notion-card)] border-[var(--notion-border)]",
        isOverlay
          ? "cursor-grabbing rotate-[1.5deg] scale-[1.03] shadow-[0_14px_32px_rgba(15,15,15,0.16)] dark:shadow-[0_16px_36px_rgba(0,0,0,0.55)] ring-2 ring-[#2383e2]/40"
          : `${canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} shadow-[0_1px_2px_rgba(15,15,15,0.05)] hover:shadow-[0_4px_12px_rgba(15,15,15,0.08)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.3)] hover:border-[#2383e2]/35`,
      ].join(" ")}
    >
      {/* Top Meta: Chặng + Chờ nhận + Lần sửa + Urgency */}
      {(handoffs.length > 0 ||
        task.priority === "urgent" ||
        task.priority === "high") && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {handoffs.length > 0 && (
              <span
                title="Số lượt chuyển tiếp qua các phòng ban"
                className="inline-flex items-center gap-1 rounded-md bg-[#e7f3f8] px-1.5 py-0.5 text-[11px] font-medium text-[#1d6b9c] dark:bg-[#1e3547] dark:text-[#79bdea]"
              >
                <ArrowRightLeft className="h-2.5 w-2.5" />
                Chặng {handoffs.length}
              </span>
            )}
            {isWaitingAccept && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#fef3c7] px-1.5 py-0.5 text-[10.5px] font-medium text-[#92400e]">
                ⏳ Chờ nhận
              </span>
            )}
            {revisionCount > 0 && (
              <span className="inline-flex items-center rounded-md bg-[#fdebec] px-1.5 py-0.5 text-[10.5px] font-medium text-[#b83743]">
                ↩ {revisionCount} sửa
              </span>
            )}
          </div>

          {(task.priority === "urgent" || task.priority === "high") && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${priorityMeta.className}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dot}`} />
              {priorityMeta.label}
            </span>
          )}
        </div>
      )}

      {/* Title */}
      <h4 className="text-[14px] font-medium leading-[1.45] text-[var(--foreground)] break-words">
        {task.title}
      </h4>

      {/* Active Holder (Single Owner) + Sponsor */}
      {(currentHolder || task.sponsor) && (
        <div className="rounded-lg bg-[var(--notion-sidebar)] px-2.5 py-1.5 text-[12px] space-y-0.5">
          {currentHolder && (
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 truncate font-medium text-[var(--foreground)]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#2383e2]" />
                <span title={currentHolder} className="truncate">Đang cầm: {currentHolder}</span>
              </span>
              {heldDaysLabel && (
                <span className="shrink-0 text-[11px] text-[var(--notion-muted)]">
                  {heldDaysLabel}
                </span>
              )}
            </div>
          )}
          {task.sponsor && (
            <div className="truncate text-[11px] text-[var(--notion-muted)]">
              Chủ trì: {task.sponsor}
            </div>
          )}
        </div>
      )}

      {/* Clean Footer: Checklist + Docs + Due Date */}
      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11.5px] text-[var(--notion-muted)]">
        <div className="flex items-center gap-2.5">
          {totalSubtasks > 0 && (
            <span
              title="Việc nhỏ hoàn thành"
              className={`inline-flex items-center gap-1 ${
                completedCount === totalSubtasks
                  ? "text-[#2c6b41] dark:text-[#6cc28a] font-medium"
                  : ""
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {completedCount}/{totalSubtasks}
            </span>
          )}

          {task.documents && task.documents.length > 0 && (
            <span
              title="Tài liệu đính kèm"
              className="inline-flex items-center gap-1"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#d9730d]" />
              {task.documents.length}
            </span>
          )}
        </div>

        {formattedDate && (
          <span
            title="Hạn chót"
            className={`inline-flex items-center gap-1 ${
              overdue ? "text-[#e03e3e] font-semibold" : ""
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            {formattedDate}
          </span>
        )}
      </div>
    </div>
  );
}

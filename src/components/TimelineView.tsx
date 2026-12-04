"use client";

import { assigneeNames } from "@/lib/assignees";

import React, { useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  Calendar,
  Eye,
  FileText,
  FolderOpen,
  GitBranch,
  User,
} from "lucide-react";
import { Column, Department, DocumentItem, Task } from "@/types/board";
import CustomSelect from "@/components/CustomSelect";
import FilePreviewModal from "@/components/FilePreviewModal";
import {
  COLUMN_COLOR_STYLES,
  PRIORITY_META,
  TAG_COLOR_STYLES,
} from "@/data/initialData";
import {
  formatDuration,
  getStepDurations,
  getTaskDurations,
  getTaskRevisionCount,
} from "@/lib/taskMetrics";

const emptySubscribe = () => () => {};
const getClientMinuteMs = () => Math.floor(Date.now() / 60000) * 60000;

interface TimelineViewProps {
  tasks: Task[];
  selectedTaskId: string | null;
  onSelectTaskId: (taskId: string) => void;
  columns: Column[];
  departments: Department[];
  onTaskClick: (task: Task) => void;
}

function formatDateShort(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

export function TimelineView({
  tasks,
  selectedTaskId,
  onSelectTaskId,
  columns,
  departments,
  onTaskClick,
}: TimelineViewProps) {
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const nowMs = useSyncExternalStore(emptySubscribe, getClientMinuteMs, () => 0);

  const colMap = new Map(columns.map((c) => [c.id, c]));
  const deptMap = new Map(departments.map((d) => [d.id, d]));

  const selectedTask =
    tasks.find((t) => t.id === selectedTaskId) ??
    tasks.find((t) => (t.handoffs?.length ?? 0) > 0) ??
    tasks[0] ??
    null;

  if (!selectedTask) {
    return (
      <div className="flex-1 overflow-auto px-6 py-8">
        <div className="rounded-xl border border-dashed border-[var(--notion-border)] py-14 text-center text-[13.5px] text-[var(--notion-muted)]">
          Chưa có công việc nào trong công trình này.
        </div>
      </div>
    );
  }

  const col = colMap.get(selectedTask.columnId);
  const colStyle = col
    ? COLUMN_COLOR_STYLES[col.color]
    : COLUMN_COLOR_STYLES.gray;
  const priorityMeta = PRIORITY_META[selectedTask.priority];
  const handoffs = selectedTask.handoffs ?? [];

  return (
    <div className="flex-1 overflow-auto px-6 py-5">
      {/* Task Picker Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--notion-border)] bg-[var(--notion-sidebar)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--foreground)] shrink-0">
            <GitBranch className="h-4 w-4 text-[#2383e2]" />
            Theo dõi tiến độ việc:
          </span>
          <CustomSelect
            value={selectedTask.id}
            searchable
            searchPlaceholder="Tìm công việc..."
            onChange={(val) => onSelectTaskId(val)}
            options={tasks.map((t) => {
              const count = t.handoffs?.length ?? 0;
              return {
                value: t.id,
                label: t.title,
                description: count > 0 ? `${count} chặng` : "Chưa chuyển tiếp",
              };
            })}
            className="min-w-[260px] max-w-[520px] flex-1 rounded-lg py-1.5 text-[13.5px] font-medium"
          />
        </div>

        <button
          type="button"
          onClick={() => onTaskClick(selectedTask)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2383e2] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1b6ec2]"
        >
          Mở chi tiết &amp; Chuyển tiếp
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Single Task Timeline Card */}
      <div
        data-tour="timeline-canvas"
        className="rounded-2xl border border-[var(--notion-border)] bg-[var(--notion-card)] p-5 shadow-xs"
      >
        {/* Selected Task Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--notion-border)] pb-4">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            {col && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[12px] font-semibold ${colStyle.badgeBg} ${colStyle.badgeText}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${colStyle.dot}`} />
                {col.title}
              </span>
            )}

            <h2 className="text-[17px] font-bold text-[var(--foreground)]">
              {selectedTask.title}
            </h2>

            {(selectedTask.priority === "urgent" ||
              selectedTask.priority === "high") && (
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${priorityMeta.className}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dot}`} />
                {priorityMeta.label}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[var(--notion-muted)]">
            {selectedTask.sponsor && (
              <span>
                Chủ trì:{" "}
                <strong className="text-[var(--foreground)]">
                  {selectedTask.sponsor}
                </strong>
              </span>
            )}
            {selectedTask.assignee && (
              <span>
                Đang cầm:{" "}
                <strong className="text-[#2383e2]">
                  {assigneeNames(selectedTask).join(", ")}
                </strong>
              </span>
            )}
            {selectedTask.dueDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                Hạn{" "}
                {new Date(selectedTask.dueDate + "T00:00:00").toLocaleDateString(
                  "vi-VN",
                  { day: "2-digit", month: "2-digit" }
                )}
              </span>
            )}
          </div>

          {nowMs > 0 && (() => {
            const { totalMs, waitMs, workMs } = getTaskDurations(selectedTask, nowMs);
            const revisions = getTaskRevisionCount(selectedTask);
            return (
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--notion-muted)]">
                <span>Tổng thời gian: <strong>{formatDuration(totalMs)}</strong></span>
                <span>· Chờ nhận: <strong>{formatDuration(waitMs)}</strong></span>
                <span>· Giữ xử lý: <strong>{formatDuration(workMs)}</strong></span>
                {revisions > 0 && (
                  <span className="rounded bg-[#fdebec] px-1.5 py-0.5 text-[11px] font-medium text-[#b83743]">
                    {revisions} lần yêu cầu sửa
                  </span>
                )}
              </div>
            );
          })()}
        </div>

        {/* Horizontal Step Timeline of THIS 1 Task */}
        <div className="mt-6 overflow-x-auto pb-4">
          {handoffs.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--notion-border)] bg-[var(--notion-sidebar)]/60 px-5 py-6 text-[13px] text-[var(--notion-muted)]">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--foreground)] text-[11px] font-bold text-[var(--background)]">
                  B1
                </span>
                <div>
                  <div className="font-medium text-[var(--foreground)]">
                    Đang giao cho: {assigneeNames(selectedTask).join(", ") || "Chưa phân công"}
                  </div>
                  <div className="text-[12px]">
                    Công việc này chưa có lịch sử chuyển tiếp. Bấm &ldquo;Mở chi tiết &amp; Chuyển tiếp&rdquo; để bắt đầu chuyền việc qua các phòng ban.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTaskClick(selectedTask)}
                className="rounded-lg border border-[var(--notion-border)] bg-[var(--background)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
              >
                Chuyển tiếp ngay
              </button>
            </div>
          ) : (
            <div className="flex min-w-max items-start gap-6">
              {/* Start node */}
              <div className="flex flex-col items-center pt-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--foreground)] text-[10px] font-bold text-[var(--background)]">
                  Start
                </div>
              </div>

              {handoffs.map((h) => {
                const isActive = !h.completedAt;
                const dept = deptMap.get(h.departmentId);
                const startLabel = formatDateShort(h.startedAt);
                const endLabel = formatDateShort(h.completedAt);

                return (
                  <div
                    key={h.id}
                    className="relative flex w-[360px] shrink-0 flex-col items-center"
                  >
                    {/* Connector line */}
                    <div
                      className="pointer-events-none absolute top-[22px] -left-6 right-0 h-[2px] bg-[var(--notion-border)]"
                      aria-hidden="true"
                    />

                    {/* Step node */}
                    <div
                      className={`relative z-10 flex h-9 min-w-[60px] items-center justify-center gap-1.5 rounded-full border-2 bg-[var(--background)] px-3.5 text-[13px] font-bold shadow-xs ${
                        isActive
                          ? "border-[#2383e2] text-[#2383e2]"
                          : "border-[#448361] text-[#2c6b41] dark:text-[#6cc28a]"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isActive ? "bg-[#2383e2]" : "bg-[#448361]"
                        }`}
                      />
                      {h.stepCode}
                    </div>

                    {/* 2-branch fork */}
                    <div className="flex w-full flex-col items-center">
                      <div className="h-4 w-[2px] bg-[var(--notion-border)]" />
                      <div className="relative flex w-[72%] justify-between">
                        <div className="h-[2px] w-full bg-[var(--notion-border)]" />
                        <div className="absolute left-0 top-0 h-3 w-[2px] bg-[var(--notion-border)]" />
                        <div className="absolute right-0 top-0 h-3 w-[2px] bg-[var(--notion-border)]" />
                      </div>
                    </div>

                    {/* 2 Branch Cards */}
                    <div className="mt-3 grid w-full grid-cols-2 gap-2.5">
                      {/* Branch 1: Người nhận & Thời gian */}
                      <div
                        className={`rounded-xl border p-3 text-[12px] ${
                          isActive
                            ? "border-[#2383e2]/45 bg-[#f2f7fa]/70 dark:bg-[#1b242d]/60"
                            : "border-[var(--notion-border)] bg-[var(--notion-sidebar)]/60"
                        }`}
                      >
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--notion-muted)]">
                          Người nhận &amp; T.Gian
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                          <User className="h-3.5 w-3.5 shrink-0 text-[var(--notion-muted)]" />
                          <span className="truncate">{assigneeNames(h).join(", ")}</span>
                        </div>
                        {dept && (
                          <div
                            className={`mt-1.5 w-fit max-w-full truncate rounded px-1.5 py-0.5 text-[10.5px] font-medium ${TAG_COLOR_STYLES[dept.color]}`}
                          >
                            {dept.icon} {dept.name}
                          </div>
                        )}
                        <div className="mt-2 text-[11px] text-[var(--notion-muted)]">
                          {isActive
                            ? h.acceptedAt
                              ? `🔵 Đang xử lý (nhận ${formatDateShort(h.acceptedAt)})`
                              : `⏳ Chờ nhận (giao ${startLabel})`
                            : `✅ ${startLabel}${endLabel ? ` → ${endLabel}` : ""}`}
                        </div>
                        {nowMs > 0 && (() => {
                          const { waitMs, workMs } = getStepDurations(h, nowMs);
                          return (
                            <div className="mt-1 text-[10.5px] text-[var(--notion-muted)]">
                              Chờ nhận {formatDuration(waitMs)}
                              {h.acceptedAt ? ` · Giữ xử lý ${formatDuration(workMs)}` : ""}
                            </div>
                          );
                        })()}
                        {h.kind === "revision" && (
                          <span className="mt-1.5 inline-block rounded bg-[#fdebec] px-1.5 py-0.5 text-[10px] font-medium text-[#b83743]">
                            ↩ Yêu cầu chỉnh sửa
                          </span>
                        )}
                        {h.note && (
                          <p className="mt-1.5 text-[11.5px] leading-snug text-[var(--foreground)]/85">
                            {h.note}
                          </p>
                        )}
                        {h.result && (
                          <p className="mt-1 text-[11px] text-[#2c6b41]">
                            <strong>Kết quả:</strong> {h.result}
                          </p>
                        )}
                      </div>

                      {/* Branch 2: Folder Tài liệu */}
                      <div className="rounded-xl border border-[var(--notion-border)] bg-[var(--notion-sidebar)]/60 p-3 text-[12px]">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--notion-muted)]">
                          Folder Tài liệu
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#d9730d]" />
                          <span className="truncate">
                            {h.folderName || "Hồ sơ chặng"}
                          </span>
                        </div>
                        {h.documents.length === 0 ? (
                          <div className="mt-2 text-[11px] text-[var(--notion-muted)]">
                            Chưa có tài liệu
                          </div>
                        ) : (
                          <div className="mt-2 space-y-1.5">
                            {h.documents.map((d) => (
                              <div key={d.id} className="min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <a
                                    href={d.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex min-w-0 items-center gap-1.5 truncate text-[11.5px] text-[#2383e2] hover:underline"
                                  >
                                    <FileText className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{d.name}</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(d)}
                                    title="Xem trước tài liệu"
                                    className="shrink-0 rounded p-0.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[#2383e2]"
                                  >
                                    <Eye className="h-3 w-3" />
                                  </button>
                                </div>
                                {d.uploadedBy && (
                                  <div className="pl-5 text-[10px] text-[var(--notion-muted)]">
                                    bởi {d.uploadedBy}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <FilePreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

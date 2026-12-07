"use client";

import { useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  Clock3,
  FileText,
  History,
  Paperclip,
  RotateCcw,
} from "lucide-react";
import { assigneeNames } from "@/lib/assignees";
import { formatDuration, getStepDurations } from "@/lib/taskMetrics";
import type { Department, DocumentItem, HandoffEntry } from "@/types/board";

const dateTime = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date)
    : "—";
};

export default function HandoffHistory({
  handoffs,
  departments,
  nowMs,
  completed,
  onPreview,
  currentActions,
}: {
  handoffs: HandoffEntry[];
  departments: Department[];
  nowMs: number;
  completed: boolean;
  onPreview: (document: DocumentItem) => void;
  currentActions?: ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const current = handoffs.find((step) => !step.completedAt);
  const previous = handoffs
    .filter((step) => !!step.completedAt)
    .slice()
    .reverse();
  const visible = showAll ? previous : previous.slice(0, 3);
  const currentDepartment = departments.find(
    (department) => department.id === current?.departmentId,
  );
  if (!handoffs.length)
    return (
      <p className="mt-3 text-xs text-[var(--notion-muted)]">
        Chưa có lịch sử chuyển tiếp.
      </p>
    );
  return (
    <div className="mt-3 space-y-3">
      {current && (
        <details className="group/current border-t border-[#2383e2]/20 pt-3 text-xs">
          <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2 rounded py-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#2383e2] [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#2383e2]/10 px-1.5 py-0.5 font-semibold text-[#1d6b9c] dark:text-[#83bdfa]">
                {current.stepCode}
              </span>
              <strong className="min-w-0 max-w-full break-words font-medium">
                {assigneeNames(current).join(", ")}
              </strong>
            </p>
            <p className="mt-1 text-[11px] text-[var(--notion-muted)]">
              {currentDepartment?.name}
              {currentDepartment ? " · " : ""}Giao lúc{" "}
              {dateTime(current.startedAt)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--notion-muted)]">
            <Clock3 size={12} />
            {currentActions ? "Xem phản hồi" : current.acceptedAt ? "Đang xử lý" : "Chờ phản hồi"}
            <ChevronDown size={13} className="group-open/current:rotate-180" />
          </span>
          </summary>
          <div className="mt-2 space-y-2">
            {currentActions}
            {!completed&&<p className="text-[var(--notion-muted)]">Chỉ người được giao mới có thể nhận hoặc từ chối phần việc của mình.</p>}
          </div>
        </details>
      )}
      {current && (current.note || current.result) && (
        <details className="text-xs">
          <summary className="cursor-pointer rounded py-1 font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#2383e2]">
            Ghi chú &amp; kết quả bước hiện tại
          </summary>
          <div className="mt-2 space-y-2">
            {current.note && (
              <p className="whitespace-pre-wrap break-words">{current.note}</p>
            )}
            {current.result && (
              <p className="whitespace-pre-wrap break-words">
                <strong className="font-medium">Kết quả: </strong>
                {current.result}
              </p>
            )}
          </div>
        </details>
      )}
      {previous.length > 0 && (
        <details className="group/history border-t border-[var(--notion-border)] pt-2">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-2 text-xs font-medium outline-offset-2 hover:text-[#2383e2] focus-visible:outline-2 focus-visible:outline-[#2383e2] [&::-webkit-details-marker]:hidden">
            <History size={14} />
            <span className="flex-1">
              Lịch sử chuyển tiếp{" "}
              <span className="ml-1 font-normal text-[var(--notion-muted)]">
                ({previous.length} bước)
              </span>
            </span>
            <span className="text-[11px] font-normal text-[var(--notion-muted)] group-open/history:hidden">
              Xem lại
            </span>
            <ChevronDown
              size={14}
              className="transition-transform group-open/history:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <p className="pb-2 text-[11px] text-[var(--notion-muted)]">
            Mới nhất trước · Mở từng bước để xem đầu việc, kết quả và tài liệu.
          </p>
          <div className="divide-y divide-[var(--notion-border)]">
            {visible.map((step) => {
              const documents = step.documents ?? [];
              const department = departments.find(
                (item) => item.id === step.departmentId,
              );
              const done =
                step.subtasks?.filter((item) => item.completed).length ?? 0;
              const isFinal =
                completed && step.id === handoffs[handoffs.length - 1]?.id;
              const durations =
                nowMs > 0 ? getStepDurations(step, nowMs) : null;
              return (
                <details key={step.id} className="group/step">
                  <summary className="flex cursor-pointer list-none items-start gap-2 rounded py-3 text-xs outline-offset-2 hover:bg-[var(--notion-hover)] focus-visible:outline-2 focus-visible:outline-[#2383e2] [&::-webkit-details-marker]:hidden">
                    <ChevronDown
                      size={13}
                      className="mt-0.5 shrink-0 text-[var(--notion-muted)] transition-transform group-open/step:rotate-180 motion-reduce:transition-none"
                    />
                    <span className="shrink-0 rounded bg-[var(--notion-hover)] px-1.5 py-0.5 text-[11px] font-medium">
                      {step.stepCode}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate font-medium"
                        title={assigneeNames(step).join(", ")}
                      >
                        {assigneeNames(step).join(", ") || "Chưa phân công"}
                      </span>
                      <span className="mt-1 block text-[10.5px] text-[var(--notion-muted)]">
                        {dateTime(step.completedAt || step.startedAt)}
                        {department ? ` · ${department.name}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 text-[10.5px] text-[var(--notion-muted)]">
                      <span>{isFinal ? "Đã hoàn thành" : "Đã chuyển"}</span>
                      <span className="inline-flex items-center gap-2">
                        {step.kind === "revision" && (
                          <RotateCcw size={11} aria-label="Yêu cầu sửa" />
                        )}
                        {!!step.subtasks?.length && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            title="Checklist hoàn thành"
                          >
                            <Check size={11} />
                            {done}/{step.subtasks.length}
                          </span>
                        )}
                        {documents.length > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            title="Tài liệu kế thừa"
                          >
                            <Paperclip size={11} />
                            {documents.length}
                          </span>
                        )}
                      </span>
                    </span>
                  </summary>
                  <div className="space-y-3 pb-4 pl-6 text-xs">
                    <p className="break-words">
                      <span className="text-[var(--notion-muted)]">
                        Người nhận:{" "}
                      </span>
                      {assigneeNames(step).join(", ") || "Chưa phân công"}
                    </p>
                    {step.handedOffBy && (
                      <p className="text-[var(--notion-muted)]">
                        Người chuyển: {step.handedOffBy}
                      </p>
                    )}
                    {step.kind === "revision" && (
                      <p className="text-[#a04339] dark:text-red-300">
                        Yêu cầu chỉnh sửa
                      </p>
                    )}
                    {!!step.subtasks?.length && (
                      <div>
                        <h4 className="font-medium">
                          Việc cần làm ({done}/{step.subtasks.length})
                        </h4>
                        <ul className="mt-2 space-y-1.5">
                          {step.subtasks.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-start gap-2"
                            >
                              <span className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border border-[var(--notion-border)]">
                                {item.completed && <Check size={11} />}
                              </span>
                              <span
                                className={
                                  item.completed
                                    ? "min-w-0 flex-1 break-words text-[var(--notion-muted)] line-through"
                                    : "min-w-0 flex-1 break-words"
                                }
                              >
                                {item.title}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {step.note && (
                      <p className="whitespace-pre-wrap break-words">
                        {step.note}
                      </p>
                    )}
                    {step.result && (
                      <p className="whitespace-pre-wrap break-words">
                        <strong className="font-medium">Kết quả: </strong>
                        {step.result}
                      </p>
                    )}
                    {durations && (
                      <p className="text-[11px] text-[var(--notion-muted)]">
                        Chờ nhận {formatDuration(durations.waitMs)}
                        {step.acceptedAt
                          ? ` · Xử lý ${formatDuration(durations.workMs)}`
                          : ""}
                      </p>
                    )}
                    {documents.length > 0 && (
                      <div>
                        <h4 className="mb-1.5 font-medium">
                          Tài liệu kế thừa ({documents.length})
                        </h4>
                        <ul className="space-y-2">
                          {documents.map((document) => (
                            <li key={document.id}>
                              <button
                                type="button"
                                onClick={() => onPreview(document)}
                                className="inline-flex max-w-full items-start gap-1.5 text-left text-[#1d6b9c] underline-offset-2 hover:underline dark:text-[#83bdfa]"
                              >
                                <FileText
                                  size={13}
                                  className="mt-0.5 shrink-0"
                                />
                                <span className="break-all">
                                  {document.name}
                                </span>
                              </button>
                              {document.uploadedBy && (
                                <p className="mt-0.5 pl-5 text-[10.5px] text-[var(--notion-muted)]">
                                  Tải lên: {document.uploadedBy}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
          {previous.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="mt-1 w-full rounded py-2 text-xs text-[#1d6b9c] hover:bg-[var(--notion-hover)] dark:text-[#83bdfa]"
            >
              {showAll
                ? "Chỉ hiện 3 bước gần nhất"
                : `Xem thêm ${previous.length - 3} bước trước`}
            </button>
          )}
        </details>
      )}
    </div>
  );
}

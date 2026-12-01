"use client";

import React from "react";
import { Calendar, CheckSquare } from "lucide-react";
import { Column, Task } from "@/types/board";
import {
  COLUMN_COLOR_STYLES,
  PRIORITY_META,
  TAG_COLOR_STYLES,
} from "@/data/initialData";

interface ListViewProps {
  columns: Column[];
  tasks: Task[];
  onTaskClick: (task: Task) => void;
}

export function ListView({ columns, tasks, onTaskClick }: ListViewProps) {
  const columnMap = new Map(columns.map((c) => [c.id, c]));

  return (
    <div className="h-full overflow-auto px-6 py-4">
      <div className="min-w-[740px] overflow-hidden rounded-lg border border-[var(--notion-border)] bg-[var(--notion-card)]">
        <div className="grid grid-cols-[1fr_140px_120px_180px_110px_90px] border-b border-[var(--notion-border)] bg-[var(--notion-sidebar)] px-4 py-2 text-[12px] font-medium text-[var(--notion-muted)]">
          <div>Tên công việc</div>
          <div>Trạng thái</div>
          <div>Ưu tiên</div>
          <div>Nhãn</div>
          <div>Hạn chót</div>
          <div>Checklist</div>
        </div>

        {tasks.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-[var(--notion-muted)]">
            Không có công việc nào phù hợp với bộ lọc.
          </div>
        ) : (
          <div className="divide-y divide-[var(--notion-border)]">
            {tasks.map((task) => {
              const col = columnMap.get(task.columnId);
              const priority = PRIORITY_META[task.priority];
              const done = task.subtasks.filter((s) => s.completed).length;

              return (
                <div
                  key={task.id}
                  onClick={() => onTaskClick(task)}
                  className="grid cursor-pointer grid-cols-[1fr_140px_120px_180px_110px_90px] items-center px-4 py-2.5 text-[13px] transition-colors hover:bg-[var(--notion-hover)]"
                >
                  <div className="pr-3 font-medium text-[var(--foreground)] truncate">
                    {task.title}
                  </div>
                  <div>
                    {col && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11.5px] font-medium ${COLUMN_COLOR_STYLES[col.color].badgeBg} ${COLUMN_COLOR_STYLES[col.color].badgeText}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${COLUMN_COLOR_STYLES[col.color].dot}`}
                        />
                        {col.title}
                      </span>
                    )}
                  </div>
                  <div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11.5px] font-medium ${priority.className}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${priority.dot}`} />
                      {priority.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 pr-2">
                    {task.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag.id}
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${TAG_COLOR_STYLES[tag.color]}`}
                      >
                        {tag.label}
                      </span>
                    ))}
                    {task.tags.length > 2 && (
                      <span className="text-[11px] text-[var(--notion-muted)]">
                        +{task.tags.length - 2}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[12px] text-[var(--notion-muted)]">
                    {task.dueDate ? (
                      <>
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(task.dueDate + "T00:00:00").toLocaleDateString(
                          "vi-VN",
                          { day: "2-digit", month: "2-digit" }
                        )}
                      </>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[12px] text-[var(--notion-muted)]">
                    {task.subtasks.length > 0 ? (
                      <>
                        <CheckSquare className="h-3.5 w-3.5" />
                        {done}/{task.subtasks.length}
                      </>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

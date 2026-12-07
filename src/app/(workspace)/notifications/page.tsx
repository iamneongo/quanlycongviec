"use client";

import { assigneeNames } from "@/lib/assignees";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCheck,
  Clock,
  FolderKanban,
  Menu,
  Search,
  User,
} from "lucide-react";
import { AppNotification, NotificationType } from "@/types/board";
import { COLUMN_COLOR_STYLES } from "@/data/initialData";
import { useWorkspace } from "@/components/WorkspaceProvider";

const TYPE_META: Record<
  NotificationType,
  { icon: string; label: string; badge: string }
> = {
  quick_message: { icon: "💬", label: "Trao đổi việc nhanh", badge: "bg-[#e7f3f8] text-[#1d6b9c]" },
  assigned: {
    icon: "📌",
    label: "Giao việc",
    badge: "bg-[#e7f3f8] text-[#1d6b9c]",
  },
  handoff: {
    icon: "➡️",
    label: "Chuyển tiếp",
    badge: "bg-[#e7f3f8] text-[#1d6b9c]",
  },
  revision: {
    icon: "↩️",
    label: "Yêu cầu sửa",
    badge: "bg-[#fdebec] text-[#b83743]",
  },
  rejected: { icon: "↩️", label: "Từ chối nhận việc", badge: "bg-[#fdebec] text-[#b83743]" },
  accepted: {
    icon: "✅",
    label: "Đã nhận việc",
    badge: "bg-[#edf3ec] text-[#2c6b41]",
  },
  status_changed: {
    icon: "🔄",
    label: "Đổi trạng thái",
    badge: "bg-[#f3eefc] text-[#6940a5]",
  },
  file_uploaded: {
    icon: "📎",
    label: "Tài liệu mới",
    badge: "bg-[#fef3c7] text-[#92400e]",
  },
  completed: {
    icon: "🎉",
    label: "Hoàn thành",
    badge: "bg-[#edf3ec] text-[#2c6b41]",
  },
  deleted: {
    icon: "🗑️",
    label: "Đã xóa",
    badge: "bg-[#f1f1ef] text-[#55534e]",
  },
};

export default function NotificationsPage() {
  const {
    notifications,
    boards,
    sidebarCollapsed,
    setSidebarCollapsed,
    markNotificationRead,
    markAllNotificationsRead,
  } = useWorkspace();

  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("id");
  });

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      if (filter === "unread" && n.read) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        n.actorName.toLowerCase().includes(q)
      );
    });
  }, [notifications, filter, searchQuery]);

  const selectedNotification: AppNotification | null = useMemo(() => {
    if (selectedId) {
      const found = notifications.find((n) => n.id === selectedId);
      if (found) return found;
    }
    return filteredList[0] ?? notifications[0] ?? null;
  }, [notifications, filteredList, selectedId]);

  const relatedContext = useMemo(() => {
    if (!selectedNotification?.boardId) return null;
    const board = boards.find((b) => b.id === selectedNotification.boardId);
    if (!board) return null;
    const task = selectedNotification.taskId
      ? board.tasks.find((t) => t.id === selectedNotification.taskId)
      : undefined;
    const col = task
      ? board.columns.find((c) => c.id === task.columnId)
      : undefined;
    return { board, task, col };
  }, [boards, selectedNotification]);

  const handleSelect = (n: AppNotification) => {
    setSelectedId(n.id);
    if (!n.read) {
      void markNotificationRead(n.id);
    }
  };

  return (
    <>
      <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--notion-border)] px-4 py-2">
        <div className="flex items-center gap-2 min-w-0 text-[13px]">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Mở thanh bên"
              className="rounded p-1.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <Bell className="h-4 w-4 shrink-0 text-[#e03e3e]" />
          <span className="truncate font-medium text-[var(--foreground)]">
            Thông báo &amp; Chi tiết
          </span>
        </div>

        <div className="flex items-center gap-2 text-[12px]">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--notion-border)] px-2.5 py-1 font-medium text-[#2383e2] hover:bg-[var(--notion-hover)]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Đọc tất cả ({unreadCount})
            </button>
          )}
          <Link
            href="/"
            className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          >
            Về Bảng việc
          </Link>
        </div>
      </header>

      <main className="flex flex-1 overflow-hidden">
        {/* Left List */}
        <div className="flex w-full max-w-[400px] shrink-0 flex-col border-r border-[var(--notion-border)] bg-[var(--notion-sidebar)]/35">
          <div className="space-y-2 border-b border-[var(--notion-border)] p-3">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--notion-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nội dung thông báo..."
                className="h-8 w-full rounded-md border border-[var(--notion-border)] bg-[var(--background)] pl-8 pr-2.5 text-[12.5px] outline-none focus:border-[#2383e2]"
              />
            </div>

            <div className="flex items-center gap-1 text-[12px]">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  filter === "all"
                    ? "bg-[var(--notion-hover)] text-[var(--foreground)]"
                    : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]/60"
                }`}
              >
                Tất cả ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("unread")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  filter === "unread"
                    ? "bg-[var(--notion-hover)] text-[var(--foreground)]"
                    : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]/60"
                }`}
              >
                Chưa đọc ({unreadCount})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--notion-border)]">
            {filteredList.length === 0 ? (
              <div className="px-4 py-12 text-center text-[12.5px] text-[var(--notion-muted)]">
                {filter === "unread"
                  ? "Không có thông báo chưa đọc."
                  : "Chưa có thông báo nào."}
              </div>
            ) : (
              filteredList.map((n) => {
                const meta = TYPE_META[n.type] ?? TYPE_META.assigned;
                const isSelected = selectedNotification?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleSelect(n)}
                    className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors ${
                      isSelected
                        ? "bg-[var(--notion-hover)]"
                        : !n.read
                        ? "bg-[#e7f3f8]/35 hover:bg-[var(--notion-hover)]/70"
                        : "hover:bg-[var(--notion-hover)]/60"
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 text-[16px]">
                      {meta.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-[var(--foreground)]">
                          {n.title}
                        </span>
                        {!n.read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#2383e2]" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--foreground)]/80">
                        {n.message}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--notion-muted)]">
                        <span>{n.actorName}</span>
                        <span>·</span>
                        <span>
                          {new Date(n.createdAt).toLocaleString("vi-VN", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-10">
          {!selectedNotification ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-[var(--notion-muted)]">
              <Bell className="h-10 w-10 opacity-30" />
              <p className="mt-3 text-[14px]">
                Chọn một thông báo ở danh sách bên trái để xem chi tiết.
              </p>
            </div>
          ) : (
            (() => {
              const meta =
                TYPE_META[selectedNotification.type] ?? TYPE_META.assigned;
              return (
                <div className="mx-auto max-w-[680px] space-y-6">
                  <div className="space-y-3 border-b border-[var(--notion-border)] pb-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium ${meta.badge}`}
                      >
                        <span>{meta.icon}</span>
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11.5px] font-medium ${
                          selectedNotification.read
                            ? "bg-[var(--notion-hover)] text-[var(--notion-muted)]"
                            : "bg-[#2383e2]/15 text-[#2383e2]"
                        }`}
                      >
                        {selectedNotification.read ? "Đã đọc" : "Chưa đọc"}
                      </span>
                    </div>

                    <h1 className="text-[24px] font-bold tracking-tight text-[var(--foreground)]">
                      {selectedNotification.title}
                    </h1>

                    <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[var(--notion-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5" />
                        Người thao tác:{" "}
                        <strong className="text-[var(--foreground)]">
                          {selectedNotification.actorName}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(selectedNotification.createdAt).toLocaleString(
                          "vi-VN",
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                          }
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Full Message */}
                  <div className="rounded-xl border border-[var(--notion-border)] bg-[var(--notion-sidebar)]/50 p-4 text-[14px] leading-relaxed text-[var(--foreground)]">
                    {selectedNotification.message}
                  </div>

                  {!selectedNotification.boardId && selectedNotification.taskId?.startsWith("quick-") && <Link href={`/quick-tasks?task=${encodeURIComponent(selectedNotification.taskId)}`} className="inline-flex items-center gap-2 rounded-lg bg-[#2383e2] px-3 py-2 text-[13px] text-white">Mở việc nhanh <ArrowRight className="h-3.5 w-3.5" /></Link>}
                  {/* Related Project & Task Card */}
                  {relatedContext && (
                    <div className="rounded-xl border border-[var(--notion-border)] bg-[var(--background)] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--notion-muted)]">
                          <FolderKanban className="h-4 w-4 text-[#2383e2]" />
                          <span>
                            {relatedContext.board.icon}{" "}
                            {relatedContext.board.title}
                          </span>
                        </div>
                        {relatedContext.col && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11.5px] font-medium ${
                              COLUMN_COLOR_STYLES[relatedContext.col.color]
                                .badgeBg
                            } ${
                              COLUMN_COLOR_STYLES[relatedContext.col.color]
                                .badgeText
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                COLUMN_COLOR_STYLES[relatedContext.col.color]
                                  .dot
                              }`}
                            />
                            {relatedContext.col.title}
                          </span>
                        )}
                      </div>

                      {relatedContext.task ? (
                        <>
                          <h3 className="text-[16px] font-semibold text-[var(--foreground)]">
                            {relatedContext.task.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[var(--notion-muted)]">
                            {relatedContext.task.sponsor && (
                              <span>
                                Chủ trì:{" "}
                                <strong className="text-[var(--foreground)]">
                                  {relatedContext.task.sponsor}
                                </strong>
                              </span>
                            )}
                            {relatedContext.task.assignee && (
                              <span>
                                Đang cầm:{" "}
                                <strong className="text-[#2383e2]">
                                  {assigneeNames(relatedContext.task).join(", ")}
                                </strong>
                              </span>
                            )}
                            {relatedContext.task.dueDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" />
                                Hạn{" "}
                                {relatedContext.task.dueDate
                                  .split("-")
                                  .reverse()
                                  .join("/")}
                              </span>
                            )}
                          </div>
                          <div className="pt-1">
                            <Link
                              href={`/?board=${encodeURIComponent(
                                relatedContext.board.id
                              )}&task=${encodeURIComponent(
                                relatedContext.task.id
                              )}`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2383e2] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-[#1b6ec2]"
                            >
                              Mở công việc này
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--notion-muted)]">
                          <span>Công việc liên quan không còn tồn tại trên bảng.</span>
                          <Link
                            href={`/?board=${encodeURIComponent(
                              relatedContext.board.id
                            )}`}
                            className="inline-flex items-center gap-1 text-[#2383e2] hover:underline"
                          >
                            Mở công trình
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      </main>
    </>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowRight, Bell, CheckCheck } from "lucide-react";
import { AppNotification, NotificationType } from "@/types/board";

interface NotificationBellProps {
  notifications: AppNotification[];
  unreadCount: number;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenNotification: (n: AppNotification) => void;
}

const TYPE_ICON: Record<NotificationType, string> = {
  quick_message: "💬",
  assigned: "📌",
  handoff: "➡️",
  revision: "↩️",
  accepted: "✅",
  rejected: "↩️",
  status_changed: "🔄",
  file_uploaded: "📎",
  completed: "🎉",
  deleted: "🗑️",
};

export default function NotificationBell({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onOpenNotification,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [coords, setCoords] = useState<{ bottom: number; left: number }>({
    bottom: 60,
    left: 16,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const visibleList = useMemo(() => {
    if (filter === "unread") return notifications.filter((n) => !n.read);
    return notifications;
  }, [notifications, filter]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const left = Math.min(
      rect.right + 8,
      Math.max(8, window.innerWidth - 368)
    );
    const bottom = Math.max(12, window.innerHeight - rect.bottom);
    setCoords({ bottom, left });
  };

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    updatePosition();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    const handleResize = () => updatePosition();

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  const popover =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              bottom: coords.bottom,
              left: coords.left,
            }}
            className="z-[120] flex max-h-[460px] w-[360px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-xl border border-[var(--notion-border)] bg-[var(--background)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--notion-border)] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold">
                <Bell className="h-4 w-4 text-[#2383e2]" />
                <span>Thông báo</span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#e03e3e] px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-white">
                    {unreadCount}
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11.5px] font-medium text-[#2383e2] hover:bg-[var(--notion-hover)]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Đọc tất cả
                </button>
              )}
            </div>

            {/* Filter tabs */}
            <div className="flex items-center gap-1 border-b border-[var(--notion-border)] px-3 py-1.5 text-[12px]">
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

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--notion-border)]">
              {visibleList.length === 0 ? (
                <div className="px-4 py-10 text-center text-[12.5px] text-[var(--notion-muted)]">
                  {filter === "unread"
                    ? "Bạn đã đọc hết thông báo."
                    : "Chưa có thông báo nào."}
                </div>
              ) : (
                visibleList.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.read) onMarkRead(n.id);
                      setOpen(false);
                      onOpenNotification(n);
                    }}
                    className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--notion-hover)]/60 ${
                      !n.read ? "bg-[#e7f3f8]/40" : ""
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 text-[15px]">
                      {TYPE_ICON[n.type] ?? "🔔"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12.5px] font-semibold text-[var(--foreground)]">
                          {n.title}
                        </span>
                        {!n.read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#2383e2]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[12px] leading-snug text-[var(--foreground)]/80">
                        {n.message}
                      </p>
                      <span className="mt-1 block text-[10.5px] text-[var(--notion-muted)]">
                        {new Date(n.createdAt).toLocaleString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-[var(--notion-border)] bg-[var(--notion-sidebar)]/60 p-2">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium text-[#2383e2] transition-colors hover:bg-[var(--notion-hover)]"
              >
                <span>Xem tất cả &amp; chi tiết thông báo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--notion-hover)]"
      >
        <span className="flex items-center gap-2.5">
          <Bell className="h-4 w-4 text-[#e03e3e]" />
          <span>Thông báo</span>
        </span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-[#e03e3e] px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-white tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>
      {popover}
    </>
  );
}

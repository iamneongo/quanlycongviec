"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart3,
  Building2,
  ChevronsLeft,
  LogIn,
  LogOut,
  Users,
  Zap,
  Bot,
  Trash2,
} from "lucide-react";
import { AppNotification, Board, CreateBoardInput, Department, StaffUser } from "@/types/board";
import { ROLE_META } from "@/data/initialData";
import NotificationBell from "@/components/NotificationBell";

import BoardGroups from "@/components/BoardGroups";

interface SidebarProps {
  boards: Board[];
  departments: Department[];
  activeBoardId: string;
  activeRoute?: "board" | "staff" | "departments" | "reports" | "notifications" | "quick-tasks" | "trash" | "assistant";
  collapsed: boolean;
  currentUser: StaffUser | null;
  staffCount: number;
  departmentCount?: number;
  onToggleCollapse: () => void;
  onSelectBoard: (boardId: string) => void;
  onCreateProject?: (input: CreateBoardInput) => void;
  onDeleteBoard?: (boardId: string) => void;
  onLogout: () => void;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenNotification?: (n: AppNotification) => void;
}

export function Sidebar({
  boards,
  departments,
  activeBoardId,
  activeRoute = "board",
  collapsed,
  currentUser,
  staffCount,
  departmentCount,
  onToggleCollapse,
  onSelectBoard,
  onCreateProject,
  onDeleteBoard,
  onLogout,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotification,
}: SidebarProps) {
  if (collapsed) return null;

  return (
    <aside
      data-tour="sidebar"
      className="flex h-full w-[264px] shrink-0 flex-col border-r border-[var(--notion-border)] bg-[var(--notion-sidebar)] select-none"
    >
      {/* Workspace Header */}
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#37352f] text-[12px] font-bold text-white dark:bg-white dark:text-[#191919]">
            Q
          </div>
          <span className="truncate text-[13.5px] font-semibold text-[var(--foreground)]">
            Quản lý công việc
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Thu gọn thanh bên"
          className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
        >
          <ChevronsLeft className="h-4 w-4" />
        </button>
      </div>

      <Link href="/quick-tasks" className={`mx-2 mt-2 flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium ${activeRoute === "quick-tasks" ? "bg-[var(--notion-hover)] text-[var(--foreground)]" : "hover:bg-[var(--notion-hover)]"}`}><Zap className="h-4 w-4 text-[#d9730d]" />Việc nhanh</Link>

      <Link href="/assistant" className={`mx-2 mb-2 flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium ${activeRoute === "assistant" ? "bg-[var(--notion-hover)] text-[var(--foreground)]" : "hover:bg-[var(--notion-hover)]"}`}><Bot className="h-4 w-4 text-[#2383e2]" />Trợ lý AI</Link>

      <BoardGroups boards={boards} departments={departments} activeBoardId={activeRoute === "board" ? activeBoardId : undefined} onSelect={onSelectBoard} onCreate={onCreateProject} onDelete={onDeleteBoard} />

      {/* Bottom Utilities */}
      <div className="border-t border-[var(--notion-border)] p-2 space-y-1">
        {currentUser && onMarkNotificationRead && onMarkAllNotificationsRead && onOpenNotification && (
          <NotificationBell
            notifications={notifications}
            unreadCount={notifications.filter((n) => !n.read).length}
            onMarkRead={onMarkNotificationRead}
            onMarkAllRead={onMarkAllNotificationsRead}
            onOpenNotification={onOpenNotification}
          />
        )}

        <Link
          href="/reports"
          data-tour="reports-link"
          className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
            activeRoute === "reports"
              ? "bg-[var(--notion-hover)] text-[var(--foreground)] font-semibold"
              : "text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <BarChart3 className="h-4 w-4 text-[#448361]" />
            <span>Lịch tuần &amp; Báo cáo</span>
          </span>
        </Link>

        <Link
          href="/departments"
          className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
            activeRoute === "departments"
              ? "bg-[var(--notion-hover)] text-[var(--foreground)] font-semibold"
              : "text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-[#d9730d]" />
            <span>Quản lý Phòng ban</span>
          </span>
          {typeof departmentCount === "number" && (
            <span className="rounded bg-[var(--notion-hover)] px-1.5 py-0.5 text-[11px] text-[var(--notion-muted)]">
              {departmentCount}
            </span>
          )}
        </Link>

        <Link
          href="/staff"
          className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
            activeRoute === "staff"
              ? "bg-[var(--notion-hover)] text-[var(--foreground)] font-semibold"
              : "text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-[#2383e2]" />
            <span>Nhân sự &amp; Tài khoản</span>
          </span>
          <span className="rounded bg-[var(--notion-hover)] px-1.5 py-0.5 text-[11px] text-[var(--notion-muted)]">
            {staffCount}
          </span>
        </Link>

        <Link href="/trash" className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] ${activeRoute === "trash" ? "bg-[var(--notion-hover)] font-semibold" : "hover:bg-[var(--notion-hover)]"}`}><Trash2 className="h-4 w-4 text-[var(--notion-muted)]" />Thùng rác</Link>

        {currentUser ? (
          <div className="flex items-center justify-between gap-2 rounded-md bg-[var(--notion-hover)] px-2.5 py-1.5 text-[12px]">
            <div className="min-w-0">
              <div className="truncate font-semibold text-[var(--foreground)]">
                {ROLE_META[currentUser.role].icon} {currentUser.name}
              </div>
              <div className="truncate text-[11px] text-[var(--notion-muted)]">
                {ROLE_META[currentUser.role].label}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Link
                href="/login"
                title="Đổi tài khoản"
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#2383e2] hover:bg-[var(--background)]"
              >
                Đổi
              </Link>
              <button
                type="button"
                onClick={onLogout}
                title="Đăng xuất"
                className="rounded p-1 text-[var(--notion-muted)] hover:text-[#e03e3e]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium text-[#2383e2] hover:bg-[var(--notion-hover)]"
          >
            <LogIn className="h-4 w-4" />
            <span>Đăng nhập tài khoản</span>
          </Link>
        )}
      </div>
    </aside>
  );
}

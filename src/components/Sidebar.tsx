"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Building2,
  ChevronsLeft,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { AppNotification, Board, StaffUser } from "@/types/board";
import { PROJECT_STATUS_META, ROLE_META } from "@/data/initialData";
import NotificationBell from "@/components/NotificationBell";

interface SidebarProps {
  boards: Board[];
  activeBoardId: string;
  activeRoute?: "board" | "staff" | "departments" | "reports" | "notifications";
  collapsed: boolean;
  currentUser: StaffUser | null;
  staffCount: number;
  departmentCount?: number;
  onToggleCollapse: () => void;
  onSelectBoard: (boardId: string) => void;
  onCreateProject?: (input: {
    title: string;
    clientName?: string;
    location?: string;
  }) => void;
  onDeleteBoard?: (boardId: string) => void;
  onLogout: () => void;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenNotification?: (n: AppNotification) => void;
}

export function Sidebar({
  boards,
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
  const [creatingProject, setCreatingProject] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newClient, setNewClient] = useState("");
  const [newLocation, setNewLocation] = useState("");

  if (collapsed) return null;

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || !onCreateProject) {
      setCreatingProject(false);
      return;
    }
    onCreateProject({
      title: trimmed,
      clientName: newClient.trim() || undefined,
      location: newLocation.trim() || undefined,
    });
    setNewTitle("");
    setNewClient("");
    setNewLocation("");
    setCreatingProject(false);
  };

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

      {/* Construction Projects List */}
      <div className="mt-2 flex-1 overflow-y-auto px-2">
        <div className="mb-1.5 flex items-center justify-between px-2 py-1">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--notion-muted)]">
            <Building2 className="h-3 w-3" />
            Công trình ({boards.length})
          </span>
          {onCreateProject && (
            <button
              type="button"
              onClick={() => setCreatingProject((p) => !p)}
              title="Thêm công trình mới"
              className="rounded p-0.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {creatingProject && (
          <form
            onSubmit={handleCreateProject}
            className="mb-2.5 space-y-1.5 rounded-lg border border-[#2383e2]/50 bg-[var(--background)] p-2.5 shadow-xs"
          >
            <input
              autoFocus
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên công trình mới..."
              className="w-full rounded border border-[var(--notion-border)] bg-transparent px-2 py-1 text-[12.5px] font-medium outline-none focus:border-[#2383e2]"
            />
            <input
              value={newClient}
              onChange={(e) => setNewClient(e.target.value)}
              placeholder="Chủ đầu tư (tùy chọn)..."
              className="w-full rounded border border-[var(--notion-border)] bg-transparent px-2 py-1 text-[12px] outline-none focus:border-[#2383e2]"
            />
            <input
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Địa chỉ công trình (tùy chọn)..."
              className="w-full rounded border border-[var(--notion-border)] bg-transparent px-2 py-1 text-[12px] outline-none focus:border-[#2383e2]"
            />
            <div className="flex justify-end gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setCreatingProject(false);
                  setNewTitle("");
                  setNewClient("");
                  setNewLocation("");
                }}
                className="rounded px-2 py-0.5 text-[11.5px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded bg-[#2383e2] px-2.5 py-0.5 text-[11.5px] font-medium text-white hover:bg-[#1b6ec2]"
              >
                Tạo
              </button>
            </div>
          </form>
        )}

        <div className="space-y-1">
          {boards.map((board) => {
            const active = activeRoute === "board" && board.id === activeBoardId;
            const statusMeta =
              PROJECT_STATUS_META[board.projectStatus ?? "design"];

            return (
              <div
                key={board.id}
                onClick={() => onSelectBoard(board.id)}
                className={`group flex cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors ${
                  active
                    ? "bg-[var(--notion-hover)] text-[var(--foreground)]"
                    : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 text-[15px] leading-none">
                    {board.icon}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[13px] ${
                        active ? "font-semibold text-[var(--foreground)]" : "font-medium"
                      }`}
                    >
                      {board.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--notion-muted)]">
                      <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                      <span>{statusMeta.label}</span>
                      <span>•</span>
                      <span>{board.tasks.length} việc</span>
                    </div>
                  </div>
                </div>

                {onDeleteBoard && boards.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteBoard(board.id);
                    }}
                    title="Xóa công trình"
                    className="mt-0.5 rounded p-0.5 text-[var(--notion-muted)] opacity-0 hover:text-[#e03e3e] group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {onCreateProject && !creatingProject && (
          <button
            type="button"
            onClick={() => setCreatingProject(true)}
            className="mt-2 flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm công trình mới
          </button>
        )}
      </div>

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

"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Menu,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Type,
  Users,
  X,
} from "lucide-react";
import { Department } from "@/types/board";
import { ROLE_META } from "@/data/initialData";
import { useWorkspace } from "@/components/WorkspaceProvider";
import EmojiPickerButton from "@/components/EmojiPickerButton";

export default function DepartmentsPage() {
  const {
    departments,
    setDepartments,
    currentUser,
    refreshWorkspace,
    users,
    sidebarCollapsed,
    setSidebarCollapsed,
    confirm,
  } = useWorkspace();
  const isAdmin = currentUser?.role === "admin";

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🏢");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const openCreateModal = () => {
    setError(null);
    setName("");
    setIcon("🏢");
    setShowCreateModal(true);
  };

  const filteredDepartments = departments.filter((d) =>
    d.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, icon, color: "gray" }),
      });
      const data = (await res.json()) as { department?: Department; error?: string };
      if (!res.ok || !data.department) {
        setError(data.error || "Không thể tạo phòng ban.");
        return;
      }
      setDepartments((prev) => [...prev, data.department!]);
      await refreshWorkspace();
      setName("");
      setIcon("🏢");
      setShowCreateModal(false);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveName = async (dept: Department) => {
    const trimmed = editName.trim();
    setEditingId(null);
    if (!trimmed || trimmed === dept.name) return;
    const res = await fetch(`/api/departments/${dept.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const data = (await res.json()) as { department?: Department };
    if (res.ok && data.department) {
      setDepartments((prev) =>
        prev.map((d) => (d.id === dept.id ? data.department! : d))
      );
      await refreshWorkspace();
    }
  };

  const handleDelete = async (deptId: string) => {
    const target = departments.find((d) => d.id === deptId);
    const memberCount = users.filter((u) => u.departmentId === deptId).length;
    const ok = await confirm({
      title: `Xóa phòng "${target?.name ?? ""}"?`,
      description:
        memberCount > 0
          ? `Phòng ban này đang có ${memberCount} nhân sự. Sau khi xóa, nhân sự sẽ chuyển về trạng thái chưa gắn phòng ban.`
          : "Phòng ban này sẽ bị xóa vĩnh viễn.",
      confirmText: "Xóa phòng ban",
      variant: "danger",
    });
    if (!ok) return;

    setError(null);
    const res = await fetch(`/api/departments/${deptId}`, { method: "DELETE" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setError(data.error || "Không thể xóa phòng ban.");
      return;
    }
    setDepartments((prev) => prev.filter((d) => d.id !== deptId));
    await refreshWorkspace();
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
          <Building2 className="h-4 w-4 shrink-0 text-[#2383e2]" />
          <span className="truncate font-medium text-[var(--foreground)]">
            Quản lý Phòng ban
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--notion-muted)]">
          <span>{departments.length} phòng ban</span>
          <Link
            href="/staff"
            className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          >
            Nhân sự ({users.length})
          </Link>
          <Link
            href="/"
            className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          >
            Về Bảng việc
          </Link>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-7 sm:px-10">
        <div className="mx-auto max-w-[1160px]">
          {/* Notion Page Title */}
          <div className="mb-6 flex items-center gap-3">
            <span className="text-[32px] leading-none select-none">🏢</span>
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-[var(--foreground)]">
                Quản lý Phòng ban
              </h1>
              <p className="mt-0.5 text-[13px] text-[var(--notion-muted)]">
                Cơ sở dữ liệu phòng ban phối hợp trong công ty và nhân sự trực thuộc.
              </p>
            </div>
          </div>

          {error && !showCreateModal && (
            <div className="mb-4 rounded-md bg-[#fdebec] px-3 py-2 text-[12.5px] text-[#b83743] dark:bg-[#3d2124] dark:text-[#eb7f89]">
              {error}
            </div>
          )}

          {/* Notion Database Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1">
              <div className="inline-flex items-center gap-1.5 border-b-2 border-[var(--foreground)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--foreground)]">
                <Table2 className="h-3.5 w-3.5" />
                Bảng phòng ban
                <span className="ml-0.5 text-[11.5px] text-[var(--notion-muted)] tabular-nums">
                  {departments.length}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--notion-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm..."
                  className="h-7 w-44 rounded-md border border-transparent bg-transparent pl-8 pr-2 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none transition-colors hover:bg-[var(--notion-hover)] focus:border-[var(--notion-border)] focus:bg-[var(--background)]"
                />
              </div>

              {isAdmin && <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[#2383e2] px-2.5 text-[12.5px] font-medium text-white hover:bg-[#1b6ec2]"
              >
                <Plus className="h-3.5 w-3.5" />
                Mới
              </button>}
            </div>
          </div>

          {/* Notion Data Table */}
          <div className="overflow-x-auto border-t border-[var(--notion-border)]">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--notion-border)] text-[12px] font-normal text-[var(--notion-muted)]">
                  <th className="w-[260px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Type className="h-3.5 w-3.5 opacity-70" />
                      Tên phòng ban
                    </span>
                  </th>
                  <th className="border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 opacity-70" />
                      Nhân sự trực thuộc
                    </span>
                  </th>
                  <th className="w-[100px] px-3 py-2 text-right font-normal">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredDepartments.length === 0 ? (
                  <tr className="border-b border-[var(--notion-border)]">
                    <td
                      colSpan={3}
                      className="px-3 py-6 text-center text-[12.5px] text-[var(--notion-muted)]"
                    >
                      {departments.length === 0
                        ? "Chưa có phòng ban nào. Bấm \"+ Mới\" hoặc hàng bên dưới để tạo phòng ban đầu tiên."
                        : `Không tìm thấy phòng ban phù hợp với "${searchQuery}".`}
                    </td>
                  </tr>
                ) : (
                  filteredDepartments.map((dept) => {
                    const deptUsers = users.filter((u) => u.departmentId === dept.id);
                    const isEditing = editingId === dept.id;

                    return (
                      <tr
                        key={dept.id}
                        className="group border-b border-[var(--notion-border)] transition-colors hover:bg-[var(--notion-hover)]/45"
                      >
                        <td className="border-r border-[var(--notion-border)] px-3 py-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="shrink-0 text-[15px]">{dept.icon}</span>
                            {isEditing ? (
                              <div className="flex items-center gap-1 min-w-0 flex-1">
                                <input
                                  autoFocus
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") handleSaveName(dept);
                                    if (e.key === "Escape") setEditingId(null);
                                  }}
                                  onBlur={() => handleSaveName(dept)}
                                  className="w-full rounded border border-[#2383e2] bg-[var(--background)] px-1.5 py-0.5 text-[13px] font-medium text-[var(--foreground)] outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveName(dept)}
                                  className="rounded p-0.5 text-[#2383e2] hover:bg-[var(--notion-hover)]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span
                                onDoubleClick={() => {
                                  if (!isAdmin) return;
                                  setEditingId(dept.id);
                                  setEditName(dept.name);
                                }}
                                title={isAdmin ? "Nhấp đúp để đổi tên" : undefined}
                                className="truncate font-medium text-[var(--foreground)]"
                              >
                                {dept.name}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="border-r border-[var(--notion-border)] px-3 py-1.5">
                          {deptUsers.length === 0 ? (
                            <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--notion-muted)]">
                              <span>Chưa có nhân sự</span>
                              <Link
                                href="/staff"
                                className="opacity-0 transition-opacity group-hover:opacity-100 text-[11.5px] text-[#2383e2] hover:underline"
                              >
                                + Phân bổ
                              </Link>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {deptUsers.map((u) => (
                                <span
                                  key={u.id}
                                  title={`${u.name} (${ROLE_META[u.role].label})`}
                                  className="inline-flex items-center gap-1 rounded bg-[var(--notion-hover)] px-2 py-0.5 text-[11.5px] text-[var(--foreground)]"
                                >
                                  <span className="font-medium">{u.name}</span>
                                  {u.title && (
                                    <span className="text-[10.5px] text-[var(--notion-muted)]">
                                      · {u.title}
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-1.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {isAdmin && !isEditing && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(dept.id);
                                  setEditName(dept.name);
                                }}
                                title="Đổi tên phòng"
                                className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isAdmin && departments.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDelete(dept.id)}
                                title="Xóa phòng ban"
                                className="rounded p-1 text-[var(--notion-muted)] hover:bg-[#fdebec] hover:text-[#e03e3e] dark:hover:bg-[#3d2124]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}

                {/* Notion "+ New" bottom row */}
                {isAdmin && <tr className="border-b border-[var(--notion-border)]">
                  <td colSpan={3} className="p-0">
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="flex w-full items-center gap-1.5 px-3 py-2 text-[12.5px] text-[var(--notion-muted)] transition-colors hover:bg-[var(--notion-hover)]/50 hover:text-[var(--foreground)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Thêm phòng ban mới
                    </button>
                  </td>
                </tr>}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Create Department Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] rounded-xl border border-[var(--notion-border)] bg-[var(--background)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--notion-border)] pb-3">
              <div className="flex items-center gap-2 text-[15px] font-semibold">
                <Building2 className="h-4 w-4 text-[#2383e2]" />
                Thêm phòng ban mới
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-md p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              {error && (
                <div className="rounded-lg bg-[#fdebec] px-3 py-2 text-[12.5px] text-[#b83743] dark:bg-[#3d2124] dark:text-[#eb7f89]">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                  Tên phòng ban
                </label>
                <input
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Phòng Kết cấu, Phòng Kế toán..."
                  className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] outline-none focus:border-[#2383e2]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                  Biểu tượng
                </label>
                <EmojiPickerButton
                  value={icon}
                  onChange={(emoji) => setIcon(emoji)}
                  className="w-full"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg px-3.5 py-1.5 text-[13px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-1.5 rounded-lg bg-[#2383e2] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#1b6ec2] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  {submitting ? "Đang tạo..." : "Tạo phòng ban"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

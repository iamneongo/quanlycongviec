"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Building2,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Menu,
  Pencil,
  Plus,
  Search,
  Shield,
  Table2,
  Trash2,
  Type,
  Unlock,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Department, StaffUser, TagColor, UserRole } from "@/types/board";
import { ROLE_META, TAG_COLOR_STYLES } from "@/data/initialData";
import { useWorkspace } from "@/components/WorkspaceProvider";
import CustomSelect from "@/components/CustomSelect";

export default function StaffPage() {
  const {
    users,
    setUsers,
    departments,
    setDepartments,
    refreshWorkspace,
    currentUser,
    setCurrentUser,
    sidebarCollapsed,
    setSidebarCollapsed,
    confirm,
  } = useWorkspace();

  const isAdmin = currentUser?.role === "admin";
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "all">("all");

  const [employeeCode, setEmployeeCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("123456");
  const [role, setRole] = useState<UserRole>("member");
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const quickCreateDepartment = async (
    deptName: string
  ): Promise<Department | null> => {
    const colors: TagColor[] = [
      "blue",
      "purple",
      "amber",
      "green",
      "pink",
      "gray",
      "red",
    ];
    const color = colors[departments.length % colors.length];
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: deptName, icon: "🏢", color }),
      });
      const data = (await res.json()) as {
        department?: Department;
        error?: string;
      };
      if (!res.ok || !data.department) {
        setError(data.error || "Không thể tạo phòng ban.");
        return null;
      }
      setDepartments((prev) => [...prev, data.department!]);
      await refreshWorkspace();
      return data.department;
    } catch {
      setError("Lỗi kết nối máy chủ.");
      return null;
    }
  };

  const openCreateModal = () => {
    if (!isAdmin) return;
    setError(null);
    setEditingUser(null);
    const nextCode = `NV${String(users.length + 1).padStart(3, "0")}`;
    setEmployeeCode(nextCode);
    setName("");
    setEmail("");
    setPassword("123456");
    setTitle("");
    setRole("member");
    setDepartmentId(departments[0]?.id ?? "");
    setShowCreateModal(true);
  };

  const openEditModal = (u: StaffUser) => {
    if (!isAdmin) return;
    setError(null);
    setEditingUser(u);
    setEmployeeCode(u.employeeCode);
    setName(u.name);
    setEmail(u.email ?? "");
    setPassword("");
    setTitle(u.title ?? "");
    setRole(u.role);
    setDepartmentId(u.departmentId ?? "");
    setShowCreateModal(true);
  };

  const [resetPwdUserId, setResetPwdUserId] = useState<string | null>(null);
  const [newPwdDraft, setNewPwdDraft] = useState("");

  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === "all" || u.role === roleFilter;
      const matchesQuery =
        !q ||
        u.employeeCode.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, searchQuery, roleFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      if (editingUser) {
        const res = await fetch(`/api/users/${editingUser.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employeeCode,
            name,
            email,
            role,
            departmentId: departmentId || null,
            title,
            ...(password.trim() ? { password: password.trim() } : {}),
          }),
        });
        const data = (await res.json()) as { user?: StaffUser; error?: string };
        if (!res.ok || !data.user) {
          setError(data.error || "Không thể cập nhật tài khoản.");
          return;
        }
        setUsers((prev) =>
          prev.map((u) => (u.id === editingUser.id ? data.user! : u))
        );
        if (editingUser.id === currentUser?.id) {
          setCurrentUser(data.user);
        }
        setSuccessMsg(
          `Đã cập nhật tài khoản ${data.user.name} (Mã NV: ${data.user.employeeCode})`
        );
        setEditingUser(null);
        setShowCreateModal(false);
        return;
      }

      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeCode,
          name,
          email,
          password,
          role,
          departmentId: departmentId || departments[0]?.id || undefined,
          title,
        }),
      });
      const data = (await res.json()) as { user?: StaffUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || "Không thể tạo tài khoản.");
        return;
      }
      setUsers((prev) => [...prev, data.user!]);
      setSuccessMsg(
        `Đã cấp tài khoản cho ${data.user.name} (Mã NV: ${data.user.employeeCode})`
      );
      setEmployeeCode("");
      setName("");
      setEmail("");
      setPassword("123456");
      setTitle("");
      setRole("member");
      setShowCreateModal(false);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeRole = async (u: StaffUser, nextRole: UserRole) => {
    if (nextRole === u.role) return;
    const ok = await confirm({
      title: "Thay đổi vai trò nhân sự?",
      description: `Đổi vai trò của "${u.name}" từ ${ROLE_META[u.role].label} sang ${ROLE_META[nextRole].label}?`,
      confirmText: "Đổi vai trò",
      variant: "primary",
    });
    if (!ok) return;

    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const data = (await res.json()) as { user?: StaffUser };
    if (res.ok && data.user) {
      setUsers((prev) => prev.map((x) => (x.id === u.id ? data.user! : x)));
    }
  };

  const handleChangeDepartment = async (u: StaffUser, nextDeptId: string) => {
    if ((u.departmentId ?? "") === nextDeptId) return;
    const nextDept = deptMap.get(nextDeptId);
    const ok = await confirm({
      title: "Chuyển phòng ban?",
      description: `Chuyển "${u.name}" sang ${
        nextDept ? `phòng "${nextDept.name}"` : "trạng thái chưa gắn phòng ban"
      }?`,
      confirmText: "Chuyển phòng",
      variant: "primary",
    });
    if (!ok) return;

    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ departmentId: nextDeptId || null }),
    });
    const data = (await res.json()) as { user?: StaffUser };
    if (res.ok && data.user) {
      setUsers((prev) => prev.map((x) => (x.id === u.id ? data.user! : x)));
    }
  };

  const handleToggleActive = async (u: StaffUser) => {
    const ok = await confirm({
      title: u.active ? "Tạm khóa tài khoản?" : "Mở khóa tài khoản?",
      description: u.active
        ? `Tài khoản "${u.name}" (${u.email}) sẽ không thể đăng nhập cho đến khi được mở khóa.`
        : `Cho phép tài khoản "${u.name}" (${u.email}) đăng nhập trở lại?`,
      confirmText: u.active ? "Tạm khóa" : "Mở khóa",
      variant: u.active ? "danger" : "primary",
    });
    if (!ok) return;

    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !u.active }),
    });
    const data = (await res.json()) as { user?: StaffUser };
    if (res.ok && data.user) {
      setUsers((prev) => prev.map((x) => (x.id === u.id ? data.user! : x)));
    }
  };

  const handleResetPassword = async (e: React.FormEvent, userId: string) => {
    e.preventDefault();
    if (!newPwdDraft.trim()) {
      setError("Vui lòng nhập mật khẩu mới.");
      return;
    }
    const target = users.find((x) => x.id === userId);
    const ok = await confirm({
      title: "Đặt lại mật khẩu?",
      description: `Cập nhật mật khẩu mới cho tài khoản "${target?.name ?? ""}"?`,
      confirmText: "Lưu mật khẩu",
      variant: "primary",
    });
    if (!ok) return;

    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPwdDraft.trim() }),
      });
      const data = (await res.json()) as { user?: StaffUser; error?: string };
      if (!res.ok) {
        setError(data.error || "Không thể cập nhật mật khẩu.");
        return;
      }
      setResetPwdUserId(null);
      setNewPwdDraft("");
      setSuccessMsg(
        `Đã cập nhật mật khẩu mới cho "${target?.name ?? ""}".`
      );
    } catch {
      setError("Lỗi kết nối máy chủ khi cập nhật mật khẩu.");
    }
  };

  const handleDelete = async (userId: string) => {
    const target = users.find((x) => x.id === userId);
    const ok = await confirm({
      title: "Xóa tài khoản nhân sự?",
      description: `Tài khoản "${target?.name ?? ""}" (${target?.email ?? ""}) sẽ bị xóa vĩnh viễn khỏi hệ thống.`,
      confirmText: "Xóa tài khoản",
      variant: "danger",
    });
    if (!ok) return;

    const res = await fetch(`/api/users/${userId}`, { method: "DELETE" });
    if (res.ok) {
      setUsers((prev) => prev.filter((x) => x.id !== userId));
    }
  };

  const adminCount = users.filter((u) => u.role === "admin").length;
  const memberCount = users.filter((u) => u.role === "member").length;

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
          <Users className="h-4 w-4 shrink-0 text-[#2383e2]" />
          <span className="truncate font-medium text-[var(--foreground)]">
            Nhân sự &amp; Cấp tài khoản
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--notion-muted)]">
          <span>{users.length} nhân sự</span>
          <Link
            href="/departments"
            className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          >
            Phòng ban ({departments.length})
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
        <div className="mx-auto max-w-[1200px]">
          {/* Notion Page Title */}
          <div className="mb-6 flex items-center gap-3">
            <span className="text-[32px] leading-none select-none">👥</span>
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-[var(--foreground)]">
                Nhân sự &amp; Cấp tài khoản
              </h1>
              <p className="mt-0.5 text-[13px] text-[var(--notion-muted)]">
                Cơ sở dữ liệu nhân sự, phân bổ phòng ban và tài khoản đăng nhập hệ thống.
              </p>
            </div>
          </div>

          {error && !showCreateModal && (
            <div className="mb-4 rounded-md bg-[#fdebec] px-3 py-2 text-[12.5px] text-[#b83743] dark:bg-[#3d2124] dark:text-[#eb7f89]">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="mb-4 flex items-center justify-between rounded-md bg-[#edf3ec] px-3 py-2 text-[12.5px] text-[#2c6b41] dark:bg-[#1f3326] dark:text-[#6cc28a]">
              <span>{successMsg}</span>
              <button
                type="button"
                onClick={() => setSuccessMsg(null)}
                className="ml-3 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Notion Database Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex flex-wrap items-center gap-1">
              <div className="inline-flex items-center gap-1.5 border-b-2 border-[var(--foreground)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--foreground)]">
                <Table2 className="h-3.5 w-3.5" />
                Danh sách nhân sự
                <span className="ml-0.5 text-[11.5px] text-[var(--notion-muted)] tabular-nums">
                  {users.length}
                </span>
              </div>

              <div className="ml-2 hidden h-4 w-[1px] bg-[var(--notion-border)] sm:block" />

              <div className="flex flex-wrap items-center gap-0.5 sm:ml-1">
                {(["all", "admin", "member"] as const).map((r) => {
                  const count =
                    r === "all"
                      ? users.length
                      : r === "admin"
                      ? adminCount
                      : memberCount;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`rounded-md px-2 py-1 text-[12px] transition-colors ${
                        roleFilter === r
                          ? "bg-[var(--notion-hover)] font-medium text-[var(--foreground)]"
                          : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]/60"
                      }`}
                    >
                      {r === "all"
                        ? "Tất cả"
                        : `${ROLE_META[r].icon} ${ROLE_META[r].label}`}
                      <span className="ml-1 text-[11px] opacity-70 tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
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

              {isAdmin && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[#2383e2] px-2.5 text-[12.5px] font-medium text-white hover:bg-[#1b6ec2]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Mới
                </button>
              )}
            </div>
          </div>

          {/* Notion Data Table */}
          <div className="overflow-x-auto border-t border-[var(--notion-border)]">
            <table className="w-full min-w-[940px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--notion-border)] text-[12px] font-normal text-[var(--notion-muted)]">
                  <th className="w-[110px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Hash className="h-3.5 w-3.5 opacity-70" />
                      Mã NV
                    </span>
                  </th>
                  <th className="w-[200px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Type className="h-3.5 w-3.5 opacity-70" />
                      Họ và tên
                    </span>
                  </th>
                  <th className="w-[150px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 opacity-70" />
                      Chức vụ
                    </span>
                  </th>
                  <th className="w-[200px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 opacity-70" />
                      Email
                    </span>
                  </th>
                  <th className="w-[170px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 opacity-70" />
                      Phòng ban
                    </span>
                  </th>
                  <th className="w-[140px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                    <span className="inline-flex items-center gap-1.5">
                      <Shield className="h-3.5 w-3.5 opacity-70" />
                      Vai trò
                    </span>
                  </th>
                  <th className="w-[110px] px-3 py-2 text-right font-normal">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr className="border-b border-[var(--notion-border)]">
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-[12.5px] text-[var(--notion-muted)]"
                    >
                      {users.length === 0
                        ? "Chưa có nhân sự nào. Bấm \"+ Mới\" hoặc hàng bên dưới để cấp tài khoản đầu tiên."
                        : "Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại."}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const roleMeta = ROLE_META[u.role];
                    const dept = u.departmentId
                      ? deptMap.get(u.departmentId)
                      : undefined;
                    const isSelf = u.id === currentUser?.id;

                    return (
                      <tr
                        key={u.id}
                        className={`border-b border-[var(--notion-border)] transition-colors hover:bg-[var(--notion-hover)]/45 ${
                          !u.active ? "opacity-55" : ""
                        }`}
                      >
                        <td className="border-r border-[var(--notion-border)] px-3 py-1.5 font-mono text-[12px] font-semibold text-[var(--foreground)]">
                          {u.employeeCode || "—"}
                        </td>
                        <td className="border-r border-[var(--notion-border)] px-3 py-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--notion-hover)] text-[10px] font-semibold">
                              {u.name
                                .split(" ")
                                .map((w) => w[0])
                                .slice(-2)
                                .join("")
                                .toUpperCase()}
                            </div>
                            <span className="truncate font-medium text-[var(--foreground)]">
                              {u.name}
                            </span>
                            {isSelf && (
                              <span className="shrink-0 rounded bg-[#2383e2]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#2383e2]">
                                Bạn
                              </span>
                            )}
                            {!u.active && (
                              <span className="shrink-0 rounded bg-[#fdebec] px-1.5 py-0.5 text-[10px] font-medium text-[#b83743] dark:bg-[#3d2124] dark:text-[#eb7f89]">
                                Khóa
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="border-r border-[var(--notion-border)] px-3 py-1.5 text-[var(--notion-muted)]">
                          <span className="truncate block">
                            {u.title || "—"}
                          </span>
                        </td>

                        <td className="border-r border-[var(--notion-border)] px-3 py-1.5 text-[12.5px] text-[var(--notion-muted)]">
                          <span className="truncate block">{u.email || "—"}</span>
                        </td>

                        <td className="border-r border-[var(--notion-border)] px-2 py-1">
                          <CustomSelect
                            value={u.departmentId ?? ""}
                            disabled={!isAdmin}
                            searchable
                            searchPlaceholder="Tìm phòng ban..."
                            onChange={(val) => handleChangeDepartment(u, val)}
                            onQuickCreate={async (deptName) => {
                              const created = await quickCreateDepartment(deptName);
                              if (created) {
                                await handleChangeDepartment(u, created.id);
                              }
                            }}
                            quickCreatePlaceholder="Tên phòng ban mới..."
                            quickCreateButtonLabel="Tạo phòng ban"
                            options={[
                              { value: "", label: "Chưa gắn phòng ban" },
                              ...departments.map((d) => ({
                                value: d.id,
                                label: `${d.icon} ${d.name}`,
                                badgeClass: TAG_COLOR_STYLES[d.color],
                              })),
                            ]}
                            className={`border-transparent px-2 py-0.5 text-[11.5px] font-medium ${
                              dept
                                ? TAG_COLOR_STYLES[dept.color]
                                : TAG_COLOR_STYLES.gray
                            }`}
                          />
                        </td>

                        <td className="border-r border-[var(--notion-border)] px-2 py-1">
                          <CustomSelect
                            value={u.role}
                            disabled={!isAdmin}
                            searchable={false}
                            onChange={(val) =>
                              handleChangeRole(u, val as UserRole)
                            }
                            options={[
                              { value: "admin", label: "🛡️ Quản trị" },
                              { value: "member", label: "👤 Thành viên" },
                            ]}
                            className={`border-transparent px-2 py-0.5 text-[11.5px] font-medium ${roleMeta.badge}`}
                          />
                        </td>

                        <td className="px-3 py-1 text-right">
                          {isAdmin ? (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Chỉnh sửa tài khoản"
                              className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {resetPwdUserId === u.id ? (
                              <form
                                onSubmit={(e) => handleResetPassword(e, u.id)}
                                className="flex items-center gap-1"
                              >
                                <input
                                  autoFocus
                                  value={newPwdDraft}
                                  onChange={(e) => setNewPwdDraft(e.target.value)}
                                  placeholder="Mật khẩu mới..."
                                  className="w-24 rounded border border-[#2383e2] bg-transparent px-1.5 py-0.5 text-[11.5px] outline-none"
                                />
                                <button
                                  type="submit"
                                  className="rounded bg-[#2383e2] px-1.5 py-0.5 text-[11px] font-medium text-white"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetPwdUserId(null)}
                                  className="rounded px-1 py-0.5 text-[11px] text-[var(--notion-muted)]"
                                >
                                  Hủy
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setResetPwdUserId(u.id);
                                  setNewPwdDraft("");
                                }}
                                title="Đặt lại mật khẩu"
                                className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              title={
                                u.active
                                  ? "Tạm khóa tài khoản"
                                  : "Mở khóa tài khoản"
                              }
                              className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                            >
                              {u.active ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5 text-[#448361]" />
                              )}
                            </button>

                            {!isSelf && users.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDelete(u.id)}
                                title="Xóa tài khoản"
                                className="rounded p-1 text-[var(--notion-muted)] hover:bg-[#fdebec] hover:text-[#e03e3e] dark:hover:bg-[#3d2124]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          ) : (
                            <span className="text-[11px] text-[var(--notion-muted)]">
                              Chỉ xem
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}

                {/* Notion "+ New" bottom row */}
                {isAdmin && (
                <tr className="border-b border-[var(--notion-border)]">
                  <td colSpan={7} className="p-0">
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="flex w-full items-center gap-1.5 px-3 py-2 text-[12.5px] text-[var(--notion-muted)] transition-colors hover:bg-[var(--notion-hover)]/50 hover:text-[var(--foreground)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Cấp tài khoản mới
                    </button>
                  </td>
                </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Create Staff Account Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] rounded-xl border border-[var(--notion-border)] bg-[var(--background)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--notion-border)] pb-3">
              <div className="flex items-center gap-2 text-[15px] font-semibold">
                {editingUser ? (
                  <Pencil className="h-4 w-4 text-[#2383e2]" />
                ) : (
                  <UserPlus className="h-4 w-4 text-[#2383e2]" />
                )}
                {editingUser
                  ? `Chỉnh sửa tài khoản (${editingUser.employeeCode})`
                  : "Cấp tài khoản nhân sự mới"}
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                    Mã nhân viên (dùng để đăng nhập) *
                  </label>
                  <input
                    autoFocus
                    required
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="VD: NV001"
                    className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] uppercase placeholder:normal-case outline-none focus:border-[#2383e2]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                    Họ và tên *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: KTS. Hải Nam"
                    className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] outline-none focus:border-[#2383e2]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                    Chức vụ
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: KTS Nội thất"
                    className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] outline-none focus:border-[#2383e2]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                    Email (tùy chọn)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ten@congty.vn"
                    className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] outline-none focus:border-[#2383e2]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                    Phòng ban
                  </label>
                  <CustomSelect
                    value={departmentId || departments[0]?.id || ""}
                    searchable
                    searchPlaceholder="Tìm phòng ban..."
                    placeholder="Chọn phòng ban..."
                    emptyText="Chưa có phòng ban nào"
                    onChange={(val) => setDepartmentId(val)}
                    onQuickCreate={async (deptName) => {
                      const created = await quickCreateDepartment(deptName);
                      if (created) {
                        setDepartmentId(created.id);
                      }
                    }}
                    quickCreatePlaceholder="Tên phòng ban mới..."
                    quickCreateButtonLabel="Tạo phòng ban"
                    options={departments.map((d) => ({
                      value: d.id,
                      label: `${d.icon} ${d.name}`,
                    }))}
                    className="w-full rounded-lg py-2 text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                    Vai trò
                  </label>
                  <CustomSelect
                    value={role}
                    searchable={false}
                    onChange={(val) => setRole(val as UserRole)}
                    options={[
                      { value: "member", label: "👤 Thành viên" },
                      { value: "admin", label: "🛡️ Quản trị" },
                    ]}
                    className="w-full rounded-lg py-2 text-[13px]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--notion-muted)]">
                  {editingUser
                    ? "Mật khẩu mới (bỏ trống nếu giữ nguyên)"
                    : "Mật khẩu cấp ban đầu *"}
                </label>
                <input
                  required={!editingUser}
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    editingUser
                      ? "Để trống nếu không đổi mật khẩu..."
                      : "Nhập mật khẩu..."
                  }
                  className="w-full rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] outline-none focus:border-[#2383e2]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingUser(null);
                  }}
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
                  {submitting
                    ? "Đang lưu..."
                    : editingUser
                    ? "Lưu thay đổi"
                    : "Cấp tài khoản"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

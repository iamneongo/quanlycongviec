"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AppNotification,
  Board,
  CreateBoardInput,
  Department,
  NotificationType,
  StaffUser,
} from "@/types/board";
import { WorkspaceSyncGuard } from "@/lib/workspaceSync";
import { Sidebar } from "@/components/Sidebar";
import { ConfirmDialog, ConfirmOptions } from "@/components/ConfirmDialog";
import { Database, Loader2 } from "lucide-react";

interface WorkspaceContextValue {
  departments: Department[];
  boards: Board[];
  users: StaffUser[];
  currentUser: StaffUser | null;
  activeBoardId: string;
  syncStatus: "loading" | "saving" | "saved" | "error";
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveBoardId: (id: string) => void;
  setBoards: (updater: Board[] | ((prev: Board[]) => Board[])) => void;
  setDepartments: React.Dispatch<React.SetStateAction<Department[]>>;
  setUsers: React.Dispatch<React.SetStateAction<StaffUser[]>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<StaffUser | null>>;
  handleCreateProject: (input: CreateBoardInput) => void;
  handleDeleteBoard: (boardId: string) => void;
  handleLogout: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  notifications: AppNotification[];
  notifyUsers: (
    items: {
      recipientName: string;
      type: NotificationType;
      title: string;
      message: string;
      boardId?: string;
      taskId?: string;
    }[]
  ) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return ctx;
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [boards, setBoardsState] = useState<Board[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [activeBoardId, setActiveBoardId] = useState<string>("");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveBlocked, setSaveBlocked] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "loading" | "saving" | "saved" | "error"
  >("loading");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toastNotif, setToastNotif] = useState<AppNotification | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmResult = useCallback(
    (ok: boolean) => {
      if (confirmState) {
        confirmState.resolve(ok);
        setConfirmState(null);
      }
    },
    [confirmState]
  );

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const revisionRef = useRef<number | null>(null);
  const boardsRef = useRef<Board[]>([]);
  const saveBlockedRef = useRef(false);
  const saveEpochRef = useRef(0);
  const syncGuardRef = useRef(new WorkspaceSyncGuard());
  const backgroundRefreshRef = useRef<Promise<void> | null>(null);

  const fetchAll = useCallback(async () => {
    setSyncStatus("loading");
    setLoadError(null);
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (!meRes.ok) throw new Error("Không thể xác minh phiên đăng nhập.");
      const me = (await meRes.json()) as { user: StaffUser | null };
      if (!me.user) {
        setCurrentUser(null);
        setLoaded(true);
        router.replace("/login");
        return;
      }
      const wsRes = await fetch("/api/workspace", { cache: "no-store" });
      if (!wsRes.ok) throw new Error("Không thể tải dữ liệu từ hệ thống.");
      const data = (await wsRes.json()) as {
        departments: Department[];
        boards: Board[];
        users?: StaffUser[];
        revision: number;
      };
      const params = new URLSearchParams(window.location.search);
      const requestedBoard = params.get("board");
      const initialBoardId =
        requestedBoard && data.boards?.some((b) => b.id === requestedBoard)
          ? requestedBoard
          : data.boards?.[0]?.id ?? "";

      setDepartments(data.departments ?? []);
      setBoardsState(data.boards ?? []);
      boardsRef.current = data.boards ?? [];
      revisionRef.current = data.revision;
      syncGuardRef.current.reset();
      saveEpochRef.current += 1;
      saveBlockedRef.current = false;
      setSaveBlocked(false);
      setSaveError(null);
      setUsers(data.users ?? []);
      setActiveBoardId((prev) =>
        prev && data.boards?.some((b) => b.id === prev) ? prev : initialBoardId
      );

      setCurrentUser(me.user);
      setLoaded(true);
      setSyncStatus("saved");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ.");
      setSyncStatus("error");
    }
  }, [router]);

  useEffect(() => {
    const timer = setTimeout(() => void fetchAll(), 0);
    return () => clearTimeout(timer);
  }, [fetchAll]);

  const persistWorkspace = useCallback(
    (nextDepartments: Department[], nextBoards: Board[]) => {
      if (saveBlockedRef.current) return;
      const saveEpoch = saveEpochRef.current;
      const editVersion = syncGuardRef.current.edit();
      setSyncStatus("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        saveChainRef.current = saveChainRef.current.then(async () => {
          if (saveBlockedRef.current || saveEpoch !== saveEpochRef.current || revisionRef.current === null) return;
          const res = await fetch("/api/workspace", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              departments: nextDepartments,
              boards: nextBoards,
              revision: revisionRef.current,
            }),
          });
          if (res.status === 409) {
            saveBlockedRef.current = true;
            saveEpochRef.current += 1;
            setSaveBlocked(true);
            setSaveError("Dữ liệu đã thay đổi ở phiên khác. Sao chép nội dung cần giữ, rồi tải dữ liệu mới.");
            setSyncStatus("error");
            return;
          }
          if (!res.ok) {
            const result = (await res.json()) as { error?: string };
            throw new Error(result.error || "Không thể lưu dữ liệu.");
          }
          const result = (await res.json()) as { revision: number };
          revisionRef.current = result.revision;
          syncGuardRef.current.saved(editVersion);
          setSaveError(null);
          setSyncStatus(syncGuardRef.current.dirty ? "saving" : "saved");
        }).catch((error) => {
          setSaveError(error instanceof Error ? error.message : "Không thể lưu dữ liệu.");
          setSyncStatus("error");
        });
      }, 150);
    },
    []
  );

  const setBoards = useCallback(
    (updater: Board[] | ((prev: Board[]) => Board[])) => {
      const next = typeof updater === "function" ? updater(boardsRef.current) : updater;
      boardsRef.current = next;
      setBoardsState(next);
      persistWorkspace(departments, next);
    },
    [departments, persistWorkspace]
  );

  // Poll without changing loading state or remounting an open task editor.
  const refreshInBackground = useCallback((): Promise<void> => {
    if (backgroundRefreshRef.current) return backgroundRefreshRef.current;
    if (saveBlockedRef.current || syncGuardRef.current.dirty || revisionRef.current === null) {
      return Promise.resolve();
    }
    const version = syncGuardRef.current.capture();
    const epoch = saveEpochRef.current;
    const request = (async () => {
      try {
        const res = await fetch("/api/workspace", { cache: "no-store" });
        if (res.status === 401) { router.replace("/login"); return; }
        if (!res.ok) return;
        const data = await res.json() as {
          boards: Board[]; departments: Department[]; users?: StaffUser[]; revision: number;
        };
        if (saveBlockedRef.current || epoch !== saveEpochRef.current ||
            !syncGuardRef.current.canApply(version) || data.revision === revisionRef.current) return;
        boardsRef.current = data.boards;
        revisionRef.current = data.revision;
        setBoardsState(data.boards);
        setDepartments(data.departments);
        setUsers(data.users ?? []);
        const requested = new URLSearchParams(window.location.search).get("board");
        setActiveBoardId(prev => data.boards.some(b => b.id === requested) ? requested! :
          data.boards.some(b => b.id === prev) ? prev : data.boards[0]?.id ?? "");
      } catch {
        // Preserve the current screen during temporary network failures; retry on next poll/focus.
      }
    })();
    backgroundRefreshRef.current = request;
    void request.finally(() => {
      if (backgroundRefreshRef.current === request) backgroundRefreshRef.current = null;
    });
    return request;
  }, [router]);

  const waitForSaves = useCallback(async () => {
    while (saveTimerRef.current) await new Promise(resolve => setTimeout(resolve, 180));
    await saveChainRef.current;
    return !saveBlockedRef.current && !syncGuardRef.current.dirty;
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (await waitForSaves()) await fetchAll();
  }, [fetchAll, waitForSaves]);

  useEffect(() => {
    if (!loaded || !currentUser) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void refreshInBackground();
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loaded, currentUser, refreshInBackground]);

  const openNotification = useCallback(async (n: AppNotification) => {
    if (!n.boardId && n.taskId?.startsWith("quick-")) {
      router.push(`/quick-tasks?task=${encodeURIComponent(n.taskId)}`);
      window.dispatchEvent(new CustomEvent("open-quick-task", { detail: n.taskId }));
    } else if (n.boardId) {
      if (await waitForSaves()) await refreshInBackground();
      setActiveBoardId(n.boardId);
      router.push(`/?board=${encodeURIComponent(n.boardId)}${n.taskId ? `&task=${encodeURIComponent(n.taskId)}` : ""}`);
      if (pathname === "/" && n.taskId) {
        window.dispatchEvent(new CustomEvent("open-workspace-task", { detail: n.taskId }));
      }
    } else {
      router.push(`/notifications?id=${encodeURIComponent(n.id)}`);
    }
  }, [pathname, router, waitForSaves, refreshInBackground]);

  const handleCreateProject = useCallback(
    (input: CreateBoardInput) => {
      const ts = Date.now();
      const defaultDeptId = departments[0]?.id ?? "";
      const newBoard: Board = {
        id: `board-${ts}`,
        departmentId: input.kind === "outsource" ? "" : input.departmentId || defaultDeptId,
        partnerName: input.partnerName,
        partnerType: input.partnerType,
        kind: input.kind ?? "construction",
        lifecycleStatus: input.lifecycleStatus ?? "in_progress",
        icon: input.kind === "department" ? "🏢" : input.kind === "outsource" ? "🤝" : "🏗️",
        title: input.title,
        description: input.kind && input.kind !== "construction" ? "Quản lý công việc của nhóm." : "Quản lý công việc, tiến độ và hồ sơ của công trình.",
        clientName: input.clientName,
        location: input.location,
        projectStatus: "survey",
        projectLead: currentUser?.name,
        columns: [
          { id: `col-${ts}-1`, title: "Chờ xử lý", color: "gray" },
          { id: `col-${ts}-2`, title: "Đang thực hiện", color: "blue" },
          { id: `col-${ts}-3`, title: !input.kind || input.kind === "construction" ? "Chờ duyệt CĐT" : "Chờ duyệt", color: "amber" },
          { id: `col-${ts}-4`, title: "Hoàn thành", color: "green" },
        ],
        timelineSteps: [],
        tasks: [],
      };
      setBoards((prev) => [...prev, newBoard]);
      setActiveBoardId(newBoard.id);
      if (pathname !== "/") {
        router.push(`/?board=${newBoard.id}`);
      }
    },
    [departments, currentUser, pathname, router, setBoards]
  );

  const handleDeleteBoard = useCallback(
    async (boardId: string) => {
      if (boards.length <= 1) return;
      const target = boards.find((b) => b.id === boardId);
      if (target?.tasks.some(task => !currentUser || task.createdById !== currentUser.id)) {
        await confirm({ title: "Không thể xóa bảng việc", description: "Bảng chứa công việc do người khác tạo. Chỉ người tạo được xóa công việc của họ.", confirmText: "Đã hiểu" });
        return;
      }
      const ok = await confirm({
        title: "Xóa công trình?",
        description: `Công trình "${target?.title ?? ""}" và toàn bộ ${
          target?.tasks.length ?? 0
        } công việc bên trong sẽ chuyển vào Thùng rác và có thể khôi phục trong 30 ngày.`,
        confirmText: "Xóa công trình",
        variant: "danger",
      });
      if (!ok) return;

      const remaining = boards.filter((b) => b.id !== boardId);
      setBoards(remaining);
      if (activeBoardId === boardId) {
        setActiveBoardId(remaining[0]?.id ?? "");
      }
    },
    [boards, activeBoardId, setBoards, confirm, currentUser]
  );

  const handleLogout = useCallback(async () => {
    const ok = await confirm({
      title: "Đăng xuất tài khoản?",
      description: "Bạn sẽ thoát khỏi phiên đăng nhập hiện tại.",
      confirmText: "Đăng xuất",
      variant: "primary",
    });
    if (!ok) return;

    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    window.location.href = "/login";
  }, [confirm]);

  useEffect(() => {
    if (loaded && !currentUser) {
      router.replace("/login");
    }
  }, [loaded, currentUser, router]);

  const fetchNotifications = useCallback(async (showToastOnNew = false) => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: AppNotification[] };
      const list = data.notifications ?? [];
      if (showToastOnNew) {
        const newestUnread = list.find(
          (n) => !n.read && !seenNotifIdsRef.current.has(n.id)
        );
        if (newestUnread) {
          setToastNotif(newestUnread);
          void refreshInBackground();
        }
      }
      for (const n of list) {
        seenNotifIdsRef.current.add(n.id);
      }
      setNotifications(list);
    } catch {
      // ignore polling errors
    }
  }, [refreshInBackground]);

  useEffect(() => {
    if (!loaded || !currentUser) return;
    const initTimer = setTimeout(() => {
      void fetchNotifications(false);
    }, 50);
    const poll = setInterval(() => {
      void fetchNotifications(true);
    }, 15000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(poll);
    };
  }, [loaded, currentUser, fetchNotifications]);

  useEffect(() => {
    if (!toastNotif) return;
    const t = setTimeout(() => setToastNotif(null), 5000);
    return () => clearTimeout(t);
  }, [toastNotif]);

  const notifyUsers = useCallback(
    async (
      items: {
        recipientName: string;
        type: NotificationType;
        title: string;
        message: string;
        boardId?: string;
        taskId?: string;
      }[]
    ) => {
      if (items.length === 0) return;
      try {
        if (!(await waitForSaves())) return;
        await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });
      } catch {
        // best-effort notification
      }
    },
    [waitForSaves]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      // ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
    } catch {
      // ignore
    }
  }, []);

  const activeRoute: "board" | "staff" | "departments" | "reports" | "notifications" | "quick-tasks" | "trash" | "assistant" =
    pathname.startsWith("/assistant") ? "assistant" : pathname.startsWith("/trash") ? "trash" : pathname.startsWith("/quick-tasks")
      ? "quick-tasks"
      : pathname.startsWith("/notifications")
      ? "notifications"
      : pathname.startsWith("/reports")
      ? "reports"
      : pathname.startsWith("/staff")
      ? "staff"
      : pathname.startsWith("/departments")
      ? "departments"
      : "board";

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      departments,
      boards,
      users,
      currentUser,
      activeBoardId,
      syncStatus,
      sidebarCollapsed,
      setSidebarCollapsed,
      setActiveBoardId,
      setBoards,
      setDepartments,
      setUsers,
      setCurrentUser,
      handleCreateProject,
      handleDeleteBoard,
      handleLogout,
      refreshWorkspace,
      confirm,
      notifications,
      notifyUsers,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      departments,
      boards,
      users,
      currentUser,
      activeBoardId,
      syncStatus,
      sidebarCollapsed,
      setBoards,
      handleCreateProject,
      handleDeleteBoard,
      handleLogout,
      refreshWorkspace,
      confirm,
      notifications,
      notifyUsers,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  if (!loaded || !currentUser) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[var(--background)] text-[var(--foreground)]">
        {loadError ? (
          <>
            <Database className="h-8 w-8 text-[#e03e3e]" />
            <p className="text-[14px] font-medium">{loadError}</p>
            <button
              type="button"
              onClick={fetchAll}
              className="rounded-lg bg-[#2383e2] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1b6ec2]"
            >
              Thử kết nối lại
            </button>
          </>
        ) : (
          <>
            <Loader2 className="h-7 w-7 animate-spin text-[#2383e2]" />
            <p className="text-[13.5px] text-[var(--notion-muted)]">
              {!loaded
                ? "Đang tải dữ liệu..."
                : "Đang chuyển đến trang đăng nhập..."}
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <WorkspaceContext.Provider value={value}>
      <div data-workspace-shell data-workspace-page={activeRoute} className="flex h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
        {saveError && (
          <div role="alert" className="fixed bottom-4 right-4 z-[100] max-w-sm rounded-lg border border-red-300 bg-white p-4 text-sm text-red-800 shadow-xl dark:bg-[#2b2020] dark:text-red-200">
            <p>{saveError}</p>
            {saveBlocked && (
              <button type="button" className="mt-2 font-semibold underline" onClick={async () => {
                const ok = await confirm({
                  title: "Tải dữ liệu mới?",
                  description: "Các thay đổi chưa lưu trên màn hình này sẽ bị bỏ. Hãy sao chép nội dung cần giữ trước khi tiếp tục.",
                  confirmText: "Tải dữ liệu mới",
                  variant: "danger",
                });
                if (ok) void fetchAll();
              }}>
                Tải dữ liệu mới
              </button>
            )}
          </div>
        )}
        <Sidebar
          boards={boards}
          departments={departments}
          activeBoardId={activeBoardId}
          activeRoute={activeRoute}
          collapsed={sidebarCollapsed}
          currentUser={currentUser}
          staffCount={users.length}
          departmentCount={departments.length}
          onToggleCollapse={() => setSidebarCollapsed(true)}
          onSelectBoard={(boardId) => {
            setActiveBoardId(boardId);
            if (pathname !== "/") {
              router.push(`/?board=${boardId}`);
            }
          }}
          onCreateProject={currentUser.role === "admin" ? handleCreateProject : undefined}
          onDeleteBoard={currentUser.role === "admin" ? handleDeleteBoard : undefined}
          onLogout={handleLogout}
          notifications={notifications}
          onMarkNotificationRead={(id) => void markNotificationRead(id)}
          onMarkAllNotificationsRead={() => void markAllNotificationsRead()}
          onOpenNotification={(n) => void openNotification(n)}
        />
        <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {children}
        </div>
      </div>

      {toastNotif && (
        <div
          onClick={() => {
            void markNotificationRead(toastNotif.id);
            const target = toastNotif;
            setToastNotif(null);
            void openNotification(target);
          }}
          className="fixed bottom-4 right-4 z-[110] w-[330px] cursor-pointer rounded-xl border border-[#2383e2]/40 bg-[var(--background)] p-3.5 shadow-2xl transition-all hover:border-[#2383e2]"
        >
          <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#2383e2]">
            <span>🔔 {toastNotif.title}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setToastNotif(null);
              }}
              className="text-[var(--notion-muted)] hover:text-[var(--foreground)]"
            >
              ✕
            </button>
          </div>
          <p className="mt-1 text-[12.5px] text-[var(--foreground)]">
            {toastNotif.message}
          </p>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmState)}
        options={
          confirmState?.options ?? {
            title: "",
            description: "",
          }
        }
        onConfirm={() => handleConfirmResult(true)}
        onCancel={() => handleConfirmResult(false)}
      />
    </WorkspaceContext.Provider>
  );
}

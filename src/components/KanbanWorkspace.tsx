"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { assigneeNames, holderNames } from "@/lib/assignees";
import BoardSettings from "@/components/BoardSettings";
import CustomSelect from "@/components/CustomSelect";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import {
  CheckCircle2,
  Database,
  Filter,
  GitBranch,
  Kanban,
  List,
  Loader2,
  Menu,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  Board,
  Column,
  ColumnColor,
  Priority,
  Task,
} from "@/types/board";
import {
  PRIORITY_META,
  TAG_COLOR_STYLES,
} from "@/data/initialData";
import { BoardColumn } from "@/components/BoardColumn";
import { TaskCard } from "@/components/TaskCard";
import { TaskModal } from "@/components/TaskModal";
import { ListView } from "@/components/ListView";
import { TimelineView } from "@/components/TimelineView";
import { TourGuide } from "@/components/TourGuide";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { isTaskVisibleToUser } from "@/lib/taskMetrics";
import { taskDescriptionPlainText } from "@/lib/taskDescription";
import { isTaskCreator } from "@/lib/taskPermissions";
import { useLinkedTaskSelection } from "@/lib/useLinkedTaskSelection";

export function KanbanWorkspace() {
  const {
    departments,
    boards,
    users,
    currentUser,
    activeBoardId,
    syncStatus,
    sidebarCollapsed,
    setSidebarCollapsed,
    setBoards,
    handleCreateProject,
    confirm,
    notifyUsers,
  } = useWorkspace();

  const [emptyProjectTitle, setEmptyProjectTitle] = useState("");

  const [viewMode, setViewMode] = useState<"board" | "list" | "timeline">("board");
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all">("all");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourForceHandoffOpen, setTourForceHandoffOpen] = useState(false);

  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [activeColumn, setActiveColumn] = useState<Column | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useLinkedTaskSelection();
  React.useEffect(() => {
    const openTask = (event: Event) => setSelectedTaskId((event as CustomEvent<string>).detail);
    window.addEventListener("open-workspace-task", openTask);
    return () => window.removeEventListener("open-workspace-task", openTask);
  }, [setSelectedTaskId]);
  const [timelineTaskId, setTimelineTaskId] = useState<string | null>(null);

  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnTitle, setNewColumnTitle] = useState("");

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? boards[0],
    [boards, activeBoardId]
  );
  const canManageBoard = currentUser?.role === "admin";

  const activeDepartment = useMemo(
    () =>
      activeBoard
        ? departments.find((d) => d.id === activeBoard.departmentId)
        : undefined,
    [departments, activeBoard]
  );

  const updateActiveBoard = (updater: (board: Board) => Board) => {
    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoard.id ? updater(b) : b))
    );
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const filteredTasks = useMemo(() => {
    if (!activeBoard) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeBoard.tasks.filter((task) => {
      if (!isTaskVisibleToUser(task, currentUser)) return false;
      const matchesPriority =
        priorityFilter === "all" || task.priority === priorityFilter;
      const activeHandoff =
        task.handoffs?.find((h) => !h.completedAt) ??
        task.handoffs?.[task.handoffs.length - 1];
      const holderName = activeHandoff?.assignee || task.assignee || task.sponsor;
      const holderDeptId = holderName
        ? users.find((u) => u.name === holderName)?.departmentId
        : undefined;
      const taskDeptId = activeHandoff?.departmentId ?? task.departmentId ?? holderDeptId;
      const matchesDept =
        departmentFilter === "all" || taskDeptId === departmentFilter || holderNames(task).some(name=>users.some(user=>user.name===name&&user.departmentId===departmentFilter));
      const matchesQuery =
        !q ||
        task.title.toLowerCase().includes(q) ||
        taskDescriptionPlainText(task.description).toLowerCase().includes(q) ||
        task.tags.some((t) => t.label.toLowerCase().includes(q)) ||
        assigneeNames(task).some(name=>name.toLowerCase().includes(q));
      return matchesPriority && matchesDept && matchesQuery;
    });
  }, [activeBoard, currentUser, users, searchQuery, priorityFilter, departmentFilter]);

  const columnIds = useMemo(
    () => (activeBoard ? activeBoard.columns.map((c) => c.id) : []),
    [activeBoard]
  );

  const selectedTask = useMemo(
    () =>
      activeBoard
        ? activeBoard.tasks.find((t) => t.id === selectedTaskId) ?? null
        : null,
    [activeBoard, selectedTaskId]
  );

  // Drag handlers
  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const type = active.data.current?.type;
    if (type === "Task") {
      setActiveTask(active.data.current?.task as Task);
    } else if (type === "Column") {
      setActiveColumn(active.data.current?.column as Column);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const prevTaskSnapshot = activeTask;
    setActiveTask(null);
    setActiveColumn(null);

    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const activeType = active.data.current?.type;

    if (activeType === "Task" && prevTaskSnapshot) {
      if (!activeBoard || !isTaskCreator(prevTaskSnapshot, currentUser)) return;
      const overType = over.data.current?.type;
      const targetColumnId = overType === "Task"
        ? (over.data.current?.task as Task | undefined)?.columnId
        : overType === "Column" ? overId : undefined;
      if (!targetColumnId) return;
      if (targetColumnId === prevTaskSnapshot.columnId) {
        if (overType === "Task" && activeId !== overId) {
          updateActiveBoard((board) => {
            const oldIndex = board.tasks.findIndex((task) => task.id === activeId);
            const newIndex = board.tasks.findIndex((task) => task.id === overId);
            return oldIndex < 0 || newIndex < 0
              ? board
              : { ...board, tasks: arrayMove(board.tasks, oldIndex, newIndex) };
          });
        }
        return;
      }

      const fromCol = activeBoard.columns.find((col) => col.id === prevTaskSnapshot.columnId);
      const toCol = activeBoard.columns.find((col) => col.id === targetColumnId);
      if (!toCol) return;
      const ok = await confirm({
        title: "Đổi trạng thái công việc?",
        description: `Chuyển "${prevTaskSnapshot.title}" từ "${fromCol?.title ?? ""}" sang "${toCol.title}"?`,
        confirmText: "Xác nhận thay đổi",
        variant: "primary",
      });
      if (!ok) return;

      const actor = currentUser?.name || "Thành viên";
      updateActiveBoard((board) => {
        const activeIndex = board.tasks.findIndex((task) => task.id === activeId);
        if (activeIndex < 0) return board;
        const currentTask = board.tasks[activeIndex];
        const currentHandoff = (currentTask.handoffs ?? []).find((h) => !h.completedAt);
        const entry = {
          id: `hist-${Date.now()}`,
          action: "status_changed" as const,
          actor,
          detail: `Kéo chuyển trạng thái từ "${fromCol?.title ?? ""}" → "${toCol.title}"`,
          stepCode: currentHandoff?.stepCode ?? "Khởi tạo",
          createdAt: new Date().toISOString(),
        };
        const updated = [...board.tasks];
        updated[activeIndex] = {
          ...currentTask,
          columnId: targetColumnId,
          history: [...(currentTask.history ?? []), entry],
        };
        const targetIndex = overType === "Task"
          ? updated.findIndex((task) => task.id === overId)
          : updated.length - 1;
        return { ...board, tasks: arrayMove(updated, activeIndex, Math.max(0, targetIndex)) };
      });

      const recipients = Array.from(new Set(
        [...assigneeNames(prevTaskSnapshot), prevTaskSnapshot.sponsor, prevTaskSnapshot.createdBy]
          .filter((name): name is string => Boolean(name && name !== actor))
      ));
      if (recipients.length > 0) {
        void notifyUsers(recipients.map((recipientName) => ({
          recipientName,
          type: "status_changed",
          title: "Đổi trạng thái công việc",
          message: `${actor} đã chuyển "${prevTaskSnapshot.title}" từ "${fromCol?.title ?? ""}" sang "${toCol.title}".`,
          boardId: activeBoard.id,
          taskId: prevTaskSnapshot.id,
        })));
      }
      return;
    }

    if (activeId === overId) return;

    if (activeType === "Column") {
      updateActiveBoard((board) => {
        const oldIndex = board.columns.findIndex((c) => c.id === activeId);
        const newIndex = board.columns.findIndex((c) => c.id === overId);
        if (oldIndex === -1 || newIndex === -1) return board;
        return {
          ...board,
          columns: arrayMove(board.columns, oldIndex, newIndex),
        };
      });
    }
  };

  // Task CRUD
  const handleQuickAddTask = (columnId: string, title: string, description: string) => {
    const now = new Date().toISOString();
    const actor = currentUser?.name || "Thành viên";
    const newTask: Task = {
      id: `task-${Date.now()}`,
      columnId,
      title,
      description,
      priority: "medium",
      tags: [],
      subtasks: [],
      history: [
        {
          id: `hist-${Date.now()}`,
          action: "created",
          actor,
          detail: `Tạo mới công việc "${title}"`,
          createdAt: now,
        },
      ],
      sponsor: currentUser?.name,
      createdBy: currentUser?.name,
      createdById: currentUser?.id,
      createdAt: now,
    };
    updateActiveBoard((board) => ({
      ...board,
      tasks: [...board.tasks, newTask],
    }));
  };

  const handleCreateTopTask = () => {
    const firstCol = activeBoard.columns[0];
    if (!firstCol) return;
    const now = new Date().toISOString();
    const actor = currentUser?.name || "Thành viên";
    const newTask: Task = {
      id: `task-${Date.now()}`,
      columnId: firstCol.id,
      title: "Công việc mới",
      description: "",
      priority: "medium",
      tags: [],
      subtasks: [],
      history: [
        {
          id: `hist-${Date.now()}`,
          action: "created",
          actor,
          detail: `Tạo mới công việc`,
          createdAt: now,
        },
      ],
      sponsor: currentUser?.name,
      createdBy: currentUser?.name,
      createdById: currentUser?.id,
      createdAt: now,
    };
    updateActiveBoard((board) => ({
      ...board,
      tasks: [newTask, ...board.tasks],
    }));
    setSelectedTaskId(newTask.id);
  };

  const handleUpdateTask = (updatedTask: Task) => {
    const prevTask = activeBoard?.tasks.find((t) => t.id === updatedTask.id);
    updateActiveBoard((board) => ({
      ...board,
      tasks: board.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
    }));

    if (!prevTask || !activeBoard) return;
    const actor = currentUser?.name || "Thành viên";
    const items: Parameters<typeof notifyUsers>[0] = [];
    const pushUnique = (
      recipientName: string | undefined,
      type: Parameters<typeof notifyUsers>[0][number]["type"],
      title: string,
      message: string
    ) => {
      if (!recipientName || recipientName === actor) return;
      if (
        items.some(
          (it) => it.recipientName === recipientName && it.type === type
        )
      ) {
        return;
      }
      items.push({
        recipientName,
        type,
        title,
        message,
        boardId: activeBoard.id,
        taskId: updatedTask.id,
      });
    };

    const prevHandoffs = prevTask.handoffs ?? [];
    const nextHandoffs = updatedTask.handoffs ?? [];

    // 1. New handoff / revision
    if (nextHandoffs.length > prevHandoffs.length) {
      const newStep = nextHandoffs[nextHandoffs.length - 1];
      const prevClosed =
        nextHandoffs.length >= 2 ? nextHandoffs[nextHandoffs.length - 2] : undefined;
      const isRevision = prevClosed?.kind === "revision";
      for(const recipient of assigneeNames(newStep)) pushUnique(
        recipient,
        isRevision ? "revision" : "handoff",
        isRevision ? "Yêu cầu chỉnh sửa" : "Bạn được chuyển giao việc",
        `${actor} đã ${isRevision ? "yêu cầu chỉnh sửa" : "chuyển tiếp"} ${newStep.stepCode} ("${updatedTask.title}") cho bạn — hãy bấm Nhận việc.`
      );
      if (updatedTask.sponsor && updatedTask.sponsor !== newStep.assignee) {
        pushUnique(
          updatedTask.sponsor,
          isRevision ? "revision" : "handoff",
          "Cập nhật chuyển tiếp",
          `${actor} đã ${isRevision ? "yêu cầu sửa" : "chuyển tiếp"} ${newStep.stepCode} ("${updatedTask.title}") cho ${assigneeNames(newStep).join(", ")}.`
        );
      }
    } else {
      // 2. Accepted task ("Nhận việc")
      const acceptedStep = nextHandoffs.find(
        (h, idx) => h.acceptedAt && !prevHandoffs[idx]?.acceptedAt
      );
      if (acceptedStep) {
        for (const target of [
          acceptedStep.handedOffBy,
          updatedTask.sponsor,
          updatedTask.createdBy,
        ]) {
          pushUnique(
            target,
            "accepted",
            "Đã nhận việc",
            `${actor} đã bấm Nhận việc ở chặng ${acceptedStep.stepCode} ("${updatedTask.title}").`
          );
        }
      }

      // 3. Direct assignee / sponsor change
      for(const recipient of assigneeNames(updatedTask).filter(name=>!assigneeNames(prevTask).includes(name))) {
        pushUnique(
          recipient,
          "assigned",
          "Được giao công việc",
          `${actor} đã giao công việc "${updatedTask.title}" cho bạn.`
        );
      }
      if (prevTask.sponsor !== updatedTask.sponsor && updatedTask.sponsor) {
        pushUnique(
          updatedTask.sponsor,
          "assigned",
          "Được chỉ định Chủ trì",
          `${actor} đã chỉ định bạn làm Chủ trì công việc "${updatedTask.title}".`
        );
      }
    }

    // 4. Completed ("Chốt xong")
    if (updatedTask.completedAt && !prevTask.completedAt) {
      const allParticipants = [
        ...assigneeNames(updatedTask),
        updatedTask.sponsor,
        updatedTask.createdBy,
        ...nextHandoffs.flatMap(assigneeNames),
        ...nextHandoffs.map((h) => h.handedOffBy),
      ];
      for (const target of allParticipants) {
        pushUnique(
          target,
          "completed",
          "Công việc đã hoàn thành",
          `${actor} đã chốt hoàn thành công việc "${updatedTask.title}".`
        );
      }
    } else if (prevTask.columnId !== updatedTask.columnId) {
      // 5. Status column change
      const toCol = activeBoard.columns.find((c) => c.id === updatedTask.columnId);
      for (const target of [
        ...assigneeNames(updatedTask),
        updatedTask.sponsor,
        updatedTask.createdBy,
      ]) {
        pushUnique(
          target,
          "status_changed",
          "Đổi trạng thái công việc",
          `${actor} đã chuyển "${updatedTask.title}" sang "${toCol?.title ?? ""}".`
        );
      }
    }

    // 6. File uploaded directly in Folder & Tài liệu
    const prevDocsCount = (prevTask.documents ?? []).length;
    const nextDocsCount = (updatedTask.documents ?? []).length;
    if (nextDocsCount > prevDocsCount && nextHandoffs.length === prevHandoffs.length) {
      const latestDoc = (updatedTask.documents ?? [])[nextDocsCount - 1];
      for (const target of [...assigneeNames(updatedTask), updatedTask.sponsor]) {
        pushUnique(
          target,
          "file_uploaded",
          "Có tài liệu mới",
          `${actor} đã tải lên "${latestDoc?.name ?? "tài liệu"}" trong "${updatedTask.title}".`
        );
      }
    }

    if (items.length > 0) {
      void notifyUsers(items);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const target = activeBoard.tasks.find((t) => t.id === taskId);
    if (!target || !isTaskCreator(target, currentUser)) return;
    const ok = await confirm({
      title: "Xóa công việc?",
      description: `Công việc "${target?.title ?? ""}" cùng tài liệu và lịch sử sẽ chuyển vào Thùng rác, có thể khôi phục trong 30 ngày.`,
      confirmText: "Xóa công việc",
      variant: "danger",
    });
    if (!ok) return;

    if (target && activeBoard) {
      const actor = currentUser?.name || "Thành viên";
      const recipients = Array.from(
        new Set(
          [...assigneeNames(target), target.sponsor, target.createdBy].filter(
            (n): n is string => Boolean(n && n !== actor)
          )
        )
      );
      if (recipients.length > 0) {
        void notifyUsers(
          recipients.map((recipientName) => ({
            recipientName,
            type: "deleted",
            title: "Công việc đã bị xóa",
            message: `${actor} đã xóa công việc "${target.title}".`,
            boardId: activeBoard.id,
          }))
        );
      }
    }

    updateActiveBoard((board) => ({
      ...board,
      tasks: board.tasks.filter((t) => t.id !== taskId),
    }));
    setSelectedTaskId(null);
  };

  // Column CRUD
  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newColumnTitle.trim();
    if (!title) {
      setIsAddingColumn(false);
      return;
    }
    const newCol: Column = {
      id: `col-${Date.now()}`,
      title,
      color: "gray",
    };
    updateActiveBoard((board) => ({
      ...board,
      columns: [...board.columns, newCol],
    }));
    setNewColumnTitle("");
    setIsAddingColumn(false);
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    updateActiveBoard((board) => ({
      ...board,
      columns: board.columns.map((c) =>
        c.id === columnId ? { ...c, title } : c
      ),
    }));
  };

  const handleChangeColumnColor = (columnId: string, color: ColumnColor) => {
    updateActiveBoard((board) => ({
      ...board,
      columns: board.columns.map((c) =>
        c.id === columnId ? { ...c, color } : c
      ),
    }));
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (activeBoard.tasks.some(task => task.columnId === columnId && !isTaskCreator(task, currentUser))) {
      await confirm({ title: "Không thể xóa cột", description: "Cột chứa công việc do người khác tạo. Chỉ người tạo được xóa công việc của họ.", confirmText: "Đã hiểu" });
      return;
    }
    const col = activeBoard.columns.find((c) => c.id === columnId);
    const taskCount = activeBoard.tasks.filter(
      (t) => t.columnId === columnId
    ).length;
    const ok = await confirm({
      title: `Xóa cột "${col?.title ?? ""}"?`,
      description:
        taskCount > 0
          ? `Cột này đang chứa ${taskCount} công việc. Nếu xóa cột, toàn bộ công việc trong cột cũng sẽ bị xóa.`
          : "Cột này sẽ bị xóa khỏi bảng công việc.",
      confirmText: "Xóa cột",
      variant: "danger",
    });
    if (!ok) return;

    updateActiveBoard((board) => ({
      ...board,
      columns: board.columns.filter((c) => c.id !== columnId),
      tasks: board.tasks.filter((t) => t.columnId !== columnId),
    }));
  };

  if (!activeBoard) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <div className="w-full max-w-[460px] rounded-2xl border border-[var(--notion-border)] bg-[var(--notion-card)] p-7 shadow-xs">
          <div className="text-[36px] leading-none">🏗️</div>
          <h2 className="mt-3 text-[20px] font-bold text-[var(--foreground)]">
            Hệ thống đang trống
          </h2>
          <p className="mt-1.5 text-[13.5px] text-[var(--notion-muted)]">
            Bắt đầu bằng cách tạo <strong>Công trình đầu tiên</strong>, hoặc vào{" "}
            <Link href="/departments" className="text-[#2383e2] hover:underline">
              Quản lý Phòng ban
            </Link>{" "}
            &amp;{" "}
            <Link href="/staff" className="text-[#2383e2] hover:underline">
              Nhân sự
            </Link>{" "}
            để thiết lập đội ngũ.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!emptyProjectTitle.trim()) return;
              handleCreateProject({ title: emptyProjectTitle.trim() });
              setEmptyProjectTitle("");
            }}
            className="mt-5 flex items-center gap-2"
          >
            <input
              autoFocus
              required
              value={emptyProjectTitle}
              onChange={(e) => setEmptyProjectTitle(e.target.value)}
              placeholder="Nhập tên công trình đầu tiên..."
              className="flex-1 rounded-lg border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13.5px] outline-none focus:border-[#2383e2]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#2383e2] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#1b6ec2]"
            >
              Tạo ngay
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Notion Breadcrumb Bar */}
        <header className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--notion-border)] px-4">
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
            {activeDepartment && (
              <>
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] font-medium ${TAG_COLOR_STYLES[activeDepartment.color]}`}
                >
                  <span>{activeDepartment.icon}</span>
                  <span>{activeDepartment.name}</span>
                </span>
                <span className="text-[var(--notion-muted)]">/</span>
              </>
            )}
            <span className="text-[15px]">{activeBoard.icon}</span>
            <span className="truncate font-medium text-[var(--foreground)]">
              {activeBoard.title}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[12px] text-[var(--notion-muted)]">
            <span
              data-tour="db-sync-badge"
              title="Trạng thái lưu dữ liệu"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--notion-sidebar)] px-2 py-1 text-[11.5px] font-medium"
            >
              {syncStatus === "loading" || syncStatus === "saving" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-[#2383e2]" />
                  <span>{syncStatus === "loading" ? "Đang tải..." : "Đang lưu..."}</span>
                </>
              ) : syncStatus === "error" ? (
                <>
                  <Database className="h-3 w-3 text-[#e03e3e]" />
                  <span className="text-[#e03e3e]">Lỗi lưu dữ liệu</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3 w-3 text-[#448361]" />
                  <span>Đã lưu</span>
                </>
              )}
            </span>
            <span className="hidden sm:inline">
              {activeBoard.tasks.length} công việc
            </span>
            <Link
              href="/staff"
              className="flex items-center gap-1 rounded-md border border-[var(--notion-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
            >
              <Users className="h-3.5 w-3.5 text-[#2383e2]" />
              Nhân sự ({users.length})
            </Link>
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="flex items-center gap-1 rounded-md bg-[#2383e2]/10 px-2.5 py-1 text-[12px] font-semibold text-[#1d6b9c] hover:bg-[#2383e2]/20 dark:bg-[#1e3547] dark:text-[#79bdea]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Tour hướng dẫn
            </button>
          </div>
        </header>

        {/* Page Title & Toolbar */}
        <div className="shrink-0 px-6 pt-5 pb-3">
          <div className="flex items-start gap-3">
            <span className="text-[32px] leading-none select-none">
              {activeBoard.icon}
            </span>
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={activeBoard.title}
                readOnly={!canManageBoard}
                onChange={(e) =>
                  updateActiveBoard((b) => ({ ...b, title: e.target.value }))
                }
                className="w-full bg-transparent text-[26px] font-bold tracking-tight text-[var(--foreground)] outline-none"
              />
              <input
                type="text"
                value={activeBoard.description}
                readOnly={!canManageBoard}
                onChange={(e) =>
                  updateActiveBoard((b) => ({
                    ...b,
                    description: e.target.value,
                  }))
                }
                placeholder="Thêm mô tả cho bảng..."
                className="mt-0.5 w-full bg-transparent text-[13.5px] text-[var(--notion-muted)] outline-none"
              />
            </div>
          </div>

          <BoardSettings key={activeBoard.id} board={activeBoard} boards={boards} departments={departments} canEdit={canManageBoard} confirm={confirm} onSave={(patch) => updateActiveBoard((board) => ({ ...board, ...patch }))} />

          {/* Notion View Switcher + Search + Compact Filter + New Button */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--notion-border)] pb-3">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode("board")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  viewMode === "board"
                    ? "bg-[var(--notion-hover)] text-[var(--foreground)] font-semibold"
                    : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                }`}
              >
                <Kanban className="h-4 w-4" />
                Bảng việc
              </button>
              <button
                type="button"
                data-tour="timeline-tab"
                onClick={() => setViewMode("timeline")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  viewMode === "timeline"
                    ? "bg-[var(--notion-hover)] text-[var(--foreground)] font-semibold"
                    : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                }`}
              >
                <GitBranch className="h-4 w-4" />
                Tiến độ theo việc
              </button>
              <button
                type="button"
                data-tour="list-tab"
                onClick={() => setViewMode("list")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  viewMode === "list"
                    ? "bg-[var(--notion-hover)] text-[var(--foreground)] font-semibold"
                    : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                }`}
              >
                <List className="h-4 w-4" />
                Bảng tổng hợp
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div data-tour="search-filter" className="flex items-center gap-2">
                {/* Search */}
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--notion-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên việc, người làm..."
                    className="h-8 w-44 rounded-lg border border-[var(--notion-border)] bg-transparent pl-8 pr-7 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none focus:border-[#2383e2] sm:w-52"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 text-[var(--notion-muted)] hover:text-[var(--foreground)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Compact Filter Toggle */}
                {viewMode !== "timeline" && (
                  <button
                    type="button"
                    onClick={() => setShowFilters((p) => !p)}
                    className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors ${
                      showFilters ||
                      priorityFilter !== "all" ||
                      departmentFilter !== "all"
                        ? "border-[#2383e2]/50 bg-[#e7f3f8]/60 text-[#1d6b9c] dark:bg-[#1e3547] dark:text-[#79bdea]"
                        : "border-[var(--notion-border)] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    Lọc
                    {(priorityFilter !== "all" ||
                      departmentFilter !== "all") && (
                      <span className="rounded-full bg-[#2383e2] px-1.5 text-[10px] text-white">
                        {(priorityFilter !== "all" ? 1 : 0) +
                          (departmentFilter !== "all" ? 1 : 0)}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* New Task CTA */}
              <button
                type="button"
                data-tour="new-task-btn"
                onClick={handleCreateTopTask}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#2383e2] px-3.5 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-[#1b6ec2]"
              >
                <Plus className="h-4 w-4" />
                Tạo việc mới
              </button>
            </div>
          </div>

          {/* Expandable Filter Row */}
          {showFilters && viewMode !== "timeline" && (
            <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-lg bg-[var(--notion-sidebar)] px-3 py-2 text-[12.5px]">
              <span className="font-medium text-[var(--notion-muted)]">Lọc theo:</span>
              <CustomSelect
                value={departmentFilter}
                searchable
                searchPlaceholder="Tìm phòng ban..."
                onChange={(val) => setDepartmentFilter(val)}
                options={[
                  { value: "all", label: "Tất cả phòng ban" },
                  ...departments.map((d) => ({
                    value: d.id,
                    label: `${d.icon} ${d.name}`,
                  })),
                ]}
                className="py-1 text-[12.5px]"
              />
              <CustomSelect
                value={priorityFilter}
                searchable={false}
                onChange={(val) => setPriorityFilter(val as Priority | "all")}
                options={[
                  { value: "all", label: "Tất cả mức độ gấp" },
                  ...(Object.keys(PRIORITY_META) as Priority[]).map((p) => ({
                    value: p,
                    label: PRIORITY_META[p].label,
                    dotClass: PRIORITY_META[p].dot,
                  })),
                ]}
                className="py-1 text-[12.5px]"
              />
              {(priorityFilter !== "all" || departmentFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setPriorityFilter("all");
                    setDepartmentFilter("all");
                  }}
                  className="text-[12px] font-medium text-[#2383e2] hover:underline"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          )}
        </div>

        {/* Workspace Area */}
        {viewMode === "timeline" ? (
          <TimelineView
            tasks={filteredTasks}
            selectedTaskId={timelineTaskId}
            onSelectTaskId={setTimelineTaskId}
            columns={activeBoard.columns}
            departments={departments}
            onTaskClick={(task) => setSelectedTaskId(task.id)}
          />
        ) : viewMode === "list" ? (
          <ListView
            columns={activeBoard.columns}
            tasks={filteredTasks}
            onTaskClick={(task) => setSelectedTaskId(task.id)}
          />
        ) : (
          <div className="flex-1 overflow-auto px-6 pb-6 pt-2">
            <DndContext
              id="notion-kanban-dnd"
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div data-tour="board-columns" className="flex min-h-full items-start gap-4">
                <SortableContext
                  items={columnIds}
                  strategy={horizontalListSortingStrategy}
                >
                  {activeBoard.columns.map((column, colIdx) => {
                    const colTasks = filteredTasks.filter(
                      (t) => t.columnId === column.id
                    );
                    return (
                      <BoardColumn
                        key={column.id}
                        column={column}
                        tasks={colTasks}
                        canDragTask={(task) => isTaskCreator(task, currentUser)}
                        isFirstColumn={colIdx === 0}
                        canManageColumn={canManageBoard}
                        onTaskClick={(task) => setSelectedTaskId(task.id)}
                        onQuickAddTask={handleQuickAddTask}
                        onRenameColumn={handleRenameColumn}
                        onChangeColumnColor={handleChangeColumnColor}
                        onDeleteColumn={handleDeleteColumn}
                      />
                    );
                  })}
                </SortableContext>

                {/* Add New Column */}
                {canManageBoard && <div className="w-[272px] shrink-0">
                  {isAddingColumn ? (
                    <form
                      onSubmit={handleAddColumn}
                      className="rounded-xl border border-[#2383e2]/60 bg-[var(--notion-card)] p-2.5 shadow-sm"
                    >
                      <input
                        autoFocus
                        value={newColumnTitle}
                        onChange={(e) => setNewColumnTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setIsAddingColumn(false);
                            setNewColumnTitle("");
                          }
                        }}
                        placeholder="Tên cột mới..."
                        className="w-full bg-transparent text-[13px] font-medium text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none"
                      />
                      <div className="mt-2 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingColumn(false);
                            setNewColumnTitle("");
                          }}
                          className="rounded px-2 py-1 text-[12px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="rounded bg-[#2383e2] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#1b6ec2]"
                        >
                          Tạo cột
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsAddingColumn(true)}
                      className="flex w-full items-center gap-2 rounded-xl border border-dashed border-[var(--notion-border)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--notion-muted)] transition-colors hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                    >
                      <Plus className="h-4 w-4" />
                      Thêm cột mới
                    </button>
                  )}
                </div>}
              </div>

              <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
                {activeTask ? (
                  <TaskCard task={activeTask} isOverlay />
                ) : activeColumn ? (
                  <BoardColumn
                    column={activeColumn}
                    tasks={filteredTasks.filter(
                      (t) => t.columnId === activeColumn.id
                    )}
                    onTaskClick={() => {}}
                    onQuickAddTask={() => {}}
                    onRenameColumn={() => {}}
                    onChangeColumnColor={() => {}}
                    onDeleteColumn={() => {}}
                    isOverlay
                  />
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        )}
      </div>

      {/* Notion Side-Peek Task Drawer */}
      <TaskModal
        key={selectedTask?.id ?? "none"}
        task={selectedTask}
        columns={activeBoard.columns}
        departments={departments}
        users={users}
        currentUser={currentUser}
        currentUserName={currentUser?.name}
        defaultDepartmentId={activeBoard.departmentId}
        tourForceHandoffOpen={tourForceHandoffOpen}
        onRequestConfirm={confirm}
        onViewTimeline={(taskId) => {
          setTourForceHandoffOpen(false);
          setSelectedTaskId(null);
          setTimelineTaskId(taskId);
          setViewMode("timeline");
        }}
        onClose={() => {
          setTourForceHandoffOpen(false);
          setSelectedTaskId(null);
        }}
        onUpdate={handleUpdateTask}
        onDelete={handleDeleteTask}
      />

      {/* Interactive 8-Step Full-Flow Tour Guide */}
      {tourOpen && (
        <TourGuide
          open={tourOpen}
          onClose={() => {
            setTourOpen(false);
            setTourForceHandoffOpen(false);
            setSelectedTaskId(null);
            setViewMode("board");
          }}
          onBeforeStep={(stepId) => {
            const sampleTask =
              activeBoard.tasks.find((t) => (t.handoffs?.length ?? 0) > 0) ??
              activeBoard.tasks[0];

            if (stepId === "dept-sidebar") {
              setSidebarCollapsed(false);
              setSelectedTaskId(null);
              setTourForceHandoffOpen(false);
              setViewMode("board");
            } else if (stepId === "new-task" || stepId === "board-dnd") {
              setSelectedTaskId(null);
              setTourForceHandoffOpen(false);
              setViewMode("board");
            } else if (stepId === "open-task-handoff") {
              setViewMode("board");
              setTourForceHandoffOpen(false);
              if (sampleTask) setSelectedTaskId(sampleTask.id);
            } else if (stepId === "handoff-form-demo") {
              setViewMode("board");
              if (sampleTask) setSelectedTaskId(sampleTask.id);
              setTourForceHandoffOpen(true);
            } else if (stepId === "task-docs-checklist") {
              setViewMode("board");
              if (sampleTask) setSelectedTaskId(sampleTask.id);
              setTourForceHandoffOpen(false);
            } else if (stepId === "timeline-view-open") {
              setTourForceHandoffOpen(false);
              setSelectedTaskId(null);
              setViewMode("timeline");
            } else if (stepId === "list-view-open") {
              setTourForceHandoffOpen(false);
              setSelectedTaskId(null);
              setViewMode("list");
            } else if (stepId === "reports-view") {
              setSidebarCollapsed(false);
              setTourForceHandoffOpen(false);
              setSelectedTaskId(null);
              setViewMode("board");
            }
          }}
        />
      )}
    </>
  );
}

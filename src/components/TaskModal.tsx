"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  ArrowRightLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  FolderOpen,
  GitBranch,
  History,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  ShieldCheck,
  Tag as TagIcon,
  Trash2,
  UploadCloud,
  User,
  X,
} from "lucide-react";
import {
  Column,
  Department,
  DocumentItem,
  HandoffEntry,
  Priority,
  StaffUser,
  Subtask,
  Tag,
  TagColor,
  Task,
  TaskHistoryEntry,
} from "@/types/board";
import { ConfirmOptions } from "@/components/ConfirmDialog";
import CustomSelect from "@/components/CustomSelect";
import FilePreviewModal from "@/components/FilePreviewModal";
import TaskDescriptionEditor from "@/components/TaskDescriptionEditor";
import { assigneeNames, holderNames } from "@/lib/assignees";
import { isTaskCreator } from "@/lib/taskPermissions";
import { getInheritedDocuments, mergeHandoffDocuments } from "@/lib/handoffDocuments";
import {
  formatDuration,
  getStepDurations,
  getTaskDurations,
  getTaskRevisionCount,
} from "@/lib/taskMetrics";

const emptySubscribe = () => () => {};
const getClientMinuteMs = () => Math.floor(Date.now() / 60000) * 60000;
import {
  COLUMN_COLOR_STYLES,
  PRIORITY_META,
  TAG_COLOR_STYLES,
} from "@/data/initialData";

const TAG_COLOR_ORDER: TagColor[] = [
  "blue",
  "purple",
  "amber",
  "green",
  "pink",
  "gray",
  "red",
];

function getNextAlternatingTagColor(existingTags: Tag[]): TagColor {
  const usedColors = new Set(existingTags.map((t) => t.color));
  const lastColor = existingTags[existingTags.length - 1]?.color;
  return (
    TAG_COLOR_ORDER.find((c) => !usedColors.has(c)) ??
    TAG_COLOR_ORDER.find((c) => c !== lastColor) ??
    TAG_COLOR_ORDER[existingTags.length % TAG_COLOR_ORDER.length]
  );
}

interface TaskModalProps {
  task: Task | null;
  columns: Column[];
  departments?: Department[];
  users?: StaffUser[];
  currentUser?: StaffUser | null;
  currentUserName?: string;
  defaultDepartmentId?: string;
  tourForceHandoffOpen?: boolean;
  onRequestConfirm?: (options: ConfirmOptions) => Promise<boolean>;
  onViewTimeline?: (taskId: string) => void;
  onClose: () => void;
  onUpdate: (updatedTask: Task) => void;
  onDelete: (taskId: string) => void;
}

function createUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

type UploadProgress = {
  fileName: string;
  fileIndex: number;
  fileCount: number;
  percent: number;
  processing: boolean;
};

type UploadResponse = {
  name?: string;
  url?: string;
  size?: number;
  type?: DocumentItem["type"];
  error?: string;
};

type UploadedFile = UploadResponse & { name: string; url: string };

function uploadFileWithProgress(
  file: File,
  onProgress: (loadedFraction: number, processing: boolean) => void
): Promise<UploadedFile> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const fraction = Math.min(1, event.loaded / event.total);
        onProgress(fraction, fraction === 1);
      }
    };
    xhr.onerror = () => reject(new Error(`Không thể tải lên ${file.name}`));
    xhr.onload = () => {
      let data: UploadResponse;
      try {
        data = JSON.parse(xhr.responseText) as UploadResponse;
      } catch {
        reject(new Error(`Máy chủ trả về dữ liệu không hợp lệ cho ${file.name}`));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || !data.url || !data.name) {
        reject(new Error(data.error || `Không thể tải lên ${file.name}`));
        return;
      }
      resolve({ ...data, name: data.name, url: data.url });
    };
    xhr.send(formData);
  });
}

function UploadProgressView({ progress }: { progress: UploadProgress }) {
  return (
    <div className="w-full space-y-1.5 text-left" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-[12px] font-medium text-[#2383e2]">
        <span className="min-w-0 truncate">
          {progress.processing ? "Đang xử lý trên máy chủ" : "Đang tải tài liệu"} · {progress.fileIndex}/{progress.fileCount}: {progress.fileName}
        </span>
        <span className="shrink-0 tabular-nums">{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={`Tiến độ tải lên ${progress.fileName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className="h-2 overflow-hidden rounded-full bg-[#2383e2]/15"
      >
        <div
          className="h-full rounded-full bg-[#2383e2] transition-[width] duration-150"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
}

const WEEKDAYS_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDateVi(value?: string): string {
  return value ? value.split("-").reverse().join("/") : "Chưa đặt hạn";
}

function DueDateEditor({
  value,
  disabled,
  onSave,
}: {
  value?: string;
  disabled: boolean;
  onSave: (nextDate?: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const [month, setMonth] = useState(() => {
    const date = value ? new Date(`${value}T00:00:00`) : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const [saving, setSaving] = useState(false);
  const dateButtonRef = useRef<HTMLButtonElement>(null);
  const [calendarPosition, setCalendarPosition] = useState<{ top: number; left: number } | null>(null);

  const positionCalendar = useCallback(() => {
    const bounds = dateButtonRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const width = Math.min(280, window.innerWidth - 16);
    const height = 350;
    const below = bounds.bottom + 8;
    setCalendarPosition({
      top: below + height <= window.innerHeight ? below : Math.max(8, bounds.top - height - 8),
      left: Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8)),
    });
  }, []);

  useEffect(() => {
    if (!editing) return;
    const updatePosition = () => positionCalendar();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [editing, positionCalendar]);

  const startEditing = () => {
    if (disabled) return;
    setDraft(value ?? "");
    const date = value ? new Date(`${value}T00:00:00`) : new Date();
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    positionCalendar();
    setEditing(true);
  };

  const cancelEditing = () => {
    setDraft(value ?? "");
    setEditing(false);
  };

  const saveDate = async () => {
    if (saving) return;
    if (draft === (value ?? "")) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      if (await onSave(draft || undefined)) setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const firstWeekday = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = new Date();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={dateButtonRef}
          type="button"
          disabled={disabled || saving}
          onClick={() => { if (!editing) startEditing(); }}
          title={disabled ? "Chỉ người tạo công việc được đổi hạn chót" : "Chọn hạn chót"}
          aria-label={`Hạn chót: ${formatDateVi(editing ? draft : value)}. Mở lịch`}
          aria-expanded={editing}
          className="inline-flex min-w-[136px] items-center justify-between gap-2 rounded-md border border-[var(--notion-border)] bg-[var(--notion-card)] px-2.5 py-1 text-[12.5px] text-[var(--foreground)] hover:bg-[var(--notion-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{formatDateVi(editing ? draft : value)}</span>
          <Calendar className="h-3.5 w-3.5 text-[var(--notion-muted)]" />
        </button>
        {editing && (
          <>
            <button type="button" disabled={saving} onClick={() => void saveDate()} className="rounded-md bg-[#2383e2] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#1a70c9] disabled:opacity-60">Lưu</button>
            <button type="button" disabled={saving} onClick={cancelEditing} className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 text-[12px] hover:bg-[var(--notion-hover)] disabled:opacity-60">Hủy</button>
          </>
        )}
      </div>
      {editing && calendarPosition && createPortal(
        <div
          role="dialog"
          aria-label="Chọn hạn chót"
          onClick={(event) => event.stopPropagation()}
          style={{ top: calendarPosition.top, left: calendarPosition.left, width: "min(280px, calc(100vw - 16px))" }}
          className="fixed z-[100] max-h-[calc(100vh-16px)] overflow-y-auto rounded-lg border border-[var(--notion-border)] bg-[var(--notion-card)] p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Tháng trước" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded p-1 hover:bg-[var(--notion-hover)]"><ChevronLeft className="h-4 w-4" /></button>
            <span className="text-[13px] font-semibold">Tháng {month.getMonth() + 1} năm {month.getFullYear()}</span>
            <button type="button" aria-label="Tháng sau" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded p-1 hover:bg-[var(--notion-hover)]"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] text-[var(--notion-muted)]">
            {WEEKDAYS_VI.map((day) => <span key={day} className="py-1">{day}</span>)}
            {Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}
            {Array.from({ length: dayCount }, (_, index) => {
              const day = index + 1;
              const key = dateKey(month.getFullYear(), month.getMonth(), day);
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`${day} tháng ${month.getMonth() + 1} năm ${month.getFullYear()}`}
                  aria-pressed={draft === key}
                  onClick={() => setDraft(key)}
                  className={`h-8 rounded-md text-[12px] hover:bg-[var(--notion-hover)] ${draft === key ? "bg-[#2383e2] font-semibold text-white hover:bg-[#1a70c9]" : key === todayKey ? "font-semibold text-[#2383e2]" : "text-[var(--foreground)]"}`}
                >{day}</button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between border-t border-[var(--notion-border)] pt-2 text-[12px]">
            <button type="button" onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setDraft(todayKey); }} className="text-[#2383e2] hover:underline">Hôm nay</button>
            <button type="button" onClick={() => setDraft("")} className="text-[var(--notion-muted)] hover:underline">Không đặt hạn</button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function createHistoryEntry(
  action: TaskHistoryEntry["action"],
  actor: string,
  detail: string,
  stepCode?: string
): TaskHistoryEntry {
  return {
    id: createUniqueId("hist"),
    action,
    actor,
    detail,
    stepCode,
    createdAt: new Date().toISOString(),
  };
}

export function TaskModal({
  task,
  columns,
  departments = [],
  users = [],
  currentUser,
  currentUserName,
  defaultDepartmentId = "",
  tourForceHandoffOpen = false,
  onRequestConfirm,
  onViewTimeline,
  onClose,
  onUpdate,
  onDelete,
}: TaskModalProps) {
  const [activeTab, setActiveTab] = useState<"details" | "history">("details");
  const [historyStepFilter, setHistoryStepFilter] = useState<string>("all");
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>("all");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const descOnFocusRef = useRef<string>("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [customTagInput, setCustomTagInput] = useState("");
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagLabel, setEditingTagLabel] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isHandingOff, setIsHandingOff] = useState(false);
  const [handoffAssignees, setHandoffAssignees] = useState<string[]>([]);
  const handoffAssignee=handoffAssignees[0]??"";
  const [assigneeDraft,setAssigneeDraft]=useState<string[]|null>(null);
  const [handoffDeptId, setHandoffDeptId] = useState(defaultDepartmentId);
  const [handoffNote, setHandoffNote] = useState("");
  const [handoffResult, setHandoffResult] = useState("");
  const [handoffKind, setHandoffKind] = useState<"handoff" | "revision">("handoff");
  const [handoffUploadedDocs, setHandoffUploadedDocs] = useState<DocumentItem[]>([]);
  const [isCompleting, setIsCompleting] = useState(false);
  const [finalDocumentId, setFinalDocumentId] = useState("");
  const [completionResult, setCompletionResult] = useState("");
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const nowMs = useSyncExternalStore(emptySubscribe, getClientMinuteMs, () => 0);

  useEffect(() => {
    if (!task) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [task, onClose]);

  if (!task) return null;

  const handoffs = task.handoffs ?? [];
  const inheritedDocuments = getInheritedDocuments(task);
  const activeHandoff =
    handoffs.find((h) => !h.completedAt) ?? handoffs[handoffs.length - 1];
  const currentStepCode =
    activeHandoff && !activeHandoff.completedAt
      ? activeHandoff.stepCode
      : handoffs.length > 0
      ? handoffs[handoffs.length - 1].stepCode
      : "Khởi tạo";
  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const activeUsers = users.filter((u) => u.active);

  const actorName = currentUserName || task.assignee || task.sponsor || "Thành viên";
  const canEditProtectedFields = isTaskCreator(task, currentUser);
  const titleChanged = titleDraft !== null && titleDraft !== task.title;

  const makeHistory = (
    action: TaskHistoryEntry["action"],
    detail: string,
    actor = actorName,
    stepCode = currentStepCode
  ): TaskHistoryEntry => createHistoryEntry(action, actor, detail, stepCode);

  const updateField = <K extends keyof Task>(key: K, value: Task[K]) => {
    onUpdate({ ...task, [key]: value });
  };

  const updateFieldWithHistory = <K extends keyof Task>(
    key: K,
    value: Task[K],
    action: TaskHistoryEntry["action"],
    detail: string
  ) => {
    onUpdate({
      ...task,
      [key]: value,
      history: [...(task.history ?? []), makeHistory(action, detail)],
    });
  };

  const confirmProtectedChange = async (options: ConfirmOptions): Promise<boolean> => {
    if (!canEditProtectedFields || !onRequestConfirm) return false;
    return onRequestConfirm({ ...options, variant: "primary" });
  };

  const saveTitle = () => {
    const nextTitle = titleDraft?.trim();
    if (!nextTitle || !titleChanged) return;
    onUpdate({
      ...task,
      title: nextTitle,
      history: [
        ...(task.history ?? []),
        makeHistory("updated", `Đổi tên công việc "${task.title}" → "${nextTitle}"`),
      ],
    });
    setTitleDraft(null);
  };

  const handleAddCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const label = customTagInput.trim();
    if (!label) return;
    const newTag: Tag = {
      id: createUniqueId("tag"),
      label,
      color: getNextAlternatingTagColor(task.tags),
    };
    updateFieldWithHistory(
      "tags",
      [...task.tags, newTag],
      "updated",
      `Thêm nhãn "${label}"`
    );
    setCustomTagInput("");
  };

  const handleSaveTagLabel = (tagId: string) => {
    const trimmed = editingTagLabel.trim();
    const oldTag = task.tags.find((t) => t.id === tagId);
    setEditingTagId(null);
    if (!trimmed || trimmed === oldTag?.label) return;
    updateFieldWithHistory(
      "tags",
      task.tags.map((t) => (t.id === tagId ? { ...t, label: trimmed } : t)),
      "updated",
      `Đổi tên nhãn "${oldTag?.label ?? ""}" → "${trimmed}"`
    );
  };

  const handleCycleTagColor = (tag: Tag) => {
    const next = TAG_COLOR_ORDER[(TAG_COLOR_ORDER.indexOf(tag.color) + 1) % TAG_COLOR_ORDER.length];
    updateField(
      "tags",
      task.tags.map((t) => (t.id === tag.id ? { ...t, color: next } : t))
    );
  };

  const handleDeleteTag = async (tag: Tag) => {
    if (onRequestConfirm) {
      const ok = await onRequestConfirm({
        title: "Xóa nhãn?",
        description: `Xóa nhãn "${tag.label}" khỏi công việc này?`,
        confirmText: "Xóa nhãn",
        variant: "danger",
      });
      if (!ok) return;
    }
    updateFieldWithHistory(
      "tags",
      task.tags.filter((t) => t.id !== tag.id),
      "updated",
      `Xóa nhãn "${tag.label}"`
    );
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSubtaskTitle.trim();
    if (!title) return;
    const newItem: Subtask = {
      id: `st-${Date.now()}`,
      title,
      completed: false,
    };
    updateFieldWithHistory(
      "subtasks",
      [...task.subtasks, newItem],
      "checklist",
      `Thêm việc nhỏ "${title}" vào danh sách cần làm`
    );
    setNewSubtaskTitle("");
  };

  const toggleSubtask = (subtaskId: string) => {
    const sub = task.subtasks.find((s) => s.id === subtaskId);
    if (!sub) return;
    updateFieldWithHistory(
      "subtasks",
      task.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, completed: !s.completed } : s
      ),
      "checklist",
      `${sub.completed ? "Bỏ đánh dấu" : "Đánh dấu hoàn thành"} việc nhỏ "${sub.title}"`
    );
  };

  const deleteSubtask = async (subtaskId: string) => {
    const sub = task.subtasks.find((s) => s.id === subtaskId);
    if (onRequestConfirm) {
      const ok = await onRequestConfirm({
        title: "Xóa việc nhỏ?",
        description: `Xóa mục "${sub?.title ?? ""}" khỏi checklist?`,
        confirmText: "Xóa",
        variant: "danger",
      });
      if (!ok) return;
    }
    updateFieldWithHistory(
      "subtasks",
      task.subtasks.filter((s) => s.id !== subtaskId),
      "checklist",
      `Xóa việc nhỏ "${sub?.title ?? ""}" khỏi danh sách cần làm`
    );
  };

  const handleUploadFiles = async (files: FileList | File[], forHandoff = false) => {
    const fileList = Array.from(files);
    if (fileList.length === 0 || uploadingFile) return;

    setUploadError(null);
    setUploadingFile(true);
    const totalBytes = fileList.reduce((sum, file) => sum + file.size, 0);
    let completedBytes = 0;
    try {
      const uploadedDocs: DocumentItem[] = [];
      for (const [index, file] of fileList.entries()) {
        const fileIndex = index + 1;
        const percentBeforeFile = totalBytes > 0
          ? Math.round((completedBytes / totalBytes) * 100)
          : 0;
        setUploadProgress({
          fileName: file.name,
          fileIndex,
          fileCount: fileList.length,
          percent: percentBeforeFile,
          processing: false,
        });
        const data = await uploadFileWithProgress(file, (fraction, processing) => {
          const transferredBytes = completedBytes + file.size * fraction;
          setUploadProgress({
            fileName: file.name,
            fileIndex,
            fileCount: fileList.length,
            percent: totalBytes > 0
              ? Math.min(99, Math.round((transferredBytes / totalBytes) * 100))
              : 0,
            processing,
          });
        });
        uploadedDocs.push({
          id: createUniqueId("td"),
          name: data.name,
          url: data.url,
          type: data.type ?? "file",
          size: data.size,
          uploadedBy: actorName,
          uploadedAt: new Date().toISOString(),
          stepCode: forHandoff
            ? `B${(task.handoffs?.length ?? 0) + 1}`
            : activeHandoff?.stepCode,
        });
        completedBytes += file.size;
      }

      if (forHandoff) {
        setHandoffUploadedDocs((prev) => [...prev, ...uploadedDocs]);
      } else {
        const newHistories = uploadedDocs.map((d) =>
          makeHistory("file_uploaded", `Đã tải lên tài liệu "${d.name}"`)
        );
        onUpdate({
          ...task,
          documents: [...(task.documents ?? []), ...uploadedDocs],
          history: [...(task.history ?? []), ...newHistories],
        });
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Lỗi khi tải file lên."
      );
    } finally {
      setUploadingFile(false);
      setUploadProgress(null);
    }
  };

  const removeDocument = async (docId: string) => {
    const doc = (task.documents ?? []).find((d) => d.id === docId);
    if (onRequestConfirm) {
      const ok = await onRequestConfirm({
        title: "Gỡ tài liệu đính kèm?",
        description: `Gỡ "${doc?.name ?? ""}" khỏi công việc này?`,
        confirmText: "Gỡ tài liệu",
        variant: "danger",
      });
      if (!ok) return;
    }
    onUpdate({
      ...task,
      documents: (task.documents ?? []).filter((d) => d.id !== docId),
      history: [
        ...(task.history ?? []),
        makeHistory("file_removed", `Đã gỡ tài liệu "${doc?.name ?? ""}"`),
      ],
    });
  };
  const currentHolder = activeHandoff?.assignee || task.assignee;
  const isTaskCreatorManager = Boolean(
    currentUser &&
      currentUser.role === "admin" &&
      ((task.createdById && currentUser.id === task.createdById) ||
        (task.createdBy && currentUser.name === task.createdBy) ||
        (!task.createdBy && !task.createdById))
  );
  const isSponsor = Boolean(
    currentUser && task.sponsor && currentUser.name === task.sponsor
  );
  const isAssignee = Boolean(
    currentUser &&
      ((task.assignee && currentUser.name === task.assignee) ||
        (currentHolder && currentUser.name === currentHolder) || assigneeNames(task).includes(currentUser.name) || holderNames(task).includes(currentUser.name))
  );
  const canPerformHandoffOrComplete =
    isTaskCreatorManager || isSponsor || isAssignee;
  const isWaitingAccept = Boolean(
    activeHandoff && !activeHandoff.completedAt && !activeHandoff.acceptedAt
  );
  const canAcceptTask = Boolean(
    isWaitingAccept &&
      currentUser &&
      activeHandoff &&
      assigneeNames(activeHandoff).includes(currentUser.name)
  );

  const handleAcceptTask = () => {
    if (!canAcceptTask || !activeHandoff || activeHandoff.acceptedAt) {
      return;
    }
    const now = new Date().toISOString();
    onUpdate({
      ...task,
      handoffs: handoffs.map((h) =>
        h.id === activeHandoff.id ? { ...h, acceptedAt: now } : h
      ),
      history: [
        ...(task.history ?? []),
        makeHistory(
          "accepted",
          `Đã bấm nhận việc ở chặng ${activeHandoff.stepCode}`
        ),
      ],
    });
  };

  const handleHandoffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPerformHandoffOrComplete || uploadingFile) return;
    const targetName = handoffAssignee.trim();
    if (!targetName || !handoffAssignees.every(name=>activeUsers.some(user=>user.name===name))) return;

    const now = new Date().toISOString();
    const prevHolder = actorName;
    const docs = mergeHandoffDocuments(inheritedDocuments, handoffUploadedDocs);
    const newDocs = docs.filter(doc => !inheritedDocuments.some(existing => existing.id === doc.id || (existing.url && existing.url === doc.url)));

    const updatedHistory: HandoffEntry[] = handoffs.map((h) =>
      !h.completedAt
        ? {
            ...h,
            completedAt: now,
            result: handoffResult.trim() || h.result,
            kind: handoffKind,
          }
        : h
    );

    const nextCode = `B${updatedHistory.length + 1}`;
    const nextEntry: HandoffEntry = {
      id: createUniqueId("hf"),
      stepCode: nextCode,
      assignee: targetName,
      assignees: handoffAssignees,
      departmentId: handoffDeptId || defaultDepartmentId || departments[0]?.id || "",
      note: handoffNote.trim() || "Chuyển tiếp xử lý bước tiếp theo.",
      documents: docs,
      startedAt: now,
      handedOffBy: prevHolder,
    };

    const nextDept = deptMap.get(nextEntry.departmentId);
    onUpdate({
      ...task,
      assignee: targetName,
      assignees: handoffAssignees,
      handoffs: [...updatedHistory, nextEntry],
      documents: docs,
      history: [
        ...(task.history ?? []),
        makeHistory(
          "handoff",
          `${handoffKind === "revision" ? "Yêu cầu chỉnh sửa" : "Chuyển tiếp"} ${nextCode} cho ${handoffAssignees.join(", ")}${
            nextDept ? ` (${nextDept.name})` : ""
          }${inheritedDocuments.length > 0 ? `, kế thừa ${inheritedDocuments.length} tài liệu` : ""}${newDocs.length > 0 ? `, bổ sung ${newDocs.length} tài liệu mới` : ""}`,
          actorName,
          nextCode
        ),
      ],
    });

    setHandoffAssignees([]);
    setHandoffNote("");
    setHandoffResult("");
    setHandoffKind("handoff");
    setHandoffUploadedDocs([]);
    setIsHandingOff(false);
  };

  const executeCompleteTask = async (selectedFinalDocId?: string, resultText?: string) => {
    if (!canPerformHandoffOrComplete) return;
    const doneCol = columns[columns.length - 1];
    if (onRequestConfirm) {
      const ok = await onRequestConfirm({
        title: "Chốt hoàn thành công việc?",
        description: `Công việc "${task.title}" sẽ được chuyển sang cột "${
          doneCol?.title ?? "Hoàn thành"
        }" và đóng chặng hiện tại.`,
        confirmText: "Chốt xong",
        variant: "primary",
      });
      if (!ok) return;
    }
    const now = new Date().toISOString();
    onUpdate({
      ...task,
      columnId: doneCol ? doneCol.id : task.columnId,
      finalDocumentId: selectedFinalDocId || task.finalDocumentId,
      completedAt: now,
      handoffs: handoffs.map((h) =>
        !h.completedAt
          ? {
              ...h,
              completedAt: now,
              result: resultText?.trim() || h.result,
            }
          : h
      ),
      history: [
        ...(task.history ?? []),
        makeHistory(
          "completed",
          `Chốt hoàn thành công việc (chuyển sang "${doneCol?.title ?? "Hoàn thành"}")`
        ),
      ],
    });
    setIsCompleting(false);
    setFinalDocumentId("");
    setCompletionResult("");
  };

  const handleCompleteButtonClick = () => {
    if (!canPerformHandoffOrComplete) return;
    const docs = task.documents ?? [];
    if (docs.length > 0) {
      setFinalDocumentId(task.finalDocumentId || docs[docs.length - 1]?.id || "");
      setIsHandingOff(false);
      setIsCompleting((prev) => !prev);
      return;
    }
    void executeCompleteTask();
  };

  const completedCount = task.subtasks.filter((s) => s.completed).length;
  const currentColumn = columns.find((c) => c.id === task.columnId);

  const showHandoffForm = isHandingOff || tourForceHandoffOpen;

  return (
    <div
      className={`fixed inset-0 z-50 flex backdrop-blur-[1px] transition-colors duration-200 ${
        isExpanded
          ? "items-center justify-center bg-black/35 p-3 sm:p-6 dark:bg-black/60"
          : "justify-end bg-black/25 dark:bg-black/50"
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col bg-[var(--background)] shadow-2xl transition-all duration-200 ${
          isExpanded
            ? "h-full max-h-[92vh] w-full max-w-[1040px] rounded-xl border border-[var(--notion-border)]"
            : "h-full w-full max-w-[540px] border-l border-[var(--notion-border)]"
        }`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[var(--notion-border)] px-5 py-3">
          <div className="flex items-center gap-2 text-[12.5px] text-[var(--notion-muted)]">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              title={isExpanded ? "Thu nhỏ về dạng bảng bên" : "Phóng to cửa sổ công việc"}
              className="flex items-center gap-1 rounded-md border border-[var(--notion-border)] px-2 py-1 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  Thu nhỏ
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  Phóng to
                </>
              )}
            </button>
            {currentColumn && (
              <span
                className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[12px] font-medium ${COLUMN_COLOR_STYLES[currentColumn.color].badgeBg} ${COLUMN_COLOR_STYLES[currentColumn.color].badgeText}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${COLUMN_COLOR_STYLES[currentColumn.color].dot}`}
                />
                {currentColumn.title}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {onViewTimeline && (
              <button
                type="button"
                onClick={() => onViewTimeline(task.id)}
                title="Xem sơ đồ tiến độ của công việc này"
                className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-[#1d6b9c] hover:bg-[#e7f3f8] dark:text-[#79bdea] dark:hover:bg-[#1e3547]"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Xem tiến độ
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              title="Xóa công việc"
              className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[12.5px] text-[#e03e3e] hover:bg-[#fdebec] dark:hover:bg-[#3d2124]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Tabs */}
        <div className="flex items-center gap-1 border-b border-[var(--notion-border)] px-6 pt-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`relative flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium transition-colors ${
              activeTab === "details"
                ? "text-[var(--foreground)] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[var(--foreground)]"
                : "text-[var(--notion-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Thông tin &amp; Chuyển tiếp
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`relative flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium transition-colors ${
              activeTab === "history"
                ? "text-[var(--foreground)] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[var(--foreground)]"
                : "text-[var(--notion-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Lịch sử hoạt động
            <span className="rounded-full bg-[var(--notion-hover)] px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--notion-muted)]">
              {(task.history ?? []).length}
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-7 py-6">
          {activeTab === "details" ? (
            <>
          {/* Editable Title */}
          <div className="group -mx-2 rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:border-[var(--notion-border)] hover:bg-[var(--notion-hover)] focus-within:border-[#2383e2] focus-within:bg-[var(--notion-card)]">
            <div className="flex items-center gap-2">
              <input
                ref={titleInputRef}
                aria-label="Tên công việc, bấm để chỉnh sửa"
                type="text"
                value={titleDraft ?? task.title}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveTitle();
                  if (e.key === "Escape" && titleChanged) {
                    e.stopPropagation();
                    setTitleDraft(null);
                    titleInputRef.current?.blur();
                  }
                }}
                placeholder="Tên công việc..."
                className="min-w-0 flex-1 bg-transparent text-[24px] font-bold leading-tight text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none"
              />
              {titleChanged ? (
                <>
                  <button type="button" disabled={!titleDraft?.trim()} onClick={saveTitle} className="rounded-md bg-[#2383e2] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#1b6ec2] disabled:cursor-not-allowed disabled:opacity-50">Lưu</button>
                  <button type="button" onClick={() => setTitleDraft(null)} className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 text-[12px] hover:bg-[var(--notion-hover)]">Hủy</button>
                </>
              ) : (
                <button type="button" aria-label="Sửa tên công việc" title="Sửa tên công việc" onClick={() => titleInputRef.current?.focus()} className="rounded-md p-1.5 text-[var(--notion-muted)] hover:bg-[var(--notion-card)] hover:text-[#2383e2]"><Pencil className="h-4 w-4" /></button>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--notion-muted)]">{titleChanged ? "Tên mới chưa được lưu" : "Bấm vào tiêu đề hoặc biểu tượng bút để đổi tên"}</p>
          </div>

          <div className="mt-5">
            <h3 className="mb-2 text-[13px] font-semibold text-[var(--foreground)]">
              Mô tả chi tiết công việc
            </h3>
            <TaskDescriptionEditor
              key={task.id}
              value={task.description}
              onFocus={() => {
                descOnFocusRef.current = task.description;
              }}
              onChange={(value) => updateField("description", value)}
              onBlur={() => {
                if (descOnFocusRef.current !== task.description) {
                  onUpdate({
                    ...task,
                    history: [
                      ...(task.history ?? []),
                      makeHistory("updated", "Đã cập nhật mô tả chi tiết công việc"),
                    ],
                  });
                }
              }}
            />
          </div>

          {/* Notion-style Properties Grid */}
          {!canEditProtectedFields && (
            <p className="mt-5 text-[11.5px] text-[var(--notion-muted)]">
              Chỉ người tạo công việc được sửa trạng thái, độ ưu tiên, hạn chót và người phụ trách.
            </p>
          )}
          <div className="mt-6 space-y-2.5 text-[13px]">
            {/* Status */}
            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <div className="flex items-center gap-2 text-[var(--notion-muted)]">
                <Layers className="h-3.5 w-3.5" />
                <span>Trạng thái</span>
              </div>
              <CustomSelect
                value={task.columnId}
                disabled={!canEditProtectedFields}
                title={!canEditProtectedFields ? "Chỉ người tạo công việc được đổi trạng thái" : undefined}
                searchable
                searchPlaceholder="Tìm trạng thái..."
                onChange={async (nextColId) => {
                  if (nextColId === task.columnId) return;
                  const nextCol = columns.find((c) => c.id === nextColId);
                  const prevCol = columns.find((c) => c.id === task.columnId);
                  const ok = await confirmProtectedChange({
                    title: "Đổi trạng thái công việc?",
                    description: `Chuyển từ "${prevCol?.title ?? ""}" sang "${nextCol?.title ?? ""}"?`,
                    confirmText: "Xác nhận thay đổi",
                  });
                  if (!ok) return;
                  onUpdate({
                    ...task,
                    columnId: nextColId,
                    history: [
                      ...(task.history ?? []),
                      makeHistory(
                        "status_changed",
                        `Đổi trạng thái từ "${prevCol?.title ?? ""}" → "${
                          nextCol?.title ?? ""
                        }"`
                      ),
                    ],
                  });
                }}
                options={columns.map((col) => ({
                  value: col.id,
                  label: col.title,
                  dotClass: COLUMN_COLOR_STYLES[col.color].dot,
                }))}
                className="w-fit min-w-[160px] py-1 text-[13px]"
              />
            </div>

            {/* Priority */}
            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <div className="flex items-center gap-2 text-[var(--notion-muted)]">
                <Flag className="h-3.5 w-3.5" />
                <span>Độ ưu tiên</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(PRIORITY_META) as Priority[]).map((p) => {
                  const meta = PRIORITY_META[p];
                  const active = task.priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={!canEditProtectedFields}
                      title={!canEditProtectedFields ? "Chỉ người tạo công việc được đổi độ ưu tiên" : undefined}
                      onClick={async () => {
                        if (task.priority === p) return;
                        const currentPriority = PRIORITY_META[task.priority]?.label ?? task.priority;
                        const ok = await confirmProtectedChange({
                          title: "Đổi độ ưu tiên?",
                          description: `Đổi từ "${currentPriority}" sang "${meta.label}"?`,
                          confirmText: "Xác nhận thay đổi",
                        });
                        if (!ok) return;
                        updateFieldWithHistory(
                          "priority",
                          p,
                          "updated",
                          `Đổi độ ưu tiên → "${meta.label}"`
                        );
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                        active
                          ? `${meta.className} ring-1 ring-current/30`
                          : "text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Due Date */}
            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <div className="flex items-center gap-2 text-[var(--notion-muted)]">
                <Calendar className="h-3.5 w-3.5" />
                <span>Hạn chót</span>
              </div>
              <div>
                <DueDateEditor
                  value={task.dueDate}
                  disabled={!canEditProtectedFields}
                  onSave={async (nextDate) => {
                    const ok = await confirmProtectedChange({
                      title: "Đổi hạn chót?",
                      description: `Đổi từ "${formatDateVi(task.dueDate)}" sang "${formatDateVi(nextDate)}"?`,
                      confirmText: "Xác nhận thay đổi",
                    });
                    if (!ok) return false;
                    updateFieldWithHistory(
                      "dueDate",
                      nextDate,
                      "updated",
                      nextDate
                        ? `Đặt hạn chót ${nextDate.split("-").reverse().join("/")}`
                        : "Đã xóa hạn chót"
                    );
                    return true;
                  }}
                />
              </div>
            </div>

            {/* Sponsor (Quản lý A / Chủ trì) */}
            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <div className="flex items-center gap-2 text-[var(--notion-muted)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Chủ trì (QL A)</span>
              </div>
              <CustomSelect
                value={task.sponsor ?? ""}
                disabled={!canEditProtectedFields}
                title={!canEditProtectedFields ? "Chỉ người tạo công việc được đổi người chủ trì" : undefined}
                searchable
                searchPlaceholder="Tìm người chủ trì..."
                placeholder={
                  activeUsers.length > 0
                    ? "Chọn người chủ trì..."
                    : "Chưa có nhân sự trong hệ thống"
                }
                emptyText="Chưa có nhân sự nào trong hệ thống"
                onChange={async (val) => {
                  const nextSponsor = val || undefined;
                  if (nextSponsor === task.sponsor) return;
                  const ok = await confirmProtectedChange({
                    title: "Đổi người chủ trì?",
                    description: `Đổi từ "${task.sponsor || "Chưa chọn"}" sang "${nextSponsor || "Chưa chọn"}"?`,
                    confirmText: "Xác nhận thay đổi",
                  });
                  if (!ok) return;
                  updateFieldWithHistory(
                    "sponsor",
                    nextSponsor,
                    "updated",
                    nextSponsor
                      ? `Đổi Chủ trì → "${nextSponsor}"`
                      : "Đã bỏ người Chủ trì"
                  );
                }}
                options={[
                  { value: "", label: "Chưa chọn" },
                  ...activeUsers.map((u) => ({
                    value: u.name,
                    label: u.name,
                    description: u.title || undefined,
                  })),
                ]}
                className="w-full max-w-[260px] py-1 text-[13px] font-medium"
              />
            </div>

            {/* Assignee */}
            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <div className="flex items-center gap-2 text-[var(--notion-muted)]"><User className="h-3.5 w-3.5" /><span>Đang cầm việc</span></div>
              <div>
                <CustomSelect value={task.assignee??""} onChange={()=>{}} multipleValues={assigneeDraft??assigneeNames(task)} onMultiChange={setAssigneeDraft}
                  disabled={!canEditProtectedFields} title={!canEditProtectedFields?"Chỉ người tạo được đổi người thực hiện":"Chọn nhiều người thực hiện"}
                  searchable searchPlaceholder="Tìm người thực hiện..." placeholder="Chọn người thực hiện..."
                  options={activeUsers.map(user=>({value:user.name,label:user.name,description:user.title||undefined}))}
                  className="w-full max-w-[300px] py-1 text-[13px]" />
                {assigneeDraft&&<div className="mt-1 flex gap-2 text-[12px]">
                  <button type="button" className="rounded bg-[#2383e2] px-2 py-1 text-white" onClick={async()=>{
                    const names=[...new Set(assigneeDraft)];
                    if(JSON.stringify(names.slice().sort())===JSON.stringify(assigneeNames(task).slice().sort())){setAssigneeDraft(null);return;}
                    if(!await confirmProtectedChange({title:"Đổi người thực hiện?",description:"Giao cho: "+(names.join(", ")||"Chưa gán"),confirmText:"Lưu thay đổi"}))return;
                    onUpdate({...task,assignee:names[0],assignees:names,history:[...(task.history??[]),makeHistory("updated","Đổi người thực hiện → "+(names.join(", ")||"Chưa gán"))]});setAssigneeDraft(null);
                  }}>Lưu</button><button type="button" onClick={()=>setAssigneeDraft(null)}>Hủy</button>
                </div>}
              </div>
            </div>

            {/* Tags */}
            <div className="grid grid-cols-[130px_1fr] items-start gap-2 pt-0.5">
              <div className="flex items-center gap-2 pt-1 text-[var(--notion-muted)]">
                <TagIcon className="h-3.5 w-3.5" />
                <span>Nhãn</span>
              </div>
              <div className="space-y-2">
                {task.tags.length === 0 ? (
                  <div className="pt-1 text-[12px] text-[var(--notion-muted)]">
                    Chưa có nhãn nào (nhập bên dưới để thêm)
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {task.tags.map((tag) => (
                      <div
                        key={tag.id}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] font-medium ${TAG_COLOR_STYLES[tag.color]}`}
                      >
                        {editingTagId === tag.id ? (
                          <input
                            autoFocus
                            value={editingTagLabel}
                            onChange={(e) => setEditingTagLabel(e.target.value)}
                            onBlur={() => handleSaveTagLabel(tag.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSaveTagLabel(tag.id);
                              if (e.key === "Escape") setEditingTagId(null);
                            }}
                            className="w-24 rounded bg-[var(--background)] px-1 py-0 text-[11.5px] text-[var(--foreground)] outline-none ring-1 ring-[#2383e2]"
                          />
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCycleTagColor(tag)}
                              title="Bấm để đổi màu nhãn"
                              className="cursor-pointer font-medium"
                            >
                              {tag.label}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTagId(tag.id);
                                setEditingTagLabel(tag.label);
                              }}
                              title="Sửa tên nhãn"
                              className="ml-0.5 opacity-60 hover:opacity-100"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTag(tag)}
                              title="Xóa nhãn"
                              className="opacity-60 hover:text-[#e03e3e] hover:opacity-100"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddCustomTag} className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    placeholder="+ Thêm nhãn (VD: Khảo sát, 3D)..."
                    className="w-52 rounded border border-[var(--notion-border)] bg-transparent px-2 py-1 text-[12px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none focus:border-[#2383e2]"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#2383e2] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#1b6ec2]"
                  >
                    Thêm
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="my-6 border-t border-[var(--notion-border)]" />

          {/* Dynamic Handoff / Chuyền bóng Section */}
          <div
            data-tour="handoff-section"
            className="mb-6 rounded-xl border border-[#2383e2]/25 bg-[#f2f7fa]/70 p-4 dark:border-[#2383e2]/30 dark:bg-[#1b242d]/60"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-[#2383e2]" />
                <h3 className="text-[13.5px] font-semibold text-[var(--foreground)]">
                  Chuyển tiếp &amp; Đường đi công việc
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {canAcceptTask && (
                  <button
                    type="button"
                    onClick={handleAcceptTask}
                    title="Xác nhận đã nhận việc để bắt đầu tính thời gian xử lý"
                    className="flex items-center gap-1 rounded-lg bg-[#195444] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#144336]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Nhận việc
                  </button>
                )}
                {columns.length > 0 &&
                  task.columnId !== columns[columns.length - 1].id && (
                    <button
                      type="button"
                      disabled={!canPerformHandoffOrComplete}
                      onClick={handleCompleteButtonClick}
                      title={
                        canPerformHandoffOrComplete
                          ? "Chốt hoàn thành công việc"
                          : "Chỉ quản lý tạo việc, phụ trách hoặc người được giao việc mới có quyền thao tác"
                      }
                      className="flex items-center gap-1 rounded-lg border border-[#448361]/40 bg-[#edf3ec] px-2.5 py-1 text-[12px] font-medium text-[#2c6b41] hover:bg-[#dceadd] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#1f3326] dark:text-[#6cc28a]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Chốt xong
                    </button>
                  )}
                <button
                  type="button"
                  disabled={!canPerformHandoffOrComplete}
                  onClick={() => {
                    if (!canPerformHandoffOrComplete) return;
                    setIsCompleting(false);
                    setHandoffDeptId(defaultDepartmentId || departments[0]?.id || "");
                    setIsHandingOff((p) => !p);
                  }}
                  title={
                    canPerformHandoffOrComplete
                      ? "Chuyển tiếp công việc"
                      : "Chỉ quản lý tạo việc, phụ trách hoặc người được giao việc mới có quyền thao tác"
                  }
                  className="flex items-center gap-1 rounded-lg bg-[#2383e2] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#1b6ec2] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  Chuyển tiếp
                </button>
              </div>
            </div>

            {handoffs.length > 0 && nowMs > 0 && (() => {
              const { totalMs, waitMs, workMs } = getTaskDurations(task, nowMs);
              const revisions = getTaskRevisionCount(task);
              return (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--notion-muted)]">
                  <span>Tổng {formatDuration(totalMs)}</span>
                  <span>· Chờ nhận {formatDuration(waitMs)}</span>
                  <span>· Giữ xử lý {formatDuration(workMs)}</span>
                  {revisions > 0 && (
                    <span className="rounded bg-[#fdebec] px-1.5 py-0.5 text-[10.5px] font-medium text-[#b83743]">
                      {revisions} lần yêu cầu sửa
                    </span>
                  )}
                </div>
              );
            })()}

            {task.finalDocumentId && (() => {
              const finalDoc = (task.documents ?? []).find(
                (d) => d.id === task.finalDocumentId
              );
              if (!finalDoc) return null;
              return (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#448361]/30 bg-[#edf3ec]/60 px-3 py-2 text-[12px]">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#2c6b41]">
                      Hồ sơ kết thúc:
                    </span>{" "}
                    <span className="truncate font-medium text-[var(--foreground)]">
                      {finalDoc.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(finalDoc)}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-2 py-0.5 text-[11.5px] font-medium text-[#2383e2] shadow-2xs hover:bg-[var(--notion-hover)]"
                  >
                    <Eye className="h-3 w-3" />
                    Xem trước
                  </button>
                </div>
              );
            })()}

            {!canPerformHandoffOrComplete && (
              <p className="mt-2 text-[11.5px] text-[var(--notion-muted)]">
                Chỉ quản lý tạo công việc, người phụ trách (Chủ trì) hoặc người đang được giao việc mới có quyền <strong>Nhận việc</strong>, <strong>Chuyển tiếp</strong> hoặc <strong>Chốt xong</strong>.
              </p>
            )}

            {isCompleting && canPerformHandoffOrComplete && (
              <div className="mt-3 space-y-2.5 rounded-lg border border-[#448361]/40 bg-[var(--background)] p-3 shadow-xs">
                <div className="text-[12px] font-semibold text-[#2c6b41]">
                  Chốt hoàn thành &amp; Chọn file kết quả cuối
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] text-[var(--notion-muted)]">
                    File kết quả cuối
                  </label>
                  <CustomSelect
                    value={finalDocumentId}
                    searchable
                    searchPlaceholder="Tìm tài liệu..."
                    placeholder="Chọn file kết quả cuối..."
                    onChange={(val) => setFinalDocumentId(val)}
                    options={[
                      { value: "", label: "Không chọn file riêng" },
                      ...(task.documents ?? []).map((d) => ({
                        value: d.id,
                        label: d.name,
                        description: d.stepCode || undefined,
                      })),
                    ]}
                    className="w-full py-1.5 text-[12.5px]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={completionResult}
                  onChange={(e) => setCompletionResult(e.target.value)}
                  placeholder="Tóm tắt kết quả hoàn thành (tùy chọn)..."
                  className="w-full resize-none rounded-md border border-[var(--notion-border)] bg-transparent px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#2383e2]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCompleting(false)}
                    className="rounded-md px-3 py-1 text-[12px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void executeCompleteTask(finalDocumentId, completionResult)
                    }
                    className="rounded-md bg-[#2c6b41] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#235734]"
                  >
                    Xác nhận chốt xong
                  </button>
                </div>
              </div>
            )}

            {showHandoffForm && canPerformHandoffOrComplete && (
              <form
                data-tour="handoff-form"
                onSubmit={handleHandoffSubmit}
                className="mt-3 space-y-2.5 rounded-lg border border-[var(--notion-border)] bg-[var(--background)] p-3 shadow-xs"
              >
                <div className="text-[12px] font-semibold text-[var(--foreground)]">
                  Chuyển việc sang người / phòng ban tiếp theo
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <CustomSelect
                    value={handoffAssignee}
                    title="Chọn một hoặc nhiều người nhận việc"
                    searchable
                    searchPlaceholder="Tìm người nhận việc..."
                    placeholder={
                      activeUsers.length > 0
                        ? "Chọn nhiều người nhận..."
                        : "Chưa có nhân sự trong hệ thống"
                    }
                    emptyText="Chưa có nhân sự nào trong hệ thống"
                    onChange={()=>{}}
                    multipleValues={handoffAssignees}
                    onMultiChange={names=>{setHandoffAssignees(names);const user=activeUsers.find(user=>user.name===names[0]);if(user?.departmentId)setHandoffDeptId(user.departmentId);}}
                    options={[
                      ...activeUsers.map((u) => ({
                        value: u.name,
                        label: u.name,
                        description: u.title || undefined,
                      })),
                    ]}
                    className="w-full py-1.5 text-[12.5px]"
                  />
                  <CustomSelect
                    value={handoffDeptId}
                    searchable
                    searchPlaceholder="Tìm phòng ban..."
                    placeholder="Chọn phòng ban..."
                    onChange={(val) => setHandoffDeptId(val)}
                    options={departments.map((d) => ({
                      value: d.id,
                      label: `${d.icon} ${d.name}`,
                    }))}
                    className="w-full py-1.5 text-[12.5px]"
                  />
                </div>
                <p className="text-[11px] text-[var(--notion-muted)]">
                  {handoffAssignees.length > 0 ? `Đã chọn ${handoffAssignees.length} người nhận. ` : "Có thể chọn nhiều người, kể cả từ 3 người trở lên. "}
                  Mọi người nhận cùng công việc và tài liệu dùng chung.
                </p>
                {handoffs.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_170px]">
                    <input
                      type="text"
                      value={handoffResult}
                      onChange={(e) => setHandoffResult(e.target.value)}
                      placeholder="Kết quả đã thực hiện ở bước hiện tại (tùy chọn)..."
                      className="rounded-md border border-[var(--notion-border)] bg-transparent px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#2383e2]"
                    />
                    <CustomSelect
                      value={handoffKind}
                      searchable={false}
                      onChange={(val) =>
                        setHandoffKind(val as "handoff" | "revision")
                      }
                      options={[
                        { value: "handoff", label: "➡️ Bàn giao" },
                        { value: "revision", label: "↩️ Yêu cầu sửa" },
                      ]}
                      className="w-full py-1.5 text-[12.5px]"
                    />
                  </div>
                )}

                <textarea
                  rows={2}
                  value={handoffNote}
                  onChange={(e) => setHandoffNote(e.target.value)}
                  placeholder="Nhắn nhủ / yêu cầu cho bước tiếp theo..."
                  className="w-full resize-none rounded-md border border-[var(--notion-border)] bg-transparent px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#2383e2]"
                />
                {inheritedDocuments.length > 0 && (
                  <div className="rounded-md border border-[var(--notion-border)] p-2.5">
                    <p className="text-[12px] font-medium">Tài liệu người nhận sẽ kế thừa ({inheritedDocuments.length})</p>
                    <p className="mt-1 text-[11px] text-[var(--notion-muted)]">Tự động bàn giao cùng công việc. Người nhận dùng tiếp các file này, không cần tải lên lại.</p>
                    <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto">
                      {inheritedDocuments.map(doc => <li key={doc.id} className="flex items-start gap-2 text-[12px]">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2383e2]" />
                        <div className="min-w-0"><button type="button" onClick={() => setPreviewDoc(doc)} className="break-words text-left text-[#2383e2] hover:underline">{doc.name}</button>
                          {(doc.uploadedBy || doc.stepCode) && <p className="text-[10.5px] text-[var(--notion-muted)]">{doc.uploadedBy}{doc.stepCode ? ` · ${doc.stepCode}` : ""}</p>}
                        </div>
                      </li>)}
                    </ul>
                  </div>
                )}
                {/* Additional files are optional; existing files are inherited automatically. */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.dataTransfer.files?.length) {
                      handleUploadFiles(e.dataTransfer.files, true);
                    }
                  }}
                  className="rounded-md border border-dashed border-[var(--notion-border)] bg-[var(--notion-sidebar)]/50 p-2 text-[11.5px]"
                >
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[var(--notion-muted)]">
                      <UploadCloud className="h-3.5 w-3.5 text-[#2383e2]" />
                      <span>Bổ sung file mới (tùy chọn) — kéo thả hoặc bấm chọn</span>
                    </span>
                    <input
                      type="file"
                      multiple
                      disabled={uploadingFile}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          handleUploadFiles(e.target.files, true);
                          e.target.value = "";
                        }
                      }}
                    />
                  </label>
                  {uploadingFile && uploadProgress && (
                    <div className="mt-2">
                      <UploadProgressView progress={uploadProgress} />
                    </div>
                  )}
                  {handoffUploadedDocs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {handoffUploadedDocs.map((d) => (
                        <span
                          key={d.id}
                          className="inline-flex items-center gap-1 rounded bg-[#e7f3f8] px-2 py-0.5 text-[11px] font-medium text-[#1d6b9c] dark:bg-[#1e3547] dark:text-[#79bdea]"
                        >
                          <FileText className="h-3 w-3" />
                          {d.name}
                          <button
                            type="button"
                            onClick={() =>
                              setHandoffUploadedDocs((prev) =>
                                prev.filter((item) => item.id !== d.id)
                              )
                            }
                            className="ml-0.5 hover:text-[#e03e3e]"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsHandingOff(false)}
                    className="rounded-md px-3 py-1 text-[12px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={
                      uploadingFile || !handoffAssignee ||
                      !activeUsers.some((u) => u.name === handoffAssignee)
                    }
                    className="rounded-md bg-[#2383e2] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#1b6ec2] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Xác nhận chuyển
                  </button>
                </div>
              </form>
            )}

            {/* Dynamic Handoff History List */}
            {handoffs.length === 0 ? (
              <p className="mt-2.5 text-[12px] text-[var(--notion-muted)]">
                Chưa có lịch sử chuyển tiếp. Bấm <strong>Chuyển tiếp</strong> để giao cho nhân sự/phòng ban khác.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {handoffs.map((h) => {
                  const dept = deptMap.get(h.departmentId);
                  const isActive = !h.completedAt;
                  return (
                    <div
                      key={h.id}
                      className={`rounded-lg border p-2.5 text-[12.5px] ${
                        isActive
                          ? "border-[#2383e2]/50 bg-[var(--background)] shadow-xs"
                          : "border-[var(--notion-border)] bg-[var(--background)]/70 opacity-85"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                              isActive
                                ? "bg-[#2383e2] text-white"
                                : "bg-[#edf3ec] text-[#2c6b41] dark:bg-[#1f3326] dark:text-[#6cc28a]"
                            }`}
                          >
                            {h.stepCode}
                          </span>
                          <span className="font-semibold text-[var(--foreground)]">
                            {assigneeNames(h).join(", ")}
                          </span>
                          {dept && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium ${TAG_COLOR_STYLES[dept.color]}`}
                            >
                              {dept.icon} {dept.name}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--notion-muted)]">
                          {isActive
                            ? h.acceptedAt
                              ? "🔵 Đang xử lý"
                              : "⏳ Chờ nhận"
                            : "✅ Đã chuyển tiếp"}
                        </span>
                      </div>
                      {h.kind === "revision" && (
                        <span className="mt-1 inline-block rounded bg-[#fdebec] px-1.5 py-0.5 text-[10.5px] font-medium text-[#b83743]">
                          ↩ Yêu cầu chỉnh sửa
                        </span>
                      )}
                      {h.note && (
                        <p className="mt-1 text-[12px] text-[var(--foreground)]/85">
                          {h.note}
                        </p>
                      )}
                      {h.result && (
                        <p className="mt-1 text-[11.5px] text-[#2c6b41]">
                          <strong>Kết quả:</strong> {h.result}
                        </p>
                      )}
                      {nowMs > 0 && (() => {
                        const { waitMs, workMs } = getStepDurations(h, nowMs);
                        return (
                          <div className="mt-1 text-[10.5px] text-[var(--notion-muted)]">
                            Chờ nhận {formatDuration(waitMs)}
                            {h.acceptedAt ? ` · Giữ xử lý ${formatDuration(workMs)}` : ""}
                          </div>
                        );
                      })()}
                      {h.documents.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {h.documents.map((d) => (
                            <a
                              key={d.id}
                              href={d.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-[var(--notion-sidebar)] px-2 py-0.5 text-[11px] text-[#2383e2] hover:underline"
                            >
                              <FileText className="h-3 w-3" />
                              {d.name}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

            {/* Folder & Documents */}
          <div data-tour="task-docs-section" className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#d9730d]" />
                <h3 className="text-[13px] font-semibold text-[var(--foreground)]">
                  Folder &amp; Tài liệu đính kèm
                </h3>
              </div>
              <input
                type="text"
                value={task.folderName ?? ""}
                onChange={(e) =>
                  updateField("folderName", e.target.value || undefined)
                }
                placeholder="Tên folder..."
                className="w-40 rounded border border-[var(--notion-border)] bg-transparent px-2 py-0.5 text-[12px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none focus:border-[#2383e2]"
              />
            </div>

            <div className="space-y-2.5 rounded-lg border border-[var(--notion-border)] bg-[var(--notion-card)] p-3">
              {/* Drag & Drop File Upload Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(false);
                  if (e.dataTransfer.files?.length) {
                    handleUploadFiles(e.dataTransfer.files, false);
                  }
                }}
                onClick={() => {
                  if (!uploadingFile) fileInputRef.current?.click();
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-3 text-center transition-colors ${
                  isDraggingFile
                    ? "border-[#2383e2] bg-[#2383e2]/10"
                    : "border-[var(--notion-border)] bg-[var(--notion-sidebar)]/50 hover:border-[#2383e2]/60 hover:bg-[var(--notion-hover)]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  disabled={uploadingFile}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      handleUploadFiles(e.target.files, false);
                      e.target.value = "";
                    }
                  }}
                />
                {uploadingFile ? (
                  <div className="w-full px-1">
                    {uploadProgress ? (
                      <UploadProgressView progress={uploadProgress} />
                    ) : (
                      <div className="flex items-center justify-center gap-2 text-[12px] font-medium text-[#2383e2]">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Đang chuẩn bị tải tài liệu...
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--foreground)]">
                      <UploadCloud className="h-4 w-4 text-[#2383e2]" />
                      <span>Kéo thả file vào đây hoặc bấm để tải lên</span>
                    </div>
                    <span className="text-[11px] text-[var(--notion-muted)]">
                      Tự động ghi nhận người upload: <strong>{actorName}</strong>
                    </span>
                  </>
                )}
              </div>

              {uploadError && (
                <div className="rounded bg-[#fdebec] px-2.5 py-1.5 text-[11.5px] text-[#b83743] dark:bg-[#3d2124] dark:text-[#eb7f89]">
                  {uploadError}
                </div>
              )}

              {(task.documents ?? []).length === 0 ? (
                <div className="text-[12px] text-[var(--notion-muted)]">
                  Chưa có tài liệu đính kèm.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {(task.documents ?? []).map((doc) => {
                    const sizeLabel = doc.size
                      ? doc.size >= 1024 * 1024
                        ? `${(doc.size / (1024 * 1024)).toFixed(1)} MB`
                        : `${Math.max(1, Math.round(doc.size / 1024))} KB`
                      : null;
                    const timeLabel = doc.uploadedAt
                      ? new Date(doc.uploadedAt).toLocaleString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : null;

                    return (
                      <div
                        key={doc.id}
                        className="group flex items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1.5 hover:border-[var(--notion-border)] hover:bg-[var(--notion-hover)]"
                      >
                        <div className="min-w-0 flex-1">
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 min-w-0 text-[12.5px] font-medium text-[#2383e2] hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{doc.name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                          </a>
                          {(doc.uploadedBy || sizeLabel || doc.stepCode) && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 pl-5 text-[11px] text-[var(--notion-muted)]">
                              {doc.uploadedBy && (
                                <span>
                                  Tải lên bởi:{" "}
                                  <strong className="text-[var(--foreground)]/80">
                                    {doc.uploadedBy}
                                  </strong>
                                </span>
                              )}
                              {timeLabel && <span>• {timeLabel}</span>}
                              {sizeLabel && <span>• {sizeLabel}</span>}
                              {doc.stepCode && (
                                <span className="rounded bg-[var(--notion-sidebar)] px-1.5 py-0.2 text-[10px] font-semibold">
                                  {doc.stepCode}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            title="Xem trước tài liệu"
                            className="rounded p-1 text-[var(--notion-muted)] opacity-0 hover:bg-[var(--notion-hover)] hover:text-[#2383e2] group-hover:opacity-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDocument(doc.id)}
                            title="Gỡ tài liệu"
                            className="rounded p-1 text-[var(--notion-muted)] opacity-0 hover:text-[#e03e3e] group-hover:opacity-100"
                          >
                          <X className="h-3.5 w-3.5" />
                        </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Subtasks / Checklist */}
          <div className="mt-6">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-[var(--notion-muted)]" />
                <h3 className="text-[13px] font-semibold text-[var(--foreground)]">
                  Danh sách việc cần làm
                </h3>
              </div>
              {task.subtasks.length > 0 && (
                <span className="text-[12px] text-[var(--notion-muted)]">
                  {completedCount}/{task.subtasks.length} hoàn thành
                </span>
              )}
            </div>

            {task.subtasks.length > 0 && (
              <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--notion-hover)]">
                <div
                  className="h-full rounded-full bg-[#448361] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (completedCount / task.subtasks.length) * 100
                    )}%`,
                  }}
                />
              </div>
            )}

            <div className="space-y-1.5">
              {task.subtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-[var(--notion-hover)]"
                >
                  <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => toggleSubtask(sub.id)}
                      className="h-4 w-4 rounded border-[var(--notion-border)] accent-[#2383e2]"
                    />
                    <span
                      className={
                        sub.completed
                          ? "line-through text-[var(--notion-muted)]"
                          : "text-[var(--foreground)]"
                      }
                    >
                      {sub.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => deleteSubtask(sub.id)}
                    className="rounded p-1 text-[var(--notion-muted)] opacity-0 hover:text-[#e03e3e] group-hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddSubtask} className="mt-2 flex items-center gap-2">
              <Plus className="h-4 w-4 text-[var(--notion-muted)]" />
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="Thêm việc nhỏ cần làm và nhấn Enter..."
                className="flex-1 bg-transparent py-1 text-[13px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none"
              />
            </form>
          </div>
            </>
          ) : (
          /* Task Activity History */
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--notion-muted)]" />
                <h3 className="text-[13px] font-semibold text-[var(--foreground)]">
                  Lịch sử hoạt động của công việc
                </h3>
              </div>
              <span className="text-[11.5px] text-[var(--notion-muted)]">
                {(task.history ?? []).length} hoạt động
              </span>
            </div>

            {(() => {
              const allHistory = [...(task.history ?? [])].reverse();
              const stepCodes = Array.from(
                new Set(
                  allHistory
                    .map((item) => item.stepCode || "Khởi tạo")
                    .filter(Boolean)
                )
              );

              const filteredHistory = allHistory.filter((item) => {
                const itemStep = item.stepCode || "Khởi tạo";
                if (historyStepFilter !== "all" && itemStep !== historyStepFilter) {
                  return false;
                }
                if (historyTypeFilter !== "all") {
                  if (historyTypeFilter === "handoff") {
                    return item.action === "handoff" || item.action === "accepted";
                  }
                  if (historyTypeFilter === "checklist") {
                    return item.action === "checklist";
                  }
                  if (historyTypeFilter === "file") {
                    return (
                      item.action === "file_uploaded" ||
                      item.action === "file_removed"
                    );
                  }
                  if (historyTypeFilter === "status") {
                    return (
                      item.action === "status_changed" ||
                      item.action === "completed"
                    );
                  }
                  if (historyTypeFilter === "info") {
                    return item.action === "updated" || item.action === "created";
                  }
                }
                return true;
              });

              const categoryTabs = [
                { id: "all", label: "Mọi thao tác" },
                { id: "handoff", label: "Chuyển tiếp & Nhận" },
                { id: "checklist", label: "Checklist" },
                { id: "file", label: "Tài liệu" },
                { id: "status", label: "Trạng thái" },
                { id: "info", label: "Thông tin & Nhãn" },
              ];

              return (
                <>
                  {allHistory.length > 0 && (
                    <div className="mb-3 space-y-2 rounded-lg border border-[var(--notion-border)]/70 bg-[var(--notion-sidebar)]/40 p-2.5">
                      {/* Filter by step */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[11px] font-medium text-[var(--notion-muted)]">
                          Bước:
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistoryStepFilter("all")}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            historyStepFilter === "all"
                              ? "bg-[var(--notion-blue)] text-white"
                              : "bg-[var(--background)] text-[var(--notion-muted)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          Tất cả bước
                        </button>
                        {stepCodes.map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setHistoryStepFilter(code)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              historyStepFilter === code
                                ? "bg-[var(--notion-blue)] text-white"
                                : "bg-[var(--background)] text-[var(--notion-muted)] hover:text-[var(--foreground)]"
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                      </div>

                      {/* Filter by operation type */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[11px] font-medium text-[var(--notion-muted)]">
                          Loại:
                        </span>
                        {categoryTabs.map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setHistoryTypeFilter(tab.id)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              historyTypeFilter === tab.id
                                ? "bg-[var(--foreground)] text-[var(--background)]"
                                : "bg-[var(--background)] text-[var(--notion-muted)] hover:text-[var(--foreground)]"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredHistory.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--notion-border)] px-3 py-4 text-center text-[12px] text-[var(--notion-muted)]">
                      {allHistory.length === 0
                        ? "Chưa có nhật ký hoạt động mới. Mọi thao tác đổi trạng thái, checklist, chuyển tiếp hoặc tải tài liệu sẽ tự động ghi tại đây."
                        : "Không có hoạt động nào khớp với bộ lọc bước / loại đang chọn."}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredHistory.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 rounded-lg bg-[var(--notion-sidebar)]/70 px-3 py-2 text-[12px]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center rounded border border-[var(--notion-border)]/80 bg-[var(--background)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--notion-blue)]">
                                {item.stepCode || "Khởi tạo"}
                              </span>
                              <span className="font-semibold text-[var(--foreground)]">
                                {item.actor}
                              </span>
                              <span className="text-[var(--foreground)]/85">
                                {item.detail}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 text-[11px] text-[var(--notion-muted)] tabular-nums">
                            {new Date(item.createdAt).toLocaleString("vi-VN", {
                              day: "2-digit",
                              month: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
          )}
        </div>

        {/* Bottom Confirmation Bar */}
        <div className="flex items-center justify-between border-t border-[var(--notion-border)] bg-[var(--notion-sidebar)] px-6 py-3">
          <span className="text-[12px] text-[var(--notion-muted)]">
            Mọi thay đổi được tự động lưu
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#2383e2] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#1b6ec2]"
          >
            Lưu &amp; Đóng
          </button>
        </div>
      </div>

      <FilePreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

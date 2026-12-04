import { assigneeNames, holderNames } from "@/lib/assignees";
import type { StaffUser, Task } from "@/types/board";

export function isTaskCreator(task: Task, user: StaffUser | null | undefined): boolean {
  return Boolean(user && task.createdById && task.createdById === user.id);
}

function canRunWorkflow(task: Task, actor: StaffUser): boolean {
  const handoffs = task.handoffs ?? [];
  const activeHandoff = handoffs.find((entry) => !entry.completedAt) ?? handoffs[handoffs.length - 1];
  const currentHolder = activeHandoff?.assignee || task.assignee;
  const creatorManager = actor.role === "admin" && (
    isTaskCreator(task, actor) ||
    (!task.createdById && task.createdBy === actor.name) ||
    (!task.createdById && !task.createdBy)
  );
  return creatorManager || actor.name === task.sponsor || actor.name === task.assignee ||
    actor.name === currentHolder || assigneeNames(task).includes(actor.name) || holderNames(task).includes(actor.name);
}

function hasNewHistoryAction(previous: Task, next: Task, action: string): boolean {
  return (next.history ?? [])
    .slice((previous.history ?? []).length)
    .some((entry) => entry.action === action);
}

export function forbiddenProtectedTaskField(
  previous: Task,
  next: Task,
  actor: StaffUser,
  doneColumnId: string | undefined
): string | null {
  if (isTaskCreator(previous, actor)) return null;

  if (previous.title !== next.title) return "tên công việc";
  if (previous.description !== next.description) return "mô tả công việc";
  if (JSON.stringify(previous.tags ?? []) !== JSON.stringify(next.tags ?? [])) return "nhãn công việc";
  if ((previous.departmentId ?? "") !== (next.departmentId ?? "")) return "phòng ban công việc";
  if ((previous.stepId ?? "") !== (next.stepId ?? "")) return "giai đoạn công việc";
  if ((previous.folderName ?? "") !== (next.folderName ?? "")) return "tên thư mục";
  if (previous.createdAt !== next.createdAt) return "ngày tạo công việc";
  if (previous.priority !== next.priority) return "độ ưu tiên";
  if ((previous.dueDate ?? "") !== (next.dueDate ?? "")) return "hạn chót";
  if ((previous.sponsor ?? "") !== (next.sponsor ?? "")) return "người chủ trì";

  const workflowAllowed = canRunWorkflow(previous, actor);
  const previousHandoffs = previous.handoffs ?? [];
  const nextHandoffs = next.handoffs ?? [];
  const validHandoff = workflowAllowed &&
    nextHandoffs.length === previousHandoffs.length + 1 &&
    nextHandoffs[nextHandoffs.length - 1]?.assignee === next.assignee &&
    JSON.stringify(assigneeNames(nextHandoffs[nextHandoffs.length-1]).slice().sort()) === JSON.stringify(assigneeNames(next).slice().sort()) &&
    hasNewHistoryAction(previous, next, "handoff");
  const validCompletion = workflowAllowed &&
    !previous.completedAt && Boolean(next.completedAt) &&
    next.columnId === doneColumnId &&
    hasNewHistoryAction(previous, next, "completed");

  if (((previous.assignee ?? "") !== (next.assignee ?? "") || JSON.stringify(assigneeNames(previous).slice().sort()) !== JSON.stringify(assigneeNames(next).slice().sort())) && !validHandoff) {
    return "người đang cầm việc";
  }
  if (previous.columnId !== next.columnId && !validCompletion) {
    return "trạng thái";
  }
  return null;
}

import type { Task, HandoffEntry } from "@/types/board";

export function assigneeNames(value: Pick<Task, "assignee" | "assignees"> | Pick<HandoffEntry, "assignee" | "assignees">): string[] {
  return [...new Set(value.assignees ?? (value.assignee ? [value.assignee] : []))];
}

export function holderNames(task: Task): string[] {
  if (task.assignees) return assigneeNames(task);
  const steps=task.handoffs??[];
  const active=steps.find(step=>!step.completedAt);
  return active ? assigneeNames(active) : assigneeNames(task);
}

import { holderNames } from "@/lib/assignees";
import {
  formatDateKeyVN,
  getTaskCompletedAt,
  isTaskDone,
  isTaskVisibleToUser,
} from "@/lib/taskMetrics";
import type { Board, StaffUser } from "@/types/board";
import type { QuickTask } from "@/types/quickTask";

export type WorkStatus = "waiting" | "doing" | "done" | "quick";
export interface CalendarWork {
  id: string;
  title: string;
  boardId: string;
  boardTitle: string;
  people: string[];
  status: WorkStatus;
  dueDate?: string;
  completedDate?: string;
  overdue: boolean;
  href?: string;
  events: { date: string; label: string; people: string[] }[];
}

export function dateKey(value?: string | null): string | undefined {
  if (!value) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? formatDateKeyVN(ms) : undefined;
}

export function calendarWork(
  boards: Board[],
  quickTasks: QuickTask[],
  user: StaffUser | null,
  today: string,
): CalendarWork[] {
  if (!user) return [];
  const result: CalendarWork[] = [];
  for (const board of boards)
    for (const task of board.tasks) {
      if (!isTaskVisibleToUser(task, user)) continue;
      const done = isTaskDone(task, board);
      const people = holderNames(task);
      const active = task.handoffs?.find((h) => !h.completedAt);
      const status: WorkStatus = done
        ? "done"
        : active
          ? active.acceptedAt
            ? "doing"
            : "waiting"
          : board.columns.findIndex((c) => c.id === task.columnId) > 0
            ? "doing"
            : "waiting";
      const completedDate = dateKey(getTaskCompletedAt(task, board));
      const events: CalendarWork["events"] = [];
      const add = (date: string | undefined, label: string, names = people) => {
        if (date) events.push({ date, label, people: names });
      };
      if (task.handoffs?.length) {
        for (const h of task.handoffs) {
          const names = h.assignees ?? (h.assignee ? [h.assignee] : []);
          add(dateKey(h.startedAt), "Được giao", names);
          add(dateKey(h.acceptedAt), "Nhận việc", names);
        }
      } else add(dateKey(task.createdAt), "Được giao");
      add(task.dueDate, "Hạn chót");
      add(completedDate, "Hoàn thành");
      result.push({
        id: task.id,
        title: task.title,
        boardId: board.id,
        boardTitle: board.title,
        people,
        status,
        dueDate: task.dueDate,
        completedDate,
        overdue: !done && !!task.dueDate && task.dueDate < today,
        href: `/?board=${encodeURIComponent(board.id)}&task=${encodeURIComponent(task.id)}`,
        events,
      });
    }
  for (const task of quickTasks) {
    const assignees = task.assignees ?? [
      { id: task.assigneeId, name: task.assigneeName },
    ];
    if (user.role !== "admin" && !assignees.some((a) => a.id === user.id))
      continue;
    const people = assignees.map((a) => a.name);
    const completedDate = dateKey(task.completedAt);
    const events: CalendarWork["events"] = [];
    for (const [date, label] of [
      [dateKey(task.createdAt), "Được giao"],
      [task.dueDate, "Hạn chót"],
      [completedDate, "Hoàn thành"],
    ]) {
      if (date) events.push({ date, label: label!, people });
    }
    result.push({
      id: task.id,
      title: task.title,
      boardId: "quick",
      boardTitle: "Việc nhanh",
      people,
      status: task.completedAt ? "done" : "quick",
      dueDate: task.dueDate ?? undefined,
      completedDate,
      overdue: !task.completedAt && !!task.dueDate && task.dueDate < today,
      href:
        task.creatorId === user.id || assignees.some((a) => a.id === user.id)
          ? `/quick-tasks?task=${encodeURIComponent(task.id)}`
          : undefined,
      events,
    });
  }
  return result;
}

export const UNASSIGNED_PERSON = "__unassigned__";

export function matchesReportPerson(people: string[], person: string) {
  return (
    !person ||
    (person === UNASSIGNED_PERSON
      ? people.length === 0
      : people.includes(person))
  );
}

export interface DayWork {
  work: CalendarWork;
  events: CalendarWork["events"];
  people: string[];
}

// One task per day, while retaining who participated in each individual event.
export function dayWork(
  items: CalendarWork[],
  date: string,
  person = "",
  milestonesOnly = false,
): DayWork[] {
  const result: DayWork[] = [];
  for (const work of items) {
    const events = work.events.filter(
      (event) =>
        event.date === date &&
        matchesReportPerson(event.people, person) &&
        (!milestonesOnly ||
          event.label === "Hạn chót" ||
          event.label === "Hoàn thành"),
    );
    const seen = new Set<string>();
    const unique = events.filter((event) => {
      const key = JSON.stringify([event.label, [...event.people].sort()]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (unique.length)
      result.push({
        work,
        events: unique,
        people: [...new Set(unique.flatMap((event) => event.people))],
      });
  }
  return result.sort(
    (a, b) =>
      Number(b.work.overdue) - Number(a.work.overdue) ||
      Number(b.events.some((e) => e.label === "Hạn chót")) -
        Number(a.events.some((e) => e.label === "Hạn chót")) ||
      a.work.title.localeCompare(b.work.title, "vi"),
  );
}

export function workload(items: CalendarWork[], days: string[], person = "") {
  const mine = items.filter((t) => matchesReportPerson(t.people, person));
  const open = mine.filter((t) => t.status !== "done");
  return {
    open: open.length,
    overdue: open.filter((t) => t.overdue).length,
    waiting: open.filter((t) => t.status === "waiting").length,
    doing: open.filter((t) => t.status === "doing").length,
    quick: open.filter((t) => t.status === "quick").length,
    done: mine.filter((t) => t.completedDate && days.includes(t.completedDate))
      .length,
    lateDone: mine.filter(
      (t) =>
        t.completedDate &&
        days.includes(t.completedDate) &&
        t.dueDate &&
        t.completedDate > t.dueDate,
    ).length,
  };
}

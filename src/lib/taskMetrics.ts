import { assigneeNames } from "@/lib/assignees";
import { Board, HandoffEntry, StaffUser, Task } from "@/types/board";

export const DAY_MS = 86_400_000;

export function formatDuration(ms: number): string {
  const mins = Math.floor(Math.max(0, ms) / 60_000);
  if (mins < 1) return "dưới 1 phút";
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const remMins = mins % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ngày`);
  if (hours > 0) parts.push(`${hours} giờ`);
  if (remMins > 0 && days === 0) parts.push(`${remMins} phút`);
  return parts.join(" ");
}

export function formatDateKeyVN(ms: number): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ms);
}

export function getTaskRevisionCount(task: Task): number {
  return (task.handoffs ?? []).filter((h) => h.kind === "revision").length;
}

export function getTaskDurations(task: Task, nowMs: number) {
  const handoffs = task.handoffs ?? [];
  const endLimit = task.completedAt ? Date.parse(task.completedAt) : nowMs;
  let waitMs = 0;
  let workMs = 0;

  for (const h of handoffs) {
    const start = Date.parse(h.startedAt);
    if (Number.isNaN(start)) continue;
    const end = h.completedAt ? Date.parse(h.completedAt) : endLimit;
    const accepted = h.acceptedAt ? Date.parse(h.acceptedAt) : 0;

    if (accepted > 0) {
      waitMs += Math.max(0, accepted - start);
      workMs += Math.max(0, end - accepted);
    } else {
      waitMs += Math.max(0, end - start);
    }
  }

  const created = Date.parse(task.createdAt);
  const totalMs = Number.isNaN(created) ? 0 : Math.max(0, endLimit - created);

  return { waitMs, workMs, totalMs };
}

export function getStepDurations(step: HandoffEntry, fallbackEndMs: number) {
  const start = Date.parse(step.startedAt);
  if (Number.isNaN(start)) return { waitMs: 0, workMs: 0 };
  const end = step.completedAt ? Date.parse(step.completedAt) : fallbackEndMs;
  const accepted = step.acceptedAt ? Date.parse(step.acceptedAt) : 0;
  if (accepted > 0) {
    return {
      waitMs: Math.max(0, accepted - start),
      workMs: Math.max(0, end - accepted),
    };
  }
  return {
    waitMs: Math.max(0, end - start),
    workMs: 0,
  };
}

export function isTaskVisibleToUser(
  task: Task,
  user: StaffUser | null
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;

  if (task.createdById && task.createdById === user.id) return true;
  if (task.createdBy && task.createdBy === user.name) return true;
  if (task.sponsor && task.sponsor === user.name) return true;
  if (task.assignee && task.assignee === user.name) return true;
  if (task.assignees?.includes(user.name)) return true;

  return (task.handoffs ?? []).some(
    (h) => h.assignee === user.name || h.assignees?.includes(user.name) || h.handedOffBy === user.name
  );
}

export function isTaskDone(task: Task, board?: Board): boolean {
  if (task.completedAt) return true;
  if (!board || board.columns.length === 0) return false;
  const lastCol = board.columns[board.columns.length - 1];
  return task.columnId === lastCol.id;
}

export function getTaskCompletedAt(task: Task, board: Board): string | undefined {
  if (task.completedAt) return task.completedAt;
  const lastColumn = board.columns[board.columns.length - 1];
  if (!lastColumn || task.columnId !== lastColumn.id) return undefined;

  // Older saves did not persist completedAt. Recover the most recent completion
  // or move into the final column from the task's activity history.
  const completion = (task.history ?? [])
    .filter((entry) =>
      (entry.action === "completed" ||
        (entry.action === "status_changed" &&
          entry.detail.includes(`→ "${lastColumn.title}"`))) &&
      Number.isFinite(Date.parse(entry.createdAt))
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  return completion?.createdAt;
}

export function getWeekDates(todayKey: string, offset: number): string[] {
  const date = new Date(`${todayKey}T00:00:00Z`);
  const monday =
    date.getTime() - ((date.getUTCDay() + 6) % 7) * DAY_MS + offset * 7 * DAY_MS;
  return Array.from({ length: 7 }, (_, i) =>
    new Date(monday + i * DAY_MS).toISOString().slice(0, 10)
  );
}

export function getIsoWeekNumber(mondayKey: string): number {
  const thu = new Date(Date.parse(`${mondayKey}T00:00:00Z`) + 3 * DAY_MS);
  const year = thu.getUTCFullYear();
  return Math.ceil(((thu.getTime() - Date.UTC(year, 0, 1)) / DAY_MS + 1) / 7);
}

export function getTaskWeekCoverage(
  task: Task,
  board: Board,
  personName: string,
  days: string[],
  todayKey: string
): { levels: number[]; acceptedDays: Set<string> } {
  const handoffs = task.handoffs ?? [];
  const acceptedDays = new Set<string>();
  const done = isTaskDone(task, board);
  const dueKey = task.dueDate || "";

  const levels = days.map((d) => {
    let level = 0;
    for (const h of handoffs) {
      if (personName && !assigneeNames(h).includes(personName)) continue;
      const startMs = Date.parse(h.startedAt);
      if (Number.isNaN(startMs)) continue;
      const startKey = formatDateKeyVN(startMs);
      const endMs = h.completedAt ? Date.parse(h.completedAt) : 0;
      const endKey = endMs ? formatDateKeyVN(Math.max(startMs, endMs - 1)) : todayKey;

      if (h.acceptedAt) {
        const accMs = Date.parse(h.acceptedAt);
        if (!Number.isNaN(accMs)) {
          acceptedDays.add(formatDateKeyVN(accMs));
        }
      }

      if (d >= startKey && d <= endKey) {
        level = 2;
      } else if (!done && !endMs && dueKey && d > todayKey && d <= dueKey) {
        level = Math.max(level, 1);
      }
    }
    return level;
  });

  return { levels, acceptedDays };
}

export interface ReportBucket {
  assigned: Set<string>;
  received: Set<string>;
  handed: number;
  closed: Set<string>;
  onTime: number;
  open: Set<string>;
  holdMs: number;
}

export interface WeeklyGanttRow {
  task: Task;
  board: Board;
  cells: { accept: number; held: boolean }[];
}

export function buildWeeklyReport(
  boards: Board[],
  days: string[],
  personName: string,
  boardIdFilter: string,
  nowMs: number
) {
  const fromMs = Date.parse(`${days[0]}T00:00:00+07:00`);
  const limitMs = fromMs + 7 * DAY_MS;
  const within = (ms: number) => ms >= fromMs && ms < limitMs && ms <= nowMs;

  const people = new Map<string, ReportBucket>();
  const projects = new Map<string, ReportBucket>();
  const gantt: WeeklyGanttRow[] = [];

  const getBucket = (map: Map<string, ReportBucket>, key: string): ReportBucket => {
    let existing = map.get(key);
    if (!existing) {
      existing = {
        assigned: new Set(),
        received: new Set(),
        handed: 0,
        closed: new Set(),
        onTime: 0,
        open: new Set(),
        holdMs: 0,
      };
      map.set(key, existing);
    }
    return existing;
  };

  for (const board of boards) {
    if (boardIdFilter && board.id !== boardIdFilter) continue;

    for (const task of board.tasks) {
      const handoffs = task.handoffs ?? [];
      const done = isTaskDone(task, board);
      const completedAt = getTaskCompletedAt(task, board);
      const cells = days.map(() => ({ accept: 0, held: false }));
      let touched = false;

      for (let idx = 0; idx < handoffs.length; idx++) {
        const step = handoffs[idx];
        const owners = assigneeNames(step);
        if (personName && !owners.includes(personName)) continue;

        const startMs = Date.parse(step.startedAt);
        if (Number.isNaN(startMs)) continue;
        const acceptedMs = step.acceptedAt ? Date.parse(step.acceptedAt) : 0;
        const endMs = step.completedAt ? Date.parse(step.completedAt) : 0;

        const assigned = within(startMs);
        const received = Boolean(acceptedMs) && within(acceptedMs);
        const finished = Boolean(endMs) && within(endMs);

        const until = Math.min(endMs || nowMs, nowMs, limitMs);
        const begin = Math.max(acceptedMs || until, fromMs);
        const heldMs = Math.max(0, until - begin);

        const cutoff = Math.min(limitMs - 1, nowMs);
        const outstanding =
          cutoff >= fromMs && startMs <= cutoff && (!endMs || endMs > cutoff);

        if (!(assigned || received || finished || heldMs > 0 || outstanding)) {
          continue;
        }

        touched = true;
        const isFinalStep = finished && done && idx === handoffs.length - 1;

        for (const bucket of [
          ...owners.filter(name=>!personName||name===personName).map(name=>getBucket(people,name)),
          getBucket(projects, board.title),
        ]) {
          if (outstanding) bucket.open.add(task.id);
          if (assigned) bucket.assigned.add(task.id);
          if (received) bucket.received.add(task.id);
          if (finished && !isFinalStep) bucket.handed += 1;
          if (isFinalStep) {
            bucket.closed.add(task.id);
            if (!task.dueDate || formatDateKeyVN(endMs) <= task.dueDate) {
              bucket.onTime += 1;
            }
          }
          bucket.holdMs += heldMs;
        }

        for (let i = 0; i < 7; i++) {
          const dayStart = fromMs + i * DAY_MS;
          if (received && acceptedMs >= dayStart && acceptedMs < dayStart + DAY_MS) {
            cells[i].accept += 1;
          }
          if (heldMs > 0 && begin < dayStart + DAY_MS && until > dayStart) {
            cells[i].held = true;
          }
        }
      }

      if (completedAt) {
        const completedMs = Date.parse(completedAt);
        if (within(completedMs) && (!personName || assigneeNames(task).includes(personName))) {
          for (const bucket of [
            ...assigneeNames(task).filter(name=>!personName||name===personName).map(name=>getBucket(people,name)),
            getBucket(projects, board.title),
          ]) {
            if (!bucket.closed.has(task.id)) {
              bucket.closed.add(task.id);
              if (!task.dueDate || formatDateKeyVN(completedMs) <= task.dueDate) {
                bucket.onTime += 1;
              }
            }
          }
        }
      }

      if (touched) {
        gantt.push({ task, board, cells });
      }
    }
  }

  return { people, projects, gantt };
}

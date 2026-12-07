import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { Board, StaffUser, Task } from "@/types/board";
import { assigneeNames } from "@/lib/assignees";

export interface Receipt { id: string; name: string; acceptedAt: string | null; rejectedAt?: string | null; rejectionReason?: string; unknown: boolean }
export interface Assignment { kind: "task" | "quick"; taskId: string; roundId: string; signature: string; recipients: Receipt[] }

// Intentionally no task FK: workspace saves internally delete/reinsert task rows.
export async function ensureAssignmentTables(client: PoolClient) {
  await client.query(`CREATE TABLE IF NOT EXISTS work_assignments (
    kind TEXT NOT NULL, task_id TEXT NOT NULL, round_id TEXT NOT NULL,
    signature TEXT NOT NULL, recipients JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY(kind,task_id));`);
}

export function assignmentSpec(task: Task, users: Pick<StaffUser,"id"|"name">[]) {
  const step = task.handoffs?.at(-1);
  const names = [...new Set(assigneeNames(task).length ? assigneeNames(task) : step ? assigneeNames(step) : [])].sort();
  // Ambiguous legacy names are never silently attributed to the wrong account.
  const people = names.flatMap(name => {
    const matches = users.filter(user => user.name === name);
    return matches.length === 1 ? [matches[0]] : [];
  });
  return { signature: JSON.stringify([step?.id ?? "initial", names]), people, acceptedAt: step?.acceptedAt };
}

export async function syncAssignment(client: PoolClient, kind: Assignment["kind"], taskId: string,
  signature: string, people: Pick<StaffUser,"id"|"name">[], legacy: boolean, acceptedAt?: string) {
  const result = await client.query(`SELECT signature FROM work_assignments WHERE kind=$1 AND task_id=$2`,[kind,taskId]);
  if (result.rows[0]?.signature === signature) return;
  const recipients: Receipt[] = people.map(person => ({...person,
    acceptedAt: legacy && people.length === 1 ? acceptedAt ?? null : null,
    unknown: legacy && (kind === "quick" || people.length > 1 || !acceptedAt),
  }));
  await client.query(`INSERT INTO work_assignments(kind,task_id,round_id,signature,recipients)
    VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(kind,task_id) DO UPDATE SET
    round_id=EXCLUDED.round_id,signature=EXCLUDED.signature,recipients=EXCLUDED.recipients,updated_at=NOW()`,
    [kind,taskId,randomUUID(),signature,JSON.stringify(recipients)]);
}

export async function syncBoardAssignments(client: PoolClient, boards: Board[], previous: Board[]) {
  await ensureAssignmentTables(client);
  const users = (await client.query<StaffUser>("SELECT id,name FROM users")).rows;
  const old = new Map(previous.flatMap(board => board.tasks.map(task => [task.id,task] as const)));
  for (const board of boards) for (const task of board.tasks) {
    const spec = assignmentSpec(task,users), before = old.get(task.id);
    const legacy = Boolean(before && assignmentSpec(before,users).signature === spec.signature);
    await syncAssignment(client,"task",task.id,spec.signature,spec.people,legacy,spec.acceptedAt);
  }
}

export async function readAssignment(client: PoolClient, kind: Assignment["kind"], id: string): Promise<Assignment | undefined> {
  return (await client.query<Assignment>(`SELECT kind,task_id AS "taskId",round_id AS "roundId",signature,recipients
    FROM work_assignments WHERE kind=$1 AND task_id=$2`,[kind,id])).rows[0];
}

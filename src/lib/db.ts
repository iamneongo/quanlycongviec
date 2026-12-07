import { syncBoardAssignments } from "@/lib/assignmentStore";
import { Pool, PoolClient } from "pg";
import { INITIAL_BOARDS, INITIAL_DEPARTMENTS } from "@/data/initialData";
import {
  AppNotification,
  Board,
  Department,
  NotificationType,
  ProjectStatus,
  StaffUser,
  Task,
  UserRole,
} from "@/types/board";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { getTaskCompletedAt, isTaskVisibleToUser } from "@/lib/taskMetrics";
import { forbiddenProtectedTaskField, isTaskCreator } from "@/lib/taskPermissions";
import { archiveItem, ensureTrash } from "@/lib/trashStore";

declare global {
  var __pgPool: Pool | undefined;
  var __workspaceSchema: { pool: Pool; ready: Promise<void> } | undefined;
}

export function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured in environment variables.");
  }
  if (!globalThis.__pgPool) {
    const sslMode = new URL(process.env.DATABASE_URL).searchParams.get("sslmode");
    globalThis.__pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: sslMode === "require" ? { rejectUnauthorized: false } : false,
      max: 10,
    });
  }
  return globalThis.__pgPool;
}

export async function createTables(client: PoolClient) {
  // ALTER TABLE takes exclusive locks. Run schema setup once per pool/process,
  // shared across route bundles, rather than inside every concurrent request.
  const pool=getPool();
  if(globalThis.__workspaceSchema?.pool===pool)return globalThis.__workspaceSchema.ready;
  const entry={pool,ready:Promise.resolve()};
  entry.ready=initializeTables(client).catch(error=>{
    if(globalThis.__workspaceSchema===entry)globalThis.__workspaceSchema=undefined;
    throw error;
  });
  globalThis.__workspaceSchema=entry;
  return entry.ready;
}

async function initializeTables(client: PoolClient) {
  await ensureTrash(client);
  await client.query(`
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      employee_code TEXT UNIQUE,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      title TEXT NOT NULL DEFAULT '',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS boards (
      id TEXT PRIMARY KEY,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      icon TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      client_name TEXT,
      location TEXT,
      project_status TEXT DEFAULT 'design',
      project_lead TEXT,
      columns JSONB NOT NULL DEFAULT '[]'::jsonb,
      timeline_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    ALTER TABLE boards ALTER COLUMN department_id DROP NOT NULL;

    ALTER TABLE boards ADD COLUMN IF NOT EXISTS client_name TEXT;
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS location TEXT;
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS project_status TEXT DEFAULT 'design';
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS project_lead TEXT;
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS partner_name TEXT;
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS partner_type TEXT;
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'construction';
    ALTER TABLE boards ADD COLUMN IF NOT EXISTS lifecycle_status TEXT;
    UPDATE boards SET lifecycle_status = CASE WHEN project_status = 'completed'
      THEN 'completed' ELSE 'in_progress' END WHERE lifecycle_status IS NULL;
    ALTER TABLE boards ALTER COLUMN lifecycle_status SET DEFAULT 'in_progress';
    ALTER TABLE boards ALTER COLUMN lifecycle_status SET NOT NULL;

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      column_id TEXT NOT NULL,
      department_id TEXT,
      step_id TEXT,
      sponsor TEXT,
      handoffs JSONB NOT NULL DEFAULT '[]'::jsonb,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'medium',
      tags JSONB NOT NULL DEFAULT '[]'::jsonb,
      due_date TEXT,
      assignee TEXT,
      folder_name TEXT,
      documents JSONB NOT NULL DEFAULT '[]'::jsonb,
      subtasks JSONB NOT NULL DEFAULT '[]'::jsonb,
      history JSONB NOT NULL DEFAULT '[]'::jsonb,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS department_id TEXT;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assignees JSONB;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS history JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS created_by TEXT;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS created_by_id TEXT;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS final_document_id TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_code TEXT;
    ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS users_employee_code_uidx
      ON users (LOWER(employee_code))
      WHERE employee_code IS NOT NULL;
    WITH numbered AS (
      SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
      FROM users
      WHERE employee_code IS NULL OR employee_code = ''
    )
    UPDATE users u
      SET employee_code = 'NV' || LPAD(numbered.rn::text, 3, '0')
      FROM numbered
      WHERE u.id = numbered.id;
    UPDATE users
      SET role = CASE
        WHEN role IN ('director', 'manager') THEN 'admin'
        WHEN role = 'staff' THEN 'member'
        ELSE role
      END
      WHERE role IN ('director', 'manager', 'staff');

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      recipient_name TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      board_id TEXT,
      task_id TEXT,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS notifications_recipient_idx
      ON notifications (recipient_name, created_at DESC);

    CREATE TABLE IF NOT EXISTS workspace_meta (
      id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
      revision BIGINT NOT NULL DEFAULT 0
    );
    INSERT INTO workspace_meta (id, revision) VALUES (TRUE, 0)
      ON CONFLICT (id) DO NOTHING;
  `);
}

export async function loadWorkspaceFromDb(transactionClient?: PoolClient): Promise<{
  departments: Department[];
  boards: Board[];
  users: StaffUser[];
  revision: number;
}> {
  const client = transactionClient ?? await getPool().connect();
  try {
    if (!transactionClient) {
      await createTables(client);
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    }
    const revisionRow = await client.query<{ revision: string }>(
      "SELECT revision::text AS revision FROM workspace_meta WHERE id = TRUE"
    );

    const deptRows = await client.query<{
      id: string;
      name: string;
      icon: string;
      color: Department["color"];
    }>("SELECT id, name, icon, color FROM departments ORDER BY sort_order ASC");

    const userRows = await client.query<{
      id: string;
      employee_code: string | null;
      name: string;
      email: string | null;
      role: UserRole;
      department_id: string | null;
      title: string;
      active: boolean;
      created_at: Date | string;
    }>(
      `SELECT id, employee_code, name, email, role, department_id, title, active, created_at
       FROM users
       ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, name ASC`
    );

    const boardRows = await client.query<{
      id: string;
      department_id: string;
      icon: string;
      title: string;
      description: string;
      client_name: string | null;
      location: string | null;
      kind: Board["kind"];
      lifecycle_status: Board["lifecycleStatus"];
      partner_name: string | null;
      partner_type: Board["partnerType"] | null;
      project_status: ProjectStatus | null;
      project_lead: string | null;
      columns: Board["columns"];
      timeline_steps: Board["timelineSteps"];
    }>(
      `SELECT id, department_id, icon, title, description,
              client_name, location, project_status, project_lead, kind, lifecycle_status, partner_name, partner_type,
              columns, timeline_steps
       FROM boards ORDER BY sort_order ASC`
    );

    const taskRows = await client.query<{
      id: string;
      board_id: string;
      column_id: string;
      department_id: string | null;
      step_id: string | null;
      sponsor: string | null;
      handoffs: Task["handoffs"];
      title: string;
      description: string;
      priority: Task["priority"];
      tags: Task["tags"];
      due_date: string | null;
      assignee: string | null;
      assignees: string[] | null;
      folder_name: string | null;
      documents: Task["documents"];
      subtasks: Task["subtasks"];
      history: Task["history"];
      created_by: string | null;
      created_by_id: string | null;
      completed_at: Date | string | null;
      final_document_id: string | null;
      created_at: Date | string;
    }>(
      `SELECT id, board_id, column_id, department_id, step_id, sponsor, handoffs,
              title, description, priority, tags, due_date, assignee, assignees,
              folder_name, documents, subtasks, history, created_by, created_by_id,
              completed_at, final_document_id, created_at
       FROM tasks
       ORDER BY sort_order ASC`
    );

    const tasksByBoard = new Map<string, Task[]>();
    for (const r of taskRows.rows) {
      const list = tasksByBoard.get(r.board_id) ?? [];
      list.push({
        id: r.id,
        columnId: r.column_id,
        departmentId: r.department_id ?? undefined,
        stepId: r.step_id ?? undefined,
        sponsor: r.sponsor ?? undefined,
        handoffs: r.handoffs ?? [],
        title: r.title,
        description: r.description ?? "",
        priority: r.priority,
        tags: r.tags ?? [],
        dueDate: r.due_date ?? undefined,
        assignee: r.assignee ?? undefined,
        assignees: r.assignees ?? (r.assignee ? [r.assignee] : []),
        folderName: r.folder_name ?? undefined,
        documents: r.documents ?? [],
        subtasks: r.subtasks ?? [],
        history: r.history ?? [],
        createdBy: r.created_by ?? undefined,
        createdById: r.created_by_id ?? undefined,
        completedAt: r.completed_at
          ? r.completed_at instanceof Date ? r.completed_at.toISOString() : String(r.completed_at)
          : undefined,
        finalDocumentId: r.final_document_id ?? undefined,
        createdAt:
          r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at),
      });
      tasksByBoard.set(r.board_id, list);
    }

    const initialBoardMap = new Map(INITIAL_BOARDS.map((ib) => [ib.id, ib]));
    const boards: Board[] = boardRows.rows.map((b) => {
      const fallback = initialBoardMap.get(b.id);
      const board: Board = {
        id: b.id,
        kind: b.kind ?? "construction",
        lifecycleStatus: b.lifecycle_status ?? "in_progress",
        partnerName: b.partner_name ?? undefined,
        partnerType: b.partner_type ?? undefined,
        departmentId: b.department_id,
        icon: b.icon,
        title: b.title,
        description: b.description ?? "",
        clientName: b.client_name ?? fallback?.clientName,
        location: b.location ?? fallback?.location,
        projectStatus: b.project_status ?? fallback?.projectStatus ?? "design",
        projectLead: b.project_lead ?? fallback?.projectLead,
        columns: b.columns ?? [],
        timelineSteps: b.timeline_steps ?? [],
        tasks: tasksByBoard.get(b.id) ?? [],
      };
      return {
        ...board,
        tasks: board.tasks.map((task) => ({
          ...task,
          completedAt: getTaskCompletedAt(task, board),
        })),
      };
    });

    if (!transactionClient) await client.query("COMMIT");
    return {
      revision: Number(revisionRow.rows[0]?.revision ?? 0),
      departments: deptRows.rows,
      boards,
      users: userRows.rows.map((u) => ({
        id: u.id,
        employeeCode: u.employee_code ?? "",
        name: u.name,
        email: u.email ?? "",
        role: u.role,
        departmentId: u.department_id ?? undefined,
        title: u.title,
        active: u.active,
        createdAt:
          u.created_at instanceof Date
            ? u.created_at.toISOString()
            : String(u.created_at),
      })),
    };
  } catch (error) {
    if (!transactionClient) await client.query("ROLLBACK");
    throw error;
  } finally {
    if (!transactionClient) client.release();
  }
}

export async function listUsersFromDb(): Promise<StaffUser[]> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const res = await client.query<{
      id: string;
      employee_code: string | null;
      name: string;
      email: string | null;
      role: UserRole;
      department_id: string | null;
      title: string;
      active: boolean;
      created_at: Date | string;
    }>(
      `SELECT id, employee_code, name, email, role, department_id, title, active, created_at
       FROM users
       ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, name ASC`
    );
    return res.rows.map((u) => ({
      id: u.id,
      employeeCode: u.employee_code ?? "",
      name: u.name,
      email: u.email ?? "",
      role: u.role,
      departmentId: u.department_id ?? undefined,
      title: u.title,
      active: u.active,
      createdAt:
        u.created_at instanceof Date
          ? u.created_at.toISOString()
          : String(u.created_at),
    }));
  } finally {
    client.release();
  }
}

export async function getUserByIdFromDb(id: string): Promise<StaffUser | null> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const res = await client.query<{
      id: string;
      employee_code: string | null;
      name: string;
      email: string | null;
      role: UserRole;
      department_id: string | null;
      title: string;
      active: boolean;
    }>(
      "SELECT id, employee_code, name, email, role, department_id, title, active FROM users WHERE id = $1",
      [id]
    );
    const u = res.rows[0];
    if (!u) return null;
    return {
      id: u.id,
      employeeCode: u.employee_code ?? "",
      name: u.name,
      email: u.email ?? "",
      role: u.role,
      departmentId: u.department_id ?? undefined,
      title: u.title,
      active: u.active,
    };
  } finally {
    client.release();
  }
}

export async function countUsersInDb(): Promise<number> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const res = await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM users");
    return Number(res.rows[0]?.cnt ?? 0);
  } finally {
    client.release();
  }
}

export async function verifyUserCredentials(
  employeeCode: string,
  password: string
): Promise<{ user: StaffUser | null; error?: string }> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const res = await client.query<{
      id: string;
      employee_code: string | null;
      name: string;
      email: string | null;
      password_hash: string;
      role: UserRole;
      department_id: string | null;
      title: string;
      active: boolean;
    }>(
      "SELECT id, employee_code, name, email, password_hash, role, department_id, title, active FROM users WHERE LOWER(employee_code) = LOWER($1)",
      [employeeCode.trim()]
    );
    const row = res.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return { user: null, error: "Mã nhân viên hoặc mật khẩu không đúng." };
    }
    if (!row.active) {
      return { user: null, error: "Tài khoản này đang bị tạm khóa." };
    }
    return {
      user: {
        id: row.id,
        employeeCode: row.employee_code ?? "",
        name: row.name,
        email: row.email ?? "",
        role: row.role,
        departmentId: row.department_id ?? undefined,
        title: row.title,
        active: row.active,
      },
    };
  } finally {
    client.release();
  }
}

export async function createUserInDb(input: {
  employeeCode?: string;
  name: string;
  email?: string;
  password: string;
  role: UserRole;
  departmentId?: string;
  title: string;
}): Promise<StaffUser> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const id = `user-${Date.now()}`;
    const passwordHash = hashPassword(input.password);
    let code = input.employeeCode?.trim().toUpperCase() || "";
    if (!code) {
      const cntRes = await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM users");
      const nextNum = Number(cntRes.rows[0]?.cnt ?? 0) + 1;
      code = `NV${String(nextNum).padStart(3, "0")}`;
    }
    const emailVal = input.email?.trim() ? input.email.trim().toLowerCase() : null;
    const res = await client.query<{
      id: string;
      employee_code: string | null;
      name: string;
      email: string | null;
      role: UserRole;
      department_id: string | null;
      title: string;
      active: boolean;
      created_at: Date;
    }>(
      `INSERT INTO users (id, employee_code, name, email, password_hash, role, department_id, title, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
       RETURNING id, employee_code, name, email, role, department_id, title, active, created_at`,
      [
        id,
        code,
        input.name.trim(),
        emailVal,
        passwordHash,
        input.role,
        input.departmentId || null,
        input.title.trim(),
      ]
    );
    const u = res.rows[0];
    return {
      id: u.id,
      employeeCode: u.employee_code ?? code,
      name: u.name,
      email: u.email ?? "",
      role: u.role,
      departmentId: u.department_id ?? undefined,
      title: u.title,
      active: u.active,
      createdAt: u.created_at.toISOString(),
    };
  } finally {
    client.release();
  }
}

export async function updateUserInDb(
  id: string,
  patch: {
    employeeCode?: string;
    name?: string;
    email?: string | null;
    role?: UserRole;
    departmentId?: string | null;
    title?: string;
    active?: boolean;
    password?: string;
  }
): Promise<StaffUser | null> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (patch.employeeCode !== undefined) {
      const code = patch.employeeCode.trim().toUpperCase();
      if (code) {
        fields.push(`employee_code = $${idx++}`);
        values.push(code);
      }
    }
    if (patch.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(patch.name.trim());
    }
    if (patch.email !== undefined) {
      const emailVal = patch.email?.trim() ? patch.email.trim().toLowerCase() : null;
      fields.push(`email = $${idx++}`);
      values.push(emailVal);
    }
    if (patch.role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(patch.role);
    }
    if (patch.departmentId !== undefined) {
      fields.push(`department_id = $${idx++}`);
      values.push(patch.departmentId || null);
    }
    if (patch.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(patch.title.trim());
    }
    if (patch.active !== undefined) {
      fields.push(`active = $${idx++}`);
      values.push(patch.active);
    }
    if (patch.password) {
      fields.push(`password_hash = $${idx++}`);
      values.push(hashPassword(patch.password));
    }

    if (fields.length === 0) return getUserByIdFromDb(id);
    values.push(id);

    const res = await client.query<{
      id: string;
      employee_code: string | null;
      name: string;
      email: string | null;
      role: UserRole;
      department_id: string | null;
      title: string;
      active: boolean;
    }>(
      `UPDATE users SET ${fields.join(", ")} WHERE id = $${idx}
       RETURNING id, employee_code, name, email, role, department_id, title, active`,
      values
    );
    const u = res.rows[0];
    if (!u) return null;
    return {
      id: u.id,
      employeeCode: u.employee_code ?? "",
      name: u.name,
      email: u.email ?? "",
      role: u.role,
      departmentId: u.department_id ?? undefined,
      title: u.title,
      active: u.active,
    };
  } finally {
    client.release();
  }
}

export async function deleteUserInDb(id: string): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("DELETE FROM users WHERE id = $1", [id]);
  } finally {
    client.release();
  }
}

export async function listDepartmentsFromDb(): Promise<Department[]> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const res = await client.query<{
      id: string;
      name: string;
      icon: string;
      color: Department["color"];
    }>("SELECT id, name, icon, color FROM departments ORDER BY sort_order ASC");
    return res.rows;
  } finally {
    client.release();
  }
}

export async function createDepartmentInDb(input: {
  name: string;
  icon: string;
  color: Department["color"];
}): Promise<Department> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    await client.query("BEGIN");
    const maxRes = await client.query<{ max_order: number | null }>(
      "SELECT MAX(sort_order) AS max_order FROM departments"
    );
    const nextOrder = (maxRes.rows[0]?.max_order ?? -1) + 1;
    const id = `dept-${Date.now()}`;
    const res = await client.query<{
      id: string;
      name: string;
      icon: string;
      color: Department["color"];
    }>(
      `INSERT INTO departments (id, name, icon, color, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, icon, color`,
      [id, input.name.trim(), input.icon || "🏢", input.color || "blue", nextOrder]
    );
    await client.query("UPDATE workspace_meta SET revision = revision + 1 WHERE id = TRUE");
    await client.query("COMMIT");
    return res.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateDepartmentInDb(
  id: string,
  patch: { name?: string; icon?: string; color?: Department["color"] }
): Promise<Department | null> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    if (patch.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(patch.name.trim());
    }
    if (patch.icon !== undefined) {
      fields.push(`icon = $${idx++}`);
      values.push(patch.icon);
    }
    if (patch.color !== undefined) {
      fields.push(`color = $${idx++}`);
      values.push(patch.color);
    }
    if (fields.length === 0) return null;
    values.push(id);
    await client.query("BEGIN");
    const res = await client.query<{
      id: string;
      name: string;
      icon: string;
      color: Department["color"];
    }>(
      `UPDATE departments SET ${fields.join(", ")} WHERE id = $${idx}
       RETURNING id, name, icon, color`,
      values
    );
    if (res.rows.length > 0) {
      await client.query("UPDATE workspace_meta SET revision = revision + 1 WHERE id = TRUE");
    }
    await client.query("COMMIT");
    return res.rows[0] ?? null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteDepartmentInDb(id: string): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    // Reassign any boards referencing this department to another remaining department
    // so deleting a department never cascades and wipes out Công trình boards!
    const otherRes = await client.query<{ id: string }>(
      "SELECT id FROM departments WHERE id <> $1 ORDER BY sort_order ASC LIMIT 1",
      [id]
    );
    const fallbackId = otherRes.rows[0]?.id;
    if (!fallbackId) {
      throw new Error("Không thể xóa phòng ban cuối cùng.");
    }
    await client.query("BEGIN");
    await client.query(
      "UPDATE boards SET department_id = $1 WHERE department_id = $2",
      [fallbackId, id]
    );
    await client.query("DELETE FROM departments WHERE id = $1", [id]);
    await client.query("UPDATE workspace_meta SET revision = revision + 1 WHERE id = TRUE");
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export class WorkspaceConflictError extends Error {}
export class WorkspacePermissionError extends Error {}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).filter((key) => record[key] !== undefined).sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function boardMetadata(board: Board): unknown {
  return {
    kind: board.kind ?? "construction", lifecycleStatus: board.lifecycleStatus ?? (board.projectStatus === "completed" ? "completed" : "in_progress"),
    partnerName: board.partnerName ?? null, partnerType: board.partnerType ?? null,
    id: board.id, departmentId: board.departmentId, icon: board.icon,
    title: board.title, description: board.description,
    clientName: board.clientName, location: board.location,
    projectStatus: board.projectStatus, projectLead: board.projectLead,
    columns: board.columns, timelineSteps: board.timelineSteps,
  };
}

export async function saveWorkspaceToDb(
  departments: Department[],
  boards: Board[],
  options: { expectedRevision?: number; actor?: StaffUser; resetDepartments?: boolean; restoreTrashId?: string } = {}
): Promise<number> {
  const current = await loadWorkspaceFromDb();
  if (options.actor) {
    const nextLocations = new Map(boards.flatMap(board => board.tasks.map(task => [task.id, board.id] as const)));
    for (const board of current.boards) for (const task of board.tasks) {
      // Member GET responses omit invisible tasks; absence must keep those tasks.
      const omittedHidden = options.actor.role === "member" && !isTaskVisibleToUser(task, options.actor);
      if (omittedHidden || isTaskCreator(task, options.actor)) continue;
      const nextBoard = nextLocations.get(task.id);
      if (!nextBoard) throw new WorkspacePermissionError("Chỉ người tạo công việc được xóa công việc.");
      if (nextBoard !== board.id) throw new WorkspacePermissionError("Chỉ người tạo công việc được chuyển công việc sang bảng khác.");
    }
  }
  if (options.actor?.role === "member") {
    if (stableStringify(current.boards.map(boardMetadata)) !==
        stableStringify(boards.map(boardMetadata))) {
      throw new WorkspacePermissionError("Thành viên không thể sửa công trình hoặc cột.");
    }
    for (const oldBoard of current.boards) {
      const nextBoard = boards.find((board) => board.id === oldBoard.id)!;
      const hiddenIds = new Set(oldBoard.tasks
        .filter((task) => !isTaskVisibleToUser(task, options.actor!))
        .map((task) => task.id));
      if (nextBoard.tasks.some((task) => hiddenIds.has(task.id))) {
        throw new WorkspacePermissionError("Không thể sửa công việc ngoài phạm vi được giao.");
      }
    }
  }
  const previousTasks = new Map(current.boards.flatMap((board) =>
    board.tasks.map((task) => [task.id, task] as const)
  ));
  const safeBoards = boards.map((board) => {
    const oldBoard = current.boards.find((item) => item.id === board.id);
    const submitted = board.tasks.map((task) => {
      const previous = previousTasks.get(task.id);
      if (previous && options.actor) {
        const forbiddenField = forbiddenProtectedTaskField(
          previous,
          task,
          options.actor,
          oldBoard?.columns[oldBoard.columns.length - 1]?.id
        );
        if (forbiddenField) {
          throw new WorkspacePermissionError(
            `Chỉ người tạo công việc được sửa ${forbiddenField}.`
          );
        }
      }
      return {
        ...task,
        sponsor: previous ? task.sponsor : task.sponsor ?? options.actor?.name,
        createdBy: previous ? previous.createdBy : options.actor?.name ?? task.createdBy,
        createdById: previous ? previous.createdById : options.actor?.id ?? task.createdById,
      };
    });
    if (options.actor?.role !== "member" || !oldBoard) {
      return { ...board, tasks: submitted };
    }
    const visible = [...submitted];
    const currentIds = new Set(oldBoard.tasks.map((task) => task.id));
    const merged = oldBoard.tasks.flatMap((task) => {
      if (!isTaskVisibleToUser(task, options.actor!)) return [task];
      const index = visible.findIndex((item) => item.id === task.id);
      return index < 0 ? [] : [visible.splice(index, 1)[0]];
    });
    return { ...board, tasks: [...merged, ...visible.filter((task) => !currentIds.has(task.id))] };
  });
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    await client.query("BEGIN");
    const version = await client.query<{ revision: string }>(
      "SELECT revision::text AS revision FROM workspace_meta WHERE id = TRUE FOR UPDATE"
    );
    if (options.expectedRevision !== undefined &&
        Number(version.rows[0]?.revision ?? 0) !== options.expectedRevision) {
      throw new WorkspaceConflictError("Workspace đã thay đổi ở phiên khác.");
    }

    if (options.restoreTrashId) {
      const restored = await client.query(`DELETE FROM trash_items WHERE id=$1 AND expires_at>NOW() RETURNING id`, [options.restoreTrashId]);
      if (!restored.rowCount) throw new WorkspaceConflictError("Mục đã được khôi phục hoặc hết hạn.");
    }
    // Snapshot only user-visible deletions, never the internal task rewrite below.
    if (options.actor || options.resetDepartments) {
      const actor = options.actor;
      const nextIds = new Set(safeBoards.flatMap(board=>board.tasks.map(task=>task.id)));
      for (const board of current.boards) {
        if (!safeBoards.some(next=>next.id===board.id)) {
          await archiveItem(client,{kind:"board",entityId:board.id,title:board.title,
            actorId:actor?.id??"system",actorName:actor?.name??"Hệ thống",payload:board});
        } else for (const task of board.tasks) if (!nextIds.has(task.id)) {
          await archiveItem(client,{kind:"task",entityId:task.id,title:task.title,parentId:board.id,parentTitle:board.title,
            ownerId:task.createdById,actorId:actor?.id??"system",actorName:actor?.name??"Hệ thống",payload:task});
        }
      }
    }

    // Only the administrator's reset operation writes departments here.
    for (let i = 0; options.resetDepartments && i < departments.length; i++) {
      const d = departments[i];
      await client.query(
        `INSERT INTO departments (id, name, icon, color, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           icon = EXCLUDED.icon,
           color = EXCLUDED.color,
           sort_order = EXCLUDED.sort_order`,
        [d.id, d.name, d.icon, d.color, i]
      );
    }

    const boardIds = safeBoards.map((b) => b.id);
    if (boardIds.length > 0) {
      await client.query(
        "DELETE FROM boards WHERE NOT (id = ANY($1::text[]))",
        [boardIds]
      );
    } else {
      await client.query("DELETE FROM boards");
    }

    await client.query("DELETE FROM tasks");

    for (let i = 0; i < safeBoards.length; i++) {
      const b = safeBoards[i];
      await client.query(
        `INSERT INTO boards (
          id, department_id, icon, title, description,
          client_name, location, project_status, project_lead,
          columns, timeline_steps, sort_order, kind, lifecycle_status, partner_name, partner_type
        )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13, $14, $15, $16)
         ON CONFLICT (id) DO UPDATE SET
           department_id = EXCLUDED.department_id,
           icon = EXCLUDED.icon,
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           client_name = EXCLUDED.client_name,
           location = EXCLUDED.location,
           project_status = EXCLUDED.project_status,
           project_lead = EXCLUDED.project_lead,
           columns = EXCLUDED.columns,
           timeline_steps = EXCLUDED.timeline_steps,
           sort_order = EXCLUDED.sort_order,
           kind = EXCLUDED.kind,
           lifecycle_status = EXCLUDED.lifecycle_status,
           partner_name = EXCLUDED.partner_name, partner_type = EXCLUDED.partner_type`,
        [
          b.id,
          b.departmentId || null,
          b.icon,
          b.title,
          b.description,
          b.clientName ?? null,
          b.location ?? null,
          b.projectStatus ?? "design",
          b.projectLead ?? null,
          JSON.stringify(b.columns),
          JSON.stringify(b.timelineSteps),
          i,
          b.kind ?? "construction",
          b.lifecycleStatus ?? (b.projectStatus === "completed" ? "completed" : "in_progress"),
          b.partnerName?.trim() || null,
          b.partnerType ?? null,
        ]
      );

      for (let j = 0; j < b.tasks.length; j++) {
        const t = b.tasks[j];
        await client.query(
          `INSERT INTO tasks (
            id, board_id, column_id, department_id, step_id, sponsor, handoffs,
            title, description, priority, tags, due_date, assignee,
            folder_name, documents, subtasks, history, sort_order, created_at,
            created_by, created_by_id, completed_at, final_document_id, assignees
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7::jsonb,
            $8, $9, $10, $11::jsonb, $12, $13,
            $14, $15::jsonb, $16::jsonb, $17::jsonb, $18, $19,
            $20, $21, $22, $23, $24::jsonb
          )`,
          [
            t.id,
            b.id,
            t.columnId,
            t.departmentId ?? null,
            t.stepId ?? null,
            t.sponsor ?? null,
            JSON.stringify(t.handoffs ?? []),
            t.title,
            t.description ?? "",
            t.priority ?? "medium",
            JSON.stringify(t.tags ?? []),
            t.dueDate ?? null,
            t.assignee ?? null,
            t.folderName ?? null,
            JSON.stringify(t.documents ?? []),
            JSON.stringify(t.subtasks ?? []),
            JSON.stringify(t.history ?? []),
            j,
            t.createdAt || new Date().toISOString(),
            t.createdBy ?? null,
            t.createdById ?? null,
            t.completedAt ?? null,
            t.finalDocumentId ?? null,
            JSON.stringify(t.assignees ?? (t.assignee ? [t.assignee] : [])),
          ]
        );
      }
    }

    await syncBoardAssignments(client, safeBoards, current.boards);
    const nextVersion = await client.query<{ revision: string }>(
      "UPDATE workspace_meta SET revision = revision + 1 WHERE id = TRUE RETURNING revision::text AS revision"
    );
    await client.query("COMMIT");
    return Number(nextVersion.rows[0].revision);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function resetWorkspaceInDb(): Promise<{
  departments: Department[];
  boards: Board[];
}> {
  await saveWorkspaceToDb(INITIAL_DEPARTMENTS, INITIAL_BOARDS, { resetDepartments: true });
  return {
    departments: INITIAL_DEPARTMENTS,
    boards: INITIAL_BOARDS,
  };
}

export async function listNotificationsForUser(
  user: StaffUser
): Promise<AppNotification[]> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const res = await client.query<{
      id: string;
      recipient_user_id: string | null;
      recipient_name: string;
      actor_name: string;
      type: NotificationType;
      title: string;
      message: string;
      board_id: string | null;
      task_id: string | null;
      is_read: boolean;
      created_at: Date | string;
    }>(
      `SELECT id, recipient_user_id, recipient_name, actor_name, type, title, message,
              board_id, task_id, is_read, created_at
       FROM notifications
       WHERE recipient_user_id = $1 OR LOWER(recipient_name) = LOWER($2)
       ORDER BY created_at DESC
       LIMIT 40`,
      [user.id, user.name]
    );
    return res.rows.map((r) => ({
      id: r.id,
      recipientUserId: r.recipient_user_id ?? undefined,
      recipientName: r.recipient_name,
      actorName: r.actor_name,
      type: r.type,
      title: r.title,
      message: r.message,
      boardId: r.board_id ?? undefined,
      taskId: r.task_id ?? undefined,
      read: r.is_read,
      createdAt:
        r.created_at instanceof Date
          ? r.created_at.toISOString()
          : String(r.created_at),
    }));
  } finally {
    client.release();
  }
}

export async function createNotificationsInDb(
  items: {
    recipientName: string;
    actorName: string;
    type: NotificationType;
    title: string;
    message: string;
    boardId?: string;
    taskId?: string;
  }[]
): Promise<AppNotification[]> {
  const valid = items.filter(
    (item) =>
      item.recipientName.trim() &&
      item.recipientName.trim().toLowerCase() !== item.actorName.trim().toLowerCase()
  );
  if (valid.length === 0) return [];

  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    const userRes = await client.query<{ id: string; name: string }>(
      "SELECT id, name FROM users"
    );
    const userIdByName = new Map(
      userRes.rows.map((u) => [u.name.trim().toLowerCase(), u.id])
    );

    const created: AppNotification[] = [];
    for (let i = 0; i < valid.length; i++) {
      const item = valid[i];
      const id = `notif-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const recUserId =
        userIdByName.get(item.recipientName.trim().toLowerCase()) ?? null;
      const res = await client.query<{ created_at: Date }>(
        `INSERT INTO notifications (
          id, recipient_user_id, recipient_name, actor_name, type, title, message, board_id, task_id, is_read
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE)
        RETURNING created_at`,
        [
          id,
          recUserId,
          item.recipientName.trim(),
          item.actorName.trim(),
          item.type,
          item.title,
          item.message,
          item.boardId ?? null,
          item.taskId ?? null,
        ]
      );
      created.push({
        id,
        recipientUserId: recUserId ?? undefined,
        recipientName: item.recipientName.trim(),
        actorName: item.actorName.trim(),
        type: item.type,
        title: item.title,
        message: item.message,
        boardId: item.boardId,
        taskId: item.taskId,
        read: false,
        createdAt: res.rows[0].created_at.toISOString(),
      });
    }
    return created;
  } finally {
    client.release();
  }
}

export async function markNotificationsReadInDb(
  user: StaffUser,
  notificationId?: string
): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await createTables(client);
    if (notificationId) {
      await client.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE id = $1 AND (recipient_user_id = $2 OR LOWER(recipient_name) = LOWER($3))`,
        [notificationId, user.id, user.name]
      );
    } else {
      await client.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE recipient_user_id = $1 OR LOWER(recipient_name) = LOWER($2)`,
        [user.id, user.name]
      );
    }
  } finally {
    client.release();
  }
}

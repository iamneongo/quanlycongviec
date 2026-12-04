import { randomUUID } from "node:crypto";
import { PoolClient } from "pg";
import { createTables, getPool } from "@/lib/db";
import { StaffUser, Column } from "@/types/board";
import { QuickTask, QuickTaskList } from "@/types/quickTask";

export class QuickTaskError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

let quickSchemaReady: Promise<void> | undefined;

export async function ensureQuickTasks(client: PoolClient) {
  if (!quickSchemaReady) {
    quickSchemaReady = initializeQuickTasks(client).catch((error) => {
      quickSchemaReady = undefined;
      throw error;
    });
  }
  await quickSchemaReady;
}

async function initializeQuickTasks(client: PoolClient) {
  await createTables(client);
  await client.query(`CREATE TABLE IF NOT EXISTS quick_tasks (
    id TEXT PRIMARY KEY, title TEXT NOT NULL,
    creator_id TEXT NOT NULL REFERENCES users(id), assignee_id TEXT NOT NULL REFERENCES users(id),
    due_date TEXT, completed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    history JSONB NOT NULL DEFAULT '[]'::jsonb, converted_board_id TEXT, converted_task_id TEXT
  );
  CREATE INDEX IF NOT EXISTS quick_tasks_assignee_idx ON quick_tasks(assignee_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS quick_tasks_creator_idx ON quick_tasks(creator_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS quick_task_messages (
    id TEXT PRIMARY KEY, seq BIGSERIAL UNIQUE NOT NULL,
    task_id TEXT NOT NULL REFERENCES quick_tasks(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL DEFAULT '',
    attachments JSONB NOT NULL DEFAULT '[]'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS quick_messages_task_seq_idx ON quick_task_messages(task_id,seq);
  CREATE TABLE IF NOT EXISTS quick_task_reads (
    task_id TEXT NOT NULL REFERENCES quick_tasks(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_seq BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(task_id,user_id)
  );`);
}

const selectTask = `SELECT q.id, q.title, q.creator_id AS "creatorId", c.name AS "creatorName",
  q.assignee_id AS "assigneeId", a.name AS "assigneeName", q.due_date AS "dueDate",
  q.completed_at AS "completedAt", q.created_at AS "createdAt",
  q.converted_board_id AS "convertedBoardId", q.converted_task_id AS "convertedTaskId"
  FROM quick_tasks q JOIN users c ON c.id=q.creator_id JOIN users a ON a.id=q.assignee_id`;

async function readTask(client: PoolClient, id: string): Promise<QuickTask> {
  return (await client.query<QuickTask>(`${selectTask} WHERE q.id=$1`, [id])).rows[0];
}

async function withMessageCounts(client: PoolClient, tasks: QuickTask[], actorId: string) {
  if (!tasks.length) return tasks;
  const result=await client.query<{task_id:string;total:string;unread:string}>(`SELECT m.task_id,count(*) AS total,
    count(*) FILTER(WHERE m.sender_id<>$2 AND m.seq>COALESCE(r.last_read_seq,0)) AS unread
    FROM quick_task_messages m LEFT JOIN quick_task_reads r ON r.task_id=m.task_id AND r.user_id=$2
    WHERE m.task_id=ANY($1::text[]) GROUP BY m.task_id`,[tasks.map(t=>t.id),actorId]);
  const counts=new Map(result.rows.map(row=>[row.task_id,row]));
  return tasks.map(task=>({...task,messageCount:Number(counts.get(task.id)?.total??0),unreadCount:Number(counts.get(task.id)?.unread??0)}));
}

async function notify(client: PoolClient, recipient: string, actor: StaffUser, task: QuickTask, completed: boolean) {
  if (recipient === actor.id) return;
  await client.query(`INSERT INTO notifications(id,recipient_user_id,recipient_name,actor_name,type,title,message,task_id)
    SELECT $1,id,name,$3,$4,$5,$6,$7 FROM users WHERE id=$2`,
  [randomUUID(), recipient, actor.name, completed ? "completed" : "assigned",
    completed ? "Việc nhanh đã xong" : "Bạn có việc nhanh mới",
    `${actor.name} ${completed ? "đã hoàn thành" : "đã giao cho bạn"}: ${task.title}`, task.id]);
}

export async function listQuickTasks(actor: StaffUser, params: URLSearchParams): Promise<QuickTaskList> {
  const client = await getPool().connect();
  try {
    await ensureQuickTasks(client);
    const sent = params.get("view") === "sent";
    const done = params.get("status") === "done";
    const search = (params.get("q") ?? "").trim().slice(0, 200);
    const page = Math.max(0, Math.min(100000, Number(params.get("page")) || 0));
    const base = `q.${sent ? "creator_id" : "assignee_id"}=$1 AND q.converted_task_id IS NULL`;
    const focusedId = params.get("id");
    if (focusedId) {
      const tasks = await client.query<QuickTask>(`${selectTask} WHERE q.id=$1 AND (q.creator_id=$2 OR q.assignee_id=$2)`, [focusedId,actor.id]);
      return { tasks:await withMessageCounts(client,tasks.rows,actor.id),total:tasks.rows.length,openCount:0 };
    }
    const where = `${base} AND q.completed_at IS ${done ? "NOT " : ""}NULL AND ( $2='' OR q.title ILIKE '%' || $2 || '%')`;
    const tasks = await client.query<QuickTask>(`${selectTask} WHERE ${where} ORDER BY ${done ? "q.completed_at DESC," : ""} q.created_at DESC,q.id LIMIT 30 OFFSET $3`, [actor.id, search, Math.floor(page)*30]);
    const total = await client.query<{total:string}>(`SELECT count(*) AS total FROM quick_tasks q WHERE ${where}`, [actor.id, search]);
    const count = await client.query<{total:string}>(`SELECT count(*) AS total FROM quick_tasks q WHERE ${base} AND q.completed_at IS NULL`, [actor.id]);
    return { tasks: await withMessageCounts(client,tasks.rows,actor.id), total: Number(total.rows[0].total), openCount: Number(count.rows[0].total) };
  } finally { client.release(); }
}

export async function createQuickTask(actor: StaffUser, input: { id: string; title: string; assigneeId: string; dueDate?: string | null }) {
  const client = await getPool().connect();
  try {
    await ensureQuickTasks(client); await client.query("BEGIN");
    const recipient = await client.query("SELECT id FROM users WHERE id=$1 AND active=TRUE", [input.assigneeId]);
    if (!recipient.rowCount) throw new QuickTaskError("Người nhận không còn hoạt động.");
    const result = await client.query(`INSERT INTO quick_tasks(id,title,creator_id,assignee_id,due_date,history)
      VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id`,
    [input.id,input.title,actor.id,input.assigneeId,input.dueDate || null,JSON.stringify([{ action:"created", actor:actor.name, at:new Date().toISOString() }])]);
    const task = await readTask(client,input.id);
    if (!task || task.creatorId !== actor.id || task.title !== input.title || task.assigneeId !== input.assigneeId || task.dueDate !== (input.dueDate || null)) throw new QuickTaskError("Mã yêu cầu đã được sử dụng.",409);
    if (result.rowCount) await notify(client,input.assigneeId,actor,task,false);
    await client.query("COMMIT"); return task;
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

export async function updateQuickTask(actor: StaffUser, id: string, action: "done" | "reopen" | "convert", boardId?: string) {
  const client = await getPool().connect();
  try {
    await ensureQuickTasks(client); await client.query("BEGIN");
    // Match the workspace lock order before inserting a task into a board.
    if (action === "convert") await client.query("SELECT revision FROM workspace_meta WHERE id=TRUE FOR UPDATE");
    await client.query("SELECT id FROM quick_tasks WHERE id=$1 FOR UPDATE",[id]);
    const task = await readTask(client,id);
    if (!task || (task.creatorId !== actor.id && task.assigneeId !== actor.id)) throw new QuickTaskError("Không tìm thấy việc hoặc bạn không có quyền xử lý.",404);
    if (task.convertedTaskId) throw new QuickTaskError("Việc này đã chuyển vào bảng. Hãy tải lại danh sách.",409);
    if (action === "convert") {
      if (task.creatorId !== actor.id) throw new QuickTaskError("Chỉ người giao được chuyển việc vào bảng.",403);
      const board = (await client.query<{columns:Column[];department_id:string}>("SELECT columns,department_id FROM boards WHERE id=$1",[boardId])).rows[0];
      if (!board?.columns?.length) throw new QuickTaskError("Bảng không còn tồn tại hoặc chưa có cột.");
      const taskId = `task-${randomUUID()}`;
      const column = task.completedAt ? board.columns[board.columns.length-1] : board.columns[0];
      const history = [{ id:randomUUID(),action:"created",actor:task.creatorName,detail:"Tạo từ Việc nhanh",createdAt:task.createdAt,stepCode:"Khởi tạo" },
        {id:randomUUID(),action:"updated",actor:actor.name,detail:"Chuyển việc nhanh vào bảng",createdAt:new Date().toISOString(),stepCode:"Khởi tạo"}];
      if (task.completedAt) history.push({id:randomUUID(),action:"completed",actor:task.assigneeName,detail:"Đã hoàn thành trong Việc nhanh",createdAt:String(task.completedAt),stepCode:"Khởi tạo"});
      await client.query(`INSERT INTO tasks(id,board_id,column_id,department_id,title,assignee,sponsor,due_date,created_by,created_by_id,created_at,completed_at,history)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,[taskId,boardId,column.id,board.department_id,task.title,task.assigneeName,task.creatorName,task.dueDate,task.creatorName,task.creatorId,task.createdAt,task.completedAt,JSON.stringify(history)]);
      await client.query("UPDATE quick_tasks SET converted_board_id=$2,converted_task_id=$3 WHERE id=$1",[id,boardId,taskId]);
      await client.query("UPDATE workspace_meta SET revision=revision+1 WHERE id=TRUE");
    } else {
      const changed = action === "done" ? !task.completedAt : Boolean(task.completedAt);
      if (changed) {
        await client.query(`UPDATE quick_tasks SET completed_at=${action === "done" ? "NOW()" : "NULL"}, history=history || $2::jsonb WHERE id=$1`,[id,JSON.stringify([{action,actor:actor.name,at:new Date().toISOString()}])]);
        if (action === "done") await notify(client,task.creatorId,actor,task,true);
      }
    }
    const updated = await readTask(client,id); await client.query("COMMIT"); return updated;
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

import type { StaffUser, Board, Task } from "@/types/board";
import {
  createTables,
  getPool,
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
  WorkspaceConflictError,
  WorkspacePermissionError,
} from "@/lib/db";

export class TrashError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export async function purgeExpiredTrash() {
  const client = await getPool().connect();
  try {
    await createTables(client);
    await client.query("BEGIN");
    // A quick task is retained in place so messages and their read cursors survive.
    if (
      (await client.query("SELECT to_regclass('public.quick_tasks') AS name"))
        .rows[0]?.name
    ) {
      await client.query(
        `DELETE FROM quick_tasks WHERE id IN (SELECT entity_id FROM trash_items WHERE kind='quick' AND expires_at<=NOW())`,
      );
    }
    await client.query("DELETE FROM trash_items WHERE expires_at<=NOW()");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

type TrashRow = {
  id: string;
  kind: "board" | "task" | "quick";
  entity_id: string;
  title: string;
  parent_id: string | null;
  parent_title: string | null;
  owner_id: string | null;
  deleted_by: string;
  deleted_by_name: string;
  deleted_at: string;
  expires_at: string;
  payload: Board | Task;
};
const allowed = (item: TrashRow, actor: StaffUser) =>
  item.kind === "board" ? actor.role === "admin" : item.owner_id === actor.id;

export async function listTrash(actor: StaffUser) {
  await purgeExpiredTrash();
  const result = await getPool().query<TrashRow>(
    `SELECT id,kind,entity_id,title,parent_id,parent_title,owner_id,deleted_by,deleted_by_name,deleted_at,expires_at FROM trash_items WHERE expires_at>NOW() AND (owner_id=$1 OR ($2::boolean AND kind='board')) ORDER BY deleted_at DESC`,
    [actor.id, actor.role === "admin"],
  );
  return result.rows;
}

export async function restoreTrash(actor: StaffUser, id: string) {
  await purgeExpiredTrash();
  const result = await getPool().query<TrashRow>(
    "SELECT * FROM trash_items WHERE id=$1 AND expires_at>NOW()",
    [id],
  );
  const item = result.rows[0];
  if (!item || !allowed(item, actor))
    throw new TrashError(
      "Không tìm thấy mục hoặc bạn không có quyền khôi phục.",
      404,
    );
  if (item.kind === "quick") {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const row = await client.query(
        "DELETE FROM trash_items WHERE id=$1 AND expires_at>NOW() RETURNING entity_id",
        [id],
      );
      if (!row.rowCount)
        throw new TrashError("Mục đã được khôi phục hoặc hết hạn.", 409);
      await client.query("UPDATE quick_tasks SET deleted_at=NULL WHERE id=$1", [
        item.entity_id,
      ]);
      await client.query("COMMIT");
      return;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  const workspace = await loadWorkspaceFromDb();
  const allIds = new Set(
    workspace.boards.flatMap((board) => board.tasks.map((task) => task.id)),
  );
  if (item.kind === "board") {
    const board = item.payload as Board;
    if (
      workspace.boards.some((b) => b.id === board.id) ||
      board.tasks.some((task) => allIds.has(task.id))
    )
      throw new TrashError(
        "ID công trình hoặc công việc đã tồn tại. Chưa khôi phục để tránh ghi đè.",
        409,
      );
    if (
      board.departmentId &&
      !workspace.departments.some((d) => d.id === board.departmentId)
    )
      board.departmentId = "";
    board.tasks = board.tasks.map((task) => ({
      ...task,
      departmentId: workspace.departments.some(
        (d) => d.id === task.departmentId,
      )
        ? task.departmentId
        : undefined,
    }));
    workspace.boards.push(board);
  } else {
    const board = workspace.boards.find((b) => b.id === item.parent_id);
    if (!board)
      throw new TrashError(
        "Hãy khôi phục công trình gốc trước khi khôi phục công việc.",
        409,
      );
    const task = item.payload as Task;
    if (allIds.has(task.id))
      throw new TrashError(
        "Công việc đã tồn tại. Chưa khôi phục để tránh ghi đè.",
        409,
      );
    if (!board.columns.some((c) => c.id === task.columnId))
      task.columnId = board.columns[0]?.id ?? task.columnId;
    if (
      task.departmentId &&
      !workspace.departments.some((d) => d.id === task.departmentId)
    )
      task.departmentId = undefined;
    board.tasks.push(task);
  }
  // Preserve original creator fields. Authorization was checked against the snapshot above.
  await saveWorkspaceToDb(workspace.departments, workspace.boards, {
    expectedRevision: workspace.revision,
    restoreTrashId: id,
  });
}

export function trashFailure(error: unknown) {
  const status =
    error instanceof TrashError
      ? error.status
      : error instanceof WorkspaceConflictError
        ? 409
        : error instanceof WorkspacePermissionError
          ? 403
          : 500;
  return Response.json(
    {
      error:
        error instanceof Error && status !== 500
          ? error.message
          : "Không thể xử lý thùng rác.",
    },
    { status },
  );
}

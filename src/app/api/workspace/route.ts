import { NextResponse } from "next/server";
import {
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
  WorkspaceConflictError,
  WorkspacePermissionError,
} from "@/lib/db";
import { Board, Department } from "@/types/board";
import { requireUser } from "@/lib/apiAuth";
import { isTaskVisibleToUser } from "@/lib/taskMetrics";

export async function GET() {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const data = await loadWorkspaceFromDb();
    if (auth.user.role === "member") {
      return NextResponse.json({
        ...data,
        boards: data.boards.map((board) => ({
          ...board,
          tasks: board.tasks.filter((task) => isTaskVisibleToUser(task, auth.user)),
        })),
      });
    }
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/workspace error:", error);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu từ PostgreSQL." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const body = (await request.json()) as {
      departments?: Department[];
      boards?: Board[];
      revision?: number;
    };
    if (!Array.isArray(body.departments) || !Array.isArray(body.boards) ||
        !Number.isSafeInteger(body.revision) || (body.revision ?? -1) < 0 ||
        body.boards.some((board) => !board || !Array.isArray(board.tasks) ||
          board.tasks.some(task=>!task || (task.assignees!==undefined&&(!Array.isArray(task.assignees)||task.assignees.some(name=>typeof name!=="string"||!name.trim())||new Set(task.assignees).size!==task.assignees.length||task.assignee!==task.assignees[0]))) ||
          (board.kind !== undefined && !["construction", "department", "outsource"].includes(board.kind)) ||
          (board.partnerName !== undefined && (typeof board.partnerName !== "string" || !board.partnerName.trim() || board.partnerName.length>200)) ||
          (board.partnerType !== undefined && !["company","individual"].includes(board.partnerType)) ||
          (board.lifecycleStatus !== undefined && !["in_progress", "completed"].includes(board.lifecycleStatus)))) {
      return NextResponse.json(
        { error: "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }
    const revision = await saveWorkspaceToDb(body.departments, body.boards, {
      expectedRevision: body.revision,
      actor: auth.user,
    });
    return NextResponse.json({ ok: true, revision });
  } catch (error) {
    if (error instanceof WorkspaceConflictError) {
      return NextResponse.json({ error: "Dữ liệu đã thay đổi ở phiên khác. Tải lại trước khi sửa tiếp." }, { status: 409 });
    }
    if (error instanceof WorkspacePermissionError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("PUT /api/workspace error:", error);
    return NextResponse.json(
      { error: "Không thể lưu dữ liệu vào PostgreSQL." },
      { status: 500 }
    );
  }
}

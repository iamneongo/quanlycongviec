import { NextResponse } from "next/server";
import { loadWorkspaceFromDb, saveWorkspaceToDb } from "@/lib/db";
import { Board, Department } from "@/types/board";

export async function GET() {
  try {
    const data = await loadWorkspaceFromDb();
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
    const body = (await request.json()) as {
      departments?: Department[];
      boards?: Board[];
    };
    if (!Array.isArray(body.departments) || !Array.isArray(body.boards)) {
      return NextResponse.json(
        { error: "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }
    await saveWorkspaceToDb(body.departments, body.boards);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PUT /api/workspace error:", error);
    return NextResponse.json(
      { error: "Không thể lưu dữ liệu vào PostgreSQL." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { deleteDepartmentInDb, updateDepartmentInDb } from "@/lib/db";
import { TagColor } from "@/types/board";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      icon?: string;
      color?: TagColor;
    };
    const department = await updateDepartmentInDb(id, body);
    if (!department) {
      return NextResponse.json(
        { error: "Không tìm thấy phòng ban." },
        { status: 404 }
      );
    }
    return NextResponse.json({ department });
  } catch (err) {
    console.error("PATCH /api/departments/[id] error:", err);
    return NextResponse.json(
      { error: "Không thể cập nhật phòng ban." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await deleteDepartmentInDb(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không thể xóa phòng ban.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

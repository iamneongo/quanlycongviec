import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { deleteUserInDb, getUserByIdFromDb, updateUserInDb } from "@/lib/db";
import { UserRole } from "@/types/board";

async function requireAdmin() {
  const sessionId = await getSessionUserId();
  if (!sessionId) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  const actor = await getUserByIdFromDb(sessionId);
  if (!actor || !actor.active || actor.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ tài khoản Quản trị mới có quyền thao tác." },
      { status: 403 }
    );
  }
  return null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authErr = await requireAdmin();
    if (authErr) return authErr;

    const { id } = await context.params;
    const body = (await request.json()) as {
      employeeCode?: string;
      name?: string;
      email?: string | null;
      role?: UserRole;
      departmentId?: string | null;
      title?: string;
      active?: boolean;
      password?: string;
    };

    const user = await updateUserInDb(id, body);
    if (!user) {
      return NextResponse.json(
        { error: "Không tìm thấy nhân sự." },
        { status: 404 }
      );
    }
    return NextResponse.json({ user });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("duplicate key") || msg.includes("unique")) {
      return NextResponse.json(
        {
          error: msg.includes("employee_code")
            ? "Mã nhân viên này đã tồn tại trong hệ thống."
            : "Mã nhân viên hoặc Email này đã tồn tại trong hệ thống.",
        },
        { status: 409 }
      );
    }
    console.error("PATCH /api/users/[id] error:", err);
    return NextResponse.json(
      { error: "Không thể cập nhật tài khoản." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authErr = await requireAdmin();
    if (authErr) return authErr;

    const { id } = await context.params;
    await deleteUserInDb(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/users/[id] error:", err);
    return NextResponse.json(
      { error: "Không thể xóa tài khoản." },
      { status: 500 }
    );
  }
}

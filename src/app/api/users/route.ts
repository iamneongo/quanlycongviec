import { NextResponse } from "next/server";
import { createUserInDb, listUsersFromDb } from "@/lib/db";
import { UserRole } from "@/types/board";
import { requireUser } from "@/lib/apiAuth";

export async function GET() {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const users = await listUsersFromDb();
    return NextResponse.json({ users });
  } catch (err) {
    console.error("GET /api/users error:", err);
    return NextResponse.json(
      { error: "Không thể tải danh sách nhân sự." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser(true);
    if (auth.error) return auth.error;
    const body = (await request.json()) as {
      employeeCode?: string;
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      departmentId?: string;
      title?: string;
    };

    if (!body.name?.trim() || !body.password?.trim()) {
      return NextResponse.json(
        { error: "Vui lòng nhập Họ tên và Mật khẩu." },
        { status: 400 }
      );
    }

    const user = await createUserInDb({
      employeeCode: body.employeeCode,
      name: body.name,
      email: body.email,
      password: body.password,
      role: body.role === "admin" ? "admin" : "member",
      departmentId: body.departmentId,
      title: body.title ?? "",
    });
    return NextResponse.json({ user }, { status: 201 });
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
    console.error("POST /api/users error:", err);
    return NextResponse.json(
      { error: "Không thể cấp tài khoản mới." },
      { status: 500 }
    );
  }
}

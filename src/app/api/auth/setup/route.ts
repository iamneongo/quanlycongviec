import { NextResponse } from "next/server";
import { assertSessionSecretConfigured, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { countUsersInDb, createUserInDb } from "@/lib/db";

export async function GET() {
  try {
    const count = await countUsersInDb();
    return NextResponse.json({ needsSetup: count === 0 });
  } catch (err) {
    console.error("GET /api/auth/setup error:", err);
    return NextResponse.json({ needsSetup: false }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    assertSessionSecretConfigured();
    const count = await countUsersInDb();
    if (count > 0) {
      return NextResponse.json(
        { error: "Hệ thống đã có tài khoản, vui lòng đăng nhập." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      employeeCode?: string;
      name?: string;
      password?: string;
    };

    if (!body.employeeCode?.trim() || !body.name?.trim() || !body.password?.trim()) {
      return NextResponse.json(
        { error: "Vui lòng nhập Mã nhân viên, Họ tên và Mật khẩu." },
        { status: 400 }
      );
    }

    const user = await createUserInDb({
      employeeCode: body.employeeCode,
      name: body.name,
      password: body.password,
      role: "admin",
      title: "Quản trị hệ thống",
    });

    const token = signSessionToken(user.id);
    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    console.error("POST /api/auth/setup error:", err);
    return NextResponse.json(
      { error: "Không thể khởi tạo tài khoản quản trị." },
      { status: 500 }
    );
  }
}

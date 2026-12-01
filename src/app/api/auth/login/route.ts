import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { verifyUserCredentials } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      employeeCode?: string;
      email?: string;
      password?: string;
    };

    const code = (body.employeeCode ?? body.email ?? "").trim();
    if (!code || !body.password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ mã nhân viên và mật khẩu." },
        { status: 400 }
      );
    }

    const { user, error } = await verifyUserCredentials(code, body.password);
    if (!user) {
      return NextResponse.json(
        { error: error || "Đăng nhập thất bại." },
        { status: 401 }
      );
    }

    const token = signSessionToken(user.id);
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi đăng nhập." },
      { status: 500 }
    );
  }
}

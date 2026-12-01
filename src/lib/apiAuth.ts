import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { getUserByIdFromDb } from "@/lib/db";
import { StaffUser } from "@/types/board";

type AuthResult = { user: StaffUser; error?: never } | { user?: never; error: NextResponse };

export async function requireUser(adminOnly = false): Promise<AuthResult> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 }) };
  }
  const user = await getUserByIdFromDb(userId);
  if (!user || !user.active) {
    return { error: NextResponse.json({ error: "Phiên đăng nhập không còn hiệu lực." }, { status: 401 }) };
  }
  if (adminOnly && user.role !== "admin") {
    return { error: NextResponse.json({ error: "Chỉ tài khoản Quản trị mới có quyền thao tác." }, { status: 403 }) };
  }
  return { user };
}

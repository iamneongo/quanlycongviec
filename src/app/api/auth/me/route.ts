import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { getUserByIdFromDb } from "@/lib/db";

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ user: null });
    }
    const user = await getUserByIdFromDb(userId);
    if (!user || !user.active) {
      return NextResponse.json({ user: null });
    }
    return NextResponse.json({ user });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ user: null }, { status: 500 });
  }
}

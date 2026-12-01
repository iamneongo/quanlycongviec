import { NextResponse } from "next/server";
import { resetWorkspaceInDb } from "@/lib/db";
import { requireUser } from "@/lib/apiAuth";

export async function POST() {
  try {
    const auth = await requireUser(true);
    if (auth.error) return auth.error;
    const data = await resetWorkspaceInDb();
    return NextResponse.json(data);
  } catch (error) {
    console.error("POST /api/workspace/reset error:", error);
    return NextResponse.json(
      { error: "Không thể khôi phục dữ liệu mẫu trong PostgreSQL." },
      { status: 500 }
    );
  }
}

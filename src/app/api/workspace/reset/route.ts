import { NextResponse } from "next/server";
import { resetWorkspaceInDb } from "@/lib/db";

export async function POST() {
  try {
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

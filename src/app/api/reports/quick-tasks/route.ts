import { connection, NextResponse } from "next/server";
import { requireUser } from "@/lib/apiAuth";
import { reportQuickTasks } from "@/lib/quickTasks";
import { DAY_MS } from "@/lib/taskMetrics";

export async function GET(request: Request) {
  await connection();
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const week = new URL(request.url).searchParams.get("week") ?? "";
    const start = Date.parse(`${week}T00:00:00+07:00`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(week) ||
      !Number.isFinite(start) ||
      new Date(start + 7 * 3600000).toISOString().slice(0, 10) !== week
    ) {
      return NextResponse.json(
        { error: "Ngày bắt đầu tuần không hợp lệ." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        tasks: await reportQuickTasks(
          auth.user,
          new Date(start).toISOString(),
          new Date(start + 7 * DAY_MS).toISOString(),
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Report quick tasks error:", error);
    return NextResponse.json(
      { error: "Không tải được việc nhanh. Hãy thử lại." },
      { status: 500 },
    );
  }
}

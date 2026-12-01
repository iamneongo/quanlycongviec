import { NextResponse } from "next/server";
import { createDepartmentInDb, listDepartmentsFromDb } from "@/lib/db";
import { TagColor } from "@/types/board";
import { requireUser } from "@/lib/apiAuth";

export async function GET() {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const departments = await listDepartmentsFromDb();
    return NextResponse.json({ departments });
  } catch (err) {
    console.error("GET /api/departments error:", err);
    return NextResponse.json(
      { error: "Không thể tải danh sách phòng ban." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser(true);
    if (auth.error) return auth.error;
    const body = (await request.json()) as {
      name?: string;
      icon?: string;
      color?: TagColor;
    };
    if (!body.name?.trim()) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên phòng ban." },
        { status: 400 }
      );
    }
    const department = await createDepartmentInDb({
      name: body.name,
      icon: body.icon ?? "🏢",
      color: body.color ?? "blue",
    });
    return NextResponse.json({ department }, { status: 201 });
  } catch (err) {
    console.error("POST /api/departments error:", err);
    return NextResponse.json(
      { error: "Không thể tạo phòng ban mới." },
      { status: 500 }
    );
  }
}

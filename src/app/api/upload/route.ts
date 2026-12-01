import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { requireUser } from "@/lib/apiAuth";

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15MB

function inferType(filename: string): "pdf" | "doc" | "sheet" | "file" {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") return "pdf";
  if ([".xls", ".xlsx", ".csv"].includes(ext)) return "sheet";
  if ([".doc", ".docx", ".txt", ".md"].includes(ext)) return "doc";
  return "file";
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Không tìm thấy file tải lên." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File vượt quá giới hạn 15MB." },
        { status: 400 }
      );
    }

    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });

    const safeBase = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueName = `${Date.now()}-${safeBase}`;
    const destPath = path.join(uploadsDir, uniqueName);

    const bytes = await file.arrayBuffer();
    await fs.writeFile(destPath, Buffer.from(bytes));

    return NextResponse.json(
      {
        name: file.name,
        url: `/uploads/${uniqueName}`,
        size: file.size,
        type: inferType(file.name),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/upload error:", err);
    return NextResponse.json(
      { error: "Không thể lưu file tải lên." },
      { status: 500 }
    );
  }
}

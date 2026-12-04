import { NextResponse } from "next/server";
import Busboy from "busboy";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import fs from "fs/promises";
import path from "path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { checkQuickParticipant } from "@/lib/quickMessages";
import { QuickTaskError } from "@/lib/quickTasks";
import { requireUser } from "@/lib/apiAuth";

function inferType(filename: string): "pdf" | "doc" | "sheet" | "file" {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") return "pdf";
  if ([".xls", ".xlsx", ".csv"].includes(ext)) return "sheet";
  if ([".doc", ".docx", ".txt", ".md"].includes(ext)) return "doc";
  return "file";
}

export async function POST(request: Request) {
  let destPath: string | undefined;
  let writePromise: Promise<void> | undefined;
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;
    const quickTaskId = new URL(request.url).searchParams.get("quickTaskId");
    if (quickTaskId) await checkQuickParticipant(auth.user.id, quickTaskId);
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data") || !request.body) {
      return NextResponse.json(
        { error: "Yêu cầu tải lên không hợp lệ." },
        { status: 400 }
      );
    }
    let parser: ReturnType<typeof Busboy>;
    try {
      parser = Busboy({
        headers: { "content-type": contentType },
        limits: { files: 1, parts: 1 },
      });
    } catch {
      return NextResponse.json(
        { error: "Yêu cầu tải lên không hợp lệ." },
        { status: 400 }
      );
    }

    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });

    let uploaded: { name: string; url: string; size: number; type: ReturnType<typeof inferType> } | undefined;
    parser.on("file", (field, stream, info) => {
      if (field !== "file" || !info.filename || uploaded) {
        stream.resume();
        return;
      }
      const name = path.basename(info.filename.replace(/\\/g, "/"));
      const safeBase = name.replace(/[^a-zA-Z0-9._-]/g, "_") || "file";
      const uniqueName = `${Date.now()}-${randomUUID()}-${safeBase}`;
      destPath = path.join(uploadsDir, uniqueName);
      uploaded = { name, url: `/uploads/${uniqueName}`, size: 0, type: inferType(name) };
      const counter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          uploaded!.size += chunk.length;
          callback(null, chunk);
        },
      });
      writePromise = pipeline(stream, counter, createWriteStream(destPath, { flags: "wx" }));
      void writePromise.catch((error) => parser.destroy(error));
    });

    await pipeline(Readable.fromWeb(request.body as import("node:stream/web").ReadableStream), parser);
    if (!uploaded || !writePromise) {
      return NextResponse.json(
        { error: "Không tìm thấy file tải lên." },
        { status: 400 }
      );
    }
    await writePromise;

    return NextResponse.json(
      uploaded,
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof QuickTaskError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (writePromise) await writePromise.catch(() => {});
    if (destPath) await fs.rm(destPath, { force: true }).catch(() => {});
    console.error("POST /api/upload error:", err);
    return NextResponse.json(
      { error: "Không thể lưu file tải lên." },
      { status: 500 }
    );
  }
}

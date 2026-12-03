import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { requireUser } from "@/lib/apiAuth";

const contentTypes: Record<string, string> = {
  ".csv": "text/csv; charset=utf-8",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".log": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

async function serveUpload(
  context: RouteContext<"/uploads/[filename]">,
  headOnly: boolean
): Promise<Response> {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { filename } = await context.params;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(filename)) {
    return new Response(null, { status: 404 });
  }

  const filePath = path.join(process.cwd(), "public", "uploads", filename);
  const file = await stat(filePath).catch(() => null);
  if (!file?.isFile()) return new Response(null, { status: 404 });

  const headers = {
    "Content-Type": contentTypes[path.extname(filename).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": String(file.size),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  return new Response(
    headOnly ? null : (Readable.toWeb(createReadStream(filePath)) as ReadableStream),
    { headers }
  );
}

export async function GET(
  _request: Request,
  context: RouteContext<"/uploads/[filename]">
) {
  return serveUpload(context, false);
}

export async function HEAD(
  _request: Request,
  context: RouteContext<"/uploads/[filename]">
) {
  return serveUpload(context, true);
}

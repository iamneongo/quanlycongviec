import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { requireUser } from "@/lib/apiAuth";
import { getOfficePreview, PreviewError } from "@/lib/officePreview";

export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  try {
    const file = await getOfficePreview(
      new URL(request.url).searchParams.get("filename") ?? "",
    );
    const info = await stat(file);
    return new Response(
      Readable.toWeb(createReadStream(file)) as ReadableStream,
      {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Length": String(info.size),
          "Content-Disposition": "inline",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof PreviewError
            ? error.message
            : "Không thể mở tài liệu.",
      },
      { status: error instanceof PreviewError ? error.status : 500 },
    );
  }
}

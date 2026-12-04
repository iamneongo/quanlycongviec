"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { officePreviewUrl } from "@/lib/filePreview";

export default function OfficeFilePreview({
  url,
  name,
}: {
  url: string;
  name: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number;
    pdf?: string;
    error?: string;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const load = async () => {
      try {
        const endpoint = officePreviewUrl(url);
        if (!endpoint)
          throw new Error(
            "Không thể mở tài liệu này trong ứng dụng. Vui lòng tải bản gốc.",
          );
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(
            data.error ||
              "Không thể tạo bản xem trước. Vui lòng thử lại hoặc tải bản gốc.",
          );
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setResult({ attempt, pdf: objectUrl });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            attempt,
            error:
              error instanceof Error ? error.message : "Không thể mở tài liệu.",
          });
      }
    };
    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, attempt]);

  if (result?.attempt === attempt && result.pdf)
    return (
      <iframe
        src={result.pdf}
        title={name}
        className="h-[72vh] w-full rounded-lg border border-[var(--notion-border)] bg-white"
      />
    );
  if (result?.attempt === attempt && result.error)
    return (
      <div
        role="alert"
        className="rounded-lg border border-[var(--notion-border)] bg-[var(--background)] p-6 text-center text-[13px]"
      >
        <p>{result.error}</p>
        <button
          type="button"
          onClick={() => setAttempt((value) => value + 1)}
          className="mt-3 rounded border border-[var(--notion-border)] px-3 py-1.5 text-[#2383e2]"
        >
          Thử lại
        </button>
      </div>
    );
  return (
    <div
      role="status"
      className="flex min-h-40 items-center justify-center gap-2 text-[13px] text-[var(--notion-muted)]"
    >
      <Loader2 className="h-4 w-4 animate-spin" />
      Đang chuẩn bị bản xem trước…
    </div>
  );
}

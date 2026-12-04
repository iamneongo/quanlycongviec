"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

export default function PdfFilePreview({
  url,
  name,
}: {
  url: string;
  name: string;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const [rendered, setRendered] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) =>
      setWidth(Math.max(240, entries[0].contentRect.width - 24)),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let live = true;
    let task: ReturnType<typeof import("pdfjs-dist").getDocument> | undefined;
    void import("pdfjs-dist")
      .then(async (lib) => {
        if (!live) return;
        lib.GlobalWorkerOptions.workerSrc = `/pdfjs/pdf.worker.min.mjs?v=${lib.version}`;
        task = lib.getDocument({
          url,
          cMapUrl: "/pdfjs/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: "/pdfjs/standard_fonts/",
          wasmUrl: "/pdfjs/wasm/",
        });
        const document = await task.promise;
        if (live) setPdf(document);
      })
      .catch(() => {
        if (live)
          setError("Không thể hiển thị PDF. Bạn vẫn có thể tải bản gốc.");
      });
    return () => {
      live = false;
      void task?.destroy();
    };
  }, [url]);
  useEffect(() => {
    if (!pdf) return;
    let live = true;
    let render: RenderTask | undefined;
    void pdf
      .getPage(page)
      .then(async (source) => {
        if (!live || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const base = source.getViewport({ scale: 1 });
        const viewport = source.getViewport({
          scale: (width / base.width) * zoom,
        });
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        render = source.render({
          canvas,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        });
        await render.promise;
        if (live) setRendered(`${page}:${width}:${zoom}`);
      })
      .catch((error) => {
        if (live && error?.name !== "RenderingCancelledException")
          setError("Không thể vẽ trang tài liệu. Vui lòng thử mở lại.");
      });
    return () => {
      live = false;
      render?.cancel();
    };
  }, [pdf, page, width, zoom]);
  return (
    <div ref={containerRef} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!pdf || page === 1}
            onClick={() => setPage((value) => value - 1)}
            className="rounded border px-2 py-1 disabled:opacity-40"
          >
            Trang trước
          </button>
          <span aria-live="polite">
            Trang {page} / {pdf?.numPages ?? "…"}
          </span>
          <button
            type="button"
            disabled={!pdf || page === pdf.numPages}
            onClick={() => setPage((value) => value + 1)}
            className="rounded border px-2 py-1 disabled:opacity-40"
          >
            Trang sau
          </button>
        </div>
        <select
          aria-label="Thu phóng tài liệu"
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
          className="rounded border border-[var(--notion-border)] bg-[var(--background)] px-2 py-1"
        >
          <option value={1}>Vừa khung</option>
          <option value={1.5}>150%</option>
          <option value={2}>200%</option>
        </select>
      </div>
      {error ? (
        <p role="alert" className="p-4 text-[13px]">
          {error}
        </p>
      ) : (
        <>
          {rendered !== `${page}:${width}:${zoom}` && (
            <p
              role="status"
              className="mb-2 text-[12px] text-[var(--notion-muted)]"
            >
              Đang hiển thị tài liệu…
            </p>
          )}
          <div className="max-h-[65vh] overflow-auto rounded border border-[var(--notion-border)] bg-white p-2">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`${name} — trang ${page}`}
              className="mx-auto"
            />
          </div>
        </>
      )}
    </div>
  );
}

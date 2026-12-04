"use client";

import React, { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";
import { DocumentItem } from "@/types/board";
import OfficeFilePreview from "@/components/OfficeFilePreview";
import { fileExtension, officeExtensions } from "@/lib/filePreview";

interface FilePreviewModalProps {
  doc: DocumentItem | null;
  onClose: () => void;
  zIndex?: number;
}

export default function FilePreviewModal({
  doc,
  onClose,
  zIndex = 90,
}: FilePreviewModalProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textError, setTextError] = useState(false);

  const ext = doc ? fileExtension(doc.name, doc.url) : "";
  const isImage = ["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext);
  const isPdf = doc?.type === "pdf" || ext === "pdf";
  const isText = ["txt", "csv", "json", "md", "log"].includes(ext);

  useEffect(() => {
    if (!doc) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [doc, onClose]);

  useEffect(() => {
    if (!doc || !isText) return;
    let cancelled = false;
    fetch(doc.url)
      .then((res) => {
        if (!res.ok) throw new Error("Failed");
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) {
          setTextContent(txt);
          setTextError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setTextError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [doc, isText]);

  if (!doc) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Xem trước: ${doc.name}`}
      style={{ zIndex }}
      className="fixed inset-0 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[880px] flex-col overflow-hidden rounded-xl border border-[var(--notion-border)] bg-[var(--background)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--notion-border)] px-5 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 shrink-0 text-[#2383e2]" />
            <div className="min-w-0">
              <h3 className="truncate text-[14px] font-semibold text-[var(--foreground)]">
                {doc.name}
              </h3>
              {(doc.uploadedBy || doc.size) && (
                <p className="text-[11.5px] text-[var(--notion-muted)]">
                  {doc.uploadedBy ? `Người tải lên: ${doc.uploadedBy}` : ""}
                  {doc.uploadedBy && doc.size ? " · " : ""}
                  {doc.size ? doc.size : ""}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={doc.url}
              download={doc.name}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2383e2] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#1b6ec2]"
            >
              <Download className="h-3.5 w-3.5" />
              Tải bản gốc
            </a>
            <a
              href={doc.url}
              target="_blank"
              rel="noreferrer"
              title="Mở tab mới"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--notion-border)] px-2.5 py-1.5 text-[12px] text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              aria-label="Đóng xem trước"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto bg-[var(--notion-sidebar)]/50 p-4">
          {isImage ? (
            <div className="flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={doc.url}
                alt={doc.name}
                className="max-h-[72vh] max-w-full rounded-lg border border-[var(--notion-border)] object-contain shadow-xs"
              />
            </div>
          ) : officeExtensions.has(ext) ? (
            <OfficeFilePreview key={doc.url} url={doc.url} name={doc.name} />
          ) : isPdf ? (
            <iframe
              src={doc.url}
              title={doc.name}
              className="h-[72vh] w-full rounded-lg border border-[var(--notion-border)] bg-white"
            />
          ) : isText ? (
            textError ? (
              <div className="rounded-lg border border-[var(--notion-border)] bg-[var(--background)] p-6 text-center text-[13px] text-[var(--notion-muted)]">
                Không thể đọc nội dung tệp văn bản. Vui lòng dùng nút{" "}
                <strong>Tải bản gốc</strong> ở trên.
              </div>
            ) : (
              <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--notion-border)] bg-[var(--background)] p-4 font-mono text-[12.5px] leading-relaxed text-[var(--foreground)]">
                {textContent ?? "Đang tải nội dung..."}
              </pre>
            )
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--notion-border)] bg-[var(--background)] px-6 py-12 text-center">
              <FileText className="h-10 w-10 text-[#2383e2]" />
              <h4 className="mt-3 text-[14.5px] font-semibold text-[var(--foreground)]">
                {doc.name}
              </h4>
              <p className="mt-1 max-w-md text-[12.5px] text-[var(--notion-muted)]">
                Định dạng tệp <code>.{ext || "file"}</code> không hỗ trợ xem trực tiếp trên trình duyệt. Hãy bấm <strong>Tải bản gốc</strong> để mở trên thiết bị.
              </p>
              <a
                href={doc.url}
                download={doc.name}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2383e2] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1b6ec2]"
              >
                <Download className="h-4 w-4" />
                Tải bản gốc
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

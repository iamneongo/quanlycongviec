"use client";

import React, { useEffect } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "primary";
}

interface ConfirmDialogProps {
  open: boolean;
  options: ConfirmOptions;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  options,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  const isDanger = options.variant !== "primary";

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-2xl border border-[var(--notion-border)] bg-[var(--background)] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isDanger
                  ? "bg-[#fdebec] text-[#e03e3e] dark:bg-[#3d2124] dark:text-[#eb7f89]"
                  : "bg-[#e7f3f8] text-[#2383e2] dark:bg-[#1e3547] dark:text-[#79bdea]"
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-4.5 w-4.5" />
              ) : (
                <CheckCircle2 className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-[var(--foreground)]">
                {options.title}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--notion-muted)]">
                {options.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--notion-border)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          >
            {options.cancelText || "Hủy"}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`rounded-lg px-4 py-1.5 text-[13px] font-semibold text-white ${
              isDanger
                ? "bg-[#e03e3e] hover:bg-[#c53030]"
                : "bg-[#2383e2] hover:bg-[#1b6ec2]"
            }`}
          >
            {options.confirmText || "Xác nhận"}
          </button>
        </div>
      </div>
    </div>
  );
}

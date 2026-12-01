"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { ChevronDown } from "lucide-react";
import type { EmojiClickData } from "emoji-picker-react";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] w-[320px] items-center justify-center text-[12.5px] text-[var(--notion-muted)]">
      Đang tải bảng biểu tượng...
    </div>
  ),
});

interface EmojiPickerButtonProps {
  value: string;
  onChange: (emoji: string) => void;
  className?: string;
  title?: string;
}

export default function EmojiPickerButton({
  value,
  onChange,
  className = "",
  title = "Chọn biểu tượng",
}: EmojiPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUp: boolean;
  }>({ top: 0, left: 0, openUp: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const pickerHeight = 380;
    const pickerWidth = 320;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < pickerHeight && rect.top > spaceBelow;
    const left = Math.min(
      rect.left,
      Math.max(8, window.innerWidth - pickerWidth - 8)
    );
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      openUp,
    });
  };

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    updatePosition();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [open]);

  const popover =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              transform: coords.openUp ? "translateY(-100%)" : undefined,
            }}
            className="z-[130] overflow-hidden rounded-xl border border-[var(--notion-border)] bg-[var(--background)] shadow-2xl"
          >
            <EmojiPicker
              width={320}
              height={370}
              searchPlaceholder="Tìm biểu tượng..."
              previewConfig={{ showPreview: false }}
              skinTonesDisabled
              lazyLoadEmojis
              onEmojiClick={(emojiData: EmojiClickData) => {
                onChange(emojiData.emoji);
                setOpen(false);
              }}
            />
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={title}
        onClick={handleToggle}
        className={`inline-flex items-center justify-between gap-2 rounded-lg border border-[var(--notion-border)] bg-[var(--background)] px-3 py-2 text-[15px] transition-colors hover:bg-[var(--notion-hover)] ${className}`}
      >
        <span className="leading-none">{value || "🏢"}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--notion-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {popover}
    </>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  dotClass?: string;
  badgeClass?: string;
}

interface CustomSelectProps {
  multipleValues?: string[];
  onMultiChange?: (values: string[]) => void;
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  searchable?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
  dropdownClassName?: string;
  onQuickCreate?: (name: string) => void | Promise<void>;
  quickCreatePlaceholder?: string;
  quickCreateButtonLabel?: string;
}

function normalizeSearch(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export default function CustomSelect({
  multipleValues,
  onMultiChange,
  value,
  onChange,
  options,
  placeholder = "Chọn...",
  searchPlaceholder = "Tìm kiếm...",
  emptyText = "Không tìm thấy kết quả",
  searchable,
  disabled = false,
  title,
  className = "",
  dropdownClassName = "",
  onQuickCreate,
  quickCreatePlaceholder = "Nhập tên mới...",
  quickCreateButtonLabel = "Tạo mới",
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [inlineCreating, setInlineCreating] = useState(false);
  const [inlineName, setInlineName] = useState("");
  const [creatingLoading, setCreatingLoading] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 220, openUp: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showSearch = searchable ?? options.length >= 4;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return options;
    return options.filter((opt) => {
      const text = `${opt.label} ${opt.description ?? ""}`;
      return normalizeSearch(text).includes(q);
    });
  }, [options, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 34 + (showSearch ? 48 : 16), 290);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    const width = Math.max(rect.width, 210);
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));
    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openUp,
    });
  };

  const handleToggle = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      setQuery("");
      return;
    }
    updatePosition();
    setQuery("");
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const rafId = window.requestAnimationFrame(() => {
      if (showSearch) {
        searchInputRef.current?.focus();
      }
    });

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setQuery("");
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showSearch]);

  const handleSelect = (val: string) => {
    if (multipleValues && onMultiChange) {
      onMultiChange(multipleValues.includes(val) ? multipleValues.filter(item=>item!==val) : [...multipleValues,val]);
      return;
    }
    setOpen(false);
    setQuery("");
    setInlineCreating(false);
    setInlineName("");
    onChange(val);
  };

  const handleQuickCreateSubmit = async (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed || !onQuickCreate || creatingLoading) return;
    setCreatingLoading(true);
    try {
      await onQuickCreate(trimmed);
      setOpen(false);
      setQuery("");
      setInlineCreating(false);
      setInlineName("");
    } finally {
      setCreatingLoading(false);
    }
  };

  const menuContent =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();setOpen(false);setQuery("");triggerRef.current?.focus();}}}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              minWidth: coords.width,
              maxWidth: "min(360px, calc(100vw - 16px))",
              transform: coords.openUp ? "translateY(-100%)" : undefined,
            }}
            className={`z-[120] overflow-hidden rounded-lg border border-[var(--notion-border)] bg-[var(--background)] shadow-xl ${dropdownClassName}`}
          >
            {showSearch && (
              <div className="flex items-center gap-1.5 border-b border-[var(--notion-border)] px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--notion-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && filteredOptions.length > 0) {
                      e.preventDefault();
                      handleSelect(filteredOptions[0].value);
                    }
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full bg-transparent py-0.5 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="rounded p-0.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            <div className="max-h-60 overflow-y-auto p-1">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-[12px] text-[var(--notion-muted)]">
                  {emptyText}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = multipleValues ? multipleValues.includes(opt.value) : opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={multipleValues ? isSelected : undefined}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                        isSelected
                          ? "bg-[var(--notion-hover)] font-medium text-[var(--foreground)]"
                          : "text-[var(--foreground)] hover:bg-[var(--notion-hover)]/70"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {opt.dotClass && (
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${opt.dotClass}`}
                          />
                        )}
                        {opt.badgeClass ? (
                          <span
                            className={`truncate rounded px-1.5 py-0.5 text-[11.5px] font-medium ${opt.badgeClass}`}
                          >
                            {opt.label}
                          </span>
                        ) : (
                          <span className="truncate">{opt.label}</span>
                        )}
                        {opt.description && (
                          <span className="truncate text-[11px] text-[var(--notion-muted)]">
                            {opt.description}
                          </span>
                        )}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#2383e2]" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {multipleValues && <div className="flex items-center justify-between border-t border-[var(--notion-border)] px-3 py-2 text-[12px]"><span>Đã chọn {multipleValues.length} người</span><button type="button" onClick={()=>{setOpen(false);setQuery("");triggerRef.current?.focus();}} className="rounded bg-[#2383e2] px-3 py-1 text-white">Xong</button></div>}
            {onQuickCreate && (
              <div className="border-t border-[var(--notion-border)] p-1.5">
                {inlineCreating ? (
                  <div className="flex items-center gap-1">
                    <input
                      autoFocus
                      type="text"
                      value={inlineName}
                      onChange={(e) => setInlineName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleQuickCreateSubmit(inlineName);
                        }
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setInlineCreating(false);
                          setInlineName("");
                        }
                      }}
                      placeholder={quickCreatePlaceholder}
                      className="min-w-0 flex-1 rounded border border-[#2383e2] bg-transparent px-2 py-1 text-[12px] text-[var(--foreground)] placeholder:text-[var(--notion-muted)] outline-none"
                    />
                    <button
                      type="button"
                      disabled={creatingLoading || !inlineName.trim()}
                      onClick={() => void handleQuickCreateSubmit(inlineName)}
                      className="shrink-0 rounded bg-[#2383e2] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#1b6ec2] disabled:opacity-50"
                    >
                      {creatingLoading ? "..." : "Tạo"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={creatingLoading}
                    onClick={() => {
                      const q = query.trim();
                      if (q) {
                        void handleQuickCreateSubmit(q);
                      } else {
                        setInlineCreating(true);
                        setInlineName("");
                      }
                    }}
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[12px] font-medium text-[#2383e2] hover:bg-[var(--notion-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {query.trim()
                        ? `${quickCreateButtonLabel} "${query.trim()}"`
                        : quickCreateButtonLabel}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title}
        onClick={handleToggle}
        className={`inline-flex items-center justify-between gap-2 rounded-md border border-[var(--notion-border)] bg-[var(--background)] px-2.5 py-1.5 text-left text-[12.5px] text-[var(--foreground)] transition-colors hover:bg-[var(--notion-hover)] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {selectedOption?.dotClass && (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${selectedOption.dotClass}`}
            />
          )}
          {multipleValues ? (
            <span className="truncate">{multipleValues.length ? multipleValues.map(item=>options.find(option=>option.value===item)?.label??item).join(", ") : placeholder}</span>
          ) : selectedOption ? (
            <span className="truncate">{selectedOption.label}</span>
          ) : (
            <span className="truncate text-[var(--notion-muted)]">
              {placeholder}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--notion-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {menuContent}
    </>
  );
}

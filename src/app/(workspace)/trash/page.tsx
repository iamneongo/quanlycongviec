"use client";

import { useCallback, useEffect, useState } from "react";
import { RotateCcw, Trash2, Menu } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

type Item = {
  id: string;
  kind: "task" | "board" | "quick";
  title: string;
  parent_title: string | null;
  deleted_by_name: string;
  deleted_at: string;
  expires_at: string;
};
const labels = {
  task: "Công việc",
  board: "Công trình / Bảng việc",
  quick: "Việc nhanh",
};
const date = (value: string) =>
  new Date(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function TrashPage() {
  const {
    confirm,
    refreshWorkspace,
    syncStatus,
    sidebarCollapsed,
    setSidebarCollapsed,
  } = useWorkspace();
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState<"all" | Item["kind"]>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/trash", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems(data.items);
      setError("");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không tải được thùng rác.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);
  const restore = async (item: Item) => {
    if (pending || syncStatus !== "saved") return;
    if (
      !(await confirm({
        title: "Khôi phục mục này?",
        description: `Khôi phục “${item.title}”${item.kind === "board" ? " cùng toàn bộ công việc bên trong" : ""}?`,
        confirmText: "Khôi phục",
        cancelText: "Hủy",
        variant: "primary",
      }))
    )
      return;
    setPending(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      await refreshWorkspace();
      await load();
      setMessage(`Đã khôi phục: ${item.title}`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể khôi phục.");
    } finally {
      setPending(null);
    }
  };
  const visible = items.filter(
    (item) =>
      (filter === "all" || item.kind === filter) &&
      `${item.title} ${item.parent_title ?? ""}`
        .toLocaleLowerCase("vi")
        .includes(query.toLocaleLowerCase("vi")),
  );
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl px-5 py-6 sm:px-8">
        <div className="flex items-center gap-3">
          {sidebarCollapsed && (
            <button
              aria-label="Mở thanh bên"
              onClick={() => setSidebarCollapsed(false)}
            >
              <Menu size={20} />
            </button>
          )}
          <Trash2 size={22} className="text-[var(--notion-muted)]" />
          <h1 className="text-2xl font-bold">Thùng rác</h1>
        </div>
        <p className="mt-2 text-[13px] text-[var(--notion-muted)]">
          Các mục đã xóa được giữ trong 30 ngày. Sau thời hạn này, mục sẽ tự
          động bị xóa và không thể khôi phục.
        </p>
        <div
          className="mt-5 flex flex-wrap gap-2"
          role="group"
          aria-label="Lọc thùng rác"
        >
          {(["all", "task", "board", "quick"] as const).map((kind) => (
            <button
              key={kind}
              aria-pressed={filter === kind}
              onClick={() => setFilter(kind)}
              className={`rounded-md px-3 py-2 text-[13px] ${filter === kind ? "bg-[var(--notion-hover)] font-semibold" : "text-[var(--notion-muted)]"}`}
            >
              {kind === "all" ? "Tất cả" : labels[kind]}
            </button>
          ))}
        </div>
        <input
          aria-label="Tìm trong thùng rác"
          placeholder="Tìm theo tên…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="mt-3 w-full rounded-md border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px]"
        />
        {error && (
          <p role="alert" className="mt-3 text-[13px] text-red-600">
            {error}{" "}
            <button className="underline" onClick={() => void load()}>
              Tải lại
            </button>
          </p>
        )}
        {message && (
          <p role="status" className="mt-3 text-[13px] text-[#2383e2]">
            {message}
          </p>
        )}
        {loading ? (
          <p role="status" className="py-10 text-center text-[13px]">
            Đang tải…
          </p>
        ) : visible.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-[var(--notion-muted)]">
            {items.length ? "Không có mục phù hợp." : "Thùng rác trống."}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--notion-border)]">
            {visible.map((item) => (
              <li key={item.id} className="flex items-start gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-[14px] font-medium">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-[12px] text-[var(--notion-muted)]">
                    {labels[item.kind]}
                    {item.parent_title ? ` · ${item.parent_title}` : ""}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--notion-muted)]">
                    Xóa bởi {item.deleted_by_name} · {date(item.deleted_at)}
                  </p>
                  <p className="mt-1 text-[12px]">
                    Có thể khôi phục đến {date(item.expires_at)}
                  </p>
                </div>
                <button
                  disabled={Boolean(pending) || syncStatus !== "saved"}
                  onClick={() => void restore(item)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--notion-border)] px-3 py-1.5 text-[12px] text-[#2383e2] disabled:opacity-40"
                >
                  <RotateCcw size={13} />
                  {pending === item.id ? "Đang khôi phục…" : "Khôi phục"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

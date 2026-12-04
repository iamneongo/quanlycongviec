import { KanbanWorkspace } from "@/components/KanbanWorkspace";
import { Suspense } from "react";

export default function Home() {
  return <Suspense fallback={<div className="p-6 text-sm text-[var(--notion-muted)]">Đang mở bảng việc…</div>}><KanbanWorkspace /></Suspense>;
}

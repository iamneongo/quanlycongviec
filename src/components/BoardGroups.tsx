"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Board, BoardKind, CreateBoardInput, Department } from "@/types/board";

export const BOARD_KIND_LABELS = { construction: "Việc theo công trình", department: "Group phòng ban", outsource: "Group outsource" };
export const BOARD_STATUS_LABELS = { in_progress: "Đang triển khai", completed: "Đã hoàn thành" };
const fieldClass = "w-full rounded border border-[var(--notion-border)] bg-[var(--background)] p-1.5 text-[12px]";

export default function BoardGroups({ boards, departments, activeBoardId, onSelect, onCreate, onDelete }: {
  boards: Board[]; departments: Department[]; activeBoardId?: string;
  onSelect: (id: string) => void; onCreate?: (input: CreateBoardInput) => void; onDelete?: (id: string) => void;
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({ completed: true });
  const [creating, setCreating] = useState<BoardKind | null>(null);
  const toggle = (key: string) => setClosed((prev) => ({ ...prev, [key]: !prev[key] }));
  const renderBoard = (board: Board) => <div key={board.id} className="group flex items-center rounded-lg hover:bg-[var(--notion-hover)]">
    <button type="button" onClick={() => onSelect(board.id)} className={`min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left ${board.id === activeBoardId ? "bg-[var(--notion-hover)] font-semibold" : ""}`}>
      <div className="truncate text-[13px]">{board.icon} {board.title}</div>
      <div className="mt-0.5 truncate text-[11px] text-[var(--notion-muted)]">{departments.find((d) => d.id === board.departmentId)?.name ?? "Chưa chọn phòng ban"} · {board.tasks.length} việc</div>
    </button>
    {onDelete && boards.length > 1 && <button type="button" title="Xóa bảng việc" onClick={() => onDelete(board.id)} className="rounded p-1 opacity-0 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>}
  </div>;
  return <div className="mt-2 flex-1 overflow-y-auto px-2">
    {(Object.keys(BOARD_KIND_LABELS) as BoardKind[]).map((kind) => {
      const items = boards.filter((b) => (b.kind ?? "construction") === kind);
      return <section key={kind} className="mb-4">
        <div className="flex items-center gap-1">
          <button type="button" aria-expanded={!closed[kind]} onClick={() => toggle(kind)} className="flex min-w-0 flex-1 items-center gap-1 py-2 text-left text-[12px] font-semibold text-[var(--notion-muted)]">{closed[kind] ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}{BOARD_KIND_LABELS[kind]} ({items.length})</button>
          {onCreate && <button type="button" title={`Thêm bảng vào ${BOARD_KIND_LABELS[kind]}`} onClick={() => { setCreating(kind); setClosed((prev) => ({ ...prev, [kind]: false })); }} className="rounded p-1 hover:bg-[var(--notion-hover)]"><Plus className="h-3.5 w-3.5" /></button>}
        </div>
        {creating === kind && <form key={kind} className="mb-2 space-y-2 rounded-lg border border-[var(--notion-border)] bg-[var(--background)] p-2" onSubmit={(e) => {
          e.preventDefault(); const data = new FormData(e.currentTarget); const title = String(data.get("title") ?? "").trim(); if (!title) return;
          onCreate?.({ title, kind, departmentId: String(data.get("departmentId")), lifecycleStatus: data.get("status") === "completed" ? "completed" : "in_progress", clientName: String(data.get("client") ?? "").trim() || undefined, location: String(data.get("location") ?? "").trim() || undefined }); setCreating(null);
        }}>
          <input autoFocus required name="title" aria-label="Tên bảng việc mới" placeholder="Tên bảng việc..." className={fieldClass} />
          <label className="block text-[11px]">Phòng ban phụ trách<select required name="departmentId" aria-label="Phòng ban phụ trách" defaultValue={departments[0]?.id ?? ""} className={fieldClass}><option value="">Chọn phòng ban</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          {kind === "construction" && <><input name="client" aria-label="Chủ đầu tư" placeholder="Chủ đầu tư" className={fieldClass} /><input name="location" aria-label="Địa chỉ công trình" placeholder="Địa chỉ công trình" className={fieldClass} /><select name="status" aria-label="Trạng thái công trình mới" className={fieldClass}><option value="in_progress">Đang triển khai</option><option value="completed">Đã hoàn thành</option></select></>}
          <div className="flex justify-end gap-2 text-[12px]"><button type="button" onClick={() => setCreating(null)}>Hủy</button><button type="submit" className="rounded bg-[#2383e2] px-3 py-1 text-white">Tạo</button></div>
        </form>}
        {!closed[kind] && (kind === "construction" ? (["in_progress", "completed"] as const).map((status) => {
          const group = items.filter((b) => (b.lifecycleStatus ?? (b.projectStatus === "completed" ? "completed" : "in_progress")) === status);
          return <div key={status}><button type="button" aria-expanded={!closed[status]} onClick={() => toggle(status)} className="flex w-full items-center gap-1 px-2 py-1.5 text-[11px] text-[var(--notion-muted)]">{closed[status] ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}{BOARD_STATUS_LABELS[status]} ({group.length})</button>{!closed[status] && group.map(renderBoard)}</div>;
        }) : items.map(renderBoard))}
        {!closed[kind] && items.length === 0 && <p className="px-3 py-2 text-[11px] text-[var(--notion-muted)]">Chưa có bảng việc</p>}
      </section>;
    })}
  </div>;
}

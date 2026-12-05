"use client";

import { useState } from "react";
import CustomSelect from "@/components/CustomSelect";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Board, BoardKind, CreateBoardInput, Department } from "@/types/board";
import { groupBoards } from "@/lib/boardGroups";
import PartnerFields from "@/components/PartnerFields";

export const BOARD_KIND_LABELS = {
  construction: "Việc theo công trình",
  department: "Group phòng ban",
  outsource: "Group outsource",
};
export const BOARD_STATUS_LABELS = {
  in_progress: "Đang triển khai",
  completed: "Đã hoàn thành",
};
const fieldClass =
  "w-full rounded border border-[var(--notion-border)] bg-[var(--background)] p-1.5 text-[12px]";

export default function BoardGroups({
  boards,
  departments,
  activeBoardId,
  onSelect,
  onCreate,
  onDelete,
}: {
  boards: Board[];
  departments: Department[];
  activeBoardId?: string;
  onSelect: (id: string) => void;
  onCreate?: (input: CreateBoardInput) => void;
  onDelete?: (id: string) => void;
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const activeBoard = boards.find((board) => board.id === activeBoardId);
  const activeStatus =
    activeBoard?.lifecycleStatus ??
    (activeBoard?.projectStatus === "completed" ? "completed" : "in_progress");
  const [statusSelection, setStatusSelection] = useState<{
    boardId?: string;
    status: "in_progress" | "completed";
  }>({ status: activeStatus, boardId: activeBoardId });
  const selectedStatus =
    statusSelection.boardId === activeBoardId
      ? statusSelection.status
      : activeStatus;
  const [creating, setCreating] = useState<BoardKind | null>(null);
  const [createDepartmentId, setCreateDepartmentId] = useState(
    departments[0]?.id ?? "",
  );
  const [partnerName, setPartnerName] = useState("");
  const [partnerType, setPartnerType] = useState<"company" | "individual">(
    "company",
  );
  const toggle = (key: string) =>
    setClosed((prev) => ({ ...prev, [key]: !prev[key] }));
  const renderBoard = (board: Board) => (
    <div
      key={board.id}
      className="group flex items-center rounded-lg hover:bg-[var(--notion-hover)]"
    >
      <button
        type="button"
        aria-current={board.id === activeBoardId ? "page" : undefined}
        title={board.title}
        onClick={() => onSelect(board.id)}
        className={`min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-[#2383e2] ${board.id === activeBoardId ? "bg-[var(--notion-hover)] font-semibold text-[var(--foreground)]" : "text-[var(--foreground)]"}`}
      >
        <div className="truncate text-[13px]">
          {board.icon} {board.title}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-[var(--notion-muted)]">
          {(board.kind ?? "construction") === "construction"
            ? `${departments.find((d) => d.id === board.departmentId)?.name ?? "Chưa chọn phòng ban"} · `
            : ""}
          {board.tasks.length} việc
        </div>
      </button>
      {onDelete && boards.length > 1 && (
        <button
          type="button"
          title="Xóa bảng việc"
          onClick={() => onDelete(board.id)}
          className="rounded p-1 opacity-0 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
  return (
    <div className="mt-2 flex-1 overflow-y-auto px-2">
      {(Object.keys(BOARD_KIND_LABELS) as BoardKind[]).map((kind) => {
        const items = boards.filter((b) => (b.kind ?? "construction") === kind);
        const openCreation = () => {
          setCreating(kind);
          setCreateDepartmentId(departments[0]?.id ?? "");
          setPartnerName("");
          setPartnerType("company");
          setClosed((prev) => ({ ...prev, [kind]: false }));
        };
        return (
          <section
            key={kind}
            className="mb-3 border-b border-[var(--notion-border)] pb-3 last:border-b-0"
          >
            <div className="flex items-center gap-1">
              {items.length > 0 ? (
                <button
                  type="button"
                  aria-expanded={!closed[kind]}
                  onClick={() => toggle(kind)}
                  className="flex min-w-0 flex-1 items-center gap-1 py-2 text-left text-[12px] font-semibold text-[var(--foreground)]"
                >
                  {closed[kind] ? (
                    <ChevronRight className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                  <span className="truncate">{BOARD_KIND_LABELS[kind]}</span>
                  <span className="ml-1 text-[11px] font-normal tabular-nums text-[var(--notion-muted)]">
                    {kind === "construction"
                      ? items.length
                      : groupBoards(items, kind, departments).length}
                  </span>
                </button>
              ) : (
                <h2 className="min-w-0 flex-1 px-1 py-2 text-[12px] font-semibold text-[var(--foreground)]">
                  {BOARD_KIND_LABELS[kind]}
                </h2>
              )}
              {onCreate && items.length > 0 && (
                <button
                  type="button"
                  title={`Thêm bảng vào ${BOARD_KIND_LABELS[kind]}`}
                  onClick={openCreation}
                  className="inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-[11px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                >
                  <Plus className="h-3 w-3" />
                  Thêm
                </button>
              )}
            </div>
            {creating === kind && (
              <form
                key={kind}
                className="mb-2 space-y-2 rounded-lg border border-[var(--notion-border)] bg-[var(--background)] p-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const title = String(data.get("title") ?? "").trim();
                  if (
                    !title ||
                    (kind === "outsource"
                      ? !partnerName.trim()
                      : !createDepartmentId)
                  )
                    return;
                  onCreate?.({
                    title,
                    kind,
                    departmentId:
                      kind === "outsource" ? "" : createDepartmentId,
                    partnerName:
                      kind === "outsource" ? partnerName.trim() : undefined,
                    partnerType: kind === "outsource" ? partnerType : undefined,
                    lifecycleStatus:
                      data.get("status") === "completed"
                        ? "completed"
                        : "in_progress",
                    clientName:
                      String(data.get("client") ?? "").trim() || undefined,
                    location:
                      String(data.get("location") ?? "").trim() || undefined,
                  });
                  setCreating(null);
                }}
              >
                <input
                  autoFocus
                  required
                  name="title"
                  aria-label="Tên bảng việc mới"
                  placeholder="Tên bảng việc..."
                  className={fieldClass}
                />
                {kind === "outsource" ? (
                  <PartnerFields
                    boards={boards}
                    name={partnerName}
                    type={partnerType}
                    onName={setPartnerName}
                    onType={setPartnerType}
                    className={fieldClass}
                  />
                ) : (
                  <div className="grid gap-1 text-[12px]">
                    <span>Phòng ban phụ trách</span>
                    <CustomSelect
                      title="Phòng ban phụ trách"
                      value={createDepartmentId}
                      onChange={setCreateDepartmentId}
                      searchable
                      searchPlaceholder="Tìm phòng ban…"
                      placeholder="Chọn phòng ban"
                      emptyText="Không tìm thấy phòng ban"
                      options={departments.map((department) => ({
                        value: department.id,
                        label: department.name,
                      }))}
                      className={fieldClass}
                    />
                  </div>
                )}
                {kind === "construction" && (
                  <>
                    <input
                      name="client"
                      aria-label="Chủ đầu tư"
                      placeholder="Chủ đầu tư"
                      className={fieldClass}
                    />
                    <input
                      name="location"
                      aria-label="Địa chỉ công trình"
                      placeholder="Địa chỉ công trình"
                      className={fieldClass}
                    />
                    <select
                      name="status"
                      aria-label="Trạng thái công trình mới"
                      className={fieldClass}
                    >
                      <option value="in_progress">Đang triển khai</option>
                      <option value="completed">Đã hoàn thành</option>
                    </select>
                  </>
                )}
                <div className="flex justify-end gap-2 text-[12px]">
                  <button type="button" onClick={() => setCreating(null)}>
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={kind !== "outsource" && !createDepartmentId}
                    className="rounded bg-[#2383e2] px-3 py-1 text-white"
                  >
                    Tạo
                  </button>
                </div>
              </form>
            )}
            {!closed[kind] &&
              items.length > 0 &&
              (kind === "construction" ? (
                <>
                  <div
                    role="group"
                    aria-label="Lọc trạng thái công trình"
                    className="mb-1 flex gap-1 rounded-md bg-[var(--notion-hover)] p-0.5"
                  >
                    {(["in_progress", "completed"] as const).map((status) => {
                      const count = items.filter(
                        (b) =>
                          (b.lifecycleStatus ??
                            (b.projectStatus === "completed"
                              ? "completed"
                              : "in_progress")) === status,
                      ).length;
                      return (
                        <button
                          key={status}
                          type="button"
                          aria-pressed={selectedStatus === status}
                          onClick={() =>
                            setStatusSelection({
                              boardId: activeBoardId,
                              status,
                            })
                          }
                          className={`min-h-8 flex-1 whitespace-nowrap rounded px-1 py-1 text-[11px] ${selectedStatus === status ? "bg-[var(--background)] font-medium text-[var(--foreground)]" : "text-[var(--notion-muted)] hover:text-[var(--foreground)]"}`}
                        >
                          {BOARD_STATUS_LABELS[status]}{" "}
                          <span className="ml-0.5 tabular-nums">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                  {items
                    .filter(
                      (b) =>
                        (b.lifecycleStatus ??
                          (b.projectStatus === "completed"
                            ? "completed"
                            : "in_progress")) === selectedStatus,
                    )
                    .map(renderBoard)}
                  {!items.some(
                    (b) =>
                      (b.lifecycleStatus ??
                        (b.projectStatus === "completed"
                          ? "completed"
                          : "in_progress")) === selectedStatus,
                  ) && (
                    <p className="px-2.5 py-3 text-[11px] text-[var(--notion-muted)]">
                      {selectedStatus === "completed"
                        ? "Chưa có công trình hoàn thành."
                        : "Chưa có công trình đang triển khai."}
                    </p>
                  )}
                </>
              ) : (
                groupBoards(items, kind, departments).map((group) => {
                  const key = `${kind}:${group.key}`;
                  return (
                    <div key={key} className="mt-1">
                      <button
                        type="button"
                        aria-expanded={!closed[key]}
                        onClick={() => toggle(key)}
                        className="flex min-h-9 w-full items-center gap-1 rounded px-1.5 text-left text-[12px] font-medium hover:bg-[var(--notion-hover)]"
                      >
                        {closed[key] ? (
                          <ChevronRight size={13} />
                        ) : (
                          <ChevronDown size={13} />
                        )}
                        <span className="min-w-0 flex-1 break-words">
                          {group.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--notion-muted)]">
                          {group.boards.length}
                        </span>
                      </button>
                      {!closed[key] && (
                        <div className="ml-3 border-l border-[var(--notion-border)] pl-1">
                          {group.boards.map(renderBoard)}
                        </div>
                      )}
                    </div>
                  );
                })
              ))}
            {items.length === 0 &&
              creating !== kind &&
              (onCreate ? (
                <button
                  type="button"
                  onClick={openCreation}
                  className="flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 text-left text-[12px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {kind === "construction"
                    ? "Thêm công trình"
                    : kind === "department"
                      ? "Tạo nhóm phòng ban"
                      : "Tạo nhóm outsource"}
                </button>
              ) : (
                <p className="px-2 text-[11px] text-[var(--notion-muted)]">
                  Chưa có bảng việc
                </p>
              ))}
          </section>
        );
      })}
    </div>
  );
}

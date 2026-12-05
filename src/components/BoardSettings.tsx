"use client";

import { useState } from "react";
import CustomSelect from "@/components/CustomSelect";
import {
  Board,
  BoardKind,
  BoardLifecycleStatus,
  Department,
} from "@/types/board";
import { ConfirmOptions } from "@/components/ConfirmDialog";
import {
  BOARD_KIND_LABELS,
  BOARD_STATUS_LABELS,
} from "@/components/BoardGroups";
import PartnerFields from "@/components/PartnerFields";
import { PROJECT_STATUS_META } from "@/data/initialData";

export default function BoardSettings({
  board,
  boards,
  departments,
  canEdit,
  confirm,
  onSave,
}: {
  board: Board;
  boards: Board[];
  departments: Department[];
  canEdit: boolean;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  onSave: (patch: Partial<Board>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<BoardKind>(board.kind ?? "construction");
  const [status, setStatus] = useState<BoardLifecycleStatus>(
    board.lifecycleStatus ??
      (board.projectStatus === "completed" ? "completed" : "in_progress"),
  );
  const [departmentId, setDepartmentId] = useState(board.departmentId ?? "");
  const [clientName, setClientName] = useState(board.clientName ?? "");
  const [partnerName, setPartnerName] = useState(board.partnerName ?? "");
  const [partnerType, setPartnerType] = useState<"company" | "individual">(
    board.partnerType ?? "company",
  );
  const [location, setLocation] = useState(board.location ?? "");
  const startEditing = () => {
    setKind(board.kind ?? "construction");
    setStatus(
      board.lifecycleStatus ??
        (board.projectStatus === "completed" ? "completed" : "in_progress"),
    );
    setDepartmentId(board.departmentId ?? "");
    setClientName(board.clientName ?? "");
    setLocation(board.location ?? "");
    setPartnerName(board.partnerName ?? "");
    setPartnerType(board.partnerType ?? "company");
    setEditing(true);
  };
  const fieldClass =
    "rounded-md border border-[var(--notion-border)] bg-[var(--background)] px-2 py-1.5 text-[12px]";
  return (
    <div className="mt-3 text-[12px]">
      <div className="flex flex-wrap items-center gap-2 text-[var(--notion-muted)]">
        <span>{BOARD_KIND_LABELS[board.kind ?? "construction"]}</span>
        <span>
          ·{" "}
          {board.kind === "outsource"
            ? board.partnerName || "Chưa chọn đối tác"
            : (departments.find((d) => d.id === board.departmentId)?.name ??
              "Chưa chọn phòng ban")}
        </span>
        {(board.kind ?? "construction") === "construction" && (
          <>
            <span className="rounded bg-[var(--notion-hover)] px-2 py-1">
              {
                BOARD_STATUS_LABELS[
                  board.lifecycleStatus ??
                    (board.projectStatus === "completed"
                      ? "completed"
                      : "in_progress")
                ]
              }
            </span>
            <span>
              Giai đoạn:{" "}
              {PROJECT_STATUS_META[board.projectStatus ?? "design"].label}
            </span>
            {board.clientName && <span>Chủ đầu tư: {board.clientName}</span>}
            {board.location && <span>Địa chỉ: {board.location}</span>}
          </>
        )}
        {canEdit && !editing && (
          <button
            type="button"
            onClick={startEditing}
            className="text-[#2383e2] hover:underline"
          >
            Chỉnh thông tin bảng
          </button>
        )}
      </div>
      {canEdit && editing && (
        <form
          className="mt-2 flex flex-wrap items-end gap-3 rounded-lg border border-[var(--notion-border)] p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              saving ||
              (kind === "outsource" ? !partnerName.trim() : !departmentId)
            )
              return;
            setSaving(true);
            try {
              const ok = await confirm({
                title: "Lưu thông tin bảng?",
                description: `Cập nhật "${board.title}" vào ${BOARD_KIND_LABELS[kind]}${kind === "construction" ? `, trạng thái ${BOARD_STATUS_LABELS[status]}` : ""}${kind === "outsource" ? `, đối tác ${partnerName.trim()}` : `, phòng ban ${departments.find((d) => d.id === departmentId)?.name ?? ""}`}.`,
                confirmText: "Lưu thay đổi",
                variant: "primary",
              });
              if (ok) {
                onSave({
                  kind,
                  lifecycleStatus: status,
                  departmentId: kind === "outsource" ? "" : departmentId,
                  partnerName:
                    kind === "outsource" ? partnerName.trim() : undefined,
                  partnerType: kind === "outsource" ? partnerType : undefined,
                  clientName: clientName.trim() || undefined,
                  location: location.trim() || undefined,
                });
                setEditing(false);
              }
            } finally {
              setSaving(false);
            }
          }}
        >
          <label className="grid gap-1">
            Loại bảng
            <select
              aria-label="Loại bảng"
              value={kind}
              onChange={(e) => setKind(e.target.value as BoardKind)}
              className={fieldClass}
            >
              {(Object.keys(BOARD_KIND_LABELS) as BoardKind[]).map((k) => (
                <option key={k} value={k}>
                  {BOARD_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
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
                title="Phòng ban phụ trách bảng"
                value={departmentId}
                onChange={setDepartmentId}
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
              <label className="grid gap-1">
                Trạng thái công trình
                <select
                  aria-label="Trạng thái công trình"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as BoardLifecycleStatus)
                  }
                  className={fieldClass}
                >
                  <option value="in_progress">Đang triển khai</option>
                  <option value="completed">Đã hoàn thành</option>
                </select>
              </label>
              <label className="grid gap-1">
                Chủ đầu tư
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="grid gap-1">
                Địa chỉ
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className={fieldClass}
                />
              </label>
            </>
          )}
          <button
            type="submit"
            disabled={saving || (kind !== "outsource" && !departmentId)}
            className="rounded-md bg-[#2383e2] px-3 py-1.5 text-white disabled:opacity-50"
          >
            Lưu
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => setEditing(false)}
            className={fieldClass}
          >
            Hủy
          </button>
        </form>
      )}
    </div>
  );
}

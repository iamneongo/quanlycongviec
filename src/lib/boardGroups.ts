import type { Board, Department } from "@/types/board";

export function groupBoards(
  boards: Board[],
  kind: "department" | "outsource",
  departments: Department[],
) {
  const groups = new Map<
    string,
    { key: string; title: string; boards: Board[] }
  >();
  for (const board of boards.filter((board) => board.kind === kind)) {
    const name = board.partnerName?.trim();
    const key =
      kind === "department"
        ? board.departmentId || "unassigned"
        : name
          ? `${board.partnerType ?? "company"}:${name.normalize("NFC").toLocaleLowerCase("vi")}`
          : "unassigned";
    const title =
      kind === "department"
        ? (departments.find((d) => d.id === board.departmentId)?.name ??
          "Chưa chọn phòng ban")
        : name
          ? `${name} · ${board.partnerType === "individual" ? "Cá nhân" : "Công ty"}`
          : "Chưa chọn đối tác";
    if (!groups.has(key)) groups.set(key, { key, title, boards: [] });
    groups.get(key)!.boards.push(board);
  }
  return [...groups.values()];
}

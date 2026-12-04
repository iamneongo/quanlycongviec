"use client";

import { assigneeNames } from "@/lib/assignees";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Menu,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import CustomSelect from "@/components/CustomSelect";
import {
  buildWeeklyReport,
  formatDateKeyVN,
  getIsoWeekNumber,
  getTaskWeekCoverage,
  getTaskCompletedAt,
  getWeekDates,
  isTaskVisibleToUser,
  ReportBucket,
} from "@/lib/taskMetrics";

const emptySubscribe = () => () => {};
const getClientMinuteMs = () => Math.floor(Date.now() / 60000) * 60000;
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function getJobColor(id: string): string {
  const h = Array.from(id).reduce(
    (n, c) => ((n * 31 + c.charCodeAt(0)) >>> 0),
    0
  );
  return `hsl(${h % 360} 54% 42%)`;
}

function formatDueDMY(iso: string): string {
  return iso.split("-").reverse().join("/");
}

function renderSummaryTable(
  title: string,
  map: Map<string, ReportBucket>
) {
  const entries = [...map.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], "vi")
  );

  return (
    <div className="space-y-2">
      <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
        {title}
      </h2>
      <div className="overflow-x-auto border-t border-[var(--notion-border)]">
        <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[var(--notion-border)] text-[12px] font-normal text-[var(--notion-muted)]">
              <th className="min-w-[180px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                {title}
              </th>
              <th className="border-r border-[var(--notion-border)] px-3 py-2 text-center font-normal">
                Việc được giao
              </th>
              <th className="border-r border-[var(--notion-border)] px-3 py-2 text-center font-normal">
                Việc đã nhận
              </th>
              <th className="border-r border-[var(--notion-border)] px-3 py-2 text-center font-normal">
                Lượt bàn giao
              </th>
              <th className="border-r border-[var(--notion-border)] px-3 py-2 text-center font-normal">
                Việc chốt
              </th>
              <th className="border-r border-[var(--notion-border)] px-3 py-2 text-center font-normal">
                Còn giữ cuối kỳ
              </th>
              <th className="border-r border-[var(--notion-border)] px-3 py-2 text-center font-normal">
                Đúng hạn / chốt
              </th>
              <th className="px-3 py-2 text-center font-normal">
                Giờ giữ xử lý
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, bucket]) => (
              <tr
                key={key}
                className="border-b border-[var(--notion-border)] hover:bg-[var(--notion-hover)]/45"
              >
                <td className="border-r border-[var(--notion-border)] px-3 py-2 font-medium text-[var(--foreground)]">
                  {key || "Chưa phân công"}
                </td>
                <td className="border-r border-[var(--notion-border)] px-3 py-2 text-center tabular-nums">
                  {bucket.assigned.size}
                </td>
                <td className="border-r border-[var(--notion-border)] px-3 py-2 text-center tabular-nums">
                  {bucket.received.size}
                </td>
                <td className="border-r border-[var(--notion-border)] px-3 py-2 text-center tabular-nums">
                  {bucket.handed}
                </td>
                <td className="border-r border-[var(--notion-border)] px-3 py-2 text-center tabular-nums">
                  {bucket.closed.size}
                </td>
                <td className="border-r border-[var(--notion-border)] px-3 py-2 text-center tabular-nums">
                  {bucket.open.size}
                </td>
                <td className="border-r border-[var(--notion-border)] px-3 py-2 text-center tabular-nums">
                  {bucket.closed.size > 0
                    ? `${bucket.onTime}/${bucket.closed.size}`
                    : "—"}
                </td>
                <td className="px-3 py-2 text-center font-medium tabular-nums">
                  {(bucket.holdMs / 3_600_000).toLocaleString("vi-VN", {
                    maximumFractionDigits: 1,
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const {
    boards,
    users,
    currentUser,
    sidebarCollapsed,
    setSidebarCollapsed,
  } = useWorkspace();

  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedPerson, setSelectedPerson] = useState<string>("__default__");
  const [selectedBoardId, setSelectedBoardId] = useState<string>("");

  const nowMs = useSyncExternalStore(emptySubscribe, getClientMinuteMs, () => 0);

  const isAdmin = currentUser?.role === "admin";
  const effectivePerson =
    selectedPerson === "__default__"
      ? isAdmin
        ? "*"
        : currentUser?.name ?? ""
      : isAdmin
      ? selectedPerson
      : currentUser?.name ?? "";

  const personFilter = effectivePerson === "*" ? "" : effectivePerson;

  const visibleBoards = useMemo(
    () =>
      boards.map((b) => ({
        ...b,
        tasks: b.tasks.filter((t) => isTaskVisibleToUser(t, currentUser)),
      })),
    [boards, currentUser]
  );

  const todayKey = useMemo(
    () => (nowMs > 0 ? formatDateKeyVN(nowMs) : "2026-01-01"),
    [nowMs]
  );
  const days = useMemo(
    () => getWeekDates(todayKey, weekOffset),
    [todayKey, weekOffset]
  );
  const weekNum = useMemo(() => getIsoWeekNumber(days[0]), [days]);

  const weeklyCards = useMemo(() => {
    const active: {
      taskId: string;
      boardId: string;
      title: string;
      boardTitle: string;
      levels: number[];
      acceptedDays: Set<string>;
      color: string;
    }[] = [];
    const finished: {
      taskId: string;
      boardId: string;
      title: string;
      holder: string;
      completedAt: string;
      color: string;
    }[] = [];

    for (const board of visibleBoards) {
      if (selectedBoardId && board.id !== selectedBoardId) continue;
      for (const task of board.tasks) {
        const { levels, acceptedDays } = getTaskWeekCoverage(
          task,
          board,
          personFilter,
          days,
          todayKey
        );
        if (
          levels.some((l) => l > 0) ||
          days.some((d) => acceptedDays.has(d))
        ) {
          active.push({
            taskId: task.id,
            boardId: board.id,
            title: task.title,
            boardTitle: board.title,
            levels,
            acceptedDays,
            color: getJobColor(task.id),
          });
        }
        const completedAt = getTaskCompletedAt(task, board);
        if (completedAt) {
          const doneMs = Date.parse(completedAt);
          if (!Number.isNaN(doneMs)) {
            const doneKey = formatDateKeyVN(doneMs);
            if (
              days.includes(doneKey) &&
              (!personFilter || assigneeNames(task).includes(personFilter))
            ) {
              finished.push({
                taskId: task.id,
                boardId: board.id,
                title: task.title,
                holder: assigneeNames(task).join(", ") || "—",
                completedAt,
                color: getJobColor(task.id),
              });
            }
          }
        }
      }
    }

    return { active, finished };
  }, [visibleBoards, selectedBoardId, personFilter, days, todayKey]);

  const report = useMemo(() => {
    if (nowMs <= 0) {
      return {
        people: new Map<string, ReportBucket>(),
        projects: new Map<string, ReportBucket>(),
        gantt: [],
      };
    }
    return buildWeeklyReport(
      visibleBoards,
      days,
      personFilter,
      selectedBoardId,
      nowMs
    );
  }, [visibleBoards, days, personFilter, selectedBoardId, nowMs]);

  return (
    <>
      <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--notion-border)] px-4 py-2">
        <div className="flex items-center gap-2 min-w-0 text-[13px]">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Mở thanh bên"
              className="rounded p-1.5 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <BarChart3 className="h-4 w-4 shrink-0 text-[#448361]" />
          <span className="truncate font-medium text-[var(--foreground)]">
            Lịch tuần &amp; Báo cáo
          </span>
        </div>

        <div className="flex items-center gap-2 text-[12px]">
          <Link
            href="/"
            className="rounded-md border border-[var(--notion-border)] px-2.5 py-1 font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
          >
            Về Bảng việc
          </Link>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-7 sm:px-10">
        <div className="mx-auto max-w-[1200px] space-y-6">
          {/* Page Title */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="text-[32px] leading-none select-none">📊</span>
              <div>
                <h1 className="text-[28px] font-bold tracking-tight text-[var(--foreground)]">
                  Lịch tuần &amp; Báo cáo
                </h1>
                <p className="mt-0.5 text-[13px] text-[var(--notion-muted)]">
                  Theo dõi ngày nhận việc, thời gian giữ xử lý và tỷ lệ hoàn thành đúng hạn theo tuần.
                </p>
              </div>
            </div>

            {/* Week Navigator */}
            <div className="flex items-center gap-1.5 rounded-lg border border-[var(--notion-border)] bg-[var(--notion-sidebar)]/60 p-1">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                title="Tuần trước"
                className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                title={weekOffset === 0 ? "Đang xem tuần hiện tại" : "Bấm để quay về tuần này"}
                className="min-w-[84px] rounded px-2.5 py-1 text-center text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
              >
                {weekOffset === 0
                  ? "Tuần này"
                  : weekOffset === -1
                  ? "Tuần trước"
                  : weekOffset === 1
                  ? "Tuần sau"
                  : `Tuần ${weekNum}`}
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                title="Tuần sau"
                className="rounded p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Period + Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--notion-border)] py-2.5 text-[12.5px]">
            <div className="flex items-center gap-2 font-medium text-[var(--foreground)]">
              <Calendar className="h-4 w-4 text-[#2383e2]" />
              <span>
                Tuần {weekNum} · {formatDueDMY(days[0])} – {formatDueDMY(days[6])}
              </span>
              <span className="text-[var(--notion-muted)]">
                · {personFilter || "Toàn công ty"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <CustomSelect
                  value={effectivePerson}
                  searchable
                  searchPlaceholder="Tìm nhân sự..."
                  onChange={(val) => setSelectedPerson(val)}
                  options={[
                    { value: "*", label: "Toàn công ty" },
                    ...users.map((u) => ({
                      value: u.name,
                      label: u.name,
                      description: u.title || undefined,
                    })),
                  ]}
                  className="min-w-[170px] py-1 text-[12.5px]"
                />
              )}

              <CustomSelect
                value={selectedBoardId}
                searchable
                searchPlaceholder="Tìm công trình..."
                onChange={(val) => setSelectedBoardId(val)}
                options={[
                  { value: "", label: "Tất cả công trình" },
                  ...visibleBoards.map((b) => ({
                    value: b.id,
                    label: `${b.icon} ${b.title}`,
                  })),
                ]}
                className="min-w-[180px] py-1 text-[12.5px]"
              />
            </div>
          </div>

          {/* Section 1: Lịch tuần */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
            <div className="rounded-xl border border-[var(--notion-border)] bg-[var(--notion-sidebar)]/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold">Lịch tuần (T2 – CN)</h2>
                <span className="text-[11.5px] text-[var(--notion-muted)]">
                  {weeklyCards.active.length} việc
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--notion-muted)]">
                {days.map((d, idx) => (
                  <div key={d} className="rounded bg-[var(--background)] py-1">
                    <div>{WEEKDAYS[idx]}</div>
                    <div className="text-[10.5px] tabular-nums">{d.slice(-2)}</div>
                  </div>
                ))}
              </div>

              {/* Visual Legend */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[var(--background)] px-2.5 py-1.5 text-[10.5px] text-[var(--notion-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="text-[11px] font-bold text-[#2383e2]">●</span>
                  Nhận việc
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-1.5 w-4 rounded-full bg-[#2383e2]" />
                  Đang giữ
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-1.5 w-4 rounded-full border border-dashed border-[#2383e2] bg-white" />
                  Dự kiến tới hạn
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-1.5 w-4 rounded-full bg-[var(--notion-border)]" />
                  Trống
                </span>
              </div>

              {weeklyCards.active.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--notion-border)] px-3 py-5 text-center text-[12px] text-[var(--notion-muted)]">
                  Tuần này chưa có việc được giao.
                </div>
              ) : (
                <div className="space-y-2">
                  {weeklyCards.active.map((item) => {
                    const assignedDays = item.levels.filter((x) => x === 2).length;
                    const plannedDays = item.levels.filter((x) => x === 1).length;
                    return (
                      <Link
                        key={item.taskId}
                        href={`/?board=${item.boardId}&task=${item.taskId}`}
                        style={{ borderLeftColor: item.color }}
                        className="block rounded-lg border border-[var(--notion-border)] border-l-4 bg-[var(--background)] p-2.5 transition-colors hover:bg-[var(--notion-hover)]"
                      >
                        <div className="truncate text-[12.5px] font-semibold text-[var(--foreground)]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--notion-muted)]">
                          {item.boardTitle} · {assignedDays} ngày được giao
                          {plannedDays > 0 ? ` · ${plannedDays} ngày dự kiến` : ""}
                        </div>
                        <div className="mt-2 grid grid-cols-7 gap-1">
                          {item.levels.map((lvl, idx) => {
                            const hasAcc = item.acceptedDays.has(days[idx]);
                            return (
                              <div
                                key={days[idx]}
                                title={hasAcc ? "Đã bấm nhận việc" : undefined}
                                className="relative flex h-2 items-center justify-center"
                              >
                                <span
                                  style={
                                    lvl === 2
                                      ? { backgroundColor: item.color }
                                      : lvl === 1
                                      ? { borderColor: item.color }
                                      : undefined
                                  }
                                  className={`h-1.5 w-full rounded-full ${
                                    lvl === 2
                                      ? ""
                                      : lvl === 1
                                      ? "border border-dashed bg-white"
                                      : "bg-[var(--notion-border)]"
                                  }`}
                                />
                                {hasAcc && (
                                  <span
                                    style={{ color: item.color }}
                                    className="absolute -top-1 text-[10px] leading-none"
                                  >
                                    ●
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-[var(--notion-border)] pt-3">
                <h3 className="text-[12.5px] font-semibold">
                  Đã hoàn thành trong tuần ({weeklyCards.finished.length})
                </h3>
                {weeklyCards.finished.length === 0 ? (
                  <p className="mt-1 text-[11.5px] text-[var(--notion-muted)]">
                    Chưa có việc kết thúc.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {weeklyCards.finished.map((f) => (
                      <Link
                        key={f.taskId}
                        href={`/?board=${f.boardId}&task=${f.taskId}`}
                        className="block rounded-md border border-[var(--notion-border)] bg-[var(--background)] px-2.5 py-1.5 text-[12px] hover:bg-[var(--notion-hover)]"
                      >
                        <div className="truncate font-medium">{f.title}</div>
                        <div className="text-[11px] text-[var(--notion-muted)]">
                          {f.holder} ·{" "}
                          {new Date(f.completedAt).toLocaleString("vi-VN", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Báo cáo chi tiết */}
            <div className="min-w-0 space-y-6">
              {report.gantt.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--notion-border)] px-6 py-12 text-center text-[13px] text-[var(--notion-muted)]">
                  Chưa có hoạt động bàn giao / nhận việc nào trong phạm vi tuần đã chọn.
                </div>
              ) : (
                <>
                  {renderSummaryTable("Cá nhân", report.people)}
                  {renderSummaryTable("Công trình", report.projects)}

                  <div className="space-y-2">
                    <div>
                      <h2 className="text-[14px] font-semibold text-[var(--foreground)]">
                        Lịch nhận và xử lý
                      </h2>
                      <p className="text-[11.5px] text-[var(--notion-muted)]">
                        <strong>●</strong> Ngày bấm nhận · Vạch màu dưới ô: khoảng thời gian giữ xử lý.
                      </p>
                    </div>
                    <div className="overflow-x-auto border-t border-[var(--notion-border)]">
                      <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-[var(--notion-border)] text-[12px] font-normal text-[var(--notion-muted)]">
                            <th className="min-w-[200px] border-r border-[var(--notion-border)] px-3 py-2 font-normal">
                              Công việc
                            </th>
                            {days.map((d, idx) => (
                              <th
                                key={d}
                                className="min-w-[54px] border-r border-[var(--notion-border)] px-2 py-1.5 text-center font-normal last:border-r-0"
                              >
                                <div>{WEEKDAYS[idx]}</div>
                                <div className="text-[10.5px]">
                                  {formatDueDMY(d).slice(0, 5)}
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {report.gantt.map(({ task, board, cells }) => {
                            const color = getJobColor(task.id);
                            return (
                              <tr
                                key={task.id}
                                className="border-b border-[var(--notion-border)] hover:bg-[var(--notion-hover)]/45"
                              >
                                <td className="border-r border-[var(--notion-border)] px-3 py-2">
                                  <Link
                                    href={`/?board=${board.id}&task=${task.id}`}
                                    className="font-medium text-[#2383e2] hover:underline"
                                  >
                                    {task.title}
                                  </Link>
                                </td>
                                {cells.map((c, idx) => (
                                  <td
                                    key={days[idx]}
                                    className="border-r border-[var(--notion-border)] px-2 py-1.5 text-center last:border-r-0"
                                  >
                                    <span
                                      style={{
                                        color,
                                        borderBottomColor: c.held ? color : "transparent",
                                      }}
                                      className="inline-block min-h-[20px] min-w-[28px] border-b-[3px] text-[12px] font-bold leading-5"
                                    >
                                      {c.accept > 0
                                        ? `●${c.accept > 1 ? c.accept : ""}`
                                        : ""}
                                    </span>
                                  </td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

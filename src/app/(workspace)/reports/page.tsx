"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Menu,
  RefreshCw,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import CustomSelect from "@/components/CustomSelect";
import WeeklyReportDetails from "@/components/WeeklyReportDetails";
import {
  formatDateKeyVN,
  getWeekDates,
  isTaskVisibleToUser,
} from "@/lib/taskMetrics";
import {
  calendarWork,
  workload,
  type CalendarWork,
} from "@/lib/reportCalendar";
import type { QuickTask } from "@/types/quickTask";

const subscribe = (callback: () => void) => {
  const timer = setInterval(callback, 60000);
  return () => clearInterval(timer);
};
const snapshot = () => Math.floor(Date.now() / 60000) * 60000;
const WEEKDAYS = [
  "Thứ hai",
  "Thứ ba",
  "Thứ tư",
  "Thứ năm",
  "Thứ sáu",
  "Thứ bảy",
  "Chủ nhật",
];
const LABELS = {
  waiting: "Chờ nhận / xử lý",
  doing: "Đang làm",
  quick: "Việc nhanh chưa xong",
  done: "Hoàn thành",
};
const TONES = {
  overdue: "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300",
  waiting:
    "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  doing: "bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300",
  quick:
    "bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-300",
  done: "bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300",
};
const control =
  "rounded-md border border-[var(--notion-border)] px-3 py-2 text-sm hover:bg-[var(--notion-hover)] focus-visible:outline-2 focus-visible:outline-[#2383e2]";
const displayDate = (value: string) => value.split("-").reverse().join("/");
type Filter =
  "all" | "open" | "overdue" | "waiting" | "doing" | "quick" | "done";

function WorkLink({
  work,
  children,
  className = "",
}: {
  work: CalendarWork;
  children: React.ReactNode;
  className?: string;
}) {
  const { setActiveBoardId } = useWorkspace();
  return work.href ? (
    <Link
      href={work.href}
      onClick={() => {
        if (work.boardId !== "quick") setActiveBoardId(work.boardId);
      }}
      className={`rounded focus-visible:outline-2 focus-visible:outline-[#2383e2] ${className}`}
    >
      {children}
    </Link>
  ) : (
    <span
      title="Chỉ xem báo cáo; trao đổi việc nhanh dành cho người tham gia"
      className={className.replace("text-[#2383e2] hover:underline", "")}
    >
      {children}
    </span>
  );
}

export default function ReportsPage() {
  const { boards, users, currentUser, sidebarCollapsed, setSidebarCollapsed } =
    useWorkspace();
  const [offset, setOffset] = useState(0);
  const [person, setPerson] = useState("");
  const [boardId, setBoardId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  const [quick, setQuick] = useState<{
    key: string;
    tasks: QuickTask[];
    error?: string;
  }>();
  const now = useSyncExternalStore(subscribe, snapshot, () => 0);
  const today = now ? formatDateKeyVN(now) : "";
  const days = useMemo(
    () => getWeekDates(today || "2026-01-05", offset),
    [today, offset],
  );
  const week = days[0];
  const isAdmin = currentUser?.role === "admin";
  const effectivePerson = isAdmin ? person : (currentUser?.name ?? "");
  const requestKey = `${currentUser?.id}:${week}:${retry}`;

  useEffect(() => {
    if (!currentUser || !today) return;
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/reports/quick-tasks?week=${week}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Không tải được việc nhanh.");
        if (active) setQuick({ key: requestKey, tasks: data.tasks });
      } catch (error) {
        if (active && !controller.signal.aborted)
          setQuick({
            key: requestKey,
            tasks: [],
            error:
              error instanceof Error
                ? error.message
                : "Không tải được việc nhanh.",
          });
      }
    };
    void load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [currentUser, today, week, requestKey]);

  const quickReady = quick?.key === requestKey;
  const all = useMemo(
    () =>
      calendarWork(boards, quickReady ? quick.tasks : [], currentUser, today),
    [boards, quickReady, quick, currentUser, today],
  );
  const scope = all.filter((t) => !boardId || t.boardId === boardId);
  const mine = scope.filter(
    (t) => !effectivePerson || t.people.includes(effectivePerson),
  );
  const counts = workload(scope, days, effectivePerson);
  const matchesStatus = (t: CalendarWork) =>
    filter === "all" ||
    (filter === "open"
      ? t.status !== "done"
      : filter === "overdue"
        ? t.overdue
        : t.status === filter);
  const matchesSearch = (t: CalendarWork) =>
    `${t.title} ${t.boardTitle} ${t.people.join(" ")}`
      .toLocaleLowerCase("vi")
      .includes(query.trim().toLocaleLowerCase("vi"));
  const current = mine.filter(
    (t) =>
      matchesStatus(t) &&
      matchesSearch(t) &&
      (filter === "done"
        ? !!t.completedDate && days.includes(t.completedDate)
        : t.status !== "done"),
  );
  current.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
      a.title.localeCompare(b.title, "vi"),
  );
  const events = scope
    .filter((t) => matchesStatus(t) && matchesSearch(t))
    .flatMap((work) =>
      work.events
        .filter(
          (e) =>
            days.includes(e.date) &&
            (!effectivePerson || e.people.includes(effectivePerson)),
        )
        .map((e) => ({ ...e, work })),
    );
  const people = [
    ...new Set([
      ...users.map((u) => u.name),
      ...scope.flatMap((t) => t.people),
    ]),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const rows = people
    .map((name) => ({ name, ...workload(scope, days, name) }))
    .sort(
      (a, b) =>
        b.overdue - a.overdue ||
        b.open - a.open ||
        a.name.localeCompare(b.name, "vi"),
    );
  const visibleBoards = boards.map((b) => ({
    ...b,
    tasks: b.tasks.filter((t) => isTaskVisibleToUser(t, currentUser)),
  }));
  const stats: { key: Filter; label: string; value: number }[] = [
    { key: "open", label: "Đang giữ", value: counts.open },
    { key: "overdue", label: "Quá hạn", value: counts.overdue },
    { key: "waiting", label: "Chờ nhận / xử lý", value: counts.waiting },
    { key: "doing", label: "Đang làm", value: counts.doing },
    { key: "quick", label: "Việc nhanh chưa xong", value: counts.quick },
    { key: "done", label: "Xong trong tuần", value: counts.done },
  ];

  return (
    <>
      <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-[var(--notion-border)] px-4 text-sm">
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            className="rounded p-2 hover:bg-[var(--notion-hover)]"
            aria-label="Mở thanh bên"
          >
            <Menu size={17} />
          </button>
        )}
        <CalendarDays size={17} className="text-[#2383e2]" />
        <span className="font-medium">Lịch tuần &amp; Báo cáo</span>
      </header>
      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-[1440px] space-y-6">
          <div>
            <h1 className="text-2xl font-bold">
              {isAdmin
                ? "Lịch công việc của đội ngũ"
                : "Lịch công việc của tôi"}
            </h1>
            <p className="mt-1 text-sm text-[var(--notion-muted)]">
              {isAdmin
                ? "Xem ai đang giữ việc, việc nào trễ hạn và kết quả hoàn thành trong tuần."
                : "Theo dõi việc được giao, hạn chót và những việc bạn đã hoàn thành."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={control}
                onClick={() => setOffset((v) => v - 1)}
                aria-label="Tuần trước"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className={control}
                onClick={() => setOffset(0)}
              >
                Tuần này
              </button>
              <button
                type="button"
                className={control}
                onClick={() => setOffset((v) => v + 1)}
                aria-label="Tuần sau"
              >
                <ChevronRight size={18} />
              </button>
              <span className="ml-1 text-sm font-medium">
                {displayDate(days[0])} – {displayDate(days[6])}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
                className={`rounded-md px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#2383e2] ${filter === "all" ? "bg-[#2383e2] text-white" : "hover:bg-[var(--notion-hover)]"}`}
              >
                Tất cả
              </button>
              {isAdmin && (
                <CustomSelect
                  value={person}
                  onChange={setPerson}
                  title="Lọc theo nhân sự"
                  searchable
                  options={[
                    { value: "", label: "Tất cả nhân sự" },
                    ...people.map((name) => ({ value: name, label: name })),
                  ]}
                  className="min-w-[180px] text-sm"
                />
              )}
              <CustomSelect
                value={boardId}
                onChange={setBoardId}
                title="Lọc theo bảng việc"
                searchable
                options={[
                  { value: "", label: "Tất cả bảng & việc nhanh" },
                  { value: "quick", label: "Việc nhanh" },
                  ...boards.map((b) => ({ value: b.id, label: b.title })),
                ]}
                className="min-w-[190px] text-sm"
              />
            </div>
          </div>
          {!quickReady && (
            <p role="status" className="text-sm text-[var(--notion-muted)]">
              Đang tải Việc nhanh… Số liệu tạm thời chỉ gồm việc trong bảng.
            </p>
          )}
          {quickReady && quick.error && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-3 rounded-md border border-red-200 p-3 text-sm text-red-700"
            >
              {quick.error} Số liệu đang thiếu Việc nhanh.
              <button
                type="button"
                className="inline-flex items-center gap-1 underline"
                onClick={() => setRetry((v) => v + 1)}
              >
                <RefreshCw size={14} />
                Thử lại
              </button>
            </div>
          )}
          <section
            aria-label="Tổng quan công việc"
            className="border-y border-[var(--notion-border)] py-3"
          >
            <div className="flex flex-wrap gap-2">
              {stats.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  aria-pressed={filter === s.key}
                  onClick={() => setFilter(s.key)}
                  className={`rounded-md px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#2383e2] ${filter === s.key ? "bg-[#2383e2] text-white" : "hover:bg-[var(--notion-hover)]"}`}
                >
                  {s.label}{" "}
                  <strong className="ml-2 tabular-nums">{s.value}</strong>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--notion-muted)]">
              Đang giữ, quá hạn và trạng thái tính tại hiện tại. Xong trong tuần
              tính theo tuần đang xem. Việc giao nhiều người được tính một lần
              cho mỗi người. Việc nhanh chưa có bước Nhận việc riêng.
            </p>
          </section>
          <section aria-label="Lịch công việc 7 ngày" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">
                Lịch tuần{effectivePerson ? ` · ${effectivePerson}` : ""}
              </h2>
              <input
                aria-label="Tìm công việc"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm công việc…"
                className="w-full rounded-md border border-[var(--notion-border)] px-3 py-2 text-sm outline-[#2383e2] sm:w-64"
              />
            </div>
            <p className="text-xs text-[var(--notion-muted)]">
              Hiển thị ngày giao, nhận việc, hạn chót và hoàn thành. Màu thể
              hiện trạng thái hiện tại; mỗi mốc có tên riêng.
            </p>
            <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-[var(--notion-border)] xl:grid-cols-7">
              {days.map((day, index) => {
                const daily = events
                  .filter((e) => e.date === day)
                  .sort(
                    (a, b) =>
                      Number(b.work.overdue) - Number(a.work.overdue) ||
                      a.work.title.localeCompare(b.work.title, "vi"),
                  );
                const shown = expanded.includes(day)
                  ? daily
                  : daily.slice(0, 4);
                return (
                  <div
                    key={day}
                    className={`min-w-0 border-b border-[var(--notion-border)] last:border-b-0 xl:min-h-[320px] xl:border-b-0 xl:border-r xl:last:border-r-0 ${day === today ? "bg-blue-50/40 dark:bg-blue-950/15" : ""}`}
                  >
                    <div
                      className={`flex items-center justify-between gap-1 border-b border-[var(--notion-border)] px-3 py-3 xl:flex-col xl:items-start ${day === today ? "text-[#2383e2]" : ""}`}
                    >
                      <span className="text-xs font-medium">
                        {WEEKDAYS[index]}
                        {day === today ? " · Hôm nay" : ""}
                      </span>
                      <span className="text-lg font-semibold tabular-nums">
                        {displayDate(day).slice(0, 5)}
                      </span>
                      <span className="text-xs text-[var(--notion-muted)]">
                        {daily.length} mốc việc
                      </span>
                    </div>
                    <div className="space-y-2 p-2">
                      {shown.map((event, i) => (
                        <WorkLink
                          key={`${event.work.id}-${event.label}-${i}`}
                          work={event.work}
                          className={`block p-2 text-xs hover:brightness-95 ${TONES[event.work.overdue ? "overdue" : event.work.status]}`}
                        >
                          <span className="block text-[11px] font-medium">
                            {event.label}
                            {event.label === "Hoàn thành" &&
                            event.work.dueDate &&
                            event.work.completedDate &&
                            event.work.completedDate > event.work.dueDate
                              ? " · Trễ hạn"
                              : ""}
                            {event.work.overdue ? " · Quá hạn" : ""}
                          </span>
                          <strong className="mt-1 block break-words text-[13px] leading-5">
                            {event.work.title}
                          </strong>
                          <span className="mt-1 block break-words">
                            {event.people.join(", ") || "Chưa phân công"}
                          </span>
                          <span className="mt-1 block break-words text-[11px]">
                            {event.work.boardTitle} ·{" "}
                            {LABELS[event.work.status]}
                          </span>
                        </WorkLink>
                      ))}
                      {!daily.length && (
                        <p className="px-1 py-3 text-xs text-[var(--notion-muted)]">
                          Không có mốc việc
                        </p>
                      )}
                      {daily.length > 4 && (
                        <button
                          type="button"
                          className="w-full rounded px-2 py-2 text-xs font-medium text-[#2383e2] hover:bg-[var(--notion-hover)]"
                          onClick={() =>
                            setExpanded((v) =>
                              v.includes(day)
                                ? v.filter((d) => d !== day)
                                : [...v, day],
                            )
                          }
                        >
                          {expanded.includes(day)
                            ? "Thu gọn"
                            : `Xem thêm ${daily.length - 4} mốc việc`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          {isAdmin && (
            <section className="space-y-3">
              <h2 className="text-base font-semibold">
                Khối lượng theo nhân sự
              </h2>
              <p className="text-xs text-[var(--notion-muted)]">
                Bấm tên để lọc lịch và danh sách bên dưới. Số việc theo bộ lọc
                bảng; không bị ảnh hưởng bởi bộ lọc trạng thái hoặc tìm kiếm.
              </p>
              <div className="max-h-[380px] overflow-auto rounded-lg border border-[var(--notion-border)]">
                <table className="w-full min-w-[670px] text-left text-sm">
                  <thead className="sticky top-0 bg-[var(--background)]">
                    <tr className="border-b border-[var(--notion-border)]">
                      {[
                        "Nhân sự",
                        "Đang giữ",
                        "Quá hạn",
                        "Chờ nhận / xử lý",
                        "Đang làm",
                        "Việc nhanh",
                        "Xong trong tuần",
                        "Xong trễ hạn",
                      ].map((h) => (
                        <th key={h} className="px-3 py-3 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.name}
                        className={`border-b border-[var(--notion-border)] last:border-0 hover:bg-[var(--notion-hover)] ${person === row.name ? "bg-blue-50 dark:bg-blue-950/20" : ""}`}
                      >
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            className="py-1 text-left font-medium text-[#2383e2] hover:underline"
                            onClick={() => setPerson(row.name)}
                          >
                            {row.name}
                          </button>
                        </td>
                        {[
                          row.open,
                          row.overdue,
                          row.waiting,
                          row.doing,
                          row.quick,
                          row.done,
                          row.lateDone,
                        ].map((n, i) => (
                          <td
                            key={i}
                            className={`px-3 py-2 tabular-nums ${i === 1 && n > 0 ? "font-semibold text-red-700 dark:text-red-300" : ""}`}
                          >
                            {n}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section className="space-y-3">
            <h2 className="text-base font-semibold">
              {filter === "done"
                ? "Đã hoàn thành trong tuần"
                : "Việc đang giữ · hiện tại"}
              {effectivePerson ? ` · ${effectivePerson}` : ""}{" "}
              <span className="font-normal text-[var(--notion-muted)]">
                ({current.length})
              </span>
            </h2>
            <p className="text-xs text-[var(--notion-muted)]">
              {filter === "done"
                ? "Các việc có ngày hoàn thành trong tuần đang xem."
                : "Gồm cả việc chưa đặt hạn và việc từ tuần trước. Bấm công việc để mở chi tiết."}
            </p>
            {!current.length ? (
              <div className="rounded-lg border border-dashed border-[var(--notion-border)] px-4 py-8 text-center text-sm text-[var(--notion-muted)]">
                Không có công việc phù hợp bộ lọc.
              </div>
            ) : (
              <div className="max-h-[500px] overflow-auto rounded-lg border border-[var(--notion-border)]">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="sticky top-0 bg-[var(--background)]">
                    <tr className="border-b border-[var(--notion-border)]">
                      {[
                        "Công việc",
                        "Đang cầm việc",
                        "Trạng thái",
                        "Hạn chót",
                      ].map((h) => (
                        <th key={h} className="px-3 py-3 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {current.map((t) => (
                      <tr
                        key={t.id}
                        className="border-b border-[var(--notion-border)] last:border-0 hover:bg-[var(--notion-hover)]"
                      >
                        <td className="max-w-[400px] px-3 py-3">
                          <WorkLink
                            work={t}
                            className="font-medium text-[#2383e2] hover:underline"
                          >
                            {t.title}
                          </WorkLink>
                          <div className="mt-1 text-xs text-[var(--notion-muted)]">
                            {t.boardTitle}
                            {t.completedDate
                              ? ` · Xong ${displayDate(t.completedDate)}`
                              : ""}
                          </div>
                        </td>
                        <td className="max-w-[240px] px-3 py-3">
                          {t.people.join(", ") || "Chưa phân công"}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-block rounded px-2 py-1 text-xs ${TONES[t.overdue ? "overdue" : t.status]}`}
                          >
                            {t.overdue
                              ? `Quá hạn · ${LABELS[t.status]}`
                              : LABELS[t.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                          {t.dueDate ? displayDate(t.dueDate) : "Chưa đặt hạn"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {boardId !== "quick" && (
            <WeeklyReportDetails
              boards={visibleBoards}
              days={days}
              person={effectivePerson}
              boardId={boardId}
              now={now}
            />
          )}
        </div>
      </main>
    </>
  );
}

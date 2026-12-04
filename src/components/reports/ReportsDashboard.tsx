"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  GitCompareArrows,
  ChevronLeft,
  ChevronRight,
  Clock3,
  List,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import CustomSelect from "@/components/CustomSelect";
import WeeklyReportDetails from "@/components/WeeklyReportDetails";
import {
  calendarWork,
  dayWork,
  matchesReportPerson,
  UNASSIGNED_PERSON,
  workload,
  type CalendarWork,
  type DayWork,
} from "@/lib/reportCalendar";
import { isTaskVisibleToUser } from "@/lib/taskMetrics";
import type { Board, StaffUser } from "@/types/board";
import type { QuickTask } from "@/types/quickTask";
import styles from "./reportStyles";

const WEEKDAYS = [
  "Thứ hai",
  "Thứ ba",
  "Thứ tư",
  "Thứ năm",
  "Thứ sáu",
  "Thứ bảy",
  "Chủ nhật",
];
const SHORT_DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const LABELS = {
  waiting: "Chờ nhận / xử lý",
  doing: "Đang làm",
  quick: "Việc nhanh",
  done: "Hoàn thành",
};
type ReportTab = "calendar" | "work" | "people" | "handoff";
type Filter =
  "all" | "open" | "overdue" | "waiting" | "doing" | "quick" | "done";
const dm = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}`;
const fullDate = (value: string) => value.split("-").reverse().join("/");
const personLabel = (name: string) =>
  name === UNASSIGNED_PERSON ? "Chưa phân công" : name;
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((s) => s[0])
    .join("");
const tone = (work: CalendarWork) => (work.overdue ? "overdue" : work.status);
function lateCompleted(work: CalendarWork) {
  return (
    !!work.completedDate && !!work.dueDate && work.completedDate > work.dueDate
  );
}

interface Props {
  boards: Board[];
  users: StaffUser[];
  currentUser: StaffUser | null;
  quickTasks: QuickTask[];
  now: number;
  today: string;
  days: string[];
  offset: number;
  onOffsetChange: (value: number) => void;
  quickLoading: boolean;
  quickError?: string;
  onRetry: () => void;
  onOpenBoard?: (id: string) => void;
  mobileNavigation?: boolean;
}
function WorkLink({
  work,
  onOpenBoard,
  children,
  className,
}: {
  work: CalendarWork;
  onOpenBoard?: Props["onOpenBoard"];
  children: React.ReactNode;
  className?: string;
}) {
  return work.href ? (
    <Link
      href={work.href}
      onClick={() => {
        if (work.boardId !== "quick") onOpenBoard?.(work.boardId);
      }}
      className={className}
    >
      {children}
    </Link>
  ) : (
    <span
      className={className}
      title="Dành cho báo cáo. Trao đổi việc nhanh chỉ dành cho người tham gia."
    >
      {children}
    </span>
  );
}
function Status({ work }: { work: CalendarWork }) {
  return (
    <span className={styles.badge} data-tone={tone(work)}>
      <span className={styles.dot} />
      {work.overdue
        ? "Quá hạn"
        : lateCompleted(work)
          ? "Xong trễ hạn"
          : LABELS[work.status]}
    </span>
  );
}
function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <CalendarDays size={23} aria-hidden="true" />
      <strong>{title}</strong>
      <p>{description}</p>
      {action}
    </div>
  );
}
function DayEntry({
  entry,
  onOpenBoard,
}: {
  entry: DayWork;
  onOpenBoard?: Props["onOpenBoard"];
}) {
  return (
    <li className={styles.dayEntry}>
      <div className={styles.entryMeta}>
        <Status work={entry.work} />
        {entry.work.dueDate && <span>Hạn {dm(entry.work.dueDate)}</span>}
      </div>
      <WorkLink
        work={entry.work}
        onOpenBoard={onOpenBoard}
        className={styles.taskTitle}
      >
        {entry.work.title}
        {entry.work.href && <ArrowRight size={14} aria-hidden="true" />}
      </WorkLink>
      <p className={styles.boardName}>{entry.work.boardTitle}</p>
      <div className={styles.eventDetails}>
        {entry.events.map((event, i) => (
          <div key={i}>
            <span>{event.label}</span>
            <span>{event.people.join(", ") || "Chưa phân công"}</span>
          </div>
        ))}
      </div>
    </li>
  );
}

export default function ReportsDashboard({
  boards,
  users,
  currentUser,
  quickTasks,
  now,
  today,
  days,
  offset,
  onOffsetChange,
  quickLoading,
  quickError,
  onRetry,
  onOpenBoard,
  mobileNavigation,
}: Props) {
  const [tab, setTab] = useState<ReportTab>("calendar");
  const [person, setPerson] = useState("");
  const [boardId, setBoardId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"week" | "list">("week");
  const [selectedDate, setSelectedDate] = useState("");
  const [milestonesOnly, setMilestonesOnly] = useState(false);
  const [showAllWork, setShowAllWork] = useState(false);
  const [includeIdle, setIncludeIdle] = useState(false);
  const [sort, setSort] = useState("overdue");
  const detailRef = useRef<HTMLElement>(null);
  const isAdmin = currentUser?.role === "admin";
  const effectivePerson = isAdmin ? person : (currentUser?.name ?? "");
  const activeTab = !isAdmin && tab === "people" ? "calendar" : tab;
  const tabs = [
    { id: "calendar" as const, label: "Lịch công việc", icon: CalendarDays },
    { id: "work" as const, label: "Việc đang giữ", icon: List },
    ...(isAdmin
      ? [{ id: "people" as const, label: "Khối lượng nhân sự", icon: Users }]
      : []),
    {
      id: "handoff" as const,
      label: "Thống kê bàn giao",
      icon: GitCompareArrows,
    },
  ];
  const selected = days.includes(selectedDate)
    ? selectedDate
    : days.includes(today)
      ? today
      : days[0];
  const all = useMemo(
    () => calendarWork(boards, quickTasks, currentUser, today),
    [boards, quickTasks, currentUser, today],
  );
  const search = query.trim().toLocaleLowerCase("vi");
  const scope = useMemo(
    () =>
      all.filter(
        (t) =>
          (!boardId || t.boardId === boardId) &&
          `${t.title} ${t.boardTitle} ${t.people.join(" ")}`
            .toLocaleLowerCase("vi")
            .includes(search),
      ),
    [all, boardId, search],
  );
  const mine = scope.filter((t) =>
    matchesReportPerson(t.people, effectivePerson),
  );
  const counts = workload(scope, days, effectivePerson);
  const unassigned = workload(scope, days, UNASSIGNED_PERSON).open;
  const people = [
    ...new Set([
      ...users.map((u) => u.name),
      ...scope.flatMap((t) => t.people),
    ]),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const matchesStatus = (t: CalendarWork) =>
    filter === "all" ||
    (filter === "open"
      ? t.status !== "done"
      : filter === "overdue"
        ? t.overdue
        : t.status === filter);
  const calendarItems = scope.filter(matchesStatus);
  const schedule = days.map((date) => ({
    date,
    entries: dayWork(calendarItems, date, effectivePerson, milestonesOnly),
  }));
  const selectedEntries =
    schedule.find((day) => day.date === selected)?.entries ?? [];
  const uniqueWeek = new Set(
    schedule.flatMap((day) => day.entries.map((entry) => entry.work.id)),
  ).size;
  const current = mine
    .filter(
      (t) =>
        matchesStatus(t) &&
        (filter === "done"
          ? !!t.completedDate && days.includes(t.completedDate)
          : t.status !== "done"),
    )
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
        a.title.localeCompare(b.title, "vi"),
    );
  const rows = [
    ...people,
    ...(scope.some((t) => !t.people.length) ? [UNASSIGNED_PERSON] : []),
  ]
    .map((name) => ({
      name,
      ...workload(calendarItems, days, name),
    }))
    .filter(
      (row) =>
        (!person || row.name === person) &&
        (includeIdle || row.open > 0 || row.done > 0),
    )
    .sort((a, b) =>
      sort === "name"
        ? personLabel(a.name).localeCompare(personLabel(b.name), "vi")
        : sort === "open"
          ? b.open - a.open || b.overdue - a.overdue
          : b.overdue - a.overdue || b.open - a.open,
    );
  const maxOpen = Math.max(1, ...rows.map((row) => row.open));
  const visibleBoards = boards.map((b) => ({
    ...b,
    tasks: b.tasks.filter((t) => isTaskVisibleToUser(t, currentUser)),
  }));
  const filtersActive =
    !!(isAdmin && person) || !!boardId || filter !== "all" || !!query;
  const reset = () => {
    setPerson("");
    setBoardId("");
    setFilter("all");
    setQuery("");
  };
  const selectDay = (date: string, scroll = false) => {
    setSelectedDate(date);
    if (scroll)
      requestAnimationFrame(() => {
        detailRef.current?.focus({ preventScroll: true });
        if ((detailRef.current?.parentElement?.clientWidth ?? 0) < 1086)
          detailRef.current?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "auto"
              : "smooth",
            block: "nearest",
          });
      });
  };
  const choosePerson = (name: string) => {
    setPerson(name);
    setTab("calendar");
  };
  const stats: { key: Filter; label: string; value: number | null }[] = [
    { key: "all", label: "Tất cả", value: null },
    { key: "open", label: "Chưa xong", value: counts.open },
    { key: "overdue", label: "Quá hạn", value: counts.overdue },
    { key: "waiting", label: "Chờ nhận / xử lý", value: counts.waiting },
    { key: "doing", label: "Đang làm", value: counts.doing },
    { key: "quick", label: "Việc nhanh", value: counts.quick },
    { key: "done", label: "Xong trong tuần", value: counts.done },
  ];
  const monthLabel = new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${days[3]}T00:00:00Z`));
  const clearAction = (
    <button type="button" className={styles.textButton} onClick={reset}>
      Xóa bộ lọc
    </button>
  );

  return (
    <main
      className={styles.page}
      data-reports-page
      data-mobile-navigation={!!mobileNavigation}
      inert={mobileNavigation}
    >
      <div className={styles.content}>
        <div className={styles.heading}>
          <div>
            <h1>Lịch tuần &amp; Báo cáo</h1>
            <p>
              {isAdmin
                ? "Lịch của đội ngũ, khối lượng và kết quả công việc."
                : "Việc được giao, hạn chót và kết quả của bạn."}
            </p>
          </div>
          <span className={styles.scopeLabel}>
            <Users size={15} />
            {effectivePerson ? personLabel(effectivePerson) : "Toàn đội ngũ"}
          </span>
        </div>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label="Góc nhìn báo cáo"
        >
          {tabs.map((item, index) => (
            <button
              type="button"
              key={item.id}
              id={`report-tab-${item.id}`}
              role="tab"
              aria-controls={`report-panel-${item.id}`}
              aria-selected={activeTab === item.id}
              tabIndex={activeTab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const nextIndex =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? tabs.length - 1
                      : (index +
                          (event.key === "ArrowLeft" ? -1 : 1) +
                          tabs.length) %
                        tabs.length;
                const next = tabs[nextIndex].id;
                setTab(next);
                document.getElementById(`report-tab-${next}`)?.focus();
              }}
            >
              <item.icon size={16} />
              {item.label}
              {item.id === "work" && (
                <span className={styles.tabCount}>{counts.open}</span>
              )}
            </button>
          ))}
        </div>
        <section className={styles.filters} aria-label="Bộ lọc báo cáo">
          <label className={styles.search}>
            <Search size={16} />
            <input
              aria-label="Tìm công việc"
              placeholder="Tìm công việc hoặc người phụ trách…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Xóa tìm kiếm"
                onClick={() => setQuery("")}
              >
                <X size={14} />
              </button>
            )}
          </label>
          {isAdmin && (
            <div className={styles.filterSelect}>
              <CustomSelect
                value={person}
                onChange={setPerson}
                title="Lọc theo nhân sự"
                searchable
                options={[
                  { value: "", label: "Tất cả nhân sự" },
                  { value: UNASSIGNED_PERSON, label: "Chưa phân công" },
                  ...people.map((name) => ({ value: name, label: name })),
                ]}
              />
            </div>
          )}
          <div className={styles.filterSelect}>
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
            />
          </div>
          {filtersActive && (
            <button
              type="button"
              className={styles.resetButton}
              onClick={reset}
            >
              <X size={14} />
              Xóa lọc
            </button>
          )}
        </section>
        <div
          className={styles.statusFilters}
          aria-label="Lọc trạng thái công việc"
        >
          {stats.map((stat) => (
            <button
              type="button"
              key={stat.key}
              aria-pressed={filter === stat.key}
              data-tone={stat.key}
              onClick={() => setFilter(stat.key)}
            >
              {stat.label}
              {stat.value !== null && <span>{stat.value}</span>}
            </button>
          ))}
        </div>
        <label className={styles.mobileStatus}>
          Trạng thái
          <select
            aria-label="Lọc trạng thái công việc"
            value={filter}
            onChange={(event) => setFilter(event.target.value as Filter)}
          >
            {stats.map((stat) => (
              <option key={stat.key} value={stat.key}>
                {stat.label}
                {stat.value === null ? "" : ` (${stat.value})`}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.periodNote}>
          <Clock3 size={13} />
          <span>
            Số việc chưa xong tính hiện tại · Kết quả hoàn thành theo tuần đang
            xem.
          </span>
          {isAdmin && !person && unassigned > 0 && (
            <button
              type="button"
              onClick={() => choosePerson(UNASSIGNED_PERSON)}
            >
              {unassigned} việc chưa phân công
              <ArrowRight size={12} />
            </button>
          )}
        </div>
        {quickLoading && (
          <div className={styles.loading} role="status">
            <span />
            Đang cập nhật Việc nhanh… Số liệu đang gồm việc trong bảng.
          </div>
        )}
        {quickError && (
          <div className={styles.error} role="alert">
            <AlertCircle size={17} />
            <span>{quickError} Số liệu đang thiếu Việc nhanh.</span>
            <button type="button" onClick={onRetry}>
              <RefreshCw size={14} />
              Thử lại
            </button>
          </div>
        )}
        <div className={styles.calendarToolbar}>
          <div className={styles.weekNavigation}>
            <div className={styles.arrows}>
              <button
                type="button"
                aria-label="Tuần trước"
                onClick={() => onOffsetChange(offset - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Tuần sau"
                onClick={() => onOffsetChange(offset + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div>
              <h2>{monthLabel}</h2>
              <span>
                {dm(days[0])} – {fullDate(days[6])}
              </span>
            </div>
            {offset === 0 ? (
              <span className={styles.todayButton} data-current="true">
                Đang xem tuần hiện tại
              </span>
            ) : (
              <button
                type="button"
                className={styles.todayButton}
                title="Quay về tuần có ngày hôm nay"
                onClick={() => {
                  onOffsetChange(0);
                  setSelectedDate(today);
                }}
              >
                Về tuần hiện tại
              </button>
            )}
          </div>
          {activeTab === "calendar" ? (
            <div className={styles.viewControls}>
              <label>
                <span className={styles.srOnly}>Nội dung lịch</span>
                <select
                  value={milestonesOnly ? "milestones" : "all"}
                  onChange={(event) =>
                    setMilestonesOnly(event.target.value === "milestones")
                  }
                >
                  <option value="all">Tất cả hoạt động</option>
                  <option value="milestones">Hạn chót & hoàn thành</option>
                </select>
              </label>
              <div className={styles.segmented} aria-label="Cách xem lịch">
                <button
                  type="button"
                  aria-pressed={view === "week"}
                  onClick={() => setView("week")}
                >
                  <CalendarDays size={15} />
                  <span>Tuần</span>
                </button>
                <button
                  type="button"
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                >
                  <List size={15} />
                  <span>Danh sách</span>
                </button>
              </div>
            </div>
          ) : activeTab === "people" ? (
            <label className={styles.sortLabel}>
              Sắp xếp
              <select
                aria-label="Sắp xếp nhân sự"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="overdue">Quá hạn trước</option>
                <option value="open">Nhiều việc trước</option>
                <option value="name">Tên A–Z</option>
              </select>
            </label>
          ) : null}
        </div>
        <section
          id={`report-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`report-tab-${activeTab}`}
        >
          {activeTab === "calendar" && (
            <>
              <div className={styles.calendarCaption}>
                <span>
                  {uniqueWeek} công việc trong tuần
                  {effectivePerson ? ` · ${personLabel(effectivePerson)}` : ""}
                </span>
                <span>Mỗi ngày hiển thị một lần cho mỗi công việc.</span>
              </div>
              {view === "week" ? (
                <div className={styles.calendarLayout}>
                  <div
                    className={styles.weekGrid}
                    aria-label="Lịch công việc 7 ngày"
                  >
                    {schedule.map(({ date, entries }, index) => (
                      <section
                        key={date}
                        className={styles.dayColumn}
                        data-selected={date === selected}
                        data-today={date === today}
                        data-weekend={index > 4}
                      >
                        <button
                          type="button"
                          className={styles.dayHeading}
                          aria-label={`${WEEKDAYS[index]} ${fullDate(date)}, ${entries.length} công việc${date === today ? ", hôm nay" : ""}`}
                          aria-pressed={date === selected}
                          onClick={() => selectDay(date)}
                        >
                          <span>{WEEKDAYS[index]}</span>
                          <strong>{date.slice(8, 10)}</strong>
                          <small>
                            {date === today
                              ? "Hôm nay"
                              : `${entries.length} việc`}
                          </small>
                        </button>
                        <div className={styles.dayContent}>
                          {entries.slice(0, 3).map((entry) => (
                            <div
                              className={styles.miniEntry}
                              key={entry.work.id}
                              data-tone={tone(entry.work)}
                            >
                              <WorkLink
                                work={entry.work}
                                onOpenBoard={onOpenBoard}
                                className={styles.miniTitle}
                              >
                                <span className={styles.dot} />
                                <span>{entry.work.title}</span>
                              </WorkLink>
                              <span className={styles.miniMilestones}>
                                {[
                                  ...new Set(entry.events.map((e) => e.label)),
                                ].join(" · ")}
                              </span>
                              <span className={styles.miniPerson}>
                                {entry.people[0] || "Chưa phân công"}
                                {entry.people.length > 1
                                  ? ` +${entry.people.length - 1}`
                                  : ""}
                              </span>
                            </div>
                          ))}
                          {entries.length > 3 && (
                            <button
                              type="button"
                              className={styles.moreDay}
                              aria-label={`Xem tất cả ${entries.length} việc ngày ${fullDate(date)}`}
                              aria-controls="report-day-detail"
                              onClick={() => selectDay(date, true)}
                            >
                              +{entries.length - 3} việc khác
                              <ArrowRight size={12} />
                            </button>
                          )}
                          {!entries.length && (
                            <button
                              type="button"
                              className={styles.emptyDay}
                              onClick={() => selectDay(date)}
                            >
                              Chưa có hoạt động
                            </button>
                          )}
                        </div>
                      </section>
                    ))}
                  </div>
                  <div
                    className={styles.mobileDays}
                    aria-label="Chọn ngày trong tuần"
                  >
                    {schedule.map(({ date, entries }, index) => (
                      <button
                        key={date}
                        type="button"
                        aria-pressed={date === selected}
                        aria-label={`${WEEKDAYS[index]} ${fullDate(date)}, ${entries.length} công việc`}
                        data-today={date === today}
                        onClick={() => selectDay(date)}
                      >
                        <span>{SHORT_DAYS[index]}</span>
                        <strong>{date.slice(8, 10)}</strong>
                        <small>{entries.length || "–"}</small>
                      </button>
                    ))}
                  </div>
                  <aside
                    id="report-day-detail"
                    tabIndex={-1}
                    ref={detailRef}
                    className={styles.dayDetail}
                    aria-label={`Chi tiết ngày ${fullDate(selected)}`}
                  >
                    <div className={styles.detailHeading}>
                      <div>
                        <span>
                          {selected === today
                            ? "Hôm nay"
                            : WEEKDAYS[days.indexOf(selected)]}{" "}
                          · {dm(selected)}
                        </span>
                        <strong>{selectedEntries.length} công việc</strong>
                      </div>
                      <div className={styles.arrows}>
                        <button
                          type="button"
                          aria-label="Ngày trước"
                          disabled={selected === days[0]}
                          onClick={() =>
                            selectDay(days[days.indexOf(selected) - 1])
                          }
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label="Ngày sau"
                          disabled={selected === days[6]}
                          onClick={() =>
                            selectDay(days[days.indexOf(selected) + 1])
                          }
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                    {selectedEntries.length ? (
                      <ol className={styles.dayEntries}>
                        {selectedEntries.map((entry) => (
                          <DayEntry
                            key={entry.work.id}
                            entry={entry}
                            onOpenBoard={onOpenBoard}
                          />
                        ))}
                      </ol>
                    ) : (
                      <Empty
                        title="Ngày này chưa có hoạt động"
                        description="Xem tab Việc đang giữ để theo dõi việc chưa có hạn hoặc từ tuần trước."
                        action={
                          <button
                            type="button"
                            className={styles.textButton}
                            onClick={() => setTab("work")}
                          >
                            Xem việc đang giữ ({counts.open})
                          </button>
                        }
                      />
                    )}
                  </aside>
                </div>
              ) : (
                <div className={styles.weekList}>
                  {schedule.some((day) => day.entries.length) ? (
                    schedule
                      .filter((day) => day.entries.length)
                      .map(({ date, entries }, index) => (
                        <section key={date}>
                          <h3>
                            {WEEKDAYS[days.indexOf(date)]}, {dm(date)}
                            {date === today && <span>Hôm nay</span>}
                            <small>{entries.length} việc</small>
                          </h3>
                          <ol>
                            {entries.map((entry) => (
                              <DayEntry
                                key={`${entry.work.id}-${index}`}
                                entry={entry}
                                onOpenBoard={onOpenBoard}
                              />
                            ))}
                          </ol>
                        </section>
                      ))
                  ) : (
                    <Empty
                      title="Tuần này chưa có hoạt động phù hợp"
                      description="Thử chọn tuần khác, đổi nội dung lịch hoặc xóa bộ lọc."
                      action={filtersActive ? clearAction : undefined}
                    />
                  )}
                </div>
              )}
              <div className={styles.legend} aria-label="Chú thích trạng thái">
                {[
                  { key: "waiting", label: "Chờ nhận / xử lý" },
                  { key: "doing", label: "Đang làm" },
                  { key: "quick", label: "Việc nhanh" },
                  { key: "done", label: "Hoàn thành" },
                  { key: "overdue", label: "Quá hạn" },
                ].map((item) => (
                  <span key={item.key} data-tone={item.key}>
                    <i className={styles.dot} />
                    {item.label}
                  </span>
                ))}
                <span>Màu thể hiện trạng thái hiện tại.</span>
              </div>
            </>
          )}
          {activeTab === "work" && (
            <section className={styles.backlog}>
              <div className={styles.sectionHeading}>
                <div>
                  <h2>
                    {filter === "done"
                      ? "Đã hoàn thành trong tuần"
                      : "Việc đang giữ"}
                    <span>{current.length}</span>
                  </h2>
                  <p>
                    {filter === "done"
                      ? "Kết quả theo tuần đã chọn."
                      : "Toàn bộ việc chưa xong, gồm cả việc chưa có hạn và từ tuần trước."}
                  </p>
                </div>
                {effectivePerson && (
                  <span className={styles.scopeLabel}>
                    {personLabel(effectivePerson)}
                  </span>
                )}
              </div>
              {current.length ? (
                <>
                  <ol className={styles.workList}>
                    {(showAllWork ? current : current.slice(0, 8)).map(
                      (work) => (
                        <li key={work.id}>
                          <div className={styles.workMain}>
                            <WorkLink
                              work={work}
                              onOpenBoard={onOpenBoard}
                              className={styles.taskTitle}
                            >
                              {work.title}
                            </WorkLink>
                            <span>{work.boardTitle}</span>
                          </div>
                          <div className={styles.workPeople}>
                            {work.people.length > 0 && (
                              <span
                                className={styles.avatar}
                                aria-hidden="true"
                              >
                                {initials(work.people[0])}
                              </span>
                            )}
                            <span>
                              {work.people.join(", ") || "Chưa phân công"}
                            </span>
                          </div>
                          <Status work={work} />
                          <span
                            className={styles.due}
                            data-overdue={work.overdue}
                          >
                            {work.dueDate ? (
                              <>
                                <Clock3 size={13} />
                                {work.dueDate === today
                                  ? "Hôm nay"
                                  : fullDate(work.dueDate)}
                              </>
                            ) : (
                              "Chưa có hạn"
                            )}
                          </span>
                        </li>
                      ),
                    )}
                  </ol>
                  {current.length > 8 && (
                    <button
                      type="button"
                      className={styles.showMore}
                      onClick={() => setShowAllWork((v) => !v)}
                    >
                      {showAllWork
                        ? "Thu gọn danh sách"
                        : `Xem thêm ${current.length - 8} công việc`}
                      <ChevronRight size={15} />
                    </button>
                  )}
                </>
              ) : (
                <Empty
                  title={
                    filter === "overdue"
                      ? "Không có việc quá hạn"
                      : "Không có công việc phù hợp"
                  }
                  description={
                    filter === "overdue"
                      ? "Các công việc trong phạm vi đã chọn chưa có việc trễ hạn."
                      : "Đổi trạng thái hoặc xóa bộ lọc để xem các công việc khác."
                  }
                  action={filtersActive ? clearAction : undefined}
                />
              )}
            </section>
          )}
          {activeTab === "people" && (
            <section className={styles.peopleSection}>
              <div className={styles.sectionHeading}>
                <div>
                  <h2>
                    Khối lượng theo nhân sự<span>{rows.length}</span>
                  </h2>
                  <p>
                    Bấm tên để xem lịch công việc. Một việc giao nhiều người
                    được tính cho từng người.
                  </p>
                </div>
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={includeIdle}
                    onChange={(event) => setIncludeIdle(event.target.checked)}
                  />
                  Hiện người chưa có việc
                </label>
              </div>
              <div className={styles.peopleTable}>
                <table>
                  <thead>
                    <tr>
                      {[
                        "Nhân sự",
                        "Đang giữ hiện tại",
                        "Quá hạn",
                        "Chờ nhận / xử lý",
                        "Đang làm",
                        "Việc nhanh",
                        "Xong trong tuần",
                        "Xong trễ hạn",
                      ].map((label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.name}>
                        <th scope="row">
                          <button
                            type="button"
                            onClick={() => choosePerson(row.name)}
                          >
                            {row.name !== UNASSIGNED_PERSON && (
                              <span
                                className={styles.avatar}
                                aria-hidden="true"
                              >
                                {initials(row.name)}
                              </span>
                            )}
                            <span>
                              {personLabel(row.name)}
                              <small>
                                {users.find((user) => user.name === row.name)
                                  ?.title ||
                                  (row.name === UNASSIGNED_PERSON
                                    ? "Cần chọn người phụ trách"
                                    : "")}
                              </small>
                            </span>
                            <ArrowRight size={14} />
                          </button>
                        </th>
                        <td>
                          <strong>{row.open}</strong>
                          <div
                            className={styles.loadBar}
                            aria-label={`${row.waiting} chờ xử lý, ${row.doing} đang làm, ${row.quick} việc nhanh`}
                          >
                            <span
                              data-tone="waiting"
                              style={{
                                width: `${(row.waiting / maxOpen) * 100}%`,
                              }}
                            />
                            <span
                              data-tone="doing"
                              style={{
                                width: `${(row.doing / maxOpen) * 100}%`,
                              }}
                            />
                            <span
                              data-tone="quick"
                              style={{
                                width: `${(row.quick / maxOpen) * 100}%`,
                              }}
                            />
                          </div>
                        </td>
                        {[
                          row.overdue,
                          row.waiting,
                          row.doing,
                          row.quick,
                          row.done,
                          row.lateDone,
                        ].map((n, index) => (
                          <td
                            key={index}
                            data-alert={(index === 0 || index === 5) && n > 0}
                          >
                            {n || <span className={styles.zero}>—</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows.length && (
                  <Empty
                    title="Chưa có nhân sự phù hợp"
                    description="Bật hiện người chưa có việc hoặc đổi bộ lọc nhân sự."
                  />
                )}
              </div>
            </section>
          )}
          {activeTab === "handoff" &&
            (boardId === "quick" ? (
              <Empty
                title="Việc nhanh chưa có thống kê bàn giao"
                description="Chọn một bảng việc để xem các lượt giao, nhận và thời gian xử lý."
                action={
                  <button
                    type="button"
                    className={styles.textButton}
                    onClick={() => setBoardId("")}
                  >
                    Xem tất cả bảng việc
                  </button>
                }
              />
            ) : effectivePerson === UNASSIGNED_PERSON ? (
              <Empty
                title="Chưa có người phụ trách để thống kê"
                description="Chọn nhân sự để xem lịch sử bàn giao và thời gian xử lý."
                action={
                  <button
                    type="button"
                    className={styles.textButton}
                    onClick={() => setPerson("")}
                  >
                    Xem tất cả nhân sự
                  </button>
                }
              />
            ) : (
              <WeeklyReportDetails
                boards={visibleBoards.map((board) => ({
                  ...board,
                  tasks: board.tasks.filter((task) =>
                    calendarItems.some((item) => item.id === task.id),
                  ),
                }))}
                days={days}
                person={effectivePerson}
                boardId={boardId}
                now={now}
              />
            ))}
        </section>
      </div>
    </main>
  );
}

"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CalendarDays, Menu } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import ReportsDashboard from "@/components/reports/ReportsDashboard";
import styles from "@/components/reports/reportStyles";
import { formatDateKeyVN, getWeekDates } from "@/lib/taskMetrics";
import type { QuickTask } from "@/types/quickTask";
const subscribe = (callback: () => void) => {
  const timer = setInterval(callback, 60000);
  return () => clearInterval(timer);
};
const snapshot = () => Math.floor(Date.now() / 60000) * 60000;
const mobileSnapshot = () => window.matchMedia("(max-width: 767px)").matches;
const mobileSubscribe = (callback: () => void) => {
  const query = window.matchMedia("(max-width: 767px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
export default function ReportsPage() {
  const {
    boards,
    users,
    currentUser,
    sidebarCollapsed,
    setSidebarCollapsed,
    setActiveBoardId,
  } = useWorkspace();
  const [mobileNavigation, setMobileNavigation] = useState(false);
  const isMobile = useSyncExternalStore(
    mobileSubscribe,
    mobileSnapshot,
    () => false,
  );
  const mobileButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileNavigation) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileNavigation(false);
        mobileButton.current?.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mobileNavigation]);
  const [offset, setOffset] = useState(0);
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

  return (
    <>
      <header className={styles.header}>
        <button
          ref={mobileButton}
          type="button"
          aria-label="Mở thanh bên"
          aria-expanded={mobileNavigation && !sidebarCollapsed}
          onClick={() => {
            const open = !mobileNavigation || sidebarCollapsed;
            setMobileNavigation(open);
            setSidebarCollapsed(false);
            if (open)
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLButtonElement>(
                    '[data-workspace-page="reports"] > aside button',
                  )
                  ?.focus(),
              );
          }}
          className={styles.mobileMenu}
        >
          <Menu size={18} />
        </button>
        {sidebarCollapsed && (
          <button
            type="button"
            aria-label="Mở thanh bên"
            onClick={() => setSidebarCollapsed(false)}
            className={styles.desktopMenu}
          >
            <Menu size={18} />
          </button>
        )}
        <CalendarDays size={17} />
        <span>Lịch tuần &amp; Báo cáo</span>
      </header>
      {mobileNavigation && !sidebarCollapsed && isMobile && (
        <button
          type="button"
          aria-label="Đóng thanh bên"
          className={styles.backdrop}
          onClick={() => {
            setMobileNavigation(false);
            mobileButton.current?.focus();
          }}
        />
      )}
      <ReportsDashboard
        boards={boards}
        users={users}
        currentUser={currentUser}
        now={now}
        days={days}
        today={today}
        offset={offset}
        onOffsetChange={setOffset}
        quickTasks={quick?.key === requestKey ? quick.tasks : []}
        quickLoading={quick?.key !== requestKey}
        quickError={quick?.key === requestKey ? quick.error : undefined}
        onRetry={() => setRetry((v) => v + 1)}
        onOpenBoard={setActiveBoardId}
        mobileNavigation={mobileNavigation && !sidebarCollapsed && isMobile}
      />
    </>
  );
}

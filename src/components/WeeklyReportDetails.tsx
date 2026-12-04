import { buildWeeklyReport, type ReportBucket } from "@/lib/taskMetrics";
import type { Board } from "@/types/board";
function renderSummaryTable(title: string, map: Map<string, ReportBucket>) {
  const entries = [...map.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], "vi"),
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

export default function WeeklyReportDetails({
  boards,
  days,
  person,
  boardId,
  now,
}: {
  boards: Board[];
  days: string[];
  person: string;
  boardId: string;
  now: number;
}) {
  const report = buildWeeklyReport(boards, days, person, boardId, now);
  return (
    <details className="border-t border-[var(--notion-border)] pt-4">
      <summary className="cursor-pointer text-sm font-medium">
        Thống kê bàn giao và thời gian xử lý
      </summary>
      <div className="mt-4 space-y-6">
        {renderSummaryTable("Cá nhân", report.people)}
        {renderSummaryTable("Bảng việc", report.projects)}
        <p className="text-xs text-[var(--notion-muted)]">
          Thống kê này chỉ gồm việc trong bảng. Một việc giao nhiều người được
          tính cho từng người; thời gian nhận việc ghi nhận theo bước bàn giao
          chung.
        </p>
      </div>
    </details>
  );
}

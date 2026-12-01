"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";

export interface TourStep {
  id: string;
  target: string;
  title: string;
  description: string;
  tip?: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "dept-sidebar",
    target: "[data-tour='sidebar']",
    title: "1. Công trình, Phòng ban & Nhân sự",
    description:
      "Danh sách bên trái hiển thị các Công trình, Lịch tuần & Báo cáo, Quản lý Phòng ban và Nhân sự. Tài khoản Thành viên chỉ thấy công việc mình tham gia; Quản trị xem toàn công ty.",
    tip: "Đăng nhập bằng Mã nhân viên và mật khẩu được cấp.",
  },
  {
    id: "new-task",
    target: "[data-tour='new-task-btn']",
    title: "2. Tạo & giao việc mới",
    description:
      "Bấm '+ Tạo việc mới' để lập đầu việc, chọn Chủ trì (Quản lý) và Đang cầm việc từ danh sách nhân sự có sẵn, thêm nhãn tự sinh màu xen kẽ.",
    tip: "Hoặc bấm '+ Thêm công việc' ở cuối mỗi cột để nhập nhanh.",
  },
  {
    id: "board-dnd",
    target: "[data-tour='board-columns']",
    title: "3. Kéo thả & Theo dõi Chờ nhận / Sửa lại",
    description:
      "Kéo thẻ giữa các cột trạng thái (có hộp thoại xác nhận). Thẻ luôn hiển thị rõ ai đang cầm việc, trạng thái '⏳ Chờ nhận' khi mới bàn giao và số lần yêu cầu sửa.",
    tip: "Số ngày cạnh tên người giữ giúp phát hiện ngay khâu bị ngâm lâu.",
  },
  {
    id: "open-task-handoff",
    target: "[data-tour='handoff-section']",
    title: "4. Nhận việc, Đo thời gian & Chốt xong",
    description:
      "Khi được giao bước mới, đúng tài khoản người nhận bấm 'Nhận việc' để bắt đầu tính thời gian Giữ xử lý tách biệt với thời gian Chờ nhận. Khi hoàn tất, bấm 'Chốt xong' và chọn File kết quả cuối.",
    tip: "Có thể bấm 'Phóng to' ở góc trên để mở cửa sổ công việc rộng rãi hơn.",
  },
  {
    id: "handoff-form-demo",
    target: "[data-tour='handoff-form']",
    title: "5. Chuyển tiếp (Bàn giao / Yêu cầu sửa)",
    description:
      "Bấm 'Chuyển tiếp', nhập Kết quả đã thực hiện, chọn loại 'Bàn giao' hoặc 'Yêu cầu sửa', chọn Người nhận + Phòng ban và kéo-thả tài liệu bàn giao.",
    tip: "Hệ thống tự đóng chặng cũ, mở chặng B1→B2... mới và ghi vào tab Lịch sử hoạt động.",
  },
  {
    id: "task-docs-checklist",
    target: "[data-tour='task-docs-section']",
    title: "6. Kéo-thả Tài liệu, Xem trước & Checklist",
    description:
      "Kéo-thả file trực tiếp vào Folder & Tài liệu (tự ghi nhận người tải lên) và bấm icon mắt để 'Xem trước' ảnh, PDF, văn bản ngay trong ứng dụng. Tab 'Lịch sử hoạt động' nằm riêng ở thanh trên.",
  },
  {
    id: "timeline-view-open",
    target: "[data-tour='timeline-canvas']",
    title: "7. Tiến độ động theo từng Công việc (B1 → Bn)",
    description:
      "Ở tab 'Tiến độ theo việc', mỗi công việc hiển thị sơ đồ các chặng B1 → B2 → B3... cùng tổng thời gian Chờ nhận / Giữ xử lý, kết quả từng chặng và nút xem trước tài liệu.",
    tip: "Bấm 'Mở chi tiết & Chuyển tiếp' để thao tác ngay trên công việc đang xem.",
  },
  {
    id: "list-view-open",
    target: "[data-tour='list-tab']",
    title: "8. Xem Bảng tổng hợp",
    description:
      "Chuyển sang tab 'Bảng tổng hợp' để xem toàn bộ công việc dưới dạng bảng: trạng thái, độ ưu tiên, hạn chót và tiến độ checklist.",
  },
  {
    id: "reports-view",
    target: "[data-tour='reports-link']",
    title: "9. Lịch tuần & Báo cáo KPI tuần",
    description:
      "Mở 'Lịch tuần & Báo cáo' ở thanh bên để xem lịch T2–CN theo từng nhân sự, bảng thống kê Việc được giao / Đã nhận / Đúng hạn / Giờ giữ xử lý và bảng Gantt theo tuần.",
    tip: "Mọi thay đổi đều được lưu tự động xuống Neon PostgreSQL.",
  },
];

interface TourGuideProps {
  open: boolean;
  onClose: () => void;
  onBeforeStep?: (stepId: string) => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TourGuide({ open, onClose, onBeforeStep }: TourGuideProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);

  const currentStep = TOUR_STEPS[stepIndex];

  useEffect(() => {
    if (!open) return;

    onBeforeStep?.(currentStep.id);

    const updateRectOnly = () => {
      const el = document.querySelector(currentStep.target) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setTargetRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    };

    const measure = () => {
      const el = document.querySelector(currentStep.target) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      el.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
      updateRectOnly();
    };

    const timer1 = setTimeout(measure, 120);
    const timer2 = setTimeout(updateRectOnly, 280);
    window.addEventListener("resize", updateRectOnly);
    window.addEventListener("scroll", updateRectOnly, true);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      window.removeEventListener("resize", updateRectOnly);
      window.removeEventListener("scroll", updateRectOnly, true);
    };
  }, [open, currentStep, onBeforeStep]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") {
        if (stepIndex < TOUR_STEPS.length - 1) setStepIndex((i) => i + 1);
        else onClose();
      }
      if (e.key === "ArrowLeft" && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, stepIndex, onClose]);

  if (!open) return null;

  const pad = 6;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardWidth = Math.min(360, vw - 24);
  const cardEstimatedHeight = 290;

  let popoverTop = vh / 2 - cardEstimatedHeight / 2;
  let popoverLeft = vw / 2 - cardWidth / 2;

  if (targetRect) {
    const spaceBelow = vh - (targetRect.top + targetRect.height + pad);
    const spaceRight = vw - (targetRect.left + targetRect.width + pad);
    const spaceLeft = targetRect.left - pad;

    if (spaceLeft > cardWidth + 28 && targetRect.left > vw * 0.45) {
      // Target is on the right side (e.g. Side-Peek Drawer) -> place popover on the LEFT
      popoverLeft = targetRect.left - pad - cardWidth - 16;
      popoverTop = targetRect.top;
    } else if (targetRect.width < vw * 0.45 && spaceRight > cardWidth + 24) {
      // Place to the right of sidebar or narrow target
      popoverLeft = targetRect.left + targetRect.width + pad + 16;
      popoverTop = targetRect.top;
    } else if (spaceBelow >= cardEstimatedHeight + 20) {
      // Place below target
      popoverTop = targetRect.top + targetRect.height + pad + 12;
      popoverLeft = targetRect.left;
    } else {
      // Place above target (or top-left if target is tall/near bottom)
      const aboveTop = targetRect.top - cardEstimatedHeight - pad - 12;
      popoverTop = aboveTop >= 12 ? aboveTop : 16;
      popoverLeft = targetRect.left > vw * 0.25 ? 16 : targetRect.left + 16;
    }
  }

  // Always clamp strictly within viewport so buttons are never clipped offscreen
  popoverTop = Math.min(Math.max(12, popoverTop), Math.max(12, vh - cardEstimatedHeight - 12));
  popoverLeft = Math.min(Math.max(12, popoverLeft), Math.max(12, vw - cardWidth - 12));

  return (
    <div className="fixed inset-0 z-[100] pointer-events-auto">
      {!targetRect && (
        <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      )}

      {targetRect && (
        <div
          onClick={onClose}
          className="fixed rounded-xl ring-2 ring-[#2383e2] transition-all duration-200"
          style={{
            top: Math.max(4, targetRect.top - pad),
            left: Math.max(4, targetRect.left - pad),
            width: Math.min(vw - 8, targetRect.width + pad * 2),
            height: Math.min(vh - 8, targetRect.height + pad * 2),
            boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.52)",
          }}
        />
      )}

      <div
        style={{
          top: popoverTop,
          left: popoverLeft,
          width: cardWidth,
        }}
        className="fixed z-[101] rounded-2xl border border-[var(--notion-border)] bg-[var(--background)] p-4 shadow-2xl transition-all duration-200"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f3f8] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d6b9c] dark:bg-[#1e3547] dark:text-[#79bdea]">
            <Sparkles className="h-3 w-3" />
            Hướng dẫn từng bước ({stepIndex + 1}/{TOUR_STEPS.length})
          </span>
          <button
            type="button"
            onClick={onClose}
            title="Đóng hướng dẫn"
            className="rounded-md p-1 text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[var(--foreground)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="mt-2.5 text-[15px] font-bold text-[var(--foreground)]">
          {currentStep.title}
        </h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--foreground)]/85">
          {currentStep.description}
        </p>
        {currentStep.tip && (
          <div className="mt-2.5 rounded-lg bg-[var(--notion-sidebar)] px-2.5 py-1.5 text-[11.5px] text-[var(--notion-muted)]">
            💡 <strong>Mẹo:</strong> {currentStep.tip}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--notion-border)] pt-3">
          <div className="flex items-center gap-1">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Bước ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? "w-4 bg-[#2383e2]"
                    : "w-1.5 bg-[var(--notion-border)] hover:bg-[var(--notion-muted)]"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => i - 1)}
                className="flex items-center gap-1 rounded-lg border border-[var(--notion-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--notion-hover)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Trước
              </button>
            )}
            {stepIndex < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => i + 1)}
                className="flex items-center gap-1 rounded-lg bg-[#2383e2] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#1b6ec2]"
              >
                Tiếp theo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#448361] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#386e51]"
              >
                Bắt đầu dùng ngay!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

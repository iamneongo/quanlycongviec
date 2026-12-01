# TaskFlow — Hệ thống Quản lý Công việc & Điều phối Phòng ban (Notion Style)

Ứng dụng quản lý công việc nội bộ dành cho **Công ty Xây dựng & Thiết kế Nội thất**, xây dựng trên **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4** và **@dnd-kit** theo phong cách tối giản của Notion.

---

## 1. Tính năng chính

### 1.1. Quản lý theo Phòng ban & Bảng công việc
- **Sidebar phân nhóm theo Phòng ban**:
  - `📐 Phòng Thiết kế (3D & 2D)`
  - `🏗️ Phòng Thi công & Giám sát`
  - `🤝 Kinh doanh & Tư vấn`
  - `🪵 Vật tư & Xưởng gỗ`
- Hỗ trợ tạo thêm **Phòng ban mới** và nhiều **Bảng dự án** bên trong mỗi phòng ban.

### 1.2. Kanban Board kéo thả mượt mà (`Bảng việc`)
- Kéo thả thẻ công việc giữa các cột (`Chờ xử lý`, `Đang thực hiện`, `Chờ duyệt CĐT`, `Hoàn thành`) hoặc sắp xếp thứ tự trong cùng cột.
- Kéo thả cột theo chiều ngang để đổi thứ tự trạng thái.
- Thêm nhanh công việc ở cuối mỗi cột (`+ Thêm công việc`).
- Thanh **Hướng dẫn nhanh** thân thiện cho người mới / ít rành công nghệ (có thể ẩn/hiện bất cứ lúc nào qua nút `Hướng dẫn`).

### 1.3. Luồng Giao việc & "Chuyền bóng tiếp sức" (`Chuyển tiếp B1 → B2 → ...`)
Giải quyết bài toán thực tế khi **không thể biết trước số bước** và công việc thường xuyên **chuyển qua lại giữa nhiều phòng ban**:
- **Chủ trì (Quản lý A)**: Mỗi thẻ ghi rõ người quản lý chịu trách nhiệm chính từ đầu đến cuối.
- **Một người giữ bóng tại một thời điểm (Single Active Owner)**: Mặt thẻ luôn hiển thị `Đang cầm: [Tên nhân sự]` kèm số ngày đang giữ việc (`Hôm nay`, `2 ngày`...).
- **Nút `Chuyển tiếp` 1 chạm trong Side-Peek Drawer**:
  - Người đang giữ việc bấm **Chuyển tiếp**, chọn **Người nhận + Phòng ban tiếp theo**, nhập **lời nhắn bàn giao** và đính kèm **hồ sơ/link**.
  - Hệ thống tự động ghi lại vệt lịch sử từng chặng **`B1 → B2 → B3 → ... → Bn`** mà không cần soạn sẵn quy trình từ đầu.
- **Nút `Chốt xong`**: Chuyển công việc sang cột hoàn thành và đóng chặng cuối cùng.

### 1.4. Tiến độ Quy trình (`Tiến độ B1→B4`) & `Bảng tổng hợp`
- **Tab `Tiến độ (B1→B4)`**: Trực quan hóa trục ngang `Bắt đầu → B1 → B2 → ... → Bn`, dưới mỗi mốc chia 2 nhánh:
  1. **Người phụ trách & Thời gian** (Phòng ban, khoảng ngày, trạng thái bước).
  2. **Hồ sơ & Tài liệu** (Tên thư mục + danh sách link Google Drive / CAD / PDF / Excel).
  - Liên kết 2 chiều với các thẻ công việc trên Board.
- **Tab `Bảng tổng hợp`**: Xem danh sách toàn bộ công việc dạng bảng.

### 1.5. Giao diện Sáng / Tối & Lưu trữ cục bộ
- Hỗ trợ chuyển đổi **Light Mode / Dark Mode** chuẩn bảng màu Notion (`#ffffff` / `#191919`).
- Tự động lưu toàn bộ dữ liệu vào `localStorage` (`taskflow-notion-workspace-v4`) và có nút **Khôi phục dữ liệu mẫu**.

---

## 2. Công nghệ sử dụng

- **Framework**: Next.js `16.4.6` (App Router, Turbopack)
- **UI & Language**: React `19.3.0`, TypeScript `5.x`
- **Styling**: Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`)
- **Drag & Drop**: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Icons**: `lucide-react`

---

## 3. Cấu trúc thư mục

```text
src/
├── app/
│   ├── globals.css              # Biến màu Notion Light/Dark & scrollbar
│   ├── layout.tsx               # RootLayout với ThemeProvider & font Geist
│   └── page.tsx                 # Trang chính render KanbanWorkspace
├── components/
│   ├── BoardColumn.tsx          # Cột Kanban kéo thả, đổi màu, thêm nhanh việc
│   ├── KanbanWorkspace.tsx      # Workspace chính (DndContext, filter, lưu localStorage)
│   ├── ListView.tsx             # Chế độ xem Bảng tổng hợp
│   ├── Sidebar.tsx              # Thanh bên phân nhóm Phòng ban & Bảng
│   ├── TaskCard.tsx             # Thẻ công việc (Chủ trì, Đang cầm việc, Chặng, Hạn chót)
│   ├── TaskModal.tsx            # Side-Peek Drawer: Chuyển tiếp, Đường đi B1→Bn, Hồ sơ, Checklist
│   ├── ThemeProvider.tsx        # Quản lý Light/Dark mode với useSyncExternalStore
│   └── TimelineView.tsx         # Chế độ xem Tiến độ ngang 2 nhánh (Người nhận & Thư mục)
├── data/
│   └── initialData.ts           # Dữ liệu mẫu công ty Xây dựng & Thiết kế Nội thất
└── types/
    └── board.ts                 # TypeScript interfaces (Board, Column, Task, HandoffEntry, TimelineStep...)
```

---

## 4. Hướng dẫn cài đặt & chạy dự án

### Yêu cầu môi trường
- Node.js `>= 18.x` (khuyến nghị `20.x` hoặc `22.x`)
- npm `>= 9.x`

### Cài đặt & Khởi chạy

```bash
# 1. Cài đặt dependencies
npm install

# 2. Chạy môi trường development
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Kiểm tra chất lượng & Build Production

```bash
# Kiểm tra ESLint
npm run lint

# Build production
npm run build

# Chạy bản production
npm run start
```

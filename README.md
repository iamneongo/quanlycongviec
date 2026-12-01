# TaskFlow — Hệ thống Quản lý Công việc & Điều phối Công trình (Notion Style)

Ứng dụng quản lý công việc, điều phối liên phòng ban, theo dõi tiến độ theo chặng (`B1 → B2 → ...`) và báo cáo KPI nhân sự dành cho **Công ty Xây dựng & Thiết kế Nội thất**, xây dựng trên **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **@dnd-kit** và **PostgreSQL**.

---

## 1. Kiến trúc & Luồng vận hành tổng thể

### 1.1. Xác thực & Phân quyền (`Auth & Roles`)
- **Đăng nhập** tại `/login` bằng **Mã nhân viên** (ví dụ `ADMIN`, `NV001`, ...) hoặc **Email** + mật khẩu (hoặc khởi tạo tài khoản Admin đầu tiên qua `/api/auth/setup` nếu hệ thống chưa có user).
- Mật khẩu băm bằng `crypto.scryptSync` + salt (`src/lib/auth.ts`).
- Phiên đăng nhập dùng cookie HTTP-only `taskflow_session` ký HMAC-SHA256 (`signSessionToken` / `verifySessionToken`).
- **2 vai trò chính** (`UserRole`):
  - `admin`: Toàn quyền quản lý công trình, phòng ban, nhân sự & tài khoản (tạo/sửa/đặt lại mật khẩu/xóa), xem báo cáo toàn công ty, khôi phục dữ liệu mẫu.
  - `member`: Xem công trình, tạo/cập nhật công việc, nhận việc, chuyển tiếp bước, tải tài liệu, xem thông báo cá nhân và báo cáo.

### 1.2. Cấu trúc dữ liệu cốt lõi
- **Phòng ban (`departments`)**: Phân loại đơn vị chuyên môn (Thiết kế, Thi công, Kinh doanh, Vật tư...).
- **Công trình / Bảng (`boards`)**: Mỗi công trình có trạng thái (`design`, `construction`, `handover`, `done`), chủ đầu tư (`client_name`), địa điểm (`location`), quản lý dự án (`project_lead`), danh sách cột Kanban (`columns`) và các mốc tiến độ (`timeline_steps`).
- **Công việc (`tasks`)**: Thuộc một `board` và một cột (`column_id`), lưu `sponsor` (Chủ trì), `assignee` (Người đang cầm việc), `handoffs` (chuỗi các bước `B1 → B2 → ...`), `subtasks` (Checklist), `documents` (Tài liệu đính kèm), `history` (Lịch sử mọi thao tác kèm `stepCode`).

### 1.3. Luồng "Chuyền bóng tiếp sức" (`B1 → B2 → ... → Bn`)
1. **Tạo việc & Giao việc**: Người tạo đặt **Chủ trì (`sponsor`)** và giao cho **Người đang cầm (`assignee`)**. Hệ thống khởi tạo chặng `B1` trong `handoffs` và gửi thông báo cho người nhận.
2. **Nhận việc (`Accept`)**: Người nhận bấm **Nhận việc** để ghi nhận `acceptedAt` trên bước hiện tại — làm căn cứ tách biệt **thời gian chờ nhận (`waitMs`)** và **thời gian thực hiện (`workMs`)**.
3. **Thao tác trong công việc**:
   - Đổi trạng thái cột Kanban (kéo thả hoặc chọn trong modal), thêm/tích/xóa **Checklist**, gắn/sửa **Nhãn**, tải lên/xem trước/xóa **Tài liệu** (`/api/upload`, lưu tại `public/uploads/`), chỉnh sửa tiêu đề/mô tả/ưu tiên/hạn chót.
   - **Mọi thao tác** đều tự động ghi vào `task.history` kèm **`stepCode`** (`Khởi tạo`, `B1`, `B2`, ...) và có thể lọc theo **Bước** & **Loại thao tác** trong tab **Lịch sử hoạt động** của `TaskModal`.
4. **Chuyển tiếp (`Handoff`)**: Người đang cầm bấm **Chuyển tiếp**, chọn người nhận tiếp theo, phân loại bước (chuyển tiếp thường `forward` hoặc yêu cầu chỉnh sửa `revision`), nhập lời nhắn và đính kèm file. Hệ thống đóng bước hiện tại (`completedAt`), mở bước kế tiếp (`B2`, `B3`...) và gửi thông báo cho người nhận mới + chủ trì.
5. **Chốt xong (`Complete`)**: Khi hoàn thành ở bước cuối, bấm **Chốt xong** để đóng chặng cuối, đặt `completedAt` và chuyển công việc sang cột hoàn thành.

### 1.4. Hệ thống Thông báo (`Notifications`)
- Tự động phát sinh thông báo qua PostgreSQL (`notifications` table & `/api/notifications`) khi: được giao việc, nhận chuyển tiếp, có người bấm nhận việc, hoàn thành công việc, thêm/cập nhật tài liệu, đổi trạng thái, hoặc nhắc việc.
- **Chuông thông báo (`NotificationBell`)** ở Sidebar hiển thị số lượng chưa đọc, popover xem nhanh và nút **Đánh dấu đã đọc**.
- **Trang chi tiết thông báo (`/notifications`)**: Xem danh sách đầy đủ, lọc theo `Tất cả` / `Chưa đọc`, đọc nội dung chi tiết và bấm mở thẳng công việc liên quan.

### 1.5. Lịch tuần, Gantt & Báo cáo KPI (`/reports`)
- **Báo cáo nhân sự theo tuần** (`src/lib/taskMetrics.ts`): Thống kê `Việc được giao`, `Việc đã nhận`, `Lượt bàn giao`, `Việc chốt`, `Còn giữ cuối kỳ`, `Đúng hạn / chốt`, và `Giờ giữ xử lý`.
- **Lịch tuần & Gantt**: Hiển thị trực quan dòng thời gian giữ việc/xử lý theo từng ngày trong tuần (mặc định mở ở `Tuần này`, hỗ trợ chuyển tuần trước/sau).

---

## 2. Công nghệ sử dụng

- **Framework**: Next.js `16.4.6` (App Router, Turbopack)
- **UI & Ngôn ngữ**: React `19.3.0`, TypeScript `5.x`
- **Styling**: Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`)
- **Database**: PostgreSQL (`pg` `8.23.1`, kết nối Neon/Postgres qua `DATABASE_URL`)
- **Drag & Drop**: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Icons & Emoji**: `lucide-react`, `emoji-picker-react`

---

## 3. Cấu trúc thư mục & Routes

```text
src/
├── app/
│   ├── (workspace)/
│   │   ├── layout.tsx               # Layout chính có WorkspaceProvider + Sidebar
│   │   ├── page.tsx                 # Trang bảng việc Kanban / Tiến độ / Bảng tổng hợp
│   │   ├── departments/page.tsx     # Quản lý Phòng ban
│   │   ├── staff/page.tsx           # Quản lý Nhân sự & Tài khoản (đổi MK, tạo user, phân quyền)
│   │   ├── notifications/page.tsx   # Trang chi tiết Thông báo
│   │   └── reports/page.tsx         # Báo cáo KPI nhân sự, Lịch tuần & Gantt
│   ├── login/page.tsx               # Trang đăng nhập
│   └── api/
│       ├── auth/{login,logout,me,setup}/route.ts
│       ├── workspace/route.ts       # GET / PUT đồng bộ toàn bộ boards & tasks
│       ├── workspace/reset/route.ts # Khôi phục dữ liệu mẫu
│       ├── departments/[id]/route.ts
│       ├── users/[id]/route.ts
│       ├── notifications/route.ts   # GET / PATCH (đánh dấu đã đọc)
│       └── upload/route.ts          # Upload file lên public/uploads/
├── components/
│   ├── KanbanWorkspace.tsx          # Workspace chính (DndContext, filter, lưu DB)
│   ├── BoardColumn.tsx              # Cột Kanban kéo thả, thêm nhanh việc
│   ├── TaskCard.tsx                 # Thẻ công việc (Chủ trì, Đang cầm, Chặng, Hạn chót)
│   ├── TaskModal.tsx                # Modal chi tiết: Chuyển tiếp, Nhận việc, Checklist, Hồ sơ, Lịch sử
│   ├── ListView.tsx                 # Chế độ xem Bảng tổng hợp
│   ├── TimelineView.tsx             # Chế độ xem Tiến độ theo bước
│   ├── Sidebar.tsx                  # Thanh điều hướng, danh sách công trình, NotificationBell
│   ├── NotificationBell.tsx         # Chuông thông báo & popover
│   ├── FilePreviewModal.tsx         # Xem trước tài liệu đính kèm
│   ├── WorkspaceProvider.tsx        # Context state toàn cục, auth session, auto-sync API
│   └── ThemeProvider.tsx            # Light / Dark mode
├── data/
│   └── initialData.ts               # Dữ liệu mẫu khởi tạo
├── lib/
│   ├── auth.ts                      # scrypt password hash & HMAC session cookie
│   ├── db.ts                        # PostgreSQL pool, auto-migration & CRUD helpers
│   └── taskMetrics.ts               # Tính KPI, waitMs/workMs, báo cáo tuần & Gantt
└── types/
    └── board.ts                     # Toàn bộ TypeScript interfaces
```

---

## 4. Cài đặt & Chạy dự án

### Yêu cầu môi trường
- Node.js `>= 20.x`
- PostgreSQL database (ví dụ Neon PostgreSQL)

### Biến môi trường (`.env.local`)
Tạo file `.env.local` ở thư mục gốc:
```env
DATABASE_URL="postgresql://<user>:<password>@<host>/<db>?sslmode=require"
SESSION_SECRET="chuoi-ngau-nhien-doc-lap-voi-database-url"
```
> Bảng dữ liệu (`departments`, `users`, `boards`, `tasks`, `notifications`) được tự động khởi tạo và migrate khi server kết nối DB lần đầu trong `src/lib/db.ts`.

`SESSION_SECRET` là bắt buộc. Dùng chuỗi bí mật đủ dài, khác mật khẩu và URL database. Khi đổi secret, các phiên đăng nhập cũ sẽ hết hiệu lực.

`PUT /api/workspace` yêu cầu `revision` từ `GET /api/workspace`. Nếu dữ liệu đã được người khác sửa, API trả `409` để tránh ghi đè; giao diện yêu cầu tải dữ liệu mới. Thành viên chỉ nhận và sửa các công việc thuộc phạm vi của mình. Quản trị viên quản lý công trình, cột, phòng ban và tài khoản.

### Lệnh chạy & kiểm tra
```bash
npm install        # Cài đặt dependencies
npm run dev        # Chạy development tại http://localhost:3000
npm run lint       # Kiểm tra ESLint
npm run build      # Kiểm tra TypeScript & build production
npm run start      # Chạy bản production
```

# Kiểm tra đồng bộ giao nhận việc — 07/12/2026

## Nguyên nhân và sửa đổi

Workspace của tab người nhận trước đây chỉ tải khi mở trang hoặc tải lại thủ công. Poll thông báo không tải lại bảng/task, và popup thông báo chuyển sang trang chi tiết thông báo nếu task chưa có trong cache.

WorkspaceProvider nay tải nền mỗi 15 giây khi tab hiển thị, khi focus, online và quay lại từ nền; có thông báo mới cũng yêu cầu cập nhật. Popup/toast mở liên kết board/task trực tiếp sau khi yêu cầu tải mới. Cập nhật nền giữ nguyên trạng thái editor và bảng đang chọn. Thông báo giao việc chờ workspace lưu thành công.

WorkspaceSyncGuard bảo vệ snapshot và revision khi có sửa đổi chưa lưu, đang lưu, lưu lỗi, xung đột hoặc response cũ về sau khi bắt đầu sửa. Không tự trộn hai snapshot đang xung đột; người dùng vẫn phải chọn tải lại như trước.

## Kiểm tra tự động đã qua

- `node tests/workspace-sync.cjs`: chạy provider thật bằng harness React/browser; polling, focus, visibility, online, giao bảng/task mới, không chuyển sang loading, bỏ response đến muộn, giữ dữ liệu đang sửa/lưu lỗi/409, revision không bị tiến sai, thông báo sau save và mở task chưa có trong cache.
- `node tests/department-delivery.cjs`: PostgreSQL PGlite riêng biệt; tái hiện snapshot 2/3 nhóm; nhận task khác phòng ban; người không liên quan bị từ chối; cả construction/department/outsource; giao 3 người và 2 thành viên nhận độc lập.
- `node tests/task-creator-permissions.cjs`: quyền người tạo, giữ task ẩn, chặn sửa/xóa trái quyền và cho phép thao tác workflow.
- `node tests/linked-task-selection.cjs`: điều hướng trang được giữ lại, đóng/mở lại cùng task, chọn task thường và việc nhanh.
- `node tests/board-groups.cjs`: phân nhóm, lưu/đọc DB, phân quyền metadata.
- `node tests/handoff-history.cjs`: 21/21 kiểm tra lịch sử bàn giao.
- `npm run lint`: không lỗi; hai cảnh báo điều hướng đã có từ trước.
- `npm run build`: thành công; notice prerender auth/me đã có từ trước.

Các kiểm tra trên dùng DB và browser giả lập riêng, không ghi dữ liệu sản xuất. Cần phân biệt với kiểm tra trực tiếp sau deploy; tài liệu này chưa xác nhận đã deploy hoặc kiểm tra live.

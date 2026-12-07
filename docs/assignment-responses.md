# Nhận hoặc từ chối việc

- Cụm phản hồi ở đầu cửa sổ và trong phần mở rộng chặng hiện tại dùng chung trạng thái. Bấm chặng để xem phản hồi ngay tại chỗ. Chặng lịch sử chỉ xem lại.
- Chỉ tài khoản có ID trong danh sách người nhận hiện tại được nhận/từ chối; admin, người tạo, chủ trì không có quyền thay người khác nếu bản thân không được giao.
- Mỗi người phản hồi độc lập. Nhận và từ chối đều hỏi xác nhận. Từ chối yêu cầu lý do 1–1.000 ký tự. Đã phản hồi thì không đổi quyết định trong cùng lượt; giao lại/chặng mới tạo lượt phản hồi mới.
- Từ chối giữ nguyên task, tài liệu và người nhận khác. Lịch sử lưu ai phản hồi, thời điểm và lý do; không tự hoàn thành hay tự chuyển task.
- Receipt mở rộng JSON với rejectedAt/rejectionReason, tương thích dữ liệu cũ; không cần xóa hay viết lại bảng.
- Thông báo nhận/từ chối gửi từ server cho người tạo, chủ trì, người chuyển chặng hiện tại và những người cùng được giao (loại người thao tác và tài khoản ngừng hoạt động). Có tên task, chặng, lý do từ chối và liên kết mở task. Với việc nhanh: người tạo và các người nhận còn lại.
- Phản hồi, lịch sử và thông báo nằm cùng transaction. Gửi lại cùng phản hồi không ghi trùng. Lượt cũ, task đã hoàn tất/xóa, tài khoản không được giao đều bị chặn.
- AI không tính người đã từ chối thành chưa nhận; phản hồi từ chối và lý do vẫn có trong dữ liệu được phép xem.

Kiểm tra: tests/assignment-responses.cjs (API + PostgreSQL riêng + rollback + thông báo), tests/assignment-receipt-lifecycle.cjs (lý do, Hủy/xác nhận, lỗi mạng, đồng bộ hai vị trí), tests/assignment-receipt-ui.cjs, tests/handoff-history.cjs, tests/ai-assistant.cjs, tests/department-delivery.cjs, tests/task-creator-permissions.cjs. Lint và build đã qua.

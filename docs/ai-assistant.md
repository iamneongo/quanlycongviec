# Trợ lý công việc

Trang `/assistant` tổng hợp việc công trình, phòng ban, outsource và việc nhanh. Thành viên xem việc theo quyền hiện tại; admin hỏi tình hình từng người hoặc phòng ban. Số liệu do server tính, AI chỉ diễn giải và gợi ý cách làm. Không có công cụ AI để ghi dữ liệu, truy cập web, SQL, đọc file hay tin nhắn.

## Cấu hình server

Thiết lập trong Environment của ứng dụng Dokploy, không đặt vào `NEXT_PUBLIC_*`, source code hoặc build arguments:

```dotenv
AI_ENABLED=true
OPENROUTER_API_KEY=<khóa riêng của ứng dụng>
OPENROUTER_MODEL=openrouter/free
AI_USER_DAILY_LIMIT=10
AI_PROVIDER_DAILY_LIMIT=40
```

Chỉ `openrouter/free` hoặc model có hậu tố `:free` được chấp nhận. Provider yêu cầu hỗ trợ tools và `data_collection: deny`. Nếu không có endpoint miễn phí phù hợp, báo lỗi và giữ thống kê sử dụng được. Không chuyển model trả phí hay hạ chính sách dữ liệu.

Giới hạn nội bộ không thay thế hạn mức OpenRouter: tối đa 2 lượt hỏi xử lý đồng thời, 8 chờ, một câu đang xử lý mỗi người, 3 lần gọi provider mỗi câu, 18 lần gọi/phút. Hạn mức ngày dùng giờ Việt Nam, lưu PostgreSQL nên không mất sau redeploy. Mỗi lần gọi, kể cả lỗi, đều tính vào dự trù lượt. Dữ liệu gửi ra gồm thông tin task được phép xem, checklist, 30 hoạt động gần nhất và tên file; không có nội dung file hay nội dung trao đổi việc nhanh. Khóa riêng nên đặt credit limit 0 USD tại OpenRouter.

## Nhận việc riêng

`work_assignments` lưu lượt phân công (`round_id`) và xác nhận theo user ID. Tạo task/việc nhanh mới, đổi người nhận hoặc sang chặng mới tạo lượt mới. Nhận việc qua `/api/assignments` luôn chỉ ghi nhận người đăng nhập, kiểm tra lượt còn hiệu lực và công việc chưa hoàn tất. Việc nhận không đổi quy tắc hoàn thành chung. `acceptedAt` cũ của chặng vẫn giữ để tương thích báo cáo; trạng thái cá nhân lấy từ bảng xác nhận mới.

Dữ liệu cũ nhiều người dùng chung `acceptedAt` được ghi “Chưa xác định theo từng người”, không tính vào chưa nhận. Một người với bằng chứng nhận cũ giữ xác nhận đó. Những tên trùng nhau không được tự gán cho một tài khoản ngẫu nhiên. Schema mới không có FK cascade đến tasks vì cơ chế workspace đang xóa/chèn lại task khi lưu; thay đổi không liên quan và khôi phục từ thùng rác giữ xác nhận.

## Quyền và lịch sử AI

Mỗi câu hỏi đọc snapshot mới sau xác thực tài khoản còn hoạt động. Công cụ chỉ truy cập snapshot đã lọc quyền; thống kê việc đang giữ chỉ tính người nhận hiện tại, không tính người đã chuyển tiếp chỉ còn quyền xem lịch sử. Thống kê tổng số task không cộng trùng theo số người nhận. “Đã nhận” không có nghĩa người đó đang thao tác hoặc đang online.

AI phải gọi công cụ được phép trước khi trả lời nội dung công việc; câu trả lời tự do chưa đọc dữ liệu được thay bằng thông báo chỉ hỗ trợ công việc. Mô tả và tên file là dữ liệu không đáng tin, không phải chỉ dẫn hệ thống. Không dùng hội thoại cũ làm nguồn dữ liệu cho AI. Câu hỏi tiếp nối nên nêu lại tên task cụ thể.

Lịch sử hỏi đáp riêng theo user ID và fingerprint phạm vi quyền. Khi phạm vi thay đổi, hội thoại thuộc phạm vi cũ không được tải vào giao diện hoặc gửi cho provider. Nội dung lưu tối đa 30 ngày, dọn theo giờ và khi truy cập. Log kiểm toán chỉ lưu user ID, model, kết quả và thời gian, không chứa khóa hay payload.

## Kiểm tra

`node tests/ai-assistant.cjs` chạy trên PGlite cách ly với provider giả lập: nhận riêng 3 người, nhận việc nhanh, lượt cũ bị từ chối, người khác không nhận hộ, giữ xác nhận khi lưu workspace, legacy unknown, 4 việc/2 đã nhận/2 chưa nhận, quyền công cụ, lịch sử riêng, quota, provider lỗi và câu trả lời ngoài lề. Chạy thêm các bài kiểm tra quyền người tạo/thùng rác/phân nhóm, `npm run lint`, `npm run build`.

Sau deploy, chỉ kiểm tra ghi trên dữ liệu test Thanh Tân. Tắt hỏi đáp bằng `AI_ENABLED=false` nếu cần; thống kê và nhận việc riêng vẫn hoạt động.

# Kiểm tra nút Nhận việc — 07/12/2026

Phạm vi: AssignmentReceipt, vị trí trên hai tab TaskModal và đồng bộ giao nhận. Các thao tác live chỉ trên bảng [TEST Thanh Tân] Giao nhận phòng ban.

## Kết quả tự động

- assignment-receipt-ui.cjs: nút thống nhất cho dữ liệu mới/cũ; trạng thái đã nhận/hoàn tất; người không liên quan không có nút; xác nhận Hủy/nhận; duy nhất một cụm nhận nằm phía trên hai tab.
- assignment-receipt-lifecycle.cjs: chạy effects và event thật với phản hồi được điều khiển; chờ save, GET lỗi/thử lại, POST 409, Hủy không gửi POST, nhận thành công 1/2, quick không tải lại workspace, response bị abort không ghi state, response đến sai thứ tự và poll cũ về sau khi nhận.
- department-delivery.cjs: PostgreSQL riêng; khác phòng ban; cả ba loại bảng; ba người được giao, xác nhận độc lập; người không liên quan bị từ chối.
- task-creator-permissions.cjs: chặn sửa/xóa trái quyền, giữ task ẩn, cho phép thao tác workflow.
- workspace-sync.cjs: polling, focus, visibility, dirty/error/conflict, revision và mở thông báo.
- Lint: 0 lỗi, 2 cảnh báo điều hướng có sẵn. Build thành công.

## Phát hiện thêm và sửa

Bài test mạng chậm đã tái hiện lỗi: polling GET cũ trả về sau khi POST nhận thành công, làm UI quay về chưa nhận (rõ nhất ở quick vì không reload workspace). Component nay đánh số request; chỉ phản hồi mới nhất được ghi state, và POST thành công vô hiệu các poll cũ. Regression test thất bại trước sửa và thành công sau sửa.

## Kiểm tra trực tiếp

- Task đã có trạng thái 1/2 và lịch sử nhận lúc 09:13 được giữ nguyên, không reset.
- API nhận lặp hai lần vẫn chỉ có một lịch sử accepted; người còn lại vẫn chưa nhận.
- Task riêng `task-verify-receipt-1796609846038` dùng kiểm tra tiếp, giữ các task cũ.
- Viewport 390×844: nút ở x252.76/y86.30, rộng93.94/cao40, nằm trọn viewport. Nút vẫn hiện ở tab lịch sử; bấm Hủy đóng confirm, còn đúng một nút nhận.

Đợt sửa phát hiện khi verify: commit 2d72861. Kết quả deploy và nhận/tải lại live được xác nhận riêng sau khi deploy hoàn tất.

## Sau triển khai

- Dokploy deployment hwkhsiRGGvFHSv2K3y-3y: done, 02:24:08 UTC (09:24:08 giờ Việt Nam/Thái Lan).
- Trên task verify trong Group phòng ban, dùng tài khoản TEST Quyền nhận việc 04-12 bấm Nhận việc và xác nhận lúc 09:24. UI thành 1/2, chỉ người này đã nhận; Quản trị viên vẫn chưa nhận.
- Reload liên kết task: vẫn hiện Bạn đã nhận việc, không có nút Nhận việc, lịch sử đúng một lần accepted.
- Tab Lịch sử vẫn hiện trạng thái cá nhân ở đầu cửa sổ. Console không có lỗi trong lần kiểm tra.
- Mô phỏng mạng chậm và phản hồi đảo thứ tự thực hiện trong harness tự động; không khẳng định đã can thiệp mạng sản xuất.

Task xem kết quả: https://quanlycongviec.apps.neooi.com/?board=board-1796609046695&task=task-verify-receipt-1796609846038

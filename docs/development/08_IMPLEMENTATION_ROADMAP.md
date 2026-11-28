# 08 — Implementation Roadmap: Existing Demo → Working Product

## Phase 0 — Audit existing demo
- Chạy demo hiện tại.
- Kiểm kê routes/pages/components/assets và interactions.
- Xác định frontend stack thực tế.
- Đối chiếu demo với 26 use case.
- Ghi nhận chức năng còn thiếu và không được làm hỏng.
- Chốt backend framework và MySQL/MariaDB version trên XAMPP.

Deliverable: `docs/DEMO_AUDIT.md`, route inventory, gap list.

## Phase 1 — UI redesign page by page
- Chốt design tokens và component conventions.
- Cải tiến layout chung.
- Redesign từng trang theo thứ tự trong `06_UI_UX_GUIDELINES.md`.
- Giữ nguyên routes, nội dung nghiệp vụ và hành vi đang hoạt động.
- Không nối API thật trong lúc redesign nếu việc đó làm khó kiểm soát phạm vi; dùng adapter/mock có cấu trúc và đánh dấu rõ.

Deliverable: giao diện từng trang đã được duyệt, responsive, có đủ states.

## Phase 2 — Backend & database foundation
- Chốt schema dựa trên file import thực tế.
- Tạo MySQL database trên XAMPP.
- Thiết lập migration versioned.
- Tạo authentication, role authorization và branch-level access control.
- Tạo API contract và error format.
- Seed dữ liệu mẫu an toàn.

Deliverable: backend skeleton, migrations, auth, API documentation.

## Phase 3 — Connect frontend to backend
- Thay mock data bằng API theo từng trang.
- Xử lý loading/error/empty/success.
- Tích hợp form validation và thông báo.
- Kiểm tra role/branch isolation ở backend.

## Phase 4 — Imports & inventory
- Import preview, validation, duplicate detection.
- Confirm transaction và import history.
- Tồn kho theo lô.
- Cảnh báo tồn thấp/hết hạn theo ngưỡng đã được xác nhận.

## Phase 5 — Dashboard & analytics
- KPI và biểu đồ từ dữ liệu thật.
- Bộ lọc theo thời gian, sản phẩm, chi nhánh.
- Top/bottom products và so sánh chi nhánh.
- Kiểm tra số liệu dashboard đối chiếu với SQL.

## Phase 6 — Forecasting / AI
- Chuẩn hóa dữ liệu lịch sử.
- Baseline model và đánh giá.
- Lưu forecast, model version và actual comparison.
- Đề xuất nhập hàng dựa trên quy tắc đã được duyệt.

## Phase 7 — Quality & release
- Regression test toàn bộ routes.
- Security review.
- Kiểm tra migration backup/rollback.
- Performance review.
- UAT theo hai vai trò.

## Nguyên tắc xuyên suốt
- Không rewrite toàn bộ demo khi chỉ cần chỉnh một trang.
- Không tự đổi stack trước khi audit.
- Không tự suy diễn schema từ giao diện; phải đối chiếu dữ liệu nguồn.
- Không chạy migration phá hủy dữ liệu mà chưa backup và xin xác nhận.\n
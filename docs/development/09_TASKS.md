# 09 — Task Board

Trạng thái: `TODO` | `IN_PROGRESS` | `BLOCKED` | `DONE`

## Decisions
- [x] Chốt PHP thuần hay Laravel: Đã chốt sử dụng Laravel Framework (Môi trường máy đã có PHP 8.2.12 và Composer 2.9.8).
- [x] Xác nhận version MySQL/MariaDB và port XAMPP (mặc định 3306).
- [x] Chốt cấu trúc file CSV nhập hàng: Đã hoàn thiện `docs/database/import_templates/storage_import_template.csv`.
- [x] Chốt cấu trúc file CSV bán hàng: Đã hoàn thiện `docs/database/import_templates/sales_import_template.csv`.
- [x] Chốt quy tắc chống trùng & xử lý lỗi: Áp dụng Partial Success (lưu dòng hợp lệ, ghi dòng lỗi vào `import_errors` để tải file sửa), xóa mềm (Soft Delete) bảo vệ dữ liệu lịch sử.
- [ ] Chốt ngưỡng tồn thấp và hạn sắp hết.
- [ ] Chốt công thức đề xuất nhập hàng.
- [ ] Chốt metric đánh giá dự báo.

## Foundation
- [x] Tạo repository và cấu trúc thư mục.
- [x] Cấu hình môi trường local (Laravel 12, PHP 8.2, XAMPP MySQL, Sanctum, CORS).
- [x] Tạo database `s_market` trên MySQL.
- [x] Thiết lập 16 migration và seed dữ liệu khởi tạo.
- [x] Thiết lập test/lint (11/11 automated tests pass).

## MVP
- [x] UC-01 Login (POST /api/auth/login).
- [x] UC-02 Logout (POST /api/auth/logout).
- [x] UC-11/12/13 Quản lý tài khoản (CRUD users, Role & Branch isolation).
- [ ] UC-03/04 Import nhập hàng và lịch sử.
- [ ] UC-07/08 Import bán hàng và lịch sử.
- [ ] UC-05/06 Tồn kho và cảnh báo.
- [ ] UC-09 Dashboard chi nhánh.
- [ ] UC-14/15/16/20 Dashboard và theo dõi toàn chuỗi.
- [ ] UC-17/18/19/21 Phân tích.
- [ ] UC-22/23/24/25/26 AI Forecasting.

## Changelog
- 2026-11-28: Khởi tạo database s_market trên MySQL XAMPP; chạy thành công 16 migration và seed dữ liệu. Cài đặt Laravel Sanctum, cấu hình CORS, triển khai RoleMiddleware, BranchScopeMiddleware. Hoàn thành API UC-01 (Login), UC-02 (Logout), UC-11/12/13 (Quản lý tài khoản và chi nhánh) với 11 automated feature tests đạt 100% PASS.

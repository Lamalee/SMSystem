# 09 — Task Board

Trạng thái: `TODO` | `IN_PROGRESS` | `BLOCKED` | `DONE`

## Decisions
- [x] Chốt PHP thuần hay Laravel: Đã chốt sử dụng Laravel Framework (PHP 8.2.12 + Composer 2.9.8).
- [x] Xác nhận version MySQL/MariaDB và port XAMPP (mặc định 3306).
- [x] Chốt cấu trúc file CSV nhập hàng: Đã hoàn thiện `docs/database/import_templates/storage_import_template.csv`.
- [x] Chốt cấu trúc file CSV bán hàng: Đã hoàn thiện `docs/database/import_templates/sales_import_template.csv`.
- [x] Chốt quy tắc chống trùng & xử lý lỗi: Áp dụng Partial Success (lưu dòng hợp lệ bằng Transaction, ghi dòng lỗi vào `import_errors`).
- [x] Chốt ngưỡng tồn thấp và hạn sắp hết: Đã hỗ trợ cả mức mặc định hệ thống (`products`) và tùy chỉnh riêng từng chi nhánh (`branch_products`).
- [ ] Chốt công thức đề xuất nhập hàng (Đợt 5 - AI & Replenishment).
- [ ] Chốt metric đánh giá dự báo (Đợt 5 - Forecast Metrics).

## Foundation
- [x] Tạo repository và cấu trúc thư mục.
- [x] Cấu hình môi trường local (Laravel 12, PHP 8.2, XAMPP MySQL, Sanctum, CORS).
- [x] Tạo database `s_market` trên MySQL.
- [x] Thiết lập 16 migration + migration ngưỡng cảnh báo, seed dữ liệu khởi tạo.
- [x] Thiết lập test tự động đạt 25/25 automated tests pass (100%).

## Tiến độ theo từng Use Case (Tổng: 26 Use Cases)

### A. ĐÃ HOÀN THÀNH (20 / 26 Use Cases — Đạt 77%)
- [x] **UC-01:** Đăng nhập hệ thống (Chủ chi nhánh & Quản lý chuỗi, phân quyền token Sanctum).
- [x] **UC-02:** Đăng xuất an toàn (Hủy token/session).
- [x] **UC-03:** Import dữ liệu nhập hàng (Quy trình 2 bước Preview & Confirm qua DB Transaction, kiểm tra định dạng/mã sp/ngày hết hạn).
- [x] **UC-04:** Lịch sử import nhập hàng (Lọc thời gian, loại dữ liệu, xem chi tiết và danh sách lỗi).
- [x] **UC-05:** Quản lý tồn kho theo lô & Hạn sử dụng (Phân loại date An toàn, Cận hạn, Hết hạn).
- [x] **UC-06:** Cảnh báo tồn thấp & Cận date chi nhánh (Kèm tính năng tùy chỉnh ngưỡng linh hoạt cho từng sản phẩm).
- [x] **UC-07:** Import dữ liệu bán hàng (Quy trình Preview & Confirm lưu vào `sales_records`).
- [x] **UC-08:** Lịch sử import bán hàng.
- [x] **UC-09:** Báo cáo doanh thu & Dashboard chi nhánh (Doanh thu, lợi nhuận gộp, biên lợi nhuận, xu hướng ngày, Top sản phẩm bán chạy).
- [x] **UC-11:** Tạo tài khoản Chủ chi nhánh (Kiểm tra trùng lặp username, gán chi nhánh).
- [x] **UC-12:** Cập nhật tài khoản Chủ chi nhánh.
- [x] **UC-13:** Khóa / Mở khóa tài khoản (Tự động thu hồi token khi khóa).
- [x] **UC-14:** Theo dõi hàng hóa toàn chuỗi (Chế độ xem tổng hợp 4 chi nhánh và xem từng chi nhánh).
- [x] **UC-15:** Cảnh báo tồn kho / rủi ro toàn chuỗi (Thống kê tiền hàng gặp rủi ro quá hạn).
- [x] **UC-16:** Báo cáo doanh thu toàn chuỗi & Tỷ trọng đóng góp từng chi nhánh.
- [x] **UC-17:** Phân tích doanh thu theo sản phẩm toàn chuỗi (Phân trang, lọc theo danh mục, tính biên lợi nhuận).
- [x] **UC-18:** Đánh giá hiệu suất bán hàng (Phân loại tự động FAST / MEDIUM / SLOW & Days of Inventory).
- [x] **UC-19:** So sánh hiệu quả giữa các chi nhánh (Đặt 2 hoặc nhiều chi nhánh lên bàn cân so sánh).
- [x] **UC-20:** Bảng điều khiển tổng quan toàn chuỗi (Executive Chain Dashboard).
- [x] **UC-21:** So sánh doanh thu & tăng trưởng giữa 2 giai đoạn kinh doanh.

---

### B. CHƯA TRIỂN KHAI (6 / 26 Use Cases — Nhóm AI Dự Báo & Đề Xuất Nhập Hàng)
- [ ] **UC-10:** Đề xuất nhập hàng chi nhánh (Xem căn cứ dự báo nhu cầu).
- [ ] **UC-22:** Dự báo nhu cầu tiêu thụ (AI demand forecasting theo chi nhánh, sản phẩm, kỳ).
- [ ] **UC-23:** Đề xuất số lượng nhập hàng toàn chuỗi (Kết hợp dự báo nhu cầu + Tồn khả dụng + Ngưỡng an toàn).
- [ ] **UC-24:** So sánh dự báo với thực tế (Đo lường độ lệch, sai số WAPE / MAE).
- [ ] **UC-25:** Lịch sử dự báo (Tra cứu các đợt chạy dự báo và phiên bản mô hình).
- [ ] **UC-26:** Quản lý phiên bản mô hình & Huấn luyện lại model (Model Versioning & Retraining).

---

## Changelog
- **2026-11-28:**
  - Hoàn thành Đợt 1: UC-01, UC-02, UC-11, UC-12, UC-13.
  - Hoàn thành Đợt 2: UC-03, UC-04, UC-07, UC-08 (Import kho & bán hàng).
  - Hoàn thành Đợt 3: UC-05, UC-06, UC-14, UC-15 (Tồn kho theo lô, cảnh báo rủi ro & tùy chỉnh ngưỡng linh hoạt).
  - Hoàn thành Đợt 4: UC-09, UC-16, UC-17, UC-18, UC-19, UC-20, UC-21 (Doanh thu, so sánh kỳ/chi nhánh, Dashboard).
  - Đạt 25/25 automated tests pass (100%).

# S_Market — Hướng Dẫn Kiểm Thử Thực Tế Theo Từng Vai Trò (Role-based Test Guide)

Tài liệu này được phân chia độc lập và rõ ràng theo **2 Vai trò (Roles)** trong hệ thống S_Market:
1. **ROLE 1: CHỦ CHI NHÁNH (BRANCH OWNER)** — Quản lý chi nhánh cụ thể (Chi nhánh Quận 1).
2. **ROLE 2: QUẢN LÝ CHUỖI (CHAIN MANAGER)** — Quản lý vĩ mô toàn hệ thống 4 chi nhánh.

---

# 🏢 PHẦN 1: BỘ TEST DÀNH RIÊNG CHO CHỦ CHI NHÁNH (BRANCH OWNER)

> **Tài khoản đăng nhập:** `chunhanh`  
> **Mật khẩu:** `123456`  
> **Chi nhánh quản lý:** Chi nhánh Quận 1 (`branch_id = 1`)  
> **Quy tắc bảo mật:** Chỉ được thao tác, xem dữ liệu và import cho đúng Chi nhánh Quận 1. Không xem hoặc can thiệp dữ liệu chi nhánh khác.

---

### Test Case BO-01: Import dữ liệu nhập kho theo lô (UC-03)
- **Mục đích:** Nạp dữ liệu nhập hàng mới về kho Quận 1.
- **Trang truy cập:** `src/pages/branch/import-storage.html` (Menu: *Import nhập hàng*).
- **File test sử dụng:** `docs/database/import_templates/test_nhap_kho_thanh_cong.csv`
- **Các bước test:**
  1. Đăng nhập tài khoản `chunhanh`.
  2. Chọn ngày chốt số liệu (mặc định là ngày hôm nay).
  3. Bấm **"Chọn file"**, chọn file `test_nhap_kho_thanh_cong.csv`.
  4. Bấm **"Tải lên và kiểm tra"** (Hệ thống thực hiện bước Preview):
     - Quan sát bảng tóm tắt: Tổng số dòng = `3`, Hợp lệ = `3`, Lỗi = `0`.
     - Xem danh sách dữ liệu hợp lệ hiển thị rõ: SP001 (Lô LOT_TEST_01), SP002 (Lô LOT_TEST_02), SP003 (Lô LOT_TEST_03).
  5. Bấm nút **"Xác nhận import"** (Hệ thống ghi vào Database).
- **Kết quả đạt chuẩn:**
  - Thông báo thành công: *"Import hoàn tất! Đã ghi nhận 3 dòng hợp lệ vào lịch sử import của chi nhánh."*.
  - Chuyển sang màn hình tóm tắt thông tin đợt nạp.

---

### Test Case BO-02: Kiểm tra bắt lỗi khi nạp kho sai nghiệp vụ (UC-03 Validation)
- **Mục đích:** Đảm bảo hệ thống phát hiện và chặn dữ liệu rác, ngày hết hạn sai.
- **File test sử dụng:** `docs/database/import_templates/test_nhap_kho_loi.csv`
- **Các bước test:**
  1. Tại trang *Import nhập hàng*, tải lên file `test_nhap_kho_loi.csv`.
  2. Bấm **"Tải lên và kiểm tra"**.
  3. Bấm chuyển sang tab **"Danh sách lỗi (3)"**.
- **Kết quả đạt chuẩn:**
  - Hệ thống liệt kê chi tiết lý do lỗi từng dòng:
    - *Dòng 1:* Không tìm thấy sản phẩm `SP999_KHONG_TON_TAI`.
    - *Dòng 2:* Hạn sử dụng (2026-10-01) không được trước ngày nhập kho (2026-11-10).
    - *Dòng 3:* Số lượng còn lại (90) không được lớn hơn số lượng nhập (50).
  - Nút **"Xác nhận import"** bị vô hiệu hóa (disabled) để bảo vệ database.

---

### Test Case BO-03: Import dữ liệu bán hàng hàng ngày (UC-07)
- **Mục đích:** Nạp số liệu giao dịch bán hàng của Chi nhánh Quận 1.
- **Trang truy cập:** `src/pages/branch/import-sales.html` (Menu: *Import bán hàng*).
- **File test sử dụng:** `docs/database/import_templates/test_ban_hang.csv`
- **Các bước test:**
  1. Chọn file `test_ban_hang.csv` và bấm **"Tải lên và kiểm tra"**.
  2. Kiểm tra bảng xem trước:
     - SP001: Bán 10 cái x 15,000đ = 150,000đ.
     - SP002: Bán 5 cái x 22,000đ = 110,000đ.
     - SP003: Bán 8 cái x 10,000đ = 80,000đ.
     - Tổng doanh thu dự kiến hiển thị chính xác: `340,000đ`.
  3. Bấm **"Xác nhận import"**.
- **Kết quả đạt chuẩn:** Hệ thống thông báo nạp thành công và lưu vào bảng doanh số chi nhánh.

---

### Test Case BO-04: Tra cứu lịch sử nạp dữ liệu chi nhánh (UC-04, UC-08)
- **Mục đích:** Kiểm tra nhật ký và đối soát lại các đợt nạp file của chi nhánh.
- **Trang truy cập:** `src/pages/branch/import-history.html` (Menu: *Lịch sử import*).
- **Các bước test:**
  1. Danh sách hiển thị các đợt import vừa thực hiện ở Test BO-01 và BO-03.
  2. Thử lọc theo loại: Chọn **"STORAGE"** hoặc **"SALES"**.
  3. Bấm vào một dòng import bất kỳ.
- **Kết quả đạt chuẩn:** Drawer trượt ra từ bên phải, hiển thị thông tin chi tiết: Thời gian import, người thực hiện (`chunhanh`), số dòng hợp lệ/lỗi và nút xem chi tiết lỗi.

---

### Test Case BO-05: Quản lý tồn kho theo lô & Hạn sử dụng (UC-05)
- **Mục đích:** Chủ chi nhánh kiểm tra chi tiết các lô hàng thực tế trong kho.
- **Trang truy cập:** `src/pages/branch/inventory.html` (Menu: *Theo dõi tồn kho*).
- **Các bước test:**
  1. Xem danh sách tồn kho các sản phẩm của Chi nhánh Quận 1.
  2. Bấm vào nút **"Xem lô"** hoặc bấm trực tiếp vào dòng sản phẩm bất kỳ.
- **Kết quả đạt chuẩn:**
  - Drawer chi tiết hiển thị toàn bộ các mã lô (`LOT...`), ngày nhập, hạn sử dụng.
  - Mỗi lô hàng được gắn nhãn màu:
    - 🟢 *An toàn*: Nếu ngày sử dụng còn dài.
    - 🟡 *Cận hạn*: Nếu ngày hết hạn nằm trong ngưỡng cảnh báo.
    - 🔴 *Hết hạn*: Nếu quá hạn ngày hiện tại.

---

### Test Case BO-06: Tùy chỉnh ngưỡng cảnh báo linh hoạt cho sản phẩm (Tính năng mới)
- **Mục đích:** Chủ chi nhánh tự thay đổi định mức tồn kho tối thiểu và số ngày cảnh báo cận date cho phù hợp với đặc thù sản phẩm chi nhánh mình.
- **Các bước test:**
  1. Tại Drawer chi tiết sản phẩm vừa mở ở Test BO-05, quan sát khung **"⚙️ Cài đặt ngưỡng cảnh báo tùy chỉnh"**.
  2. Nhập thông số mới:
     - **Tồn tối thiểu:** Nhập `50` (mặc định là 10).
     - **Báo trước hết hạn (Ngày):** Nhập `40` (mặc định là 15).
  3. Bấm nút **"Lưu cài đặt"**.
- **Kết quả đạt chuẩn:**
  - Thông báo Toast màu xanh: *"Đã lưu cấu hình cảnh báo cho [Tên sản phẩm]!"*.
  - Trạng thái sản phẩm cập nhật ngay: Nếu tồn kho hiện tại < 50, sản phẩm lập tức chuyển sang nhãn màu đỏ **"Dưới định mức"**.
  - Các lô hàng còn dưới 40 ngày lập tức được gắn nhãn **"Cận hạn (x ngày)"**.

---

### Test Case BO-07: Xem trang cảnh báo tồn kho chi nhánh (UC-06)
- **Mục đích:** Phát hiện ngay các mặt hàng nguy cấp cần ưu tiên xử lý.
- **Trang truy cập:** `src/pages/branch/alerts.html` (Menu: *Cảnh báo tồn kho*).
- **Các bước test:**
  1. Kiểm tra 4 thẻ KPI: Tổng cảnh báo, Sản phẩm tồn kho thấp, Lô sắp hết hạn, Cận hạn khẩn cấp (<= 7 ngày).
  2. Chuyển đổi giữa 2 tab: **"Tồn kho thấp"** và **"Lô sắp hết hạn"**.
  3. Bấm vào sản phẩm để xem khuyến nghị: *"Ưu tiên xuất bán theo nguyên tắc FEFO"* hoặc *"Cần bổ sung thêm hàng"*.

---
---

# 🌐 PHẦN 2: BỘ TEST DÀNH RIÊNG CHO QUẢN LÝ CHUỖI (CHAIN MANAGER)

> **Tài khoản đăng nhập:** `quanly`  
> **Mật khẩu:** `123456`  
> **Phạm vi phân quyền:** Toàn chuỗi (4 chi nhánh: Q1, Q5, Thủ Đức, Bình Thạnh).  
> **Quyền hạn đặc thù:** Giám sát tổng thể, luân chuyển kho, quản lý tài khoản chủ chi nhánh.

---

### Test Case CM-01: Quản lý tồn kho toàn chuỗi (UC-14)
- **Mục đích:** Giám sát tổng số lượng tồn kho của từng sản phẩm trên toàn hệ thống 4 chi nhánh.
- **Trang truy cập:** `src/pages/chain/inventory.html` (Menu: *Tồn kho toàn chuỗi*).
- **Các bước test:**
  1. Đăng nhập tài khoản `quanly`.
  2. Tại góc phải tiêu đề trang, chọn chế độ **"Tổng hợp toàn chuỗi"**:
     - Bảng hiển thị cột: Mã SP, Tên sản phẩm, ĐVT, Tồn CN Q1, Tồn CN Q5, Tồn CN Thủ Đức, Tồn CN Bình Thạnh, và **Tổng tồn toàn chuỗi**.
  3. Chuyển sang chế độ **"Theo từng chi nhánh"**:
     - Xuất hiện ô chọn chi nhánh $\rightarrow$ Chọn xem kho của từng chi nhánh riêng biệt.
  4. Bấm vào dòng sản phẩm để mở Drawer xem chi tiết từng lô và phân bổ tồn kho.
- **Kết quả đạt chuẩn:** Hiển thị chính xác số tồn của từng chi nhánh, dễ dàng phát hiện chi nhánh nào đang thừa hàng, chi nhánh nào đang thiếu hàng.

---

### Test Case CM-02: Cảnh báo rủi ro toàn chuỗi (UC-15)
- **Mục đích:** Ban lãnh đạo kiểm soát rủi ro tồn kho và giá trị tiền hàng cận hạn trên toàn hệ thống.
- **Trang truy cập:** `src/pages/chain/alerts.html` (Menu: *Cảnh báo toàn chuỗi*).
- **Các bước test:**
  1. Xem tổng quan các chỉ số rủi ro:
     - Tổng số sản phẩm dưới định mức trên toàn chuỗi.
     - Tổng số lô cận date trên toàn chuỗi.
     - Tổng giá trị tiền hàng đang có nguy cơ hư hỏng quá date.
  2. Sử dụng ô chọn chi nhánh để xem mức độ rủi ro riêng của từng chi nhánh (so sánh chi nhánh nào đang có tỷ lệ hàng cận date cao nhất).
- **Kết quả đạt chuẩn:** Hệ thống cung cấp bức tranh rủi ro toàn diện hỗ trợ ra quyết định luân chuyển hàng hoặc kích cầu giảm giá.

---

### Test Case CM-03: Thiết lập ngưỡng cảnh báo mặc định toàn chuỗi (Tính năng mới)
- **Mục đích:** Quản lý chuỗi đặt ngưỡng cận date chuẩn chung cho sản phẩm trên toàn bộ hệ thống.
- **Các bước test:**
  1. Mở Drawer chi tiết một sản phẩm bất kỳ trên trang Tồn kho toàn chuỗi.
  2. Đổi giá trị **Báo trước hết hạn (Ngày)** và bấm **"Lưu cài đặt"**.
- **Kết quả đạt chuẩn:** Ngưỡng mới được lưu làm cấu hình mặc định toàn chuỗi (`default_expiry_warning_days`) cho sản phẩm đó. Các chi nhánh chưa thiết lập cấu hình riêng sẽ tự động áp dụng theo ngưỡng chuẩn này.

---

### Test Case CM-04: Phân quyền & Quản lý tài khoản Chủ chi nhánh (UC-11, UC-12, UC-13)
- **Mục đích:** Quản lý chuỗi tạo mới, cập nhật hoặc khóa tài khoản chủ chi nhánh.
- **Trang truy cập:** `src/pages/chain/users.html` (Menu: *Quản lý tài khoản*).
- **Các bước test:**
  1. Bấm **"Thêm tài khoản mới"** $\rightarrow$ Tạo tài khoản Chủ chi nhánh Thủ Đức: `chunhanh_thuduc` / mật khẩu `123456`.
  2. Bấm vào nút sửa trạng thái $\rightarrow$ Thử **Khóa tài khoản**.
  3. Mở tab ẩn danh (hoặc đăng xuất) $\rightarrow$ Đăng nhập bằng `chunhanh_thuduc`.
- **Kết quả đạt chuẩn:** Hệ thống chặn đăng nhập và thông báo: *"Tài khoản đã bị tạm khóa. Vui lòng liên hệ quản trị viên."*.

---

### Test Case CM-05: Kiểm tra cơ chế bảo mật cách ly chi nhánh (Security Test)
- **Mục đích:** Đảm bảo Chủ chi nhánh không thể truy cập trái phép trang quản trị tài khoản của Quản lý chuỗi.
- **Các bước test:**
  1. Đăng nhập bằng tài khoản `chunhanh`.
  2. Cố tình nhập đường dẫn quản trị tài khoản trên thanh địa chỉ trình duyệt: `src/pages/chain/users.html`.
- **Kết quả đạt chuẩn:** Hệ thống tự động phát hiện sai quyền, từ chối truy cập và điều hướng an toàn về đúng trang Dashboard chi nhánh (`src/pages/branch/dashboard.html`).

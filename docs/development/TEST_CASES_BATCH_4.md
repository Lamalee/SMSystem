# S_Market — Hướng Dẫn Kiểm Thử Đợt 4: Báo Cáo Doanh Thu & Bảng Điều Khiển (Role-based Test Guide)

Tài liệu này hướng dẫn chi tiết từng bước kiểm thử cho **Đợt 4 (Doanh thu, Báo cáo & Hiệu suất bán hàng)**, phân chia độc lập và rõ ràng theo đúng 2 Role: **Chủ chi nhánh** và **Quản lý chuỗi**.

*(Lưu ý: Không bao gồm các phần AI dự báo / đề xuất nhập hàng, phần AI sẽ được triển khai độc lập ở đợt tiếp theo theo đúng yêu cầu).*

---

# 🏢 PHẦN 1: BỘ TEST DÀNH CHO CHỦ CHI NHÁNH (BRANCH OWNER)

> **Tài khoản đăng nhập:** `chunhanh`  
> **Mật khẩu:** `123456`  
> **Chi nhánh:** Chi nhánh Quận 1 (`branch_id = 1`)

---

### Test Case BO-08: Xem báo cáo doanh thu & lợi nhuận chi nhánh (UC-09)
- **Mục tiêu:** Kiểm tra chủ chi nhánh xem được tổng doanh thu, lợi nhuận và xu hướng bán hàng của chi nhánh mình.
- **Trang truy cập:** `src/pages/branch/dashboard.html` (Menu: *Tổng quan chi nhánh*).
- **Các bước thực hiện:**
  1. Đăng nhập bằng `chunhanh` / `123456`.
  2. Quan sát các thẻ chỉ số KPI ở đầu trang:
     - **Doanh thu:** Thống kê tổng số tiền bán hàng trong kỳ.
     - **Lợi nhuận gộp:** Hiển thị doanh thu trừ đi giá vốn hàng bán.
     - **Biên lợi nhuận (%):** Tỷ lệ phần trăm lợi nhuận/doanh thu.
  3. Xem **Biểu đồ xu hướng bán hàng theo ngày**: Đường doanh thu tăng giảm tương ứng theo từng ngày có phát sinh giao dịch.
  4. Xem bảng **Top sản phẩm bán chạy nhất chi nhánh**: Liệt kê các sản phẩm có số lượng và doanh số đóng góp cao nhất cho chi nhánh Quận 1.
- **Kết quả đạt chuẩn:** Dữ liệu hiển thị đúng phạm vi Chi nhánh Quận 1, không bị lẫn số liệu của các chi nhánh khác.

---

### Test Case BO-09: Đánh giá hiệu suất bán hàng của chi nhánh (UC-18)
- **Mục tiêu:** Kiểm tra phân loại tốc độ bán hàng của các sản phẩm tại chi nhánh.
- **API đối soát:** `GET /api/analytics/performance`
- **Các bước thực hiện:**
  1. Kiểm tra 3 nhóm phân loại sản phẩm:
     - 🚀 **Bán chạy (FAST):** Sản phẩm có tốc độ tiêu thụ cao $\ge 50$ sản phẩm/tháng.
     - ⚖️ **Bán đều (MEDIUM):** Sản phẩm tiêu thụ ổn định từ $15 - 49$ sản phẩm/tháng.
     - ⏳ **Bán chậm (SLOW):** Sản phẩm bán dưới 15 sản phẩm/tháng (cần kiểm tra đẩy hàng).
  2. Quan sát chỉ số **Days of Inventory (Số ngày tồn kho ước tính):** Dự báo kho hiện tại còn đủ bán trong bao nhiêu ngày dựa trên tốc độ bán trung bình.
- **Kết quả đạt chuẩn:** Các sản phẩm được gắn nhãn phân loại rõ ràng, hỗ trợ chi nhánh nắm bắt tốc độ quay vòng vốn.

---
---

# 🌐 PHẦN 2: BỘ TEST DÀNH CHO QUẢN LÝ CHUỖI (CHAIN MANAGER)

> **Tài khoản đăng nhập:** `quanly`  
> **Mật khẩu:** `123456`  
> **Phạm vi:** Toàn bộ hệ thống 4 chi nhánh (Quận 1, Quận 5, Thủ Đức, Bình Thạnh).

---

### Test Case CM-06: Báo cáo doanh thu toàn chuỗi & Tỷ trọng từng chi nhánh (UC-16)
- **Mục tiêu:** Giám sát tổng doanh thu và đánh giá chi nhánh nào đóng góp lớn nhất vào doanh số chuỗi.
- **Trang truy cập:** `src/pages/chain/revenue.html` (Menu: *Doanh thu toàn chuỗi*).
- **Các bước thực hiện:**
  1. Đăng nhập bằng `quanly` / `123456`.
  2. Kiểm tra KPI tổng: Tổng doanh thu toàn chuỗi, tổng lợi nhuận gộp toàn chuỗi.
  3. Xem biểu đồ / bảng **Tỷ trọng đóng góp chi nhánh**:
     - Hiển thị phần trăm (%) đóng góp của từng chi nhánh (ví dụ: CN Quận 1 chiếm 45%, CN Quận 5 chiếm 30%, CN Thủ Đức chiếm 15%, CN Bình Thạnh chiếm 10%).
  4. Sử dụng bộ lọc thời gian: Lọc từ ngày ... đến ngày ... để xem doanh số trong khoảng tùy chọn.
- **Kết quả đạt chuẩn:** Số liệu doanh thu toàn chuỗi khớp với tổng cộng dồn của tất cả chi nhánh.

---

### Test Case CM-07: Phân tích doanh thu theo sản phẩm toàn chuỗi (UC-17)
- **Mục tiêu:** Xem chi tiết mặt hàng nào sinh lời tốt nhất và mặt hàng nào doanh số cao nhất.
- **Trang truy cập:** `src/pages/chain/product-revenue.html` (Menu: *Doanh thu theo sản phẩm*).
- **Các bước thực hiện:**
  1. Bảng hiển thị danh sách sản phẩm với các cột: Mã SP, Tên sản phẩm, Nhóm ngành hàng, Số lượng đã bán, Tổng doanh thu, Tổng lợi nhuận, và Biên lợi nhuận (%).
  2. Thử lọc theo **Nhóm ngành hàng**: Chọn nhóm *Bánh kẹo* hoặc *Sữa*.
  3. Thử tìm kiếm theo tên hoặc mã sản phẩm.
- **Kết quả đạt chuẩn:** Danh sách phân trang mượt mà, tính toán biên lợi nhuận chính xác.

---

### Test Case CM-08: So sánh hiệu suất giữa các chi nhánh (UC-19)
- **Mục tiêu:** Đặt các chi nhánh lên bàn cân so sánh trực tiếp để đánh giá năng lực kinh doanh.
- **Trang truy cập:** `src/pages/chain/compare-branches.html` (Menu: *So sánh chi nhánh*).
- **Các bước thực hiện:**
  1. Chọn so sánh giữa **Chi nhánh Quận 1** và **Chi nhánh Quận 5**.
  2. Chọn khoảng thời gian (ví dụ: 30 ngày qua).
  3. Bấm nút **"So sánh"**.
- **Kết quả đạt chuẩn:**
  - Bảng và biểu đồ trực quan so sánh 2 chi nhánh trên các chỉ số:
    - Doanh thu: CN nào cao hơn và cao hơn bao nhiêu %.
    - Lợi nhuận gộp.
    - Số lượng sản phẩm bán ra và số lượng giao dịch.

---

### Test Case CM-09: So sánh doanh thu giữa 2 kỳ kinh doanh (UC-20)
- **Mục tiêu:** Đánh giá tốc độ tăng trưởng kinh doanh (kỳ này so với kỳ trước).
- **Trang truy cập:** `src/pages/chain/compare-periods.html` (Menu: *So sánh kỳ kinh doanh*).
- **Các bước thực hiện:**
  1. Thiết lập **Kỳ 1** (ví dụ: Tháng trước: 01/10/2026 - 31/10/2026).
  2. Thiết lập **Kỳ 2** (ví dụ: Tháng này: 01/11/2026 - 30/11/2026).
  3. Bấm **"So sánh tăng trưởng"**.
- **Kết quả đạt chuẩn:**
  - Hệ thống tính toán chỉ số tăng trưởng:
    - % Tăng trưởng doanh thu (`+12.5%` hoặc `-3.2%`).
    - % Tăng trưởng lợi nhuận.
    - % Tăng trưởng sản lượng bán.

---

### Test Case CM-10: Bảng điều khiển tổng quan toàn chuỗi (UC-21)
- **Mục tiêu:** Bức tranh tổng thể dành cho ban giám đốc điều hành.
- **Trang truy cập:** `src/pages/chain/dashboard.html` (Menu: *Tổng quan toàn chuỗi*).
- **Các bước thực hiện:**
  1. Vào Dashboard toàn chuỗi.
  2. Kiểm tra các thẻ KPI cốt lõi kết hợp giữa Đợt 3 (Kho) và Đợt 4 (Doanh số):
     - Tổng doanh thu toàn chuỗi & Tỷ lệ tăng trưởng so với tháng trước.
     - Tổng số chi nhánh đang hoạt động.
     - Số lượng sản phẩm và cảnh báo rủi ro đứt gãy hàng hóa.
- **Kết quả đạt chuẩn:** Dashboard tải nhanh, số liệu tổng hợp chính xác theo thời gian thực.

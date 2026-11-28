# Danh Sách Các Use Case Chưa Làm (Đợt 5 — Phân Hệ AI & Đề Xuất Nhập Hàng)

Tài liệu này lưu trữ toàn bộ các Use Case còn lại của dự án S_Market. Các Use Case này thuộc phân hệ **Trí tuệ nhân tạo (AI Forecasting), Đánh giá độ chính xác mô hình và Đề xuất lượng hàng nhập**, được tạm hoãn lại để triển khai độc lập và kỹ lưỡng ở đợt tiếp theo.

---

## 1. Danh sách 6 Use Case chưa làm

### 📦 UC-10: Đề xuất nhập hàng chi nhánh (Branch Replenishment Suggestions)
- **Vai trò:** Chủ chi nhánh (`chunhanh`).
- **Nghiệp vụ cốt lõi:**
  - Hiển thị danh sách đề xuất nhập hàng mới nhất cho chi nhánh.
  - So sánh lượng đề xuất với tồn kho khả dụng hiện tại (đã loại trừ hàng cận hạn $\le 7$ ngày).
  - Cho phép chủ chi nhánh xem căn cứ dự báo nhu cầu bán hàng của từng sản phẩm.
  - Thông báo rõ ràng khi hệ thống chưa có dữ liệu dự báo hợp lệ.

---

### 🤖 UC-22: Dự báo nhu cầu tiêu thụ bằng AI (AI Demand Forecasting)
- **Vai trò:** Quản lý chuỗi cửa hàng (`quanly`).
- **Nghiệp vụ cốt lõi:**
  - Chạy mô hình học máy (Machine Learning) dự báo sản lượng tiêu thụ theo từng sản phẩm, từng chi nhánh và khoảng thời gian (ngày, tuần, tháng).
  - Tự động lưu trữ kết quả dự báo, thời điểm thực thi và phiên bản mô hình (`model_version_id`).
  - Trực quan hóa đường xu hướng dự báo so với chuỗi thời gian lịch sử bán hàng.

---

### 📋 UC-23: Đề xuất số lượng nhập hàng toàn chuỗi (Chain-wide Replenishment Proposals)
- **Vai trò:** Quản lý chuỗi cửa hàng (`quanly`).
- **Nghiệp vụ cốt lõi:**
  - Tính toán số lượng cần nhập hàng từ nhà cung cấp cho toàn bộ 4 chi nhánh.
  - **Công thức chuẩn hóa:**
    $$\text{Lượng đề xuất nhập} = \text{Dự báo nhu cầu} + \text{Tồn kho an toàn (Safety Stock)} - \text{Tồn khả dụng hiện tại}$$
  - Phân bổ đề xuất theo từng chi nhánh cụ thể và ước tính tổng ngân sách vốn cần chi trả.

---

### 🎯 UC-24: Đánh giá so sánh dự báo với thực tế (Forecast Accuracy & Evaluation)
- **Vai trò:** Quản lý chuỗi cửa hàng (`quanly`).
- **Nghiệp vụ cốt lõi:**
  - Đối chiếu số liệu dự báo đã lưu trong quá khứ với doanh số bán thực tế phát sinh trong cùng khoảng thời gian.
  - Tính toán các chỉ số đo lường sai số chuẩn ngành:
    - **MAE (Mean Absolute Error):** Độ lệch tuyệt đối trung bình.
    - **WAPE (Weighted Absolute Percentage Error):** Tỷ lệ phần trăm sai số có trọng số.
    - **Độ chính xác (% Accuracy):** $100\% - \text{WAPE}$.

---

### 📜 UC-25: Xem lịch sử dự báo (Forecast Run History)
- **Vai trò:** Quản lý chuỗi cửa hàng (`quanly`).
- **Nghiệp vụ cốt lõi:**
  - Tra cứu nhật ký toàn bộ các phiên chạy dự báo trước đây.
  - Lọc theo khoảng thời gian thực thi, phạm vi chi nhánh hoặc phiên bản thuật toán/mô hình.
  - Bảo đảm nguyên tắc bất biến: Không ghi đè hoặc xóa các bản ghi lịch sử dự báo cũ.

---

### ⚙️ UC-26: Quản lý phiên bản mô hình & Huấn luyện lại (Model Versioning & Retraining)
- **Vai trò:** Quản lý chuỗi cửa hàng (`quanly`).
- **Nghiệp vụ cốt lõi:**
  - Khi có thêm dữ liệu bán hàng mới (từ các đợt Import bán hàng), cho phép kích hoạt tiến trình huấn luyện lại mô hình (Model Retraining).
  - Đánh giá chất lượng mô hình mới trên tập kiểm thử (Test set).
  - Nếu mô hình mới đạt độ chính xác cao hơn, người dùng xác nhận để chuyển sang trạng thái hoạt động chính thức (`ACTIVE`), đồng thời lưu trữ version cũ để đối soát.

---

## 2. Kế hoạch chuẩn bị cho Đợt 5
- Khảo sát các bảng dữ liệu đã có sẵn trong database: `forecasts`, `forecast_details`, `forecast_evaluations`, `replenishment_proposals`, `replenishment_items`, `model_versions`.
- Thống nhất công thức tính toán dự báo (Moving Average / Exponential Smoothing / Linear Regression hoặc tích hợp mô hình ML).
- Tích hợp giao diện quản lý mô hình và đề xuất nhập kho cho cả 2 vai trò.

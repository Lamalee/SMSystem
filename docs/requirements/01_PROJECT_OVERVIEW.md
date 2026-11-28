# 01 — Project Overview

## 1. Tên dự án
**S_Market — Nền tảng hỗ trợ quản lý hàng hóa và đề xuất chiến lược kinh doanh tối ưu.**

## 2. Bài toán
Khi chuỗi cửa hàng tăng số chi nhánh, quản lý thủ công hoặc dữ liệu rời rạc gây khó khăn trong:
- Theo dõi hàng hóa, lô nhập, tồn kho và hạn sử dụng.
- Nhận biết thiếu hụt hàng bán chạy hoặc tồn đọng hàng bán chậm.
- Tổng hợp doanh thu/sản lượng theo chi nhánh và thời gian.
- So sánh hiệu quả giữa các chi nhánh.
- Ra quyết định nhập hàng dựa trên dữ liệu.

## 3. Mục tiêu sản phẩm
1. Quản lý hàng hóa và tồn kho theo chi nhánh, sản phẩm và lô hàng.
2. Nhập dữ liệu bán hàng và nhập hàng từ CSV/Excel; kiểm tra trước khi lưu.
3. Theo dõi doanh thu, sản lượng và hiệu quả kinh doanh theo thời gian.
4. Dashboard cho từng chi nhánh và toàn chuỗi.
5. Phân tích xu hướng, sản phẩm bán chạy/bán chậm; lợi nhuận gộp chỉ khi đủ dữ liệu.
6. Dự báo nhu cầu, đề xuất lượng nhập, so sánh dự báo với thực tế và quản lý phiên bản model.

## 4. Người dùng và quyền
### CHAIN_MANAGER — Quản lý chuỗi
- Tài khoản quản lý chuỗi do người quản trị/lập trình viên khởi tạo theo quy trình triển khai.
- Quản lý tài khoản Chủ chi nhánh.
- Xem dữ liệu toàn chuỗi và theo từng chi nhánh.
- Xem dashboard, phân tích, dự báo và lịch sử model.

### BRANCH_OWNER — Chủ chi nhánh
- Tài khoản do Quản lý chuỗi tạo.
- Chỉ truy cập chi nhánh được phân quyền.
- Import dữ liệu nhập hàng/bán hàng.
- Theo dõi tồn kho, cảnh báo.
- Xem dashboard chi nhánh và đề xuất nhập hàng.

## 5. Phạm vi phiên bản đầu
Đề nghị chia theo giai đoạn:
- MVP 1: đăng nhập, phân quyền, quản lý chi nhánh/tài khoản, sản phẩm, import dữ liệu, lịch sử import.
- MVP 2: tồn kho theo lô, cảnh báo tồn thấp/hết hạn, dashboard cơ bản.
- MVP 3: phân tích chuỗi, so sánh chi nhánh, dự báo và đề xuất.
- MVP 4: đánh giá dự báo, lịch sử model, quy trình train lại.

Đây là cách chia triển khai đề xuất; không thay đổi danh sách chức năng gốc.

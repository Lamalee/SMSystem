# 04 — Database Design (bản khung cần xác nhận)

## 1. Lưu ý quan trọng
Báo cáo mô tả nghiệp vụ và nhắc đến một số bảng như `users`, `branches`, `sales_records`, `storage`, `data_imports`, `import_errors`, `forecasts`, `forecast_details`, `model_versions`, `sale_performance`, `replenishment_proposals`. Báo cáo chưa cung cấp schema cột hoàn chỉnh, khóa, kiểu dữ liệu và toàn bộ quan hệ.

Vì vậy, danh sách dưới đây là **logical data model đề xuất**, không được xem là schema cuối cùng. Agent phải rà soát với file CSV/Excel thực tế và nhóm trước khi tạo migration.

## 2. Nhóm bảng đề xuất

### Tài khoản và phân quyền
- `users`: id, username, password_hash, full_name, email, phone, role, status, created_at, updated_at.
- `branches`: id, branch_code, branch_name, address, status, created_at, updated_at.
- Quan hệ: `users.branch_id` có thể nullable cho CHAIN_MANAGER; BRANCH_OWNER phải có branch được gán. Cần xác nhận có cho một user quản lý nhiều chi nhánh không.

### Danh mục hàng hóa
- `products`: id, sku, name, unit, category_id, status.
- `product_categories`: id, name, parent_id (nếu cần).
- `suppliers`: id, supplier_code, name, contact fields (nếu quản lý nhà cung cấp trong phạm vi).

### Nhập hàng và tồn kho theo lô
- `purchase_imports` hoặc bảng import dùng chung có `type = PURCHASE`.
- `purchase_records`: chứng từ/dòng nhập hàng đã được xác nhận.
- `inventory_batches`: branch_id, product_id, batch_code, received_at, expiry_date, quantity_received, quantity_remaining, unit_cost (nếu có).
- Cần xác nhận có phiếu nhập chính thức hay chỉ import dữ liệu lịch sử.

### Bán hàng
- `sales_imports` hoặc bảng import dùng chung có `type = SALES`.
- `sales_records`: branch_id, product_id, sold_at, quantity, unit_price, total_amount, external_reference.
- Cần xác nhận dữ liệu bán hàng ở mức giao dịch hay tổng hợp theo ngày/sản phẩm.

### Import và audit
- `data_imports`: id, branch_id, import_type, file_name, uploaded_by, uploaded_at, total_rows, valid_rows, error_rows, duplicate_rows, status.
- `import_errors`: id, import_id, row_number, field_name, error_code, error_message, raw_value.
- Có thể cần `import_staging_rows` để preview trước khi xác nhận; không bắt buộc lưu lâu dài nếu xử lý tạm an toàn.

### Phân tích / AI
- `sale_performance`: bảng tổng hợp có thể materialize/cache; cần định nghĩa metric và chu kỳ.
- `forecasts`: id, branch_id (nullable khi forecast toàn chuỗi), model_version_id, horizon_start, horizon_end, generated_at, status.
- `forecast_details`: forecast_id, product_id, target_date/period, predicted_quantity, lower_bound/upper_bound nếu model hỗ trợ.
- `model_versions`: id, version, artifact_uri/path, trained_at, training_data_cutoff, metrics_json, status.
- `replenishment_proposals`: forecast_id, branch_id, product_id, current_stock, proposed_quantity, rationale, generated_at, status.

## 3. Quan hệ khái niệm
```text
branches 1 ── N users
branches 1 ── N inventory_batches
products 1 ── N inventory_batches
branches 1 ── N sales_records
products 1 ── N sales_records
users 1 ── N data_imports
data_imports 1 ── N import_errors
model_versions 1 ── N forecasts
forecasts 1 ── N forecast_details
forecasts 1 ── N replenishment_proposals
```

## 4. Các quy tắc dữ liệu phải thống nhất
- Mọi bảng nghiệp vụ theo chi nhánh cần `branch_id` hoặc có quan hệ truy ra branch.
- Tiền dùng DECIMAL, không dùng FLOAT.
- Số lượng dùng DECIMAL nếu hàng có thể bán theo khối lượng; nếu chỉ số nguyên thì xác nhận trước.
- Thời gian lưu theo timezone thống nhất; hiển thị theo Asia/Ho_Chi_Minh.
- Có unique key chống import trùng dựa trên định danh thực tế của dữ liệu nguồn; không được đoán khóa chống trùng.
- Không xóa cứng lịch sử dự báo/model/import khi nghiệp vụ yêu cầu lưu lâu dài.
- Tồn kho nên truy nguyên được từ lô nhập và các biến động; tránh cập nhật số tổng mà không có lịch sử.

## 5. Câu hỏi cần giải quyết trước migration
1. Một Chủ chi nhánh được quản lý một hay nhiều chi nhánh?
2. File nhập hàng có cột nào? Có mã phiếu, mã sản phẩm, mã lô, ngày nhập, hạn dùng, số lượng, đơn giá?
3. File bán hàng có mã giao dịch hay chỉ tổng hợp theo ngày/sản phẩm?
4. Có quản lý xuất/hủy/điều chuyển/kiểm kê kho không?
5. Quy tắc xác định bản ghi trùng là gì?
6. Ngưỡng tồn tối thiểu đặt theo sản phẩm hay theo từng chi nhánh?
7. “Sắp hết hạn” là trước bao nhiêu ngày?
8. Có đủ giá vốn để tính lợi nhuận gộp không?
9. Công thức đề xuất nhập hàng cần xét lead time, safety stock và hàng đang đặt không?

# S_Market — Database Schema V2 (Chi Tiết Kỹ Thuật MySQL)

Tài liệu này cung cấp đặc tả kỹ thuật chi tiết cho toàn bộ **16 bảng** trong cơ sở dữ liệu `s_market` theo chuẩn MySQL 8.x / MariaDB trên XAMPP, tuân thủ các quy tắc từ Agent Skill `mysql-patterns` và kiến trúc Backend Laravel.

---

## 1. Nguyên Tắc Thiết Kế Kiểu Dữ Liệu & Chỉ Mục (Index Guidelines)

1. **Khóa chính (Primary Key):** Sử dụng `BIGINT UNSIGNED AUTO_INCREMENT` cho tất cả các bảng nhằm đảm bảo khả năng mở rộng lâu dài cho dữ liệu lớn (Big Data / Transaction Logs).
2. **Khóa ngoại (Foreign Key):** Bắt buộc cùng kiểu `BIGINT UNSIGNED` với khóa chính tham chiếu, có thiết lập ràng buộc toàn vẹn dữ liệu `ON DELETE RESTRICT` hoặc `CASCADE` phù hợp.
3. **Tiền tệ & Đơn giá:** Sử dụng `DECIMAL(15, 2)` cho mọi giá tiền (`cost_price`, `sale_price`, `unit_price`, `unit_cost`). Tuyệt đối **không** dùng `FLOAT` hoặc `DOUBLE` để tránh sai số dấu phẩy động.
4. **Số lượng hàng hóa:** Sử dụng `DECIMAL(12, 3)` cho các trường số lượng (`quantity`, `qty_received`, `qty_remaining`, `forecast_qty`, `stock_qty`, `proposed_qty`) để hỗ trợ cả sản phẩm đếm chiếc (unit) và sản phẩm cân đo (kg, lít).
5. **Ngày tháng & Thời gian:**
   - Dùng `DATE` cho các mốc ngày giao dịch, ngày nhập, hạn sử dụng, kỳ phân tích (`sale_date`, `import_date`, `expiry_date`, `period_date`).
   - Dùng `DATETIME` cho thời điểm tạo hoặc chạy tác vụ (`imported_at`, `trained_at`, `evaluated_at`, `created_at`, `updated_at`).
6. **Bảng mã ký tự (Collation):** Sử dụng `utf8mb4` và `utf8mb4_unicode_ci` hỗ trợ đầy đủ tiếng Việt có dấu và biểu tượng.

---

## 2. Đặc Tả Chi Tiết 16 Bảng Trong Cơ Sở Dữ Liệu

### 2.1. Bảng `branches` (Danh sách chi nhánh)
Quản lý các cơ sở / chi nhánh của chuỗi bán lẻ.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính định danh chi nhánh. |
| `name` | `VARCHAR(150)` | `NOT NULL` | `INDEX` | Tên chi nhánh (ví dụ: Chi nhánh Quận 1, Chi nhánh Gò Vấp). |
| `address` | `VARCHAR(255)` | `NOT NULL` | | Địa chỉ thực tế của chi nhánh. |
| `status` | `VARCHAR(30)` | `NOT NULL` | | Trạng thái hoạt động (`ACTIVE`, `INACTIVE`). Mặc định `ACTIVE`. |

---

### 2.2. Bảng `users` (Tài khoản người dùng)
Quản lý người dùng và phân quyền truy cập hệ thống.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính tài khoản. |
| `branch_id` | `BIGINT UNSIGNED` | `NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh được phân quyền. Bắt buộc với `BRANCH_OWNER`, để `NULL` đối với `CHAIN_MANAGER` (toàn quyền). |
| `username` | `VARCHAR(60)` | `NOT NULL` | `UNIQUE` | Tên đăng nhập duy nhất vào hệ thống. |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | | Mật khẩu băm an toàn theo chuẩn bcrypt. |
| `full_name` | `VARCHAR(150)` | `NOT NULL` | | Họ và tên người dùng. |
| `email` | `VARCHAR(150)` | `NOT NULL` | | Email liên hệ. |
| `phone` | `VARCHAR(25)` | `NOT NULL` | | Số điện thoại liên hệ. |
| `role` | `VARCHAR(30)` | `NOT NULL` | `INDEX` | Vai trò người dùng (`CHAIN_MANAGER`, `BRANCH_OWNER`). |
| `status` | `VARCHAR(30)` | `NOT NULL` | | Trạng thái tài khoản (`ACTIVE`, `LOCKED`). Mặc định `ACTIVE`. |
| `created_at` | `DATETIME` | `NOT NULL` | | Thời điểm tạo tài khoản. |
| `updated_at` | `DATETIME` | `NOT NULL` | | Thời điểm cập nhật thông tin gần nhất. |

---

### 2.3. Bảng `categories` (Danh mục ngành hàng)
Phân loại các nhóm sản phẩm bán lẻ.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính danh mục. |
| `name` | `VARCHAR(100)` | `NOT NULL` | | Tên nhóm hàng (Thực phẩm tươi sống, Thực phẩm khô, Đồ uống...). |

---

### 2.4. Bảng `products` (Danh mục sản phẩm dùng chung)
Quản lý thông tin định danh và giá niêm yết của hàng hóa. Không chứa trường dư thừa (barcode, image, description).

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính sản phẩm. |
| `category_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> categories(id)` | Nhóm phân loại hàng hóa. |
| `code` | `VARCHAR(50)` | `NOT NULL` | `UNIQUE` | Mã sản phẩm duy nhất (ví dụ: `SP001`, `SP002`) đối chiếu với file CSV. |
| `name` | `VARCHAR(200)` | `NOT NULL` | `INDEX` | Tên hàng hóa hiển thị trên báo cáo và bảng tồn kho. |
| `unit` | `VARCHAR(30)` | `NOT NULL` | | Đơn vị tính (Hộp, Chai, Gói, Kg, Lon...). |
| `cost_price` | `DECIMAL(15, 2)` | `NOT NULL` | | Giá nhập tham chiếu chuẩn của sản phẩm. |
| `sale_price` | `DECIMAL(15, 2)` | `NOT NULL` | | Giá niêm yết bán lẻ chuẩn của sản phẩm. |
| `status` | `VARCHAR(30)` | `NOT NULL` | | Trạng thái kinh doanh (`ACTIVE`, `INACTIVE`). Mặc định `ACTIVE`. |

---

### 2.5. Bảng `branch_products` (Cấu hình sản phẩm tại chi nhánh)
Quản lý ngưỡng tồn kho an toàn và tình trạng bán của sản phẩm tại từng chi nhánh cụ thể.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính cấu hình. |
| `branch_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh áp dụng. |
| `product_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> products(id)` | Sản phẩm được phân phối. |
| `min_stock` | `DECIMAL(12, 3)` | `NOT NULL` | | Ngưỡng tồn an toàn tối thiểu; nếu tồn kho dưới mức này sẽ sinh cảnh báo. |
| `is_active` | `TINYINT(1)` | `NOT NULL` | | Trạng thái có đang bán tại chi nhánh này không (1: Có, 0: Ngừng bán). |

> **Ràng buộc duy nhất:** `UNIQUE KEY uq_branch_product (branch_id, product_id)`.

---

### 2.6. Bảng `data_imports` (Nhật ký phiên import)
Lưu vết tất cả các đợt nạp dữ liệu từ file CSV của người dùng. Không chứa `started_at`, `completed_at`.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính phiên import. |
| `branch_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh nạp dữ liệu. |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> users(id)` | Người dùng thực hiện upload file. |
| `import_type` | `VARCHAR(30)` | `NOT NULL` | `INDEX` | Loại dữ liệu nạp: `SALES` (bán hàng) hoặc `STORAGE` (nhập kho). |
| `file_name` | `VARCHAR(255)` | `NOT NULL` | | Tên file gốc người dùng tải lên. |
| `file_path` | `VARCHAR(255)` | `NULL` | | Đường dẫn lưu trữ file trên server (nếu có lưu trữ). |
| `file_hash` | `VARCHAR(64)` | `NULL` | `INDEX` | Mã băm SHA-256 của file để phát hiện và ngăn chặn nạp file trùng lặp. |
| `as_of_date` | `DATE` | `NULL` | `INDEX` | Ngày chốt số liệu snapshot tồn kho. **Bắt buộc** đối với `STORAGE`, `NULL` đối với `SALES`. |
| `imported_at` | `DATETIME` | `NOT NULL` | `INDEX` | Thời điểm thực hiện nạp dữ liệu thành công vào database. |
| `total_rows` | `INT` | `NOT NULL` | | Tổng số dòng dữ liệu đọc được từ file. |
| `valid_rows` | `INT` | `NOT NULL` | | Số dòng dữ liệu hợp lệ được lưu vào CSDL. |
| `error_rows` | `INT` | `NOT NULL` | | Số dòng dữ liệu vi phạm định dạng hoặc quy tắc nghiệp vụ. |
| `duplicate_rows` | `INT` | `NOT NULL` | | Số dòng bị trùng lặp. |
| `status` | `VARCHAR(30)` | `NOT NULL` | `INDEX` | Trạng thái: `SUCCESS`, `PARTIAL_SUCCESS`, `FAILED`. |
| `error_message` | `TEXT` | `NULL` | | Thông báo lỗi tổng quát nếu phiên import thất bại hoàn toàn. |

---

### 2.7. Bảng `import_errors` (Chi tiết lỗi dòng import)
Lưu lại chi tiết từng dòng lỗi để hỗ trợ người dùng tải file sửa lỗi.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính bản ghi lỗi. |
| `import_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> data_imports(id) ON DELETE CASCADE` | Thuộc phiên import nào. |
| `row_no` | `INT` | `NOT NULL` | | Số thứ tự dòng bị lỗi trong file CSV gốc. |
| `field_name` | `VARCHAR(50)` | `NULL` | | Tên cột bị lỗi (ví dụ: `product_code`, `quantity`, `expiry_date`). |
| `error_code` | `VARCHAR(50)` | `NULL` | | Mã lỗi phân loại (ví dụ: `PRODUCT_NOT_FOUND`, `INVALID_DATE`). |
| `reason` | `TEXT` | `NOT NULL` | | Diễn giải chi tiết lý do lỗi bằng tiếng Việt cho người dùng. |
| `row_data` | `JSON` | `NULL` | | Toàn bộ dữ liệu thô của dòng bị lỗi dưới dạng JSON để đối chiếu. |

---

### 2.8. Bảng `sales_records` (Dữ liệu bán hàng)
Lưu trữ chi tiết các giao dịch bán hàng phục vụ phân tích xu hướng, doanh thu, lợi nhuận và làm dữ liệu huấn luyện cho mô hình AI. Không chứa `source_row_no`, `created_at`, `updated_at`.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính bản ghi bán lẻ. |
| `import_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> data_imports(id)` | Truy vết nguồn gốc từ lần import nào. |
| `branch_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh bán hàng (giữ trực tiếp để tối ưu tốc độ query phân tích theo chi nhánh). |
| `product_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> products(id)` | Sản phẩm bán ra. |
| `transaction_id` | `VARCHAR(100)` | `NULL` | `INDEX idx_sales_branch_transaction (branch_id, transaction_id)` | Mã đơn hàng tùy chọn để đếm số đơn; dữ liệu cũ không có mã này sẽ không được suy đoán thành số đơn. |
| `sale_date` | `DATE` | `NOT NULL` | `INDEX` | Ngày bán hàng. |
| `quantity` | `DECIMAL(12, 3)` | `NOT NULL` | | Số lượng bán ra trong giao dịch (phải > 0). |
| `unit_price` | `DECIMAL(15, 2)` | `NOT NULL` | | Giá bán thực tế tại thời điểm giao dịch. |
| `unit_cost` | `DECIMAL(15, 2)` | `NOT NULL` | | Giá vốn thực tế tại thời điểm giao dịch (phục vụ tính lợi nhuận gộp). |

> **Chỉ mục tổng hợp tối ưu truy vấn (Composite Indexes):**
> - `INDEX idx_sales_branch_date (branch_id, sale_date)`: Tối ưu cho Dashboard chi nhánh và lọc doanh thu theo kỳ.
> - `INDEX idx_sales_product_date (product_id, sale_date)`: Tối ưu cho AI trích xuất chuỗi thời gian doanh số của từng sản phẩm.
> - `INDEX idx_sales_branch_transaction (branch_id, transaction_id)`: Tối ưu đếm số đơn theo chi nhánh khi có mã giao dịch.

---

### 2.9. Bảng `storages` (Tồn kho và theo dõi theo lô hàng)
Quản lý tồn kho thực tế của từng sản phẩm tại từng chi nhánh theo từng lô nhập (`batch_code`) và hạn sử dụng. **Bắt buộc giữ đồng thời `qty_received` và `qty_remaining`**. Không chứa `created_at`, `updated_at`.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính lô tồn kho. |
| `import_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> data_imports(id)` | Truy vết lần import nhập kho gần nhất cập nhật thông tin lô này. |
| `branch_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh lưu kho lô hàng này. |
| `product_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> products(id)` | Sản phẩm thuộc lô. |
| `code` | `VARCHAR(60)` | `NOT NULL` | | Mã lô hàng do nhà cung cấp hoặc cửa hàng đặt (Batch / Lot Code). |
| `import_date` | `DATE` | `NOT NULL` | `INDEX` | Ngày nhập kho của lô hàng. |
| `expiry_date` | `DATE` | `NULL` | `INDEX` | Hạn sử dụng của lô (nếu hàng không có HSD thì để `NULL`). |
| `qty_received` | `DECIMAL(12, 3)` | `NOT NULL` | | Số lượng ban đầu khi nhập lô về kho. |
| `qty_remaining` | `DECIMAL(12, 3)` | `NOT NULL` | `INDEX` | Số lượng còn lại thực tế của lô tại thời điểm kiểm kê/nhập số liệu. |

> **Ràng buộc duy nhất:** `UNIQUE KEY uq_storage_batch (branch_id, product_id, code)`: Đảm bảo tại một chi nhánh, mỗi sản phẩm chỉ có duy nhất một bản ghi cho một mã lô. Khi nạp file mới, hệ thống tự động cập nhật số tồn mới nhất thay vì tạo lô trùng lặp.

---

### 2.10. Bảng `sale_performance` (Đánh giá hiệu suất bán hàng)
Bảng tổng hợp chu kỳ kinh doanh định kỳ (Aggregated Analytics) để xếp hạng sản phẩm bán chạy / bán chậm.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính chỉ số hiệu suất. |
| `branch_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh được phân tích. |
| `product_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> products(id)` | Sản phẩm được phân tích. |
| `analysis_date` | `DATE` | `NOT NULL` | `INDEX` | Ngày hệ thống thực hiện chạy tính toán hiệu suất. |
| `period_from` | `DATE` | `NOT NULL` | | Ngày bắt đầu chu kỳ đánh giá (ví dụ: đầu tháng). |
| `period_to` | `DATE` | `NOT NULL` | | Ngày kết thúc chu kỳ đánh giá (ví dụ: cuối tháng). |
| `total_sold` | `DECIMAL(12, 3)` | `NOT NULL` | | Tổng sản lượng bán được trong chu kỳ. |
| `avg_daily_sales`| `DECIMAL(12, 3)` | `NOT NULL` | | Tốc độ bán trung bình mỗi ngày (Daily Run Rate). |
| `days_of_stock` | `DECIMAL(8, 2)` | `NULL` | | Số ngày tồn kho ước tính còn lại dựa trên tốc độ bán hiện tại (`qty_remaining / avg_daily_sales`). |
| `days_since_last_sale` | `INT` | `NULL` | | Số ngày đã trôi qua kể từ lần bán gần nhất (phát hiện hàng ế/chết). |
| `sell_through_rate` | `DECIMAL(6, 2)` | `NULL` | | Tỷ lệ bán thấu (Sell-through rate %): `(Bán / Nhập) * 100`. |
| `class_sell` | `VARCHAR(20)` | `NOT NULL` | `INDEX` | Phân loại sức bán: `FAST` (bán chạy), `MEDIUM` (bán vừa), `SLOW` (bán chậm). |

---

### 2.11. Bảng `model_versions` (Phiên bản mô hình AI/ML)
Quản lý lịch sử và chỉ số đánh giá của các mô hình dự báo nhu cầu.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính phiên bản model. |
| `version` | `VARCHAR(50)` | `NOT NULL` | `UNIQUE` | Tên/phiên bản mô hình (ví dụ: `v1.0-baseline`, `v1.1-lightgbm`). |
| `trained_at` | `DATETIME` | `NOT NULL` | | Thời điểm hoàn tất huấn luyện mô hình. |
| `metrics` | `JSON` | `NULL` | | Các chỉ số chất lượng khi train (R², RMSE, MAE, loss curve...). |
| `is_active` | `TINYINT(1)` | `NOT NULL` | `INDEX` | Trạng thái mô hình có đang được dùng để sinh dự báo không (1: Active, 0: Deprecated). |

---

### 2.12. Bảng `forecasts` (Phiên dự báo nhu cầu)
Lưu thông tin đợt sinh dự báo nhu cầu tiêu thụ hàng hóa.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính phiên dự báo. |
| `model_version_id`| `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> model_versions(id)` | Mô hình AI được sử dụng. |
| `created_by` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> users(id)` | Người dùng khởi tạo phiên dự báo. |
| `branch_id` | `BIGINT UNSIGNED` | `NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh được dự báo (nếu dự báo hợp nhất toàn chuỗi thì `NULL`). |
| `granularity` | `VARCHAR(20)` | `NOT NULL` | | Độ chi tiết thời gian: `DAILY` (theo ngày), `WEEKLY` (theo tuần), `MONTHLY` (theo tháng). |
| `forecast_from`| `DATE` | `NOT NULL` | | Ngày bắt đầu khoảng thời gian dự báo. |
| `forecast_to` | `DATE` | `NOT NULL` | | Ngày kết thúc khoảng thời gian dự báo. |
| `status` | `VARCHAR(30)` | `NOT NULL` | | Trạng thái: `PROCESSING`, `COMPLETED`, `FAILED`. |
| `created_at` | `DATETIME` | `NOT NULL` | | Thời điểm tạo phiên dự báo. |

---

### 2.13. Bảng `forecast_details` (Chi tiết kết quả dự báo)
Lưu trữ con số sản lượng dự báo cụ thể cho từng sản phẩm theo từng mốc thời gian.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính dòng dự báo. |
| `forecast_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> forecasts(id) ON DELETE CASCADE` | Thuộc phiên dự báo nào. |
| `product_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> products(id)` | Sản phẩm được dự báo. |
| `period_date` | `DATE` | `NOT NULL` | `INDEX` | Mốc ngày/chu kỳ được dự đoán. |
| `predicted_qty`| `DECIMAL(12, 3)` | `NOT NULL` | | Số lượng tiêu thụ dự đoán của sản phẩm trong mốc thời gian đó. |

> **Ràng buộc duy nhất:** `UNIQUE KEY uq_forecast_product_period (forecast_id, product_id, period_date)`.

---

### 2.14. Bảng `forecast_evaluations` (Đánh giá dự báo so với thực tế)
Kiểm định độ chính xác của mô hình sau khi đã có dữ liệu bán hàng thực tế đối chiếu.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính bản ghi đánh giá. |
| `forecast_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> forecasts(id) ON DELETE CASCADE` | Phiên dự báo được đánh giá. |
| `evaluated_at`| `DATETIME` | `NOT NULL` | | Thời điểm chạy tác vụ đánh giá. |
| `mae` | `DECIMAL(10, 4)` | `NOT NULL` | | Sai số tuyệt đối trung bình (Mean Absolute Error). |
| `rmse` | `DECIMAL(10, 4)` | `NOT NULL` | | Sai số bình phương trung bình căn (Root Mean Squared Error). |
| `r2` | `DECIMAL(6, 4)` | `NOT NULL` | | Hệ số xác định R² (đo lường độ khớp của mô hình, tối đa 1.0). |
| `n_samples` | `INT` | `NOT NULL` | | Số lượng mẫu thực tế được đưa vào đối chiếu. |

---

### 2.15. Bảng `replenishment_proposals` (Đề xuất kế hoạch nhập hàng)
Lưu thông tin đợt đề xuất nhập hàng dựa trên dự báo AI kết hợp với tồn kho hiện tại.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính đề xuất. |
| `branch_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> branches(id)` | Chi nhánh nhận đề xuất nhập hàng. |
| `forecast_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> forecasts(id)` | Căn cứ phiên dự báo AI được sử dụng. |
| `created_by` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> users(id)` | Người khởi tạo đề xuất. |
| `period_from` | `DATE` | `NOT NULL` | | Ngày bắt đầu chu kỳ cần nhập hàng dự trữ. |
| `period_to` | `DATE` | `NOT NULL` | | Ngày kết thúc chu kỳ nhập hàng. |
| `explanation` | `TEXT` | `NULL` | | Diễn giải, lý do hoặc ghi chú của AI / người lập kế hoạch. |
| `created_at` | `DATETIME` | `NOT NULL` | | Thời điểm tạo đề xuất. |

---

### 2.16. Bảng `replenishment_items` (Chi tiết mặt hàng đề xuất nhập)
Chi tiết từng sản phẩm và công thức tính toán lượng đề xuất nhập.

| Tên trường | Kiểu dữ liệu MySQL | Nullable | Khóa / Chỉ mục | Diễn giải tác dụng |
|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED` | `NOT NULL` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính mặt hàng đề xuất. |
| `proposal_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> replenishment_proposals(id) ON DELETE CASCADE` | Thuộc đề xuất nào. |
| `product_id` | `BIGINT UNSIGNED` | `NOT NULL` | `FOREIGN KEY -> products(id)` | Mặt hàng đề xuất nhập. |
| `forecast_qty`| `DECIMAL(12, 3)` | `NOT NULL` | | Tổng nhu cầu dự báo trong kỳ tới. |
| `stock_qty` | `DECIMAL(12, 3)` | `NOT NULL` | | Số lượng tồn kho thực tế hiện tại của sản phẩm tại chi nhánh. |
| `proposed_qty`| `DECIMAL(12, 3)` | `NOT NULL` | | Số lượng đề xuất nhập: `MAX(0, forecast_qty - stock_qty)`. |

---

## 3. Tổng Hợp Ràng Buộc Khóa Ngoại & Hành Vi (Foreign Key Actions)

| Bảng con | Cột khóa ngoại | Tham chiếu đến bảng cha | Hành vi khi xóa bảng cha (ON DELETE) |
|---|---|---|---|
| `users` | `branch_id` | `branches(id)` | `SET NULL` (không làm mất user khi chi nhánh ngừng hoạt động) |
| `products` | `category_id` | `categories(id)` | `RESTRICT` (không xóa danh mục nếu đang có sản phẩm) |
| `branch_products` | `branch_id` | `branches(id)` | `CASCADE` |
| `branch_products` | `product_id` | `products(id)` | `CASCADE` |
| `data_imports` | `branch_id` | `branches(id)` | `RESTRICT` |
| `data_imports` | `user_id` | `users(id)` | `RESTRICT` |
| `import_errors` | `import_id` | `data_imports(id)` | `CASCADE` (xóa import thì xóa lỗi liên quan) |
| `sales_records` | `import_id` | `data_imports(id)` | `RESTRICT` |
| `sales_records` | `branch_id` | `branches(id)` | `RESTRICT` |
| `sales_records` | `product_id` | `products(id)` | `RESTRICT` |
| `storages` | `import_id` | `data_imports(id)` | `RESTRICT` |
| `storages` | `branch_id` | `branches(id)` | `RESTRICT` |
| `storages` | `product_id` | `products(id)` | `RESTRICT` |
| `sale_performance`| `branch_id` | `branches(id)` | `CASCADE` |
| `sale_performance`| `product_id` | `products(id)` | `CASCADE` |
| `forecasts` | `model_version_id`| `model_versions(id)` | `RESTRICT` |
| `forecasts` | `created_by` | `users(id)` | `RESTRICT` |
| `forecasts` | `branch_id` | `branches(id)` | `RESTRICT` |
| `forecast_details`| `forecast_id` | `forecasts(id)` | `CASCADE` (xóa đợt dự báo thì xóa chi tiết) |
| `forecast_details`| `product_id` | `products(id)` | `RESTRICT` |
| `forecast_evaluations`| `forecast_id` | `forecasts(id)` | `CASCADE` |
| `replenishment_proposals`| `branch_id` | `branches(id)` | `RESTRICT` |
| `replenishment_proposals`| `forecast_id` | `forecasts(id)` | `RESTRICT` |
| `replenishment_proposals`| `created_by` | `users(id)` | `RESTRICT` |
| `replenishment_items`| `proposal_id`| `replenishment_proposals(id)` | `CASCADE` |
| `replenishment_items`| `product_id` | `products(id)` | `RESTRICT` |

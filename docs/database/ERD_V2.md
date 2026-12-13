# S_Market — Entity Relationship Diagram (ERD V2)

Tài liệu này đặc tả thiết kế cơ sở dữ liệu quan hệ (ERD V2) cho nền tảng phân tích bán lẻ và hỗ trợ ra quyết định **S_Market**, phục vụ cho việc triển khai Backend Laravel và hệ quản trị MySQL trên XAMPP.

> **Định vị kiến trúc:** S_Market là hệ thống phân tích kinh doanh, dự báo nhu cầu (Demand Forecasting) và đề xuất nhập hàng (Replenishment Planning). Hệ thống **không** đóng vai trò là một phần mềm POS bán hàng tại quầy hay phần mềm quản trị kho vận hành (WMS) đầy đủ. Dữ liệu đầu vào hoạt động dựa trên cơ chế nạp file định kỳ (CSV Import) theo từng chi nhánh.

---

## 1. Sơ Đồ Thực Thể Quan Hệ (Mermaid ERD)

```mermaid
erDiagram
    branches ||--o{ users : "1-N: employs"
    categories ||--o{ products : "1-N: contains"
    branches ||--o{ branch_products : "1-N: manages"
    products ||--o{ branch_products : "1-N: assigned_to"
    branches ||--o{ data_imports : "1-N: receives"
    users ||--o{ data_imports : "1-N: uploads"
    data_imports ||--o{ import_errors : "1-N: records"
    data_imports ||--o{ sales_records : "1-N: sources"
    branches ||--o{ sales_records : "1-N: records_at"
    products ||--o{ sales_records : "1-N: sold_in"
    data_imports ||--o{ storages : "1-N: updates"
    branches ||--o{ storages : "1-N: stocks_at"
    products ||--o{ storages : "1-N: stocked_as"
    branches ||--o{ sale_performance : "1-N: analyzed_at"
    products ||--o{ sale_performance : "1-N: measured_for"
    model_versions ||--o{ forecasts : "1-N: generates"
    branches ||--o{ forecasts : "1-N: scoped_to"
    users ||--o{ forecasts : "1-N: requested_by"
    forecasts ||--o{ forecast_details : "1-N: includes"
    products ||--o{ forecast_details : "1-N: forecasted_for"
    forecasts ||--o{ forecast_evaluations : "1-N: evaluated_in"
    branches ||--o{ replenishment_proposals : "1-N: proposed_for"
    forecasts ||--o{ replenishment_proposals : "1-N: based_on"
    users ||--o{ replenishment_proposals : "1-N: generated_by"
    replenishment_proposals ||--o{ replenishment_items : "1-N: composed_of"
    products ||--o{ replenishment_items : "1-N: items_for"

    branches {
        bigint id PK
        varchar name
        varchar address
        varchar status
    }

    users {
        bigint id PK
        bigint branch_id FK "nullable"
        varchar username UK
        varchar password_hash
        varchar full_name
        varchar email
        varchar phone
        varchar role
        varchar status
        datetime created_at
        datetime updated_at
    }

    categories {
        bigint id PK
        varchar name
    }

    products {
        bigint id PK
        bigint category_id FK
        varchar code UK
        varchar name
        varchar unit
        decimal cost_price
        decimal sale_price
        varchar status
    }

    branch_products {
        bigint id PK
        bigint branch_id FK
        bigint product_id FK
        decimal min_stock
        boolean is_active
    }

    data_imports {
        bigint id PK
        bigint branch_id FK
        bigint user_id FK
        varchar import_type
        varchar file_name
        varchar file_path "nullable"
        varchar file_hash "nullable"
        date as_of_date "nullable"
        datetime imported_at
        int total_rows
        int valid_rows
        int error_rows
        int duplicate_rows
        varchar status
        text error_message "nullable"
    }

    import_errors {
        bigint id PK
        bigint import_id FK
        int row_no
        varchar field_name "nullable"
        varchar error_code "nullable"
        text reason
        json row_data "nullable"
    }

    sales_records {
        bigint id PK
        bigint import_id FK
        bigint branch_id FK
        bigint product_id FK
        string transaction_id "nullable"
        date sale_date
        decimal quantity
        decimal unit_price
        decimal unit_cost
    }

    storages {
        bigint id PK
        bigint import_id FK
        bigint branch_id FK
        bigint product_id FK
        varchar code "Mã lô hàng"
        date import_date
        date expiry_date "nullable"
        decimal qty_received
        decimal qty_remaining
    }

    sale_performance {
        bigint id PK
        bigint branch_id FK
        bigint product_id FK
        date analysis_date
        date period_from
        date period_to
        decimal total_sold
        decimal avg_daily_sales
        decimal days_of_stock "nullable"
        int days_since_last_sale "nullable"
        decimal sell_through_rate "nullable"
        varchar class_sell
    }

    model_versions {
        bigint id PK
        varchar version UK
        datetime trained_at
        json metrics "nullable"
        boolean is_active
    }

    forecasts {
        bigint id PK
        bigint model_version_id FK
        bigint created_by FK
        bigint branch_id FK "nullable"
        varchar granularity
        date forecast_from
        date forecast_to
        varchar status
        datetime created_at
    }

    forecast_details {
        bigint id PK
        bigint forecast_id FK
        bigint product_id FK
        date period_date
        decimal predicted_qty
    }

    forecast_evaluations {
        bigint id PK
        bigint forecast_id FK
        datetime evaluated_at
        decimal mae
        decimal rmse
        decimal r2
        int n_samples
    }

    replenishment_proposals {
        bigint id PK
        bigint branch_id FK
        bigint forecast_id FK
        bigint created_by FK
        date period_from
        date period_to
        text explanation
        datetime created_at
    }

    replenishment_items {
        bigint id PK
        bigint proposal_id FK
        bigint product_id FK
        decimal forecast_qty
        decimal stock_qty
        decimal proposed_qty
    }
```

---

## 2. Danh Sách 16 Bảng Và Ràng Buộc Khóa (PK, FK, UNIQUE)

| STT | Tên bảng | Khóa chính (PK) | Khóa ngoại (FK) | Ràng buộc duy nhất (UNIQUE) | Mục đích nghiệp vụ |
|---|---|---|---|---|---|
| 1 | `branches` | `id` | Không | `name` (tùy chọn) | Quản lý danh sách chi nhánh trong chuỗi bán lẻ. |
| 2 | `users` | `id` | `branch_id` -> `branches(id)` (nullable) | `username` | Quản lý tài khoản đăng nhập và phân quyền (`CHAIN_MANAGER`, `BRANCH_OWNER`). |
| 3 | `categories` | `id` | Không | Không | Nhóm phân loại ngành hàng. |
| 4 | `products` | `id` | `category_id` -> `categories(id)` | `code` | Danh mục hàng hóa dùng chung toàn chuỗi. |
| 5 | `branch_products` | `id` | `branch_id` -> `branches(id)`, `product_id` -> `products(id)` | `UNIQUE(branch_id, product_id)` | Cấu hình ngưỡng tồn an toàn (`min_stock`) và trạng thái bán riêng cho từng chi nhánh. |
| 6 | `data_imports` | `id` | `branch_id` -> `branches(id)`, `user_id` -> `users(id)` | Không | Nhật ký các phiên nạp dữ liệu định kỳ (Bán hàng & Nhập kho). |
| 7 | `import_errors` | `id` | `import_id` -> `data_imports(id)` | Không | Chi tiết lỗi từng dòng dữ liệu trong quá trình import để người dùng sửa. |
| 8 | `sales_records` | `id` | `import_id` -> `data_imports(id)`, `branch_id` -> `branches(id)`, `product_id` -> `products(id)` | Không | Lịch sử giao dịch bán lẻ được nạp vào hệ thống để phục vụ tính toán và phân tích. |
| 9 | `storages` | `id` | `import_id` -> `data_imports(id)`, `branch_id` -> `branches(id)`, `product_id` -> `products(id)` | `UNIQUE(branch_id, product_id, code)` | Quản lý tồn kho theo từng lô hàng, ngày nhập và hạn sử dụng. |
| 10 | `sale_performance` | `id` | `branch_id` -> `branches(id)`, `product_id` -> `products(id)` | Không | Bảng tổng hợp chỉ số hiệu suất bán hàng (tốc độ bán, phân loại FAST/MEDIUM/SLOW). |
| 11 | `model_versions` | `id` | Không | `version` | Quản lý các phiên bản mô hình máy học (AI/ML) dự báo nhu cầu. |
| 12 | `forecasts` | `id` | `model_version_id` -> `model_versions(id)`, `created_by` -> `users(id)`, `branch_id` -> `branches(id)` (nullable) | Không | Các phiên dự báo nhu cầu tiêu thụ hàng hóa theo kỳ. |
| 13 | `forecast_details` | `id` | `forecast_id` -> `forecasts(id)`, `product_id` -> `products(id)` | `UNIQUE(forecast_id, product_id, period_date)` | Kết quả sản lượng dự báo chi tiết cho từng sản phẩm theo từng mốc thời gian. |
| 14 | `forecast_evaluations` | `id` | `forecast_id` -> `forecasts(id)` | Không | Đánh giá độ chính xác của dự báo so với thực tế bán hàng (MAE, RMSE, R²). |
| 15 | `replenishment_proposals` | `id` | `branch_id` -> `branches(id)`, `forecast_id` -> `forecasts(id)`, `created_by` -> `users(id)` | Không | Phiên lập kế hoạch và đề xuất số lượng nhập hàng từ AI. |
| 16 | `replenishment_items` | `id` | `proposal_id` -> `replenishment_proposals(id)`, `product_id` -> `products(id)` | Không | Chi tiết số lượng đề xuất nhập cho từng sản phẩm. |

---

## 3. Khai Báo Chi Tiết 26 Quan Hệ (Relationship Declarations)

1. **`branches 1-N users`**: Một chi nhánh có thể có nhiều người dùng/chủ chi nhánh phụ trách; một Quản lý chuỗi có `branch_id = NULL` để quản trị toàn hệ thống.
2. **`categories 1-N products`**: Một danh mục hàng hóa chứa nhiều sản phẩm.
3. **`branches 1-N branch_products`**: Một chi nhánh có nhiều bản ghi cấu hình sản phẩm tại chi nhánh đó.
4. **`products 1-N branch_products`**: Một sản phẩm có thể được phân phối và cấu hình mức tồn kho tối thiểu tại nhiều chi nhánh khác nhau.
5. **`branches 1-N data_imports`**: Một chi nhánh có nhiều lần import dữ liệu (nhập kho và bán hàng).
6. **`users 1-N data_imports`**: Một người dùng có thể thực hiện nhiều lần upload file dữ liệu.
7. **`data_imports 1-N import_errors`**: Một lần import nếu có sai sót dữ liệu sẽ sinh ra nhiều dòng lỗi chi tiết.
8. **`data_imports 1-N sales_records`**: Một lần import bán hàng tạo ra nhiều dòng bản ghi bán lẻ.
9. **`branches 1-N sales_records`**: Một chi nhánh ghi nhận nhiều bản ghi bán lẻ (giữ `branch_id` trực tiếp để query báo cáo tốc độ cao không cần JOIN gián tiếp).
10. **`products 1-N sales_records`**: Một sản phẩm xuất hiện trong nhiều giao dịch bán lẻ.
11. **`data_imports 1-N storages`**: Một lần import nhập kho cập nhật hoặc thêm mới nhiều lô hàng tồn kho.
12. **`branches 1-N storages`**: Một chi nhánh lưu trữ nhiều lô hàng tồn kho.
13. **`products 1-N storages`**: Một sản phẩm có thể có nhiều lô hàng đang lưu trữ tại kho.
14. **`branches 1-N sale_performance`**: Một chi nhánh có nhiều bản ghi tổng hợp hiệu suất bán hàng qua các chu kỳ phân tích.
15. **`products 1-N sale_performance`**: Một sản phẩm được tính toán các chỉ số sức bán (FAST/SLOW) theo từng chu kỳ.
16. **`model_versions 1-N forecasts`**: Một phiên bản mô hình AI (ví dụ: LightGBM v1.2) có thể được sử dụng để chạy nhiều đợt dự báo.
17. **`branches 1-N forecasts`**: Dự báo có thể lập riêng theo từng chi nhánh (`branch_id`), hoặc toàn chuỗi (`branch_id = NULL`).
18. **`users 1-N forecasts`**: Một người dùng (Quản lý chuỗi) có thể khởi tạo nhiều phiên dự báo nhu cầu.
19. **`forecasts 1-N forecast_details`**: Một phiên dự báo chứa nhiều dòng kết quả sản lượng dự đoán cho các sản phẩm theo từng ngày/tuần.
20. **`products 1-N forecast_details`**: Một sản phẩm có thể nhận nhiều giá trị dự báo trong các phiên khác nhau.
21. **`forecasts 1-N forecast_evaluations`**: Một đợt dự báo có thể được đánh giá kiểm định sai số qua các lần đối chiếu dữ liệu thực tế.
22. **`branches 1-N replenishment_proposals`**: Một chi nhánh nhận được nhiều đợt đề xuất nhập hàng.
23. **`forecasts 1-N replenishment_proposals`**: Một đợt đề xuất nhập hàng dựa trên cơ sở kết quả của một đợt dự báo AI.
24. **`users 1-N replenishment_proposals`**: Một người dùng phê duyệt hoặc khởi tạo các đề xuất nhập hàng.
25. **`replenishment_proposals 1-N replenishment_items`**: Một đề xuất nhập hàng chứa danh sách nhiều mặt hàng cần nhập.
26. **`products 1-N replenishment_items`**: Một sản phẩm xuất hiện trong nhiều danh sách đề xuất nhập hàng.

---

## 4. Quy Tắc Timestamps Chuẩn Hóa

Theo đúng quy định thiết kế hệ thống phân tích, **không tự động thêm `created_at` và `updated_at` cho tất cả các bảng**. Hệ thống chỉ lưu trường thời gian có ý nghĩa nghiệp vụ thực tế:

- `users`: Giữ `created_at`, `updated_at` (quản trị vòng đời tài khoản).
- `data_imports`: Giữ `imported_at` (thời điểm hệ thống nạp dữ liệu).
- `sale_performance`: Giữ `analysis_date` (ngày chạy tính toán hiệu suất).
- `model_versions`: Giữ `trained_at` (thời điểm hoàn tất huấn luyện mô hình).
- `forecasts`: Giữ `created_at` (thời điểm sinh dự báo).
- `forecast_evaluations`: Giữ `evaluated_at` (thời điểm chạy đánh giá sai số).
- `replenishment_proposals`: Giữ `created_at` (thời điểm tạo đề xuất).

Các bảng giao dịch và danh mục còn lại (`sales_records`, `storages`, `branch_products`, `categories`, `products`, `branches`, `import_errors`, `forecast_details`, `replenishment_items`) **không chứa timestamps** nhằm tối ưu dung lượng lưu trữ và tốc độ truy vấn cho MySQL.

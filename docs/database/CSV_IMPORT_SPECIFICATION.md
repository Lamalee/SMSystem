# S_Market — Quy Chuẩn & Đặc Tả Nạp Dữ Liệu CSV (CSV Import Specification)

Tài liệu này quy định cấu trúc file, tiêu chuẩn kiểm tra (Validation Rules), cơ chế chống trùng lặp (Deduplication) và quy trình xử lý giao dịch an toàn cho hai luồng nạp dữ liệu chính của hệ thống S_Market:
1. **Dữ liệu Bán hàng (Sales Data Import)**.
2. **Dữ liệu Nhập kho & Tồn kho theo lô (Storage & Batch Inventory Import)**.

---

## 1. Nguyên Tắc Thiết Kế Chung Của Luồng Import

1. **Phân quyền và Phạm vi chi nhánh (Branch Isolation):**
   - File CSV **tuyệt đối không chứa cột `branch_id`**.
   - Backend Laravel sẽ tự động lấy `branch_id` từ phiên đăng nhập an toàn của người dùng (Server-Side Authenticated Identity).
   - Chủ chi nhánh chỉ được phép nạp dữ liệu cho chi nhánh được phân công.
2. **Quy trình nạp 2 bước an toàn (Two-Phase Import Workflow):**
   - **Bước 1 — Xem trước & Thẩm định (Preview & Validate):** Hệ thống đọc file, kiểm tra từng dòng, phát hiện lỗi và bản ghi trùng. Trả về màn hình số dòng hợp lệ, số dòng lỗi, bảng preview dữ liệu và danh sách lỗi. **Chưa ghi bất kỳ dữ liệu nghiệp vụ nào vào CSDL**.
   - **Bước 2 — Xác nhận & Ghi nhận (Confirm & Commit):** Khi người dùng bấm "Xác nhận", hệ thống thực hiện ghi dữ liệu trong một **Database Transaction** (`DB::transaction(...)`). Nếu xảy ra bất kỳ lỗi hệ thống nào, toàn bộ giao dịch sẽ tự động Rollback, không để lại dữ liệu dở dang.
3. **Nhật ký truy vết (Audit Trail):** Mọi đợt import đều sinh ra một bản ghi trong `data_imports` kèm theo `import_id` gắn vào từng dòng `sales_records` và `storages`.

---

## 2. Đặc Tả File CSV Bán Hàng (Sales Import)

### 2.1. Cấu trúc Header & Ý nghĩa
- **Tên file mẫu:** `docs/database/import_templates/sales_import_template.csv`
- **Dòng tiêu đề bắt buộc:**
  ```csv
  product_code,sale_date,quantity,unit_price,unit_cost
  ```
- Có thể thêm cột `transaction_id` ở cuối header để nhóm nhiều dòng sản phẩm thành một đơn hàng. Header cũ 5 cột vẫn được hỗ trợ; khi không có mã giao dịch, số đơn không thể xác định và giao diện báo cáo sẽ hiển thị `—`.

| Tên cột | Bắt buộc | Định dạng | Ví dụ | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| `product_code` | Có | `VARCHAR(50)` | `SP001` | Mã sản phẩm, phải đối chiếu khớp với trường `products.code`. |
| `sale_date` | Có | `YYYY-MM-DD` | `2026-11-25` | Ngày phát sinh giao dịch bán hàng. |
| `quantity` | Có | Số (`> 0`) | `10` hoặc `2.5` | Số lượng sản phẩm bán ra. |
| `unit_price` | Có | Số (`>= 0`) | `15000` | Giá bán thực tế trên một đơn vị sản phẩm tại thời điểm bán. |
| `unit_cost` | Có | Số (`>= 0`) | `11000` | Giá vốn thực tế của sản phẩm tại thời điểm bán (để tính lợi nhuận gộp). |
| `transaction_id` | Không | Chuỗi tối đa 100 ký tự | `DH-2026-0001` | Mã đơn hàng dùng để đếm số đơn; các dòng cùng đơn dùng chung mã. |

### 2.2. Dữ liệu mẫu (Sample Data)
```csv
product_code,sale_date,quantity,unit_price,unit_cost
SP001,2026-11-25,10,15000,11000
SP002,2026-11-25,5,22000,17000
SP001,2026-11-26,8,15000,11000
SP003,2026-11-26,12,10000,7000
```

Header 6 cột có thể dùng khi nguồn dữ liệu cung cấp mã đơn:
```csv
product_code,sale_date,quantity,unit_price,unit_cost,transaction_id
SP001,2026-11-25,10,15000,11000,DH-2026-0001
SP002,2026-11-25,5,22000,17000,DH-2026-0001
```

### 2.3. Quy tắc kiểm tra (Validation Rules — SALES)
1. **Kiểm tra Header:** Đúng chính xác thứ tự và tên 5 cột như trên (không phân biệt chữ hoa/thường ở tiêu đề, loại bỏ khoảng trắng thừa).
2. **Kiểm tra sản phẩm:**
   - `product_code` phải tồn tại trong bảng `products`. Nếu không tồn tại -> Báo lỗi `PRODUCT_NOT_FOUND`.
   - Sản phẩm phải có trạng thái `status = 'ACTIVE'`. Nếu sản phẩm đã ngừng kinh doanh -> Báo lỗi `PRODUCT_INACTIVE`.
3. **Kiểm tra ngày tháng:**
   - `sale_date` phải đúng định dạng ngày hợp lệ `YYYY-MM-DD`.
   - `sale_date` không được vượt quá ngày hiện tại (không cho phép nạp doanh số tương lai).
4. **Kiểm tra số liệu:**
   - `quantity` phải là số thực dương (`quantity > 0`).
   - `unit_price` phải là số không âm (`unit_price >= 0`).
   - `unit_cost` phải là số không âm (`unit_cost >= 0`).
5. **Dòng trống:** Bỏ qua các dòng trống ở cuối file.
6. **Xác nhận toàn bộ file:** Nếu có bất kỳ dòng bán hàng không hợp lệ nào, hệ thống khóa xác nhận và không lưu dòng bán hàng nào. Preview phải chỉ rõ số dòng, cột, giá trị, mã lỗi và cách sửa.

### 2.4. Quy tắc chống import trùng (Deduplication — SALES)
- **Chống nạp lặp toàn bộ file:** Hệ thống tính toán mã băm SHA-256 (`file_hash`) của file tải lên và đối chiếu với các đợt import đã thành công của chi nhánh. Nếu trùng hash -> Cảnh báo người dùng file này đã từng được nạp thành công vào ngày trước đó.
- **Không tự ý gộp dòng:** Không tự động cộng gộp các dòng có cùng `product_code` và `sale_date` trong cùng một file (vì trong một ngày có thể có nhiều đơn hàng bán lẻ khác nhau).
- **Phát hiện trùng lặp:** Nếu trong cùng một file có hai dòng giống hệt nhau về mọi thông tin (`product_code, sale_date, quantity, unit_price, unit_cost`), hệ thống sẽ đánh dấu dòng thứ 2 là `DUPLICATE_WARNING` và yêu cầu người dùng xác nhận có phải là 2 giao dịch riêng biệt không.

---

## 3. Đặc Tả File CSV Nhập Kho & Tồn Kho (Storage Import)

### 3.1. Cấu trúc Header & Ý nghĩa
- **Tên file mẫu:** `docs/database/import_templates/storage_import_template.csv`
- **Dòng tiêu đề bắt buộc:**
  ```csv
  product_code,batch_code,import_date,expiry_date,qty_received,qty_remaining
  ```

| Tên cột | Bắt buộc | Định dạng | Ví dụ | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| `product_code` | Có | `VARCHAR(50)` | `SP001` | Mã sản phẩm, phải đối chiếu khớp với trường `products.code`. |
| `batch_code` | Có | `VARCHAR(60)` | `LOT001` | Mã định danh lô hàng (Lot / Batch number) do nhà cung cấp hoặc cửa hàng cấp. |
| `import_date` | Có | `YYYY-MM-DD` | `2026-11-01` | Ngày lô hàng được nhập vào kho chi nhánh. |
| `expiry_date` | Không | `YYYY-MM-DD` hoặc rỗng | `2027-05-01` | Hạn sử dụng của lô hàng (hàng khô/gia dụng không có HSD thì để trống). |
| `qty_received` | Có | Số (`> 0`) | `100` | Số lượng ban đầu khi nhập lô hàng này về kho. |
| `qty_remaining`| Có | Số (`>= 0`) | `80` | Số lượng tồn kho thực tế còn lại của lô tính đến thời điểm chốt số liệu. |

> **Lưu ý quan trọng về ngày chốt (`as_of_date`):**
> File CSV **không chứa cột `as_of_date`**. Ngày chốt số liệu kiểm kê tồn kho (`as_of_date`) sẽ do người dùng chọn trực tiếp trên giao diện Form Upload (mặc định là ngày hiện tại).

### 3.2. Dữ liệu mẫu (Sample Data)
```csv
product_code,batch_code,import_date,expiry_date,qty_received,qty_remaining
SP001,LOT001,2026-11-01,2027-05-01,100,80
SP001,LOT002,2026-11-10,2027-06-10,50,35
SP002,LOT003,2026-10-15,2026-12-15,100,20
SP003,LOT004,2026-11-20,,80,80
```

### 3.3. Quy tắc kiểm tra (Validation Rules — STORAGE)
1. **Kiểm tra Header:** Đúng chính xác thứ tự và tên 6 cột như trên.
2. **Kiểm tra sản phẩm:**
   - `product_code` phải tồn tại trong bảng `products`.
   - `products.status` phải là `ACTIVE`.
3. **Kiểm tra mã lô:** `batch_code` không được để trống hoặc chỉ chứa khoảng trắng.
4. **Kiểm tra ngày tháng:**
   - `import_date` phải đúng định dạng `YYYY-MM-DD`.
   - `expiry_date` có thể để trống. Nếu có điền, bắt buộc phải đúng định dạng `YYYY-MM-DD`.
   - **Logic hạn dùng:** Nếu có `expiry_date`, thì `expiry_date` **không được trước `import_date`** (`expiry_date >= import_date`). Nếu vi phạm -> Báo lỗi `EXPIRY_BEFORE_IMPORT`.
5. **Kiểm tra số lượng (Bắt buộc giữ cả hai trường):**
   - `qty_received` phải là số thực dương (`qty_received > 0`).
   - `qty_remaining` phải là số thực không âm (`qty_remaining >= 0`).
   - **Logic tồn kho:** Trong phạm vi nghiệp vụ hiện tại (chưa có điều chỉnh thừa tồn kho), số lượng còn lại **không được lớn hơn số lượng nhập ban đầu** (`qty_remaining <= qty_received`). Nếu vi phạm -> Báo lỗi `REMAINING_EXCEEDS_RECEIVED`.

### 3.4. Quy tắc xử lý dữ liệu lô & Chống trùng (Deduplication / Upsert — STORAGE)
- **Định danh duy nhất của một lô hàng:** Một lô hàng tồn tại trong kho được xác định duy nhất bởi bộ 3 trường:
  $$\text{Khóa duy nhất} = (\text{branch\_id}, \text{product\_id}, \text{batch\_code})$$
- **Cơ chế cập nhật (Upsert Logic):**
  - **Nếu lô hàng CHƯA tồn tại trong bảng `storages`:** Hệ thống thực hiện câu lệnh `INSERT` thêm mới lô hàng vào kho.
  - **Nếu lô hàng ĐÃ tồn tại trong bảng `storages`:** Hệ thống **không tạo bản ghi mới** (tránh trùng lặp), mà thực hiện `UPDATE` giá trị `qty_received`, `qty_remaining`, `import_id` mới nhất để phản ánh chính xác số tồn tại mốc `as_of_date`.
- **Đảm bảo tính toàn vẹn:** Nếu quá trình cập nhật các lô bị lỗi ở bất kỳ dòng nào, toàn bộ giao dịch sẽ bị Rollback để đảm bảo dữ liệu tồn kho của chi nhánh không bị cập nhật dở dang.

---

## 4. Xử Lý Lỗi & Ghi Nhận Chi Tiết (`import_errors`)

Khi một dòng dữ liệu vi phạm bất kỳ quy tắc validate nào nêu trên:
1. Hệ thống tăng bộ đếm `error_rows` lên 1.
2. Dòng đó sẽ **không** được ghi vào bảng nghiệp vụ (`sales_records` hoặc `storages`).
3. Một bản ghi chi tiết sẽ được tự động tạo trong bảng `import_errors`:
   - `import_id`: Liên kết đến phiên import.
   - `row_no`: Số thứ tự của dòng trong file CSV (bắt đầu từ dòng 2 sau header).
   - `field_name`: Tên cột vi phạm (ví dụ: `expiry_date`).
   - `error_code`: Mã phân loại lỗi chuẩn (ví dụ: `EXPIRY_BEFORE_IMPORT`).
   - `reason`: Thông báo lỗi rõ ràng bằng tiếng Việt (ví dụ: *"Hạn sử dụng (2026-10-01) không được xảy ra trước ngày nhập kho (2026-11-01)"*).
   - `row_data`: Lưu trữ toàn bộ dữ liệu thô dạng JSON của dòng đó để giao diện hiển thị cho người dùng tải file sửa lỗi.

---

## 5. Bộ Dữ Liệu Mẫu & Kiểm Thử

Các file dưới đây nằm trong `docs/database/import_templates/` và dùng để thử chức năng xem trước import:

| File | Luồng | Mục đích |
|---|---|---|
| `01_storage_hop_le.csv` | Nhập kho | Dữ liệu kho hợp lệ |
| `02_storage_co_loi.csv` | Nhập kho | Kiểm tra mã sản phẩm không tồn tại, ngày hết hạn trống và số lượng âm |
| `03_sales_hop_le.csv` | Bán hàng | Dữ liệu bán hàng hợp lệ |
| `04_sales_co_loi.csv` | Bán hàng | Kiểm tra ngày bán tương lai, số lượng bằng 0 và mã sản phẩm không tồn tại |
| `05_sales_doi_chieu_uc24.csv` | Bán hàng | Dữ liệu bán hàng dùng để đối chiếu UC-24 |

`01_storage_hop_le.csv` đến `04_sales_co_loi.csv` là dữ liệu kiểm thử, không phải dữ liệu production. File đối chiếu UC-24 có ngày 01–06/12/2026; chỉ import được khi ngày chạy không trước các ngày bán này. Các file nhập kho dùng cấu trúc 5 cột mà backend hiện tại đọc: `product_code,batch_code,import_date,expiry_date,qty_remaining`.

## 6. Bảng Tổng Hợp Mã Lỗi Chuẩn (Error Codes Reference)

| Mã lỗi (`error_code`) | Áp dụng cho | Diễn giải nguyên nhân |
|---|---|---|
| `HEADER_INVALID` | SALES & STORAGE | File thiếu cột hoặc sai thứ tự tiêu đề bắt buộc. |
| `PRODUCT_NOT_FOUND` | SALES & STORAGE | Mã sản phẩm (`product_code`) không tồn tại trong danh mục hệ thống. |
| `PRODUCT_INACTIVE` | SALES & STORAGE | Sản phẩm đã bị khóa hoặc ngừng kinh doanh. |
| `INVALID_DATE` | SALES & STORAGE | Ngày tháng không đúng định dạng được hỗ trợ. |
| `FUTURE_DATE` | SALES | Ngày bán hàng lớn hơn ngày hiện tại. |
| `INVALID_QTY` | SALES & STORAGE | Số lượng bán không lớn hơn 0 hoặc số lượng nhập không hợp lệ. |
| `PRICE_NEGATIVE` | SALES | Giá bán hoặc giá vốn `< 0`. |
| `BATCH_CODE_EMPTY` | STORAGE | Mã lô hàng để trống. |
| `EXPIRY_BEFORE_IMPORT` | STORAGE | Hạn sử dụng nhỏ hơn ngày nhập kho của lô. |
| `REMAINING_EXCEEDS_RECEIVED` | STORAGE | Số lượng tồn còn lại lớn hơn số lượng nhập ban đầu. |
| `DUPLICATE_ROW_FILE` | SALES & STORAGE | Dòng dữ liệu bị lặp lại hoàn toàn trong cùng một file. |
| `DUPLICATE_FILE_HASH` | SALES | Toàn bộ file đã từng được nạp thành công trước đó. |

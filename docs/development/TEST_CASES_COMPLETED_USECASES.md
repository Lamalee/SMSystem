# Kịch bản Kiểm thử Chi tiết — Các Use Case Đã Hoàn Thiện (Batch 1 – 4)

Tài liệu tổng hợp toàn bộ kịch bản kiểm thử End-to-End (Frontend ↔ Laravel API ↔ MySQL) cho **20 Use Case đã hoàn thiện Full-stack** cùng các chức năng mở rộng (tạo chi nhánh mới, cấu hình ngưỡng cảnh báo theo chi nhánh).

> **Lưu ý phạm vi:** 6 Use Case AI thuộc **Batch 5** (`UC-10`, `UC-22`, `UC-23`, `UC-24`, `UC-25`, `UC-26`) đang tạm hoãn theo kế hoạch và được theo dõi riêng tại `docs/development/NOTE_PENDING_USECASES_BATCH_5.md`.

---

## 1. Điều kiện tiên quyết & Môi trường kiểm thử

### 1.1 Khởi động dịch vụ
1. **MySQL (XAMPP):** Bật dịch vụ MySQL trên cổng `3306`, đã chạy migration (bao gồm migration xóa cột `qty_received` ở bảng `storages`) và seeder dữ liệu nền.
2. **Backend Laravel API:**
   ```powershell
   cd backend
   php artisan serve --host=127.0.0.1 --port=8000
   ```
3. **Frontend (Vite):**
   ```powershell
   npm run dev
   ```
   *(Mở trình duyệt tại địa chỉ Vite hiển thị, mặc định `http://localhost:5173/login.html`)*

### 1.2 Tài khoản kiểm thử mẫu
| Vai trò | Role hệ thống | Username | Mật khẩu | Phạm vi |
| :--- | :--- | :--- | :--- | :--- |
| Quản lý chuỗi | `CHAIN_MANAGER` | `manager` (hoặc tài khoản đã seed) | `123456` | Toàn bộ chi nhánh |
| Chủ chi nhánh | `BRANCH_OWNER` | `owner_q1` (hoặc tài khoản đã seed) | `123456` | Chỉ chi nhánh được gán |

### 1.3 File CSV mẫu để kiểm thử Import
Đặt tại `docs/database/import_templates/`:
- `storage_import_template.csv` — File mẫu chuẩn **5 cột**: `product_code,batch_code,import_date,expiry_date,qty_remaining`
- `test_nhap_kho_thanh_cong.csv` — File nhập kho 100% hợp lệ
- `test_nhap_kho_loi.csv` — File nhập kho có cả dòng hợp lệ và lỗi để kiểm thử import một phần
- `sales_import_template.csv` / `test_ban_hang.csv` — File mẫu nhập bán hàng

### 1.4 Chạy bộ test tự động (Automated Verification)
```powershell
# Backend PHPUnit (31 tests, 156 assertions)
cd backend
php artisan test

# Frontend Type-check & Build
cd ..
npm run lint
npm run build
```

---

## 2. Batch 1 — Xác thực, Phân quyền, Quản lý Tài khoản & Chi nhánh

### UC-01: Đăng nhập (`POST /api/auth/login`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi (UI / API / DB) |
| :--- | :--- | :--- | :--- |
| **TC-01.1** | Đăng nhập thành công — Quản lý chuỗi | Nhập đúng username/password của `CHAIN_MANAGER`, bấm **Đăng nhập**. | API `200`, trả `token` + `user`. Lưu token vào `localStorage`, chuyển sang `pages/chain/dashboard.html`. |
| **TC-01.2** | Đăng nhập thành công — Chủ chi nhánh | Nhập đúng username/password của `BRANCH_OWNER`, bấm **Đăng nhập**. | API `200`, chuyển sang `pages/branch/dashboard.html`. Header hiển thị đúng tên chi nhánh được gán. |
| **TC-01.3** | Sai mật khẩu (kể cả mật khẩu ngắn < 6 ký tự như `123`) | Nhập username đúng + mật khẩu `123`, bấm **Đăng nhập**. | API `401` (KHÔNG trả lỗi validation chung `"Dữ liệu gửi lên không hợp lệ."`). Hiển thị đúng thông báo: **"Tên đăng nhập hoặc mật khẩu không đúng."** |
| **TC-01.4** | Username không tồn tại | Nhập username bất kỳ không có trong DB + mật khẩu bất kỳ. | API `401`. Hiển thị đúng thông báo: **"Tên đăng nhập hoặc mật khẩu không đúng."** |
| **TC-01.5** | Bỏ trống ô bắt buộc | Để trống username hoặc password, bấm **Đăng nhập**. | API `422` trả thông báo tiếng Việt cụ thể lỗi đầu tiên (hoặc chặn ngay trên form). |
| **TC-01.6** | Tài khoản bị khóa (`LOCKED`) | Đăng nhập bằng tài khoản có `status = 'LOCKED'`. | API `403`. Từ chối đăng nhập, hiển thị thông báo tài khoản đã bị khóa. |

### UC-02: Đăng xuất (`POST /api/auth/logout`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-02.1** | Hủy đăng xuất | Bấm **Đăng xuất** → ở hộp thoại xác nhận bấm **Hủy**. | Giữ nguyên phiên đăng nhập và trang hiện tại. |
| **TC-02.2** | Xác nhận đăng xuất | Bấm **Đăng xuất** → bấm **Đồng ý**. | Xóa token khỏi `localStorage`, gọi `/api/auth/logout` thu hồi token Sanctum, chuyển hướng về `login.html` bằng `location.replace` (không quay lại được trang cũ bằng nút Back). |

### UC-11, UC-12, UC-13: Quản lý Tài khoản & Chi nhánh (`/api/users`, `/api/branches`)
| ID | UC | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-11.1** | UC-11 | Xem danh sách tài khoản | `CHAIN_MANAGER` vào **Quản lý tài khoản**. | API `GET /api/users` trả `200`, hiển thị danh sách tài khoản thật từ MySQL kèm chi nhánh và trạng thái. |
| **TC-11.2** | UC-11 | Chặn Chủ chi nhánh truy cập | Dùng token `BRANCH_OWNER` gọi `GET /api/users` hoặc mở trang `chain/users.html`. | API trả `403 Forbidden`; UI tự động chặn/điều hướng theo phân quyền. |
| **TC-12.1** | UC-12 | Tạo tài khoản Chủ chi nhánh mới | Bấm **Thêm tài khoản**, điền họ tên, username mới, mật khẩu, chọn chi nhánh, lưu. | API `POST /api/users` trả `201`. Bản ghi mới xuất hiện trong bảng `users` (MySQL) và hiển thị ngay trên bảng UI. |
| **TC-12.2** | UC-12 | Tạo tài khoản trùng username | Nhập username đã tồn tại, bấm lưu. | API `422`, hiển thị thông báo username đã tồn tại, không tạo bản ghi mới. |
| **TC-13.1** | UC-13 | Khóa / Mở khóa tài khoản | Bấm đổi trạng thái tài khoản từ `ACTIVE` sang `LOCKED` (và ngược lại). | API `PATCH /api/users/{id}/status` trả `200`, cập nhật `users.status` trong MySQL. Tài khoản bị khóa không thể đăng nhập lại (xem TC-01.6). |
| **TC-BR.1** | Mở rộng | Tạo chi nhánh mới kèm gán Chủ chi nhánh | `CHAIN_MANAGER` tạo chi nhánh mới (`POST /api/branches`), chọn tạo chủ chi nhánh mới hoặc gán chủ hiện có. | API `201`, tạo bản ghi mới trong `branches` (`status = 'ACTIVE'`) và liên kết `users.branch_id`. |

---

## 3. Batch 2 — Import Dữ liệu Nhập hàng, Bán hàng & Lịch sử Import

> **Quy tắc nghiệp vụ đã chuẩn hóa:**
> - Bảng `storages` chỉ lưu số lượng tồn thực tế `qty_remaining` (đã bỏ `qty_received`).
> - File CSV nhập kho có **5 cột**: `product_code,batch_code,import_date,expiry_date,qty_remaining`.
> - Khóa lô nhập kho là `UNIQUE(branch_id, product_id, code)`. Dòng trùng với lô đã lưu hoặc trùng lô trước đó trong cùng file được đếm là duplicate và loại khỏi lô import; khi xác nhận, backend kiểm tra lại để tránh ghi đè tồn kho.
> - Import hỗ trợ lưu một phần: khi có dòng hợp lệ và dòng lỗi, chỉ lưu các dòng hợp lệ, ghi chi tiết dòng lỗi vào `import_errors` và đặt `data_imports.status = 'PARTIAL_SUCCESS'`. Nếu không có dòng hợp lệ thì không cho xác nhận. Dòng duplicate được loại khỏi lô và không ghi đè dữ liệu đã lưu.

### UC-03: Import dữ liệu nhập hàng (`/api/imports/storage/preview` & `/confirm`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-03.1** | Tải file CSV mẫu chuẩn | Ở trang **Import nhập hàng**, bấm **Tải file CSV mẫu**. | Tải về file CSV đúng header 5 cột `product_code,batch_code,import_date,expiry_date,qty_remaining`. |
| **TC-03.2** | Preview & Confirm file có lô mới | Tải `test_nhap_kho_thanh_cong.csv` → bấm **Kiểm tra dữ liệu** → bấm **Xác nhận import**. | Preview trả `200`, `error_rows = 0`, `can_confirm = true`. Confirm trả `200`: chỉ tạo mới các lô chưa có trong `storages` trong 1 transaction; ghi số dòng duplicate và số dòng mới đã lưu vào `data_imports`. |
| **TC-03.3** | Import một phần khi file có dòng lỗi | Tải file nhập kho có dòng hợp lệ và dòng không hợp lệ → bấm **Kiểm tra dữ liệu** rồi xác nhận. | Preview liệt kê số dòng và lý do lỗi; nếu còn dòng hợp lệ thì `can_confirm = true`. Confirm chỉ lưu dòng hợp lệ, ghi `PARTIAL_SUCCESS` và `import_errors`; nếu 0 dòng hợp lệ thì không cho xác nhận. |
| **TC-03.4** | Cố tình gọi API Confirm khi file lỗi | Gọi trực tiếp `POST /api/imports/storage/confirm` với `temp_path` rỗng/không hợp lệ. | API trả `422`, không ghi bất kỳ dòng nào vào `storages`. |
| **TC-03.5** | Hủy sau khi Preview | Preview file hợp lệ thành công nhưng bấm **Hủy / Chọn lại tệp** (không bấm Xác nhận). | Không thay đổi dữ liệu trong bảng `storages` và `data_imports`. |
| **TC-03.6** | Cô lập chi nhánh (`BRANCH_OWNER`) | `BRANCH_OWNER` thực hiện import nhập hàng. | Backend tự lấy `branch_id` từ server-side user identity, chỉ cập nhật `storages` của đúng chi nhánh đó. |
| **TC-03.7** | Bỏ qua lô trùng đã lưu, trùng trong file và trùng phát sinh sau preview | Tải file có cả lô đã lưu và lô mới; xác nhận file có lặp cùng sản phẩm + mã lô; hoặc tạo lô từ phiên khác sau khi preview nhưng trước khi xác nhận. | Preview/confirm đếm duplicate theo `(branch_id, product_id, code)`, loại duplicate khỏi lô import và hiển thị số dòng bị bỏ qua. Confirm chỉ insert lô mới; `qty_remaining` của lô đã có không đổi và số dòng `storages` chỉ tăng theo số lô mới. |

### UC-07: Import dữ liệu bán hàng (`/api/imports/sales/preview` & `/confirm`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-07.1** | Preview & Confirm file bán hàng hợp lệ | Tải `test_ban_hang.csv` ở trang **Import bán hàng** → Preview → Xác nhận. | Preview trả `can_confirm = true`. Confirm trả `200`: lưu các dòng vào `sales_records` (kèm `unit_price`, `unit_cost` từ bảng `products` nếu cần) và ghi lịch sử `import_type = 'SALES'` vào `data_imports`. |
| **TC-07.2** | File bán hàng có cả dòng hợp lệ và lỗi | Tải file bán hàng có mã SP sai, ngày sai định dạng hoặc số lượng ≤ 0 cùng các dòng hợp lệ. | Preview liệt kê từng dòng lỗi + lý do; nếu còn dòng hợp lệ, confirm chỉ lưu dòng hợp lệ và ghi `PARTIAL_SUCCESS` cùng `import_errors`. Nếu 0 dòng hợp lệ, không ghi vào `sales_records` và khóa xác nhận. |
| **TC-IMPORT-SALES-09** | Chặn import lại file bán hàng đã lưu | Tải lại đúng file đã import thành công cho cùng chi nhánh; thử xác nhận lại từ một preview còn hiệu lực. | Preview/confirm trả thông báo `File đã được import`, không cho xác nhận và `sales_records` không đổi. File hash của import `FAILED`, loại khác hoặc chi nhánh khác không chặn lần thử. |

### UC-04 & UC-08: Lịch sử Import Nhập hàng & Bán hàng (`GET /api/imports/history`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-04.1** | Xem danh sách lịch sử import | Vào trang **Lịch sử import**, kiểm tra thứ tự và dữ liệu. | API `GET /api/imports/history` trả `200`. Danh sách sắp xếp mới nhất trước, phân biệt rõ loại `STORAGE` (Nhập hàng) và `SALES` (Bán hàng). |
| **TC-04.2** | Lọc theo loại / thời gian / trạng thái | Chọn bộ lọc loại import, khoảng ngày hoặc trạng thái. | Danh sách lọc chính xác theo tiêu chí; nếu không có kết quả hiển thị Empty State rõ ràng. |
| **TC-04.3** | Xem chi tiết lần import | Bấm vào 1 dòng lịch sử import để mở chi tiết. | Hiển thị đầy đủ tên file, thời gian, người import, tổng dòng, hợp lệ, lỗi và chi tiết lỗi (nếu có). |

---

## 4. Batch 3 — Theo dõi Tồn kho, Chi tiết Lô & Cảnh báo

### UC-05 & UC-14: Theo dõi Tồn kho Chi nhánh & Toàn chuỗi
| ID | UC | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-05.1** | UC-05 | Xem tồn kho chi nhánh | `BRANCH_OWNER` vào trang **Tồn kho**. | API `GET /api/inventory/branch` trả `200`, hiển thị tổng `qty_remaining` theo từng sản phẩm của riêng chi nhánh, kèm tìm kiếm và lọc nhóm hàng. |
| **TC-05.2** | UC-05 | Xem chi tiết các lô trong Drawer | Bấm vào 1 dòng sản phẩm trên bảng tồn kho. | Gọi `GET /api/inventory/products/{id}/lots`, mở Drawer hiển thị danh sách lô (mã lô, ngày nhập, hạn sử dụng, số lượng còn, trạng thái cận hạn). |
| **TC-05.3** | Mở rộng | Cập nhật ngưỡng cảnh báo tùy chỉnh | Trong Drawer sản phẩm, đổi `min_stock_threshold` và `expiry_warning_days` → bấm **Lưu cấu hình**. | Gọi `PATCH /api/inventory/settings/{productId}` trả `200`, lưu vào `branch_product_settings` (MySQL) và tự động làm mới bảng tồn kho/cảnh báo. |
| **TC-14.1** | UC-14 | Xem tồn kho toàn chuỗi & lọc chi nhánh | `CHAIN_MANAGER` vào trang **Tồn kho toàn chuỗi**, thử chọn từng chi nhánh hoặc "Toàn chuỗi". | API `GET /api/inventory/chain` trả `200`, tổng hợp tồn kho toàn chuỗi hoặc lọc đúng chi nhánh đã chọn. |

### UC-06 & UC-15: Cảnh báo Tồn thấp & Sắp hết hạn
| ID | UC | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-06.1** | UC-06 | Xem cảnh báo chi nhánh | `BRANCH_OWNER` vào trang **Cảnh báo tồn kho**, chuyển qua lại 2 tab **Tồn thấp** và **Sắp hết hạn**. | API `GET /api/inventory/branch/alerts` trả `200`. Hiển thị đúng sản phẩm có tổng tồn ≤ ngưỡng tối thiểu và các lô có hạn sử dụng trong ngưỡng cảnh báo. |
| **TC-06.2** | UC-06 | Mở Drawer sửa ngưỡng ngay từ trang cảnh báo | Bấm vào 1 dòng cảnh báo để mở Drawer, hạ/tăng ngưỡng cảnh báo và lưu. | Trang cảnh báo tự động tải lại và cập nhật số lượng cảnh báo theo ngưỡng mới. |
| **TC-15.1** | UC-15 | Xem cảnh báo toàn chuỗi | `CHAIN_MANAGER` vào trang **Cảnh báo toàn chuỗi**, lọc theo từng chi nhánh. | API `GET /api/inventory/chain/alerts` trả `200`, tổng hợp đầy đủ cảnh báo của các chi nhánh đang `ACTIVE`. |

---

## 5. Batch 4 — Dashboard & Báo cáo Phân tích Kinh doanh

### UC-09 & UC-20: Dashboard Chi nhánh & Dashboard Điều hành Toàn chuỗi
| ID | UC | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- | :--- |
| **TC-09.1** | UC-09 | Xem Dashboard Chi nhánh | `BRANCH_OWNER` vào **Tổng quan**. | Gọi đồng thời `GET /api/analytics/branch/revenue` và `GET /api/inventory/branch/alerts`. Hiển thị 5 KPI (Doanh thu, Sản lượng, Lợi nhuận gộp + % so với kỳ trước, Tổng tồn kho, Tổng cảnh báo), biểu đồ doanh thu theo ngày, cơ cấu nhóm hàng, Top 5 bán chạy & Top 5 bán chậm. |
| **TC-09.2** | UC-09 | Lọc nhanh 7/30/90 ngày, nhóm hàng, sản phẩm | Bấm nút **7 ngày / 30 ngày / 90 ngày** hoặc chọn nhóm hàng / sản phẩm → bấm **Áp dụng bộ lọc**. | Số liệu KPI, biểu đồ và bảng Top 5 cập nhật theo đúng dữ liệu MySQL trong khoảng lọc. |
| **TC-09.3** | UC-09 | Khoảng thời gian không hợp lệ / không có bán hàng | Chọn `Từ ngày > Đến ngày` → kiểm tra báo lỗi; chọn khoảng ngày không có giao dịch → kiểm tra hiển thị. | Ngày sai hiện banner lỗi; khoảng không có giao dịch vẫn hiển thị tồn kho & cảnh báo thật, vùng biểu đồ hiển thị Empty State (không hiển thị số liệu giả). |
| **TC-20.1** | UC-20 | Xem Dashboard Toàn chuỗi | `CHAIN_MANAGER` vào **Tổng quan toàn chuỗi**. | Gọi `GET /api/analytics/chain/revenue` và `GET /api/inventory/chain/alerts`. Hiển thị thêm biểu đồ **Doanh thu theo chi nhánh** và danh sách **Cảnh báo theo từng chi nhánh**. |

### UC-16: Báo cáo Doanh thu Chuỗi & Chi nhánh (`GET /api/analytics/chain/revenue`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-16.1** | Xem doanh thu toàn chuỗi theo chu kỳ gộp | `CHAIN_MANAGER` vào **Doanh thu chuỗi**, đổi chu kỳ **Theo ngày / Theo tháng / Theo quý / Theo năm** → bấm **Xem báo cáo**. | Biểu đồ (Line cho ngày, Bar cho tháng/quý/năm) và bảng số liệu chi tiết (có phân trang) tổng hợp chính xác Doanh thu, Sản lượng, Lợi nhuận gộp và Biên lợi nhuận %. |
| **TC-16.2** | Lọc riêng 1 chi nhánh | Chọn 1 chi nhánh ở ô **Phạm vi** → bấm **Xem báo cáo**. | API truyền `branch_id`, chỉ tính doanh thu & lợi nhuận của chi nhánh đó. |

### UC-17: Doanh thu theo Sản phẩm & Nhóm hàng (`GET /api/analytics/chain/products`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-17.1** | Phân tích theo sản phẩm & theo nhóm hàng | Vào **Doanh thu theo sản phẩm**, chuyển qua lại 2 tab **Theo sản phẩm** và **Theo nhóm hàng**. | Hiển thị đúng KPI tổng, biểu đồ cột và bảng tỷ trọng (%) từ MySQL. Bấm dòng sản phẩm mở Drawer xem lô tồn kho. |
| **TC-17.2** | Lọc theo chi nhánh và nhóm hàng | Chọn chi nhánh + nhóm hàng + khoảng ngày → bấm **Lọc dữ liệu**. | Số liệu cập nhật chính xác theo bộ lọc; nếu không có giao dịch hiển thị Empty State. |

### UC-18: Phân tích Sức bán FAST / MEDIUM / SLOW (`GET /api/analytics/performance`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-18.1** | Xếp hạng sức bán & phân loại | Vào **Phân tích sức bán**, chọn khoảng ngày và bấm **Phân tích**. | API tính chính xác tổng bán, TB/ngày, số ngày tồn kho, ngày từ lần bán cuối, Sell-through % và gắn nhãn **Bán chạy (`FAST`) / Bình thường (`MEDIUM`) / Bán chậm (`SLOW`)**. |
| **TC-18.2** | Tìm kiếm & lọc theo phân loại | Nhập mã/tên SP vào ô tìm kiếm và lọc `Bán chạy` / `Bán chậm`. | Bảng lọc ngay theo điều kiện; bấm dòng sản phẩm mở Drawer xem lô tồn kho. |

### UC-19: So sánh Chi nhánh (`POST /api/analytics/chain/compare-branches`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-19.1** | So sánh từ 2 chi nhánh trở lên | Vào **So sánh chi nhánh**, tích chọn ≥ 2 chi nhánh, chọn khoảng ngày → bấm **So sánh chi nhánh**. | Hiển thị KPI tổng nhóm, biểu đồ cột đối chiếu Doanh thu & Lợi nhuận, bảng số liệu (đánh dấu rõ chi nhánh "Chưa có dữ liệu" nếu không có giao dịch) và khối tóm tắt nhận định từ số liệu thực. |
| **TC-19.2** | Chọn 0 hoặc 1 chi nhánh | Bỏ tích tất cả hoặc chỉ chọn một chi nhánh → bấm **So sánh chi nhánh**. | 0 chi nhánh hiển thị `"Vui lòng chọn ít nhất một chi nhánh để so sánh"`; 1 chi nhánh vẫn xem được, tỷ trọng là 100% nếu có doanh thu. |

### UC-21: So sánh Hai Giai đoạn (`POST /api/analytics/compare-periods`)
| ID | Trường hợp kiểm thử | Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-21.1** | Đối chiếu Giai đoạn A và Giai đoạn B | Vào **So sánh hai giai đoạn**, chọn phạm vi (Toàn chuỗi hoặc 1 chi nhánh), nhập 2 khoảng ngày khác nhau → bấm **So sánh**. | Hiển thị 3 thẻ KPI tăng trưởng, bảng đối chiếu chênh lệch tuyệt đối `(B - A)` và phần trăm `(%)`, cùng biểu đồ cột so sánh Doanh thu & Lợi nhuận gộp. |
| **TC-21.2** | Giai đoạn không hợp lệ hoặc trùng nhau | Chọn hai kỳ trùng nhau hoặc nhập `Từ ngày > Đến ngày`. | Hai kỳ trùng nhau được so sánh bình thường, chênh lệch bằng 0; ngày sai hoặc bỏ trống bị báo lỗi `"Giai đoạn so sánh không hợp lệ"`. |


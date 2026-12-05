# S_Market — Nền Tảng Quản Lý Chuỗi Cửa Hàng & Hoạch Định Nhập Hàng Bằng AI

Hệ thống hỗ trợ quản lý chuỗi bán lẻ đa chi nhánh (**26/26 Use Cases** hoàn thiện full-stack), kiểm soát tồn kho theo lô / hạn sử dụng, phân tích doanh thu, dự báo nhu cầu tiêu thụ bằng Machine Learning (`scikit-learn`) và đề xuất kế hoạch nhập hàng thông minh kèm giải thích từ **Google Gemini AI**.

---

## 1. Yêu Cầu Môi Trường (System Requirements)

- **PHP**: 8.2+ (có extensions: `pdo_mysql`, `mbstring`, `openssl`, `curl`)
- **Composer**: 2.x
- **Node.js**: v18+ (khuyến nghị v20+) & **NPM**: v9+
- **Python**: 3.10+ (khuyến nghị 3.11–3.13, phục vụ huấn luyện & dự báo AI ở `ml_service/`)
- **XAMPP / MySQL**: Port mặc định `3306`

---

## 2. Hướng Dẫn Cài Đặt & Chạy Dự Án Từng Bước

### Bước 1: Clone (hoặc kéo code mới nhất) về máy
- Nếu clone lần đầu:
  ```bash
  git clone https://github.com/Lamalee/SMSystem.git
  cd SMSystem
  ```
- Nếu đã clone trước đó và muốn cập nhật code + seed mới nhất:
  ```bash
  git pull origin main
  ```

---

### Bước 2: Thiết lập Backend & Database (Laravel + MySQL)

1. **Khởi động MySQL trên XAMPP & tạo Database trống:**
   - Mở **XAMPP Control Panel** → bấm **Start** tại mục **MySQL** (cổng `3306`).
   - Mở phpMyAdmin (`http://localhost/phpmyadmin`) → tạo database tên **`s_market`** (bảng mã `utf8mb4_unicode_ci`).

2. **Cài đặt thư viện PHP:**
   ```powershell
   cd backend
   composer install
   ```

3. **Tạo và cấu hình file môi trường `backend/.env`:**
   ```powershell
   copy .env.example .env
   php artisan key:generate
   ```
   Mở file `backend/.env` và kiểm tra 2 nhóm cấu hình sau:
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=s_market
   DB_USERNAME=root
   DB_PASSWORD=

   # Tùy chọn: dán API key miễn phí lấy từ https://aistudio.google.com/apikey
   # Nếu để trống, chức năng đề xuất nhập hàng vẫn chạy bình thường bằng tóm tắt tự động (fallback).
   GEMINI_API_KEY=
   GEMINI_MODEL=gemini-flash-lite-latest
   ```

4. **Tạo bảng (Migrations) & nạp dữ liệu mẫu mới nhất (Seeders):**
   ```powershell
   php artisan migrate
   php artisan db:seed
   ```
   - `php artisan migrate`: Tạo/cập nhật toàn bộ cấu trúc bảng (bao gồm bảng `session` lưu phiên đăng nhập Sanctum), **không xóa dữ liệu cũ**.
   - `php artisan db:seed`: Tự động chạy đầy đủ 3 tầng seeder an toàn (idempotent, chạy lại không tạo trùng):
     - Dữ liệu nền tảng: 4 chi nhánh, 5 danh mục, 12 sản phẩm, 5 tài khoản mẫu.
     - `DemoOperationalDataSeeder`: Lô tồn kho đủ mọi trạng thái (quá hạn, cận hạn `<= 7d`, tồn thấp, hết hàng) & lịch sử import.
     - `RealisticDailySalesSeeder`: **60 ngày dữ liệu bán hàng liên tục theo ngày** cho 4 chi nhánh đang hoạt động (phục vụ huấn luyện & dự báo AI đạt độ chính xác cao).

5. **Khởi chạy Server Backend API (Terminal 1):**
   ```powershell
   php artisan serve --port=8000
   ```
   *Backend API chạy tại: `http://127.0.0.1:8000`*

---

### Bước 3: Thiết lập Môi Trường Python AI (`ml_service/`)

Mở cửa sổ Terminal mới tại thư mục gốc dự án rồi cài môi trường ảo Python cho chức năng huấn luyện (UC-26) & dự báo nhu cầu (UC-22):

```powershell
cd ml_service
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
```
*(Gồm các thư viện: `pandas`, `scikit-learn`, `joblib`, `numpy`, `scipy`.)*

---

### Bước 4: Thiết lập & Chạy Frontend (Vite + Vanilla JS)

Mở cửa sổ Terminal mới tại thư mục gốc dự án (Terminal 2):

1. **Cài đặt thư viện Node.js:**
   ```powershell
   npm install
   ```

2. **Khởi chạy Frontend Development Server:**
   ```powershell
   npm run dev
   ```
   *Frontend chạy tại: `http://localhost:3000`*

---

### Bước 5: Kích Hoạt Mô Hình AI Lần Đầu Trên Máy Mới

Vì file mô hình đã huấn luyện (`.joblib` nằm trong `backend/storage/app/models/`) không được đẩy lên GitHub, sau khi cài xong trên máy mới bạn chỉ cần làm 1 lần duy nhất (~3 giây):

1. Mở trình duyệt truy cập `http://localhost:3000` → đăng nhập tài khoản Quản lý chuỗi **`quanly` / `123456`**.
2. Vào menu **AI Dự báo & Đề xuất → Huấn luyện lại mô hình AI**.
3. Bấm **Bắt đầu huấn luyện** → chờ hệ thống hoàn tất đánh giá (`R²`, `MAE`, `RMSE`, `MAPE`) → bấm **Lưu và kích hoạt**.
4. Từ lúc này toàn bộ chức năng **Dự báo nhu cầu (UC-22)**, **Lịch sử dự báo (UC-25)**, **So sánh thực tế (UC-24)**, **Đề xuất nhập hàng + Gemini AI (UC-23)** và **Xem đề xuất chi nhánh (UC-10)** đều sẵn sàng hoạt động.

---

## 3. Tài Khoản Mặc Định Đăng Nhập Hệ Thống

| Vai trò | Tên đăng nhập | Mật khẩu | Phạm vi quyền hạn |
|---|---|---|---|
| **Quản lý chuỗi cửa hàng** | `quanly` | `123456` | Toàn quyền 4 chi nhánh, tài khoản, doanh thu chuỗi, AI dự báo & đề xuất |
| **Chủ chi nhánh (Quận 1)** | `chunhanh` | `123456` | Import, tồn kho, cảnh báo, doanh thu & xem đề xuất nhập hàng CN Quận 1 |
| **Chủ chi nhánh (Quận 3)** | `chinhanh2` | `123456` | Quản lý vận hành riêng Chi nhánh Quận 3 |
| **Chủ chi nhánh (Thủ Đức)** | `chinhanh3` | `123456` | Quản lý vận hành riêng Chi nhánh Thủ Đức |
| **Tài khoản bị khóa (Test)** | `chinhanh4_khoa` | `123456` | Bị từ chối đăng nhập (phục vụ kiểm thử bảo mật UC-01/UC-13) |

---

## 4. Chạy Kiểm Thử Tự Động (Automated Tests)

Hệ thống tích hợp bộ **42 Test Cases tự động** kiểm thử đầy đủ cả 5 đợt (Xác thực & bảng `session`, Quản lý tài khoản/chi nhánh, Import, Tồn kho & Cảnh báo, Doanh thu & Dashboard, Huấn luyện AI, Dự báo, Lịch sử, Kiểm chứng, Đề xuất nhập hàng & cô lập chi nhánh):

```powershell
cd backend
php artisan test
```

**Kết quả mong đợi:** Tất cả **42/42 tests (286 assertions)** hiển thị nhãn xanh **PASS**.

---

## 5. Cấu Trúc Thư Mục Dự Án

```text
S_Market/
├── backend/                         # Backend Laravel API & Business Logic
│   ├── app/
│   │   ├── Http/Controllers/Api/    # Đồng bộ 1-1 theo sơ đồ tuần tự:
│   │   │                            # AuthController, UserController, BranchController,
│   │   │                            # NhapHangController, BanHangController,
│   │   │                            # TonKhoChiNhanhController, CanhBaoTonKhoController, TonKhoToanChuoiController,
│   │   │                            # DoanhThuController, PhanTichDashboardController,
│   │   │                            # DuBaoAIController, DeXuatNhapHangController, ChienLuocChiNhanhController
│   │   ├── Models/                  # Eloquent Models (User, SessionToken -> bảng session, Branch, Product, Storage, SalesRecord, Forecast, ReplenishmentProposal,...)
│   │   ├── Repositories/            # UserRepository
│   │   └── Services/                # AuthService, UserService, ImportService, InventoryService, AnalyticsService, ModelTrainingService, ForecastService, ReplenishmentService
│   ├── database/
│   │   ├── migrations/              # Toàn bộ migrations chuẩn hóa 3NF (kể cả đổi personal_access_tokens -> session)
│   │   └── seeders/                 # DatabaseSeeder, DemoOperationalDataSeeder, RealisticDailySalesSeeder
│   ├── routes/api.php               # Hợp đồng API Sanctum & phân quyền Role Middlewares
│   └── tests/Feature/               # Bộ 42 automated feature test cases
│
├── ml_service/                      # Dịch vụ Machine Learning Python (scikit-learn + joblib)
│   ├── requirements.txt             # Danh sách thư viện Python
│   ├── train.py                     # UC-26: Huấn luyện RandomForestRegressor + Zero-filling + lưu .joblib
│   └── forecast.py                  # UC-22: Nạp .joblib, dự báo cuốn chiếu DAILY / WEEKLY / MONTHLY
│
├── src/                             # Mã nguồn Frontend
│   ├── assets/
│   │   ├── css/style.css            # Design System (dashboard-design, sidebar/header nâng cấp, dark mode)
│   │   └── js/
│   │       ├── app.js               # Shell, xác thực Bearer token, sidebar, header, bell notifications
│   │       ├── data.js              # Tiện ích định dạng nền tảng
│   │       └── pages.js             # Giao diện đầy đủ 21 màn hình kết nối 100% API thật
│   └── pages/
│       ├── branch/                  # Giao diện Chủ chi nhánh (7 trang)
│       └── chain/                   # Giao diện Quản lý chuỗi (14 trang)
│
├── docs/                            # Tài liệu phân tích, kiến trúc, kiểm thử & biểu mẫu CSV
├── index.html                       # Trang chủ giới thiệu nền tảng S_Market
├── login.html                       # Trang đăng nhập
├── package.json                     # Scripts & cấu hình Vite
└── README.md                        # Hướng dẫn triển khai dự án
```

---

## 6. Lệnh Đóng Gói (Production Build)
```bash
npm run build
```
Sản phẩm đóng gói tĩnh sẽ được tạo trong thư mục `dist/`.

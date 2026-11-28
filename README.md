# S_Market — Nền Tảng Quản Lý Chuỗi Cửa Hàng & Hoạch Định Nhập Hàng Bằng AI

Hệ thống hỗ trợ quản lý chuỗi bán lẻ đa chi nhánh, kiểm soát tồn kho theo lô / hạn sử dụng, phân tích doanh thu và đề xuất kế hoạch nhập hàng thông minh bằng mô hình AI.

---

## 1. Yêu Cầu Môi Trường (System Requirements)

- **PHP**: 8.2+ (có extensions: `pdo_mysql`, `mbstring`, `openssl`, `curl`)
- **Composer**: 2.x
- **Node.js**: v18+ (khuyến nghị v20+) & **NPM**: v9+
- **XAMPP / MySQL**: Port mặc định `3306`

---

## 2. Hướng Dẫn Cài Đặt & Chạy Dự Án (Dành Cho Thành Viên Nhóm)

### Bước 1: Clone mã nguồn về máy
```bash
git clone https://github.com/Lamalee/SMSystem.git
cd SMSystem
```

---

### Bước 2: Thiết lập Backend (Laravel Framework)

1. **Khởi động MySQL trên XAMPP:**
   - Mở ứng dụng **XAMPP Control Panel** và bấm **Start** tại mục **MySQL** (cổng 3306).

2. **Cài đặt dependencies PHP:**
   ```bash
   cd backend
   composer install
   ```

3. **Cấu hình file môi trường `.env`:**
   ```bash
   cp .env.example .env
   php artisan key:generate
   ```
   *(Kiểm tra các thông số kết nối CSDL trong file `backend/.env`: `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE=s_market`, `DB_USERNAME=root`, `DB_PASSWORD=`)*.

4. **Tạo Database và khởi tạo dữ liệu mẫu (Migrations & Seeders):**
   ```bash
   # Tạo database s_market trên MySQL (nếu chưa có)
   # Sau đó chạy migrations và seed tài khoản mặc định:
   php artisan migrate --seed
   ```

5. **Khởi chạy Server Backend API:**
   ```bash
   php artisan serve --port=8000
   ```
   *Backend API sẽ chạy tại: `http://127.0.0.1:8000`*

---

### Bước 3: Thiết lập Frontend (Vite & Vanilla JS)

Mở một cửa sổ Terminal mới tại thư mục gốc của dự án (`s_market/`):

1. **Cài đặt dependencies Node.js:**
   ```bash
   npm install
   ```

2. **Khởi chạy Frontend Development Server:**
   ```bash
   npm run dev
   ```
   *Frontend sẽ chạy tại: `http://localhost:3000`*

3. **Truy cập ứng dụng:**
   - Mở trình duyệt truy cập: `http://localhost:3000`
   - Bấm **"Đăng nhập"** để vào hệ thống.

---

## 3. Tài Khoản Mặc Định Đăng Nhập Hệ Thống

| Vai trò | Tên đăng nhập | Mật khẩu | Phạm vi quyền hạn |
|---|---|---|---|
| **Chủ chi nhánh (Quận 1)** | `chunhanh` | `123456` | Quản lý kho, cảnh báo date, doanh thu Chi nhánh Quận 1 |
| **Quản lý chuỗi cửa hàng** | `quanly` | `123456` | Toàn quyền quản lý 4 chi nhánh, tài khoản, doanh thu chuỗi |
| **Tài khoản bị khóa (Test)** | `chinhanh4_khoa` | `123456` | Bị từ chối truy cập (phục vụ kiểm thử bảo mật) |

---

## 4. Chạy Kiểm Thử Tự Động (Automated Tests)

Hệ thống đã xây dựng sẵn bộ **29 Test Cases tự động** kiểm thử toàn bộ API từ Xác thực, Import, Tồn kho, Cảnh báo, Doanh thu đến Quản lý Chi nhánh:

```bash
cd backend
php artisan test
```

**Kết quả mong đợi:** Tất cả **29/29 tests (139 assertions)** đều hiển thị nhãn xanh **PASS** (100% thành công).

---

## 5. Cấu Trúc Thư Mục Dự Án

```text
S_Market/
├── backend/                         # Backend Laravel API & Business Logic
│   ├── app/
│   │   ├── Http/Controllers/Api/    # AuthController, UserController, BranchController, ImportController, InventoryController, AnalyticsController
│   │   ├── Models/                  # 16 Eloquent Models (Branch, Product, Storage, SalesRecord, User,...)
│   │   ├── Repositories/            # UserRepository
│   │   └── Services/                # AuthService, UserService, ImportService, InventoryService, AnalyticsService
│   ├── database/
│   │   ├── migrations/              # 17 migrations kiến trúc CSDL chuẩn hóa
│   │   └── seeders/                 # DatabaseSeeder (tài khoản, danh mục, sản phẩm, chi nhánh)
│   ├── routes/api.php               # Hợp đồng API Sanctum & Role Middlewares
│   └── tests/Feature/               # Bộ 29 automated feature test cases
│
├── src/                             # Mã nguồn Frontend
│   ├── assets/
│   │   ├── css/style.css            # Design System (dashboard-design, animations, dark mode)
│   │   └── js/
│   │       ├── app.js               # Shell, navigation, sidebar toggle, logo, bell notifications
│   │       ├── data.js              # Cấu hình dữ liệu nền tảng
│   │       └── pages.js             # Bộ điều khiển render cho 21 màn hình chức năng
│   └── pages/
│       ├── branch/                  # Giao diện Chủ chi nhánh (7 trang)
│       └── chain/                   # Giao diện Quản lý chuỗi (14 trang)
│
├── docs/                            # Tài liệu phân tích và nghiệp vụ
│   ├── requirements/                # 01_PROJECT_OVERVIEW, 03_REQUIREMENTS_AND_WORKFLOWS
│   ├── database/
│   │   ├── import_templates/        # File CSV mẫu chuẩn (test_nhap_kho, test_ban_hang)
│   │   └── CSV_IMPORT_SPECIFICATION.md
│   └── development/
│       ├── 09_TASKS.md              # Bảng tiến độ 26 Use Cases (Đã xong 20/26)
│       ├── NOTE_PENDING_USECASES_BATCH_5.md # Danh sách 6 Use Case AI còn lại
│       ├── TEST_CASES_BATCH_2_AND_3.md      # Hướng dẫn test Đợt 2 & 3 theo từng Role
│       └── TEST_CASES_BATCH_4.md            # Hướng dẫn test Đợt 4 theo từng Role
│
├── index.html                       # Trang chủ giới thiệu nền tảng S_Market
├── login.html                       # Trang đăng nhập chuẩn hóa tối giản
├── package.json                     # Scripts & cấu hình Vite
└── README.md                        # Hướng dẫn triển khai dự án
```

---

## 6. Lệnh Đóng Gói (Production Build)
```bash
npm run build
```
Sản phẩm đóng gói tĩnh sẽ được tạo trong thư mục `dist/`.

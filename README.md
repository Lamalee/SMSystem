# S_Market — Nền Tảng Quản Lý Chuỗi Cửa Hàng & Hoạch Định Nhập Hàng Bằng AI

Hệ thống hỗ trợ quản lý chuỗi bán lẻ đa chi nhánh, kiểm soát tồn kho theo lô / hạn sử dụng, phân tích doanh thu và đề xuất kế hoạch nhập hàng thông minh bằng mô hình AI.

---

## 1. Cấu Trúc Dự Án (Project Structure)

```text
S_Market/
├── src/
│   ├── assets/
│   │   ├── css/
│   │   │   └── style.css            # Hệ thống CSS design system & dark mode
│   │   └── js/
│   │       ├── app.js               # Shell, navigation, auth helper, chart helpers
│   │       ├── data.js              # Mock database & seed data ban đầu
│   │       └── pages.js             # Bộ điều khiển render cho 21 màn hình
│   └── pages/
│       ├── branch/                  # Giao diện dành cho Chủ chi nhánh (7 trang)
│       │   ├── alerts.html          # Cảnh báo tồn kho / cận date
│       │   ├── dashboard.html       # Tổng quan chi nhánh
│       │   ├── import-history.html  # Lịch sử import dữ liệu
│       │   ├── import-sales.html    # Import giao dịch bán lẻ
│       │   ├── import-storage.html  # Import nhập kho theo lô
│       │   ├── inventory.html       # Quản lý tồn kho theo hạn sử dụng
│       │   └── replenishment.html  # Đề xuất nhập hàng AI
│       └── chain/                   # Giao diện dành cho Quản lý chuỗi (14 trang)
│           ├── alerts.html          # Cảnh báo toàn chuỗi
│           ├── compare-branches.html# So sánh chỉ số giữa các chi nhánh
│           ├── compare-periods.html # So sánh doanh thu theo kỳ
│           ├── dashboard.html       # Tổng quan toàn chuỗi
│           ├── forecast-compare.html# Đối chiếu dự báo vs thực tế
│           ├── forecast-history.html# Lịch sử dự báo nhu cầu
│           ├── forecast.html        # Khởi tạo mô hình dự báo AI
│           ├── inventory.html       # Tồn kho hợp nhất toàn chuỗi
│           ├── model-training.html  # Huấn luyện & đánh giá model
│           ├── product-revenue.html # Doanh thu theo sản phẩm & nhóm
│           ├── replenishment.html  # Kế hoạch điều chuyển / nhập hàng
│           ├── revenue.html         # Báo cáo doanh thu chuỗi
│           ├── sales-performance.html# Phân tích hàng bán chạy / chậm
│           └── users.html           # Quản lý tài khoản chủ chi nhánh
│
├── public/
│   └── assets/                      # Tài nguyên tĩnh phục vụ trực tiếp
│
├── docs/                            # Tài liệu phân tích và kiến trúc hệ thống
│   ├── requirements/                # Yêu cầu bài toán & ca sử dụng
│   │   ├── 01_PROJECT_OVERVIEW.md
│   │   └── 03_REQUIREMENTS_AND_WORKFLOWS.md
│   ├── architecture/                # Kiến trúc hệ thống & hợp đồng API
│   │   ├── 02_TECH_STACK_AND_DECISIONS.md
│   │   └── 05_API_CONTRACT.md
│   ├── database/                    # Thiết kế dữ liệu MySQL
│   │   └── 04_DATABASE_DESIGN.md
│   ├── ui-ux/                       # Hướng dẫn thiết kế giao diện
│   │   └── 06_UI_UX_GUIDELINES.md
│   └── development/                 # Quy chuẩn lập trình & lộ trình
│       ├── 07_CODING_AND_SECURITY_RULES.md
│       ├── 08_IMPLEMENTATION_ROADMAP.md
│       ├── 09_TASKS.md
│       └── 10_AGENT_SKILLS.md
│
├── .env.example                     # Mẫu cấu hình môi trường
├── .gitignore                       # Cấu hình bỏ qua tệp tin Git
├── AGENTS.md                        # Quy tắc bắt buộc cho AI coding agents
├── index.html                       # Trang đăng nhập & điều hướng chính
├── package.json                     # Quản lý thư viện và script
├── tsconfig.json                    # Cấu hình TypeScript
└── vite.config.ts                   # Cấu hình đóng gói Vite
```

---

## 2. Hướng Dẫn Cài Đặt & Khởi Chạy

### Yêu Cầu Môi Trường
- **Node.js**: v18+ (khuyến nghị v20+)
- **NPM**: v9+
- **XAMPP / MySQL**: Phục vụ giai đoạn triển khai cơ sở dữ liệu tiếp theo

### Cài Đặt Thư Viện
```bash
npm install
```

### Chạy Bản Phát Triển (Development Server)
```bash
npm run dev
```
Truy cập ứng dụng tại `http://localhost:3000`.

### Đóng Gói Ứng Dụng (Production Build)
```bash
npm run build
```
Kết quả build được tạo trong thư mục `dist/`.

---

## 3. Tài Khoản Thử Nghiệm (Demo Accounts)

Hệ thống tích hợp sẵn nút bấm điền nhanh tài khoản tại trang đăng nhập:

| Vai trò | Tên đăng nhập | Mật khẩu | Phạm vi truy cập |
|---|---|---|---|
| **Chủ chi nhánh** | `chunhanh` | `123456` | Chi nhánh Quận 1 (dữ liệu theo chi nhánh) |
| **Quản lý chuỗi** | `quanly` | `123456` | Toàn bộ 4 chi nhánh trong hệ thống |

---

## 4. Quy Tắc Phát Triển Dành Cho Lập Trình Viên & AI Agents

Trước khi thực hiện bất kỳ chỉnh sửa nào trên mã nguồn, vui lòng đọc kỹ:
1. `AGENTS.md`: Nguyên tắc và ràng buộc bất biến (Audit trước, không rewrite toàn bộ, bảo vệ an toàn dữ liệu).
2. `docs/requirements/01_PROJECT_OVERVIEW.md` & `docs/requirements/03_REQUIREMENTS_AND_WORKFLOWS.md`: Nghiệp vụ cốt lõi.
3. `docs/architecture/02_TECH_STACK_AND_DECISIONS.md`: Định hướng kiến trúc backend và phân tầng.
4. `docs/database/04_DATABASE_DESIGN.md`: Thiết kế database logic.
5. `docs/development/08_IMPLEMENTATION_ROADMAP.md`: Thứ tự thực hiện các giai đoạn tiếp theo.

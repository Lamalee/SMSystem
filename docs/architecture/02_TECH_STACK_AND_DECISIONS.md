# 02 — Tech Stack & Architecture Decisions

## 1. Công nghệ có trong báo cáo gốc
- Frontend: HTML, CSS, JavaScript.
- Backend: PHP.
- Database: MySQL (hoặc hệ quản trị SQL khác do nhóm lựa chọn).
- Data/ML: Python, Pandas, scikit-learn.
- Visualization: thư viện JS, ví dụ Chart.js.
- Có thể dùng Gemini API để hỗ trợ giải thích kết quả nếu cần.
- Công cụ: GitHub, Trello, VS Code, PyCharm.

## 2. Đề xuất kỹ thuật để vibecode (cần nhóm xác nhận)
| Lớp | Đề xuất | Lý do |
|---|---|---|
| Frontend | HTML/CSS/JavaScript trước; có thể dùng Tailwind CSS | Giữ gần công nghệ gốc, giảm độ phức tạp |
| Backend | PHP 8 + Laravel | Routing, validation, auth, ORM và migration có sẵn |
| Database | MySQL/MariaDB trong XAMPP | Đúng môi trường người dùng đang có |
| ORM/Migration | Eloquent + Laravel Migrations | Schema được quản lý bằng code và lịch sử migration |
| Charts | Chart.js | Được nêu trong báo cáo |
| ML service | Python + Pandas + scikit-learn | Phù hợp phạm vi ML trong báo cáo |
| API giữa PHP và Python | HTTP REST nội bộ | Tách nghiệp vụ web khỏi pipeline ML |

**Quan trọng:** Laravel là đề xuất bổ sung, không phải công nghệ đã ghi trong báo cáo. Nếu nhóm bắt buộc PHP thuần, có thể dùng Phinx để quản lý migration; không nên tự viết cơ chế ALTER TABLE tùy tiện.

## 3. Sơ đồ kiến trúc đề xuất
```text
Browser
  └── Frontend (HTML/CSS/JS + Tailwind nếu chọn)
       └── HTTP request
            └── PHP Laravel Backend
                 ├── Authentication & Authorization
                 ├── Business Services
                 ├── Import/Validation Services
                 ├── Dashboard/Analytics Services
                 ├── MySQL via Eloquent
                 └── Internal HTTP API
                      └── Python ML Service
                           ├── Data preparation
                           ├── Forecast model
                           ├── Evaluation
                           └── Model version artifacts
```

## 4. XAMPP và migration
- Bật Apache và MySQL trong XAMPP.
- Tạo database rỗng trong phpMyAdmin, ví dụ `s_market`.
- Cấu hình `.env` của Laravel trỏ đến `127.0.0.1`, port MySQL thực tế, database `s_market`.
- Tạo migration trong source code.
- Chạy `php artisan migrate` để áp dụng thay đổi.
- Xem bảng trong phpMyAdmin.
- Không dùng `migrate:fresh` hoặc `migrate:refresh` với dữ liệu cần giữ.

Ví dụ `.env` (giá trị minh họa; kiểm tra port/mật khẩu máy thực tế):
```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=s_market
DB_USERNAME=root
DB_PASSWORD=
```

## 5. Các quyết định cần xác nhận
- PHP thuần hay Laravel?
- XAMPP đang dùng MySQL hay MariaDB, phiên bản và port nào?
- Frontend thuần HTML/JS hay framework?
- Có cần triển khai trên hosting shared PHP hay VPS?
- Dữ liệu bán hàng import có định dạng chuẩn chung chưa?

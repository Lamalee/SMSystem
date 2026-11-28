# 10 — Agent Skills cho S_Market

Mục tiêu: chỉ chọn một repository cho mỗi nhóm nhiệm vụ, hạn chế skill trùng lặp.

## 1. Dashboard UI/UX — cài riêng
Repository: https://github.com/valewnrt/design-skills
Skill: `dashboard-design`

```bash
npx skills add valewnrt/design-skills --skill dashboard-design
```

Dùng để audit và cải tiến dashboard hiện có: sidebar, KPI, data tables, charts, filters, modals, empty/loading/error states và design system.

## 2. Backend Laravel/PHP — cài riêng
Repository: https://github.com/AsyrafHussin/agent-skills
Skill: `laravel-best-practices`

```bash
npx skills add AsyrafHussin/agent-skills --skill laravel-best-practices
```

Chỉ áp dụng nếu nhóm chốt Laravel. Trước khi cài, kiểm tra danh sách skill bằng:
```bash
npx skills add AsyrafHussin/agent-skills --list
```

## 3. Database schema & migration — cài riêng
Repository: https://github.com/affaan-m/ecc
Skill: `mysql-patterns`

```bash
npx skills add affaan-m/ecc --skill mysql-patterns -y
```

Dùng cho schema MySQL, normalization, indexes, foreign keys, migrations, rollback và query optimization. (Đã cài đặt tại `.agents/skills/mysql-patterns`).

## 4. Testing & security review
Không thêm repository mới. Dùng cùng repository AsyrafHussin/agent-skills ở mục 2, nhưng chỉ cài skill kiểm thử/security nếu repo có skill phù hợp sau khi kiểm tra `--list`.

## Cách sử dụng với demo hiện có
- Trước tiên yêu cầu agent audit toàn bộ demo và lập danh sách trang.
- Dùng `dashboard-design` để cải tiến từng trang, không rewrite toàn bộ.
- Dùng `laravel-best-practices` khi xây API/backend Laravel.
- Dùng `schema` khi thiết kế database hoặc tạo migration.
- Trước khi merge, yêu cầu agent chạy test và review quyền truy cập.

## Prompt khởi động
```text
Đọc AGENTS.md và tài liệu docs liên quan.

Tôi đã có giao diện demo. Không xây lại giao diện từ đầu.
Đầu tiên hãy chạy và audit codebase hiện tại:
- Liệt kê routes/pages/components và tương tác.
- Xác định frontend stack thực tế.
- Đối chiếu các trang với use case S_Market.
- Ghi rõ phần đang hoạt động, phần thiếu và phần có nguy cơ bị ảnh hưởng.

Sau đó đề xuất kế hoạch redesign từng trang.
Giữ nguyên routes, nghiệp vụ, nội dung và tương tác đang hoạt động
trừ khi có lý do rõ ràng và được tôi duyệt.

Khi redesign, dùng skill dashboard-design.
Khi làm backend Laravel, dùng laravel-best-practices.
Khi thay đổi schema, dùng schema skill và tạo migration có thể review/rollback.

Không tự ý xóa dữ liệu, reset database, đổi framework hoặc thay API contract.
Làm từng phần nhỏ, kiểm thử và báo cáo trước khi chuyển bước.
```

Lưu ý: các skill là hướng dẫn cho agent; chúng không thay thế framework, thư viện UI hoặc quy trình test của dự án.\n
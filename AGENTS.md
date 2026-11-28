# AGENTS.md — S_Market

## Project state
S_Market đã có giao diện demo. Không được mặc định xây frontend từ đầu. Trước khi sửa code, phải audit codebase và xác định stack, routes, components, interactions hiện có.

## Source of truth
- `docs/requirements/01_PROJECT_OVERVIEW.md`: mục tiêu và vai trò.
- `docs/architecture/02_TECH_STACK_AND_DECISIONS.md`: ngăn xếp công nghệ và quyết định kiến trúc.
- `docs/requirements/03_REQUIREMENTS_AND_WORKFLOWS.md`: nghiệp vụ/use cases.
- `docs/database/04_DATABASE_DESIGN.md`: logical schema đề xuất, chưa phải schema đã chốt.
- `docs/architecture/05_API_CONTRACT.md`: đặc tả và hợp đồng API giữa frontend và backend.
- `docs/ui-ux/06_UI_UX_GUIDELINES.md`: quy tắc redesign demo và chuẩn UI/UX.
- `docs/development/07_CODING_AND_SECURITY_RULES.md`: quy tắc coding và an toàn bảo mật.
- `docs/development/08_IMPLEMENTATION_ROADMAP.md`: thứ tự triển khai theo lộ trình.
- `docs/development/09_TASKS.md`: danh sách và trạng thái các đầu việc.
- `docs/development/10_AGENT_SKILLS.md`: GitHub Agent Skills được chọn.

## Working mode
1. Audit trước, không rewrite trước.
2. Liệt kê pages/routes/components/API/mock data.
3. Đối chiếu use case và phân quyền.
4. Đề xuất thay đổi nhỏ, có phạm vi.
5. Redesign từng trang, giữ nguyên hành vi hiện có.
6. Xây backend/API và kết nối frontend theo từng chức năng.
7. Test và cập nhật tài liệu sau mỗi task.

## UI rules
- Dùng skill dashboard-design cho dashboard và trang quản trị.
- Giữ nguyên framework, router và component library hiện tại trừ khi được duyệt.
- Không tự thay toàn bộ visual identity.
- Không làm hỏng route, tương tác, responsive hoặc dữ liệu demo.
- Không hiển thị mock data như dữ liệu production.

## Backend and database rules
- Frontend không kết nối trực tiếp MySQL.
- Backend kiểm tra authentication, role và branch scope ở mọi endpoint.
- Branch owner chỉ được truy cập chi nhánh được gán từ server-side identity.
- Mọi schema change phải có migration được review.
- Không tự chạy reset/fresh/refresh hoặc migration phá hủy dữ liệu.
- Backup trước thay đổi có nguy cơ mất dữ liệu.
- Import confirmation phải validate và dùng transaction.
- LLM không được tự tạo số liệu kinh doanh hoặc quyết định lượng nhập nếu chưa có công thức đã duyệt.

## Completion report
Mỗi task phải báo: files changed, behavior changed, tests run, result, known limitations, next task.

# 06 — UI/UX Guidelines: Redesign Existing Demo

## Mục tiêu
S_Market đã có giao diện demo. Nhiệm vụ là cải tiến giao diện từng trang dựa trên demo hiện có, không tự ý tạo lại sản phẩm từ đầu.

## Quy tắc bắt buộc trước khi sửa
1. Chạy dự án và kiểm tra toàn bộ demo hiện có.
2. Liệt kê routes/pages, layout, component dùng chung, form, bảng, chart và tương tác.
3. Chụp/ghi nhận trạng thái hiện tại nếu môi trường hỗ trợ.
4. Đối chiếu từng trang với use case trong `03_REQUIREMENTS_AND_WORKFLOWS.md`.
5. Lập kế hoạch thay đổi theo từng trang, nêu rõ phần giữ nguyên và phần cải tiến.
6. Không xóa route, nội dung, chức năng hoặc component đang hoạt động nếu chưa có xác nhận.

## Nguyên tắc redesign
- Giữ lại cấu trúc nghiệp vụ, điều hướng và nhận diện hiện có nếu không có lý do rõ ràng để thay đổi.
- Ưu tiên sửa hierarchy, spacing, typography, alignment, responsive, readability và trạng thái tương tác.
- Tạo design tokens dùng chung thay vì style riêng rẽ cho từng trang.
- Không biến dashboard thành landing page marketing.
- Không thêm animation, gradient, glassmorphism hoặc card chỉ để trang trí.
- Không thay thư viện UI hoặc framework nếu không cần thiết.
- Không thay đổi API contract hoặc business logic trong task chỉ redesign UI.

## Quy trình theo từng trang
1. Chọn một trang cụ thể.
2. Đọc use case và quyền truy cập tương ứng.
3. Audit giao diện hiện tại: vấn đề, mức độ ảnh hưởng, đề xuất.
4. Đề xuất layout mới trước khi code.
5. Triển khai trang đó, tái sử dụng component và design tokens.
6. Kiểm tra desktop/tablet/mobile.
7. Kiểm tra loading, empty, error, success và permission states.
8. Kiểm tra không làm hỏng route, dữ liệu demo hoặc tương tác cũ.
9. Báo cáo thay đổi và chờ chuyển sang trang tiếp theo nếu task yêu cầu làm tuần tự.

## Thứ tự trang đề xuất
1. Login.
2. Layout chung: sidebar, topbar, navigation, profile menu.
3. Dashboard Chủ chi nhánh.
4. Dashboard Quản lý chuỗi.
5. Import dữ liệu và preview validation.
6. Lịch sử import và chi tiết lỗi.
7. Tồn kho, chi tiết lô, cảnh báo.
8. Quản lý tài khoản và chi nhánh.
9. Phân tích, so sánh chi nhánh.
10. Dự báo, đề xuất nhập hàng, lịch sử model.

## Dashboard
- KPI phải có tên, giá trị, đơn vị, kỳ tham chiếu và ngữ cảnh so sánh nếu có.
- Chart có tiêu đề, đơn vị, trục và legend phù hợp.
- Bảng dữ liệu hỗ trợ tìm kiếm/lọc/phân trang khi cần.
- Không tạo số liệu giả và trình bày như dữ liệu thật.
- Phân biệt actual và forecast.

## Import UX
- Luồng rõ: chọn file → kiểm tra → preview → xác nhận.
- Hiển thị tổng số dòng, hợp lệ, lỗi, trùng.
- Lỗi phải có số dòng và lý do cụ thể.
- Hủy preview không được ghi dữ liệu nghiệp vụ.

## Definition of Done cho mỗi trang
- Không mất chức năng cũ ngoài phạm vi đã duyệt.
- Responsive và dễ đọc.
- Có đủ trạng thái giao diện.
- Không còn dữ liệu placeholder bị hiểu nhầm là dữ liệu thật.
- Không có lỗi console nghiêm trọng.
- Có kiểm tra tương tác chính và phân quyền tương ứng.\n
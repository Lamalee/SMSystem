# 03 — Requirements & Workflows

Nguồn: báo cáo S_Market và tài liệu Note workflow backend. Tên hàm trong workflow được xem là tên mô tả; khi triển khai có thể chuyển sang naming convention của framework nhưng không được làm mất bước nghiệp vụ.

## A. Chức năng chung
### UC-01 Đăng nhập
- Hai vai trò: Chủ chi nhánh và Quản lý chuỗi.
- Kiểm tra trường bắt buộc, thông tin tài khoản và trạng thái.
- Sai thông tin: thông báo chung “Tên đăng nhập hoặc mật khẩu không đúng”.
- Tài khoản bị khóa: từ chối tạo session.
- Thành công: tạo session và chuyển đến dashboard đúng vai trò.

### UC-02 Đăng xuất
- Hiển thị xác nhận.
- Hủy: giữ nguyên session.
- Đồng ý: hủy session và chuyển về trang đăng nhập.

## B. Chủ chi nhánh
### UC-03 Import dữ liệu nhập hàng
1. Chọn file CSV/Excel.
2. Kiểm tra định dạng, trường bắt buộc, kiểu/giá trị, bản ghi trùng.
3. Hiển thị tổng số dòng, hợp lệ, lỗi, trùng và preview.
4. Người dùng xác nhận hoặc hủy.
5. Khi xác nhận, lưu các dòng hợp lệ trong transaction.
6. Lưu lịch sử import và cập nhật dữ liệu phục vụ dashboard.
7. Dòng lỗi phải có số dòng và lý do; nếu không còn dòng hợp lệ thì không cho xác nhận.

### UC-04 Lịch sử import nhập hàng
- Danh sách theo chi nhánh, mới nhất trước.
- Lọc theo khoảng thời gian và trạng thái.
- Xem chi tiết lần import và lỗi đã ghi nhận.
- Không có dữ liệu/kết quả: empty state rõ ràng.

### UC-05 Theo dõi tồn kho
- Tổng hợp theo sản phẩm: tên, đơn vị, tổng tồn.
- Xem chi tiết từng lô: mã lô, ngày nhập, hạn sử dụng, số lượng còn.
- Tìm kiếm sản phẩm.

### UC-06 Cảnh báo tồn thấp và sắp hết hạn
- Hiển thị danh sách cảnh báo.
- Xem chi tiết theo khoảng thời gian nếu nghiệp vụ yêu cầu.
- Ngưỡng tồn tối thiểu và khoảng “sắp hết hạn” cần được nhóm xác nhận; không tự đặt số.

### UC-07 Import dữ liệu bán hàng
- Chọn CSV/Excel.
- Kiểm tra file và dữ liệu.
- Preview hiển thị rõ lỗi theo dòng; nếu có bất kỳ dòng lỗi nào thì khóa xác nhận và không lưu dòng bán hàng nào.
- Khi toàn bộ dòng hợp lệ, người dùng xác nhận để lưu dữ liệu; hủy không thay đổi database.
- Ghi lịch sử import và lỗi.

### UC-08 Lịch sử import bán hàng
- Danh sách, lọc theo thời gian/trạng thái, xem chi tiết và lỗi.
- Phân biệt lịch sử import nhập hàng và bán hàng bằng loại import.

### UC-09 Dashboard chi nhánh
- Mặc định tháng hiện tại (theo workflow).
- Doanh thu, số lượng bán, tồn kho, sản phẩm bán chạy/chậm.
- Lọc theo kỳ, khoảng thời gian, sản phẩm/nhóm hàng.
- Hiển thị rõ khi chưa có dữ liệu.

### UC-10 Đề xuất nhập hàng chi nhánh
- Lấy đề xuất mới nhất.
- Hiển thị lượng đề xuất và tồn kho hiện tại.
- Xem căn cứ dự báo theo sản phẩm.
- Nếu chưa có dự báo hợp lệ, thông báo chưa có căn cứ.

## C. Quản lý chuỗi
### UC-11 Tạo tài khoản Chủ chi nhánh
- Nhập tên đăng nhập, thông tin liên hệ và chi nhánh.
- Kiểm tra dữ liệu trước khi xác nhận lưu.
- Không tạo trùng username/email theo quy tắc nhóm chốt.

### UC-12 Cập nhật tài khoản Chủ chi nhánh
- Xem danh sách tài khoản.
- Chọn tài khoản, cập nhật thông tin/chi nhánh được phân quyền.
- Validate và xác nhận lưu.

### UC-13 Khóa/mở khóa tài khoản
- Đổi trạng thái tài khoản.
- Khóa thì không đăng nhập được; dữ liệu cũ vẫn giữ.

### UC-14 Theo dõi hàng hóa toàn chuỗi
- Xem tồn kho theo từng chi nhánh hoặc tổng hợp toàn chuỗi.
- Lọc sản phẩm/chi nhánh.

### UC-15 Cảnh báo tồn kho/hạn sử dụng toàn chuỗi
- Tổng hợp cảnh báo theo các chi nhánh.
- Có thể xem chi tiết theo chi nhánh và thời gian.

### UC-16 Doanh thu toàn chuỗi/theo chi nhánh
- Doanh thu theo ngày, tháng, quý, năm.
- Lọc theo chi nhánh và thời gian.

### UC-17 Phân tích doanh thu theo sản phẩm
- Doanh thu và sản lượng theo sản phẩm/nhóm hàng.
- Phân tích AI chỉ khi có dữ liệu đủ và định nghĩa metric.

### UC-18 Phân tích sản phẩm bán chạy/bán chậm
- Xếp hạng theo sức bán trong kỳ.
- Nêu rõ khoảng thời gian và tiêu chí xếp hạng.

### UC-19 So sánh hiệu quả giữa chi nhánh
- So sánh doanh thu, sản lượng và chỉ số đã định nghĩa.
- AI có thể tạo phần tóm tắt văn bản; số liệu gốc phải tính từ database.

### UC-20 Dashboard tổng quan
- Hiển thị chỉ số toàn chuỗi; chọn toàn chuỗi hoặc chi nhánh.
- Kết hợp dữ liệu bán hàng, tồn kho, hiệu suất bán và kết quả dự báo.

### UC-21 Lọc và so sánh giai đoạn
- Lọc theo thời gian, sản phẩm, chi nhánh.
- So sánh hai giai đoạn có cùng định nghĩa metric.

### UC-22 Dự báo nhu cầu tiêu thụ
- Theo sản phẩm, chi nhánh và khoảng thời gian.
- Lưu kết quả, thời điểm chạy và phiên bản model.
- Hiển thị dự báo cùng căn cứ dữ liệu.

### UC-23 Đề xuất số lượng nhập hàng
- Kết hợp dự báo với tồn kho hiện tại.
- Công thức cần có các yếu tố được nhóm duyệt (ví dụ lead time, safety stock, hàng đang về nếu dữ liệu tồn tại).
- Không để LLM tự tạo con số không có căn cứ.

### UC-24 So sánh dự báo với thực tế
- Đối chiếu forecast đã lưu với sales thực tế cùng sản phẩm/chi nhánh/kỳ.
- Tính metric đánh giá đã được thống nhất.

### UC-25 Lịch sử dự báo
- Tra cứu theo thời gian, phạm vi, model version.
- Không ghi đè lịch sử cũ.

### UC-26 Huấn luyện lại model
- Có dữ liệu mới → tạo job train → đánh giá → lưu version mới.
- Chỉ promote model mới sau khi đạt tiêu chí và được xác nhận.
- Không xóa version cũ.
- Workflow chi tiết của UC-26 chưa được mô tả đầy đủ trong tài liệu workflow nguồn.

## D. Yêu cầu phi chức năng
- UI tinh gọn, nhất quán, ít bước, lỗi dễ hiểu.
- Bảo mật và phân quyền theo vai trò/chi nhánh.
- Dữ liệu import được kiểm tra, chống trùng; thao tác ghi dùng transaction.
- Lưu lịch sử import, bán hàng, nhập hàng, dự báo và model version.
- Dashboard/tra cứu có hiệu năng chấp nhận được.
- Tách mô-đun giao diện, nghiệp vụ, dữ liệu và AI.
- Import/huấn luyện lỗi phải giữ nguyên dữ liệu/model hiện hành và ghi trạng thái xử lý.

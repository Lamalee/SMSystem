# 07 — Coding, Security & Quality Rules

## Backend
- Tách Controller, Service, Model/Repository, Request Validation.
- Dùng transaction cho import confirmation và các thao tác ghi nhiều bảng.
- Validate server-side dù frontend đã validate.
- Mọi truy vấn phải có scope tenant/branch phù hợp.
- Dùng pagination; tránh trả toàn bộ sales_records.
- Log lỗi có correlation/request id; không log password/token.

## Frontend
- Tách component dùng lại: DataTable, FilterBar, DateRangePicker, StatusBadge, ConfirmDialog, EmptyState.
- Trạng thái form phải rõ: idle/loading/success/error.
- Tránh gọi API trùng khi đổi filter.
- Không nhúng quyền bảo mật chỉ bằng điều kiện hiển thị UI.

## Database
- Dùng migration versioned.
- Tạo index theo query đã xác định.
- Foreign key cho quan hệ dữ liệu quan trọng.
- Ràng buộc unique cho định danh chống trùng đã được xác nhận.
- Backup trước migration có nguy cơ mất dữ liệu.

## Testing tối thiểu
- Unit test cho validation, tính tồn, tính KPI, logic đề xuất.
- Feature test cho login, role access, branch isolation, import preview/confirm.
- Test import: file sai định dạng, file rỗng, dòng thiếu field, sai kiểu, duplicate, tất cả dòng lỗi, lỗi giữa transaction.
- Test quyền: branch A không đọc được dữ liệu branch B.
- Test forecast: không có dữ liệu, model lỗi, version mới không đạt tiêu chí.

## Definition of Done
- Đúng use case.
- Có loading/empty/error state.
- Backend validate và authorize.
- Không làm lộ dữ liệu chéo chi nhánh.
- Có test phù hợp.
- Migration được review.
- Tài liệu/API/task được cập nhật.

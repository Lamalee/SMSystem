# 05 — API Contract (khung đề xuất)

API contract sẽ được chốt khi chọn framework và hoàn thiện schema. Tất cả endpoint dưới đây là đề xuất REST, chưa phải endpoint đã tồn tại.

## Quy ước
- JSON request/response.
- Backend lấy user identity và branch scope từ session/token.
- Không tin `branch_id` client gửi lên nếu user không có quyền.
- Response lỗi thống nhất: `code`, `message`, `details`.
- Danh sách có pagination và filter có giới hạn.

## Endpoint dự kiến

### Auth
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

### Chain manager — accounts/branches
- `GET /api/branches`
- `GET /api/users?role=BRANCH_OWNER`
- `POST /api/users`
- `PATCH /api/users/{id}`
- `PATCH /api/users/{id}/status`

### Imports
- `POST /api/imports/preview` — upload, validate, trả preview và lỗi; chưa ghi dữ liệu nghiệp vụ.
- `POST /api/imports/{id}/confirm` — xác nhận ghi dữ liệu trong transaction.
- `GET /api/imports`
- `GET /api/imports/{id}`

### Inventory
- `GET /api/inventory`
- `GET /api/inventory/products/{productId}/batches`
- `GET /api/inventory/alerts`

### Sales / dashboard / analytics
- `GET /api/sales/summary`
- `GET /api/dashboard/branch`
- `GET /api/dashboard/chain`
- `GET /api/analytics/products`
- `GET /api/analytics/branches/compare`

### Forecasting
- `POST /api/forecasts`
- `GET /api/forecasts`
- `GET /api/forecasts/{id}`
- `GET /api/forecasts/{id}/actual-comparison`
- `GET /api/replenishment-proposals`
- `POST /api/models/retraining-jobs`
- `GET /api/models/versions`

## Quy tắc phân quyền
- `/branch/*`: CHAIN_MANAGER có thể chọn chi nhánh; BRANCH_OWNER chỉ dùng branch gán trên server.
- `/chain/*`: chỉ CHAIN_MANAGER.
- Mọi query dữ liệu phải áp dụng scope trước khi trả kết quả.

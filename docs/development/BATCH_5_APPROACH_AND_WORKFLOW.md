# Hướng dẫn Cách tiếp cận & Quy trình Triển khai Batch 5 (Phân hệ AI & Đề xuất Nhập hàng)

Tài liệu này mô tả **kiến trúc tổng thể, thứ tự triển khai và quy trình từng bước** cho **6 Use Case thuộc Batch 5** (`UC-10`, `UC-22`, `UC-23`, `UC-24`, `UC-25`, `UC-26`), giúp bạn đọc hiểu rõ luồng dữ liệu từ **Database → Backend/ML → API → Frontend** trước khi bắt tay vào viết code.

---

## 1. Hiện trạng đã có sẵn trong Codebase

Trước khi làm Batch 5, hệ thống đã có sẵn khung nền tảng:

1. **Database & Migrations (đã chạy trong MySQL):**
   - `model_versions` (`version`, `trained_at`, `metrics`, `is_active`) — đã seed sẵn `v1.2.0-lightgbm`.
   - `forecasts` (`model_version_id`, `created_by`, `branch_id`, `granularity`, `forecast_from`, `forecast_to`, `status`, `created_at`).
   - `forecast_details` (`forecast_id`, `product_id`, `period_date`, `predicted_qty`).
   - `forecast_evaluations` (`forecast_id`, `evaluated_at`, `mae`, `rmse`, `r2`, `n_samples`).
   - `replenishment_proposals` (`branch_id`, `forecast_id`, `created_by`, `period_from`, `period_to`, `explanation`, `created_at`).
   - `replenishment_items` (`proposal_id`, `product_id`, `forecast_qty`, `stock_qty`, `proposed_qty`).
2. **Eloquent Models:** Đã có đủ 6 Model tương ứng trong `backend/app/Models/` (`ModelVersion`, `Forecast`, `ForecastDetail`, `ForecastEvaluation`, `ReplenishmentProposal`, `ReplenishmentItem`).
3. **Giao diện Frontend Demo (`src/assets/js/pages.js`):** Đã dựng sẵn toàn bộ 6 màn hình (chỉ đang đọc mock `D.*` từ `data.js`):
   - `renderBranchReplenishmentPage` (UC-10)
   - `renderChainForecastPage` (UC-22)
   - `renderChainReplenishmentPage` (UC-23)
   - `renderChainForecastComparePage` (UC-24)
   - `renderChainForecastHistoryPage` (UC-25)
   - `renderChainModelTrainingPage` (UC-26)

---

## 2. Nguyên tắc Kiến trúc & Cách tiếp cận Tổng thể

### 2.1 Tách rõ 3 tầng trách nhiệm (Không để AI bịa số)
1. **Tầng Số liệu (MySQL + Laravel):** Truy xuất `sales_records`, `storages`, `branch_products` làm đầu vào sạch.
2. **Tầng Dự báo & Công thức (ML / Thuật toán chuỗi thời gian):**
   - **Lựa chọn A (Python FastAPI / Script chạy qua CLI hoặc HTTP nội bộ):** Dùng `pandas` + `scikit-learn` / `lightgbm` đúng như `02_TECH_STACK_AND_DECISIONS.md` (phù hợp báo cáo đồ án).
   - **Lựa chọn B (Thuật toán chuỗi thời gian thuần PHP nếu muốn chạy gọn không cần bật thêm server Python):** Dùng *Weighted Moving Average + Seasonal/Trend* hoặc *Linear Regression* trực tiếp trong Laravel Service.
   - *Khuyến nghị:* Nếu máy chạy ổn định Python, nên làm **Python ML Service / CLI** (Laravel gọi sang Python bằng HTTP nội bộ hoặc `Process::run` truyền JSON/CSV và nhận kết quả JSON về lưu MySQL), vừa đúng kiến trúc trong báo cáo vừa dễ nâng cấp mô hình.
3. **Tầng Diễn giải (Gemini AI — Tùy chọn cho UC-23/UC-10):**
   - Gemini **chỉ viết đoạn giải thích văn bản** dựa trên bảng số liệu đã tính xong.
   - **Không bao giờ** để Gemini tự tính hoặc sửa `predicted_qty` / `proposed_qty`.
   - Nếu Gemini lỗi mạng/hết quota, hệ thống vẫn phải lưu và hiển thị đầy đủ bảng số liệu đề xuất (kèm cảnh báo nhẹ giống nút *"Mô phỏng lỗi Gemini API"* đang có trên UI).

### 2.2 Thứ tự triển khai tối ưu (Theo quan hệ phụ thuộc dữ liệu)
Không nên làm từ UC-10 trước vì UC-10 cần dữ liệu từ UC-23, UC-23 cần kết quả từ UC-22, và UC-22 cần mô hình `ACTIVE` từ UC-26. Thứ tự nên đi là:

```text
1. UC-26 (Model Versioning & Retraining)  ──▶ Có model ACTIVE & metrics chuẩn
        │
        ▼
2. UC-22 (AI Demand Forecasting)          ──▶ Tạo & lưu forecasts + forecast_details
        │
        ├──▶ 3. UC-25 (Forecast History)  ──▶ Xem lại danh sách forecasts đã chạy
        │
        ├──▶ 4. UC-24 (Compare Actual)    ──▶ Đối chiếu forecast_details vs sales_records -> forecast_evaluations
        │
        └──▶ 5. UC-23 (Chain Replenishment) ──▶ Tính lượng nhập & lưu replenishment_proposals / items
                      │
                      ▼
               6. UC-10 (Branch Replenishment) ──▶ Chủ chi nhánh xem đề xuất mới nhất của chi nhánh mình
```

---

## 3. Quy trình Cách làm Chi tiết cho Từng Use Case

---

### Bước 1 — UC-26: Quản lý phiên bản mô hình & Huấn luyện lại
- **Vai trò:** Quản lý chuỗi (`CHAIN_MANAGER`).
- **Mục tiêu:** Quản lý các phiên bản mô hình trong `model_versions`, cho phép huấn luyện lại trên dữ liệu `sales_records` mới nhất, xem chỉ số đánh giá (`MAE`, `RMSE`, `R²`, `MAPE`) và chọn kích hoạt (`is_active = true`) mà **không xóa version cũ**.

#### Quy trình thực hiện:
1. **Database:** Dùng bảng `model_versions` hiện có (chỉ có 1 model `is_active = true` tại một thời điểm).
2. **Backend (`ModelTrainingService` + `ModelVersionController`):**
   - `GET /api/models/versions`: Trả danh sách toàn bộ `model_versions` (mới nhất trước) + thông tin model đang `is_active = true`.
   - `POST /api/models/retraining-jobs`:
     - Trích xuất dữ liệu `sales_records` (ví dụ 90 ngày gần nhất, nhóm theo `branch_id`, `product_id`, `sale_date`).
     - Kiểm tra điều kiện tối thiểu (ví dụ cần ít nhất N dòng/ngày dữ liệu lịch sử; nếu thiếu trả `422` báo rõ lý do).
     - Gọi Python ML (hoặc pipeline huấn luyện) chia tập Train/Test (80/20), huấn luyện mô hình mới, tính `mae`, `rmse`, `r2`, `mape`, `samples`.
     - Lưu artifact mô hình (nếu dùng Python, lưu file `.pkl`/`.joblib` vào `storage/app/models/{version}.pkl`).
     - Tạo bản ghi mới trong `model_versions` với `is_active` mặc định `false` (hoặc theo lựa chọn *"Lưu nhưng không kích hoạt"* / *"Lưu và kích hoạt"* trên UI).
   - `PATCH /api/models/versions/{id}/activate`: Trong `DB::transaction`, set toàn bộ `is_active = false`, rồi set `is_active = true` cho `{id}`.
3. **Frontend (`renderChainModelTrainingPage`):**
   - Thay `D.getModels()` bằng `GET /api/models/versions`.
   - Bấm **"Bắt đầu huấn luyện"** → gọi `POST /api/models/retraining-jobs` → hiển thị bảng so sánh chỉ số Mô hình mới vs Hiện hành.
   - Bấm **"Kích hoạt"** → gọi `PATCH /api/models/versions/{id}/activate`.

---

### Bước 2 — UC-22: Dự báo nhu cầu tiêu thụ bằng AI
- **Vai trò:** Quản lý chuỗi (`CHAIN_MANAGER`).
- **Mục tiêu:** Chạy dự báo sản lượng tiêu thụ theo phạm vi (chi nhánh / toàn chuỗi, nhóm hàng / sản phẩm), độ chi tiết (`DAILY` / `WEEKLY` / `MONTHLY`) và khoảng thời gian tương lai, sau đó lưu vào `forecasts` và `forecast_details`.

#### Quy trình thực hiện:
1. **Kiểm tra nhỏ về Schema (`forecasts`):**
   - Bảng `forecasts` hiện có `branch_id` (nullable), nhưng **chưa có** `category_id` và `product_id` trong khi giao diện đang lọc & hiển thị theo 2 tiêu chí này.
   - *Đề xuất:* Tạo 1 migration bổ sung 2 cột nullable `category_id` (FK `categories`) và `product_id` (FK `products`) vào bảng `forecasts` để lọc lịch sử (UC-25) và so sánh thực tế (UC-24) chính xác, sạch sẽ.
2. **Backend (`ForecastService` + `ForecastController`):**
   - `POST /api/forecasts`:
     - Validate: ít nhất 1 phạm vi (`branch_id` hoặc `category_id` hoặc `product_id`), `granularity` thuộc `DAILY | WEEKLY | MONTHLY`, `forecast_from <= forecast_to`, và phải có 1 `ModelVersion` đang `is_active = true`.
     - Lấy chuỗi dữ liệu bán hàng lịch sử từ `sales_records` (theo phạm vi đã chọn). Kiểm tra đủ tối thiểu số ngày dữ liệu (ví dụ $\ge 7$ ngày có giao dịch), nếu thiếu trả `422`.
     - Tính giá trị dự báo cho từng `(product_id, period_date)` trong `[forecast_from, forecast_to]` bằng mô hình `ACTIVE`.
     - Mở `DB::transaction`: tạo bản ghi `forecasts` (`status = 'COMPLETED'`), insert hàng loạt vào `forecast_details`. Nếu lỗi → cập nhật `status = 'FAILED'` hoặc rollback.
     - Trả về `forecast`, `details`, và chuỗi `historical_trends` (14–30 ngày gần nhất) để Frontend vẽ biểu đồ nối tiếp.
3. **Frontend (`renderChainForecastPage`):**
   - Tải danh sách chi nhánh, nhóm hàng, sản phẩm, và model đang active từ API (không dùng `D.*`).
   - Bấm **"Thực hiện dự báo"** → gọi `POST /api/forecasts` → vẽ biểu đồ Chart.js (đường nét liền quá khứ + đường nét đứt dự báo) và bảng `forecast_details`.

---

### Bước 3 — UC-25: Xem lịch sử dự báo
- **Vai trò:** Quản lý chuỗi (`CHAIN_MANAGER`).
- **Mục tiêu:** Tra cứu toàn bộ các phiên chạy dự báo đã lưu trong `forecasts` (bất biến, không ghi đè hay xóa bản ghi cũ).

#### Quy trình thực hiện:
1. **Backend (`ForecastController`):**
   - `GET /api/forecasts`: Hỗ trợ lọc theo `branch_id` (hoặc `'CHAIN'` khi `branch_id IS NULL`), `product_id`, `model_version_id`, `from`, `to` (theo `created_at`), sắp xếp mới nhất trước (`orderByDesc('created_at')`), phân trang.
   - `GET /api/forecasts/{id}`: Trả chi tiết header `forecast` + `model_version` + `forecast_details` (kèm tên sản phẩm) để hiển thị trong Drawer.
2. **Frontend (`renderChainForecastHistoryPage`):**
   - Thay `D.getForecasts()` bằng `GET /api/forecasts`.
   - Khi bấm vào 1 dòng → gọi `GET /api/forecasts/{id}` mở Drawer chi tiết.
   - Giữ nguyên nút **"So sánh thực tế"** dẫn sang `forecast-compare.html?forecast_id={id}`.

---

### Bước 4 — UC-24: Đánh giá so sánh dự báo với thực tế
- **Vai trò:** Quản lý chuỗi (`CHAIN_MANAGER`).
- **Mục tiêu:** Đối chiếu `forecast_details.predicted_qty` đã lưu với tổng `sales_records.quantity` thực tế phát sinh trong cùng `(branch_id, product_id, period_date)`, tính các chỉ số sai số và lưu vào `forecast_evaluations`.

#### Quy trình thực hiện:
1. **Công thức tính toán chuẩn (tính từ DB thật):**
   Với các điểm đã có dữ liệu bán hàng thực tế ($n > 0$):
   - **MAE:** $\frac{1}{n} \sum |y_{\text{thực tế}} - \hat{y}_{\text{dự báo}}|$
   - **RMSE:** $\sqrt{\frac{1}{n} \sum (y_{\text{thực tế}} - \hat{y}_{\text{dự báo}})^2}$
   - **WAPE:** $\frac{\sum |y_{\text{thực tế}} - \hat{y}_{\text{dự báo}}|}{\sum y_{\text{thực tế}}} \times 100\%$ (nếu $\sum y_{\text{thực tế}} > 0$)
   - **Độ chính xác (% Accuracy):** $100\% - \text{WAPE}$
   - **R²:** Hệ số xác định giữa chuỗi thực tế và chuỗi dự báo.
2. **Backend (`ForecastEvaluationService` + `ForecastController`):**
   - `GET /api/forecasts/{id}/actual-comparison`:
     - Lấy `forecast` + `forecast_details`.
     - Truy vấn `sales_records` trong `[forecast_from, forecast_to]` khớp `branch_id` (nếu có) và `product_id` của từng dòng dự báo.
     - Nếu chưa có ngày nào phát sinh `sales_records` (dự báo cho tương lai) → trả `evaluated_count = 0` để UI hiện thông báo *"Chưa có số liệu bán hàng thực tế để đối chiếu"*.
     - Nếu có dữ liệu thực tế → tính `MAE`, `RMSE`, `R²`, `WAPE`, `accuracy_pct` và `updateOrCreate` vào bảng `forecast_evaluations`.
3. **Frontend (`renderChainForecastComparePage`):**
   - Dropdown chọn bản dự báo lấy từ `GET /api/forecasts`.
   - Khi chọn hoặc mở trang với `?forecast_id=...` → gọi `GET /api/forecasts/{id}/actual-comparison` → render 4 KPI + biểu đồ 2 đường (Dự báo vs Thực tế) + bảng sai lệch theo ngày.

---

### Bước 5 — UC-23: Đề xuất số lượng nhập hàng toàn chuỗi / theo chi nhánh
- **Vai trò:** Quản lý chuỗi (`CHAIN_MANAGER`).
- **Mục tiêu:** Kết hợp **Nhu cầu dự báo** + **Tồn kho an toàn (`min_stock`)** - **Tồn khả dụng hiện tại** để tính chính xác số lượng cần nhập cho từng sản phẩm tại chi nhánh, kèm phần giải thích từ Gemini (tùy chọn).

#### Quy trình thực hiện:
1. **Công thức chuẩn hóa (tính hoàn toàn bằng Backend):**
   - **Nhu cầu dự báo (`forecast_qty`):** Lấy từ bản dự báo mới nhất (`forecasts.status = 'COMPLETED'`) khớp chi nhánh & kỳ áp dụng (hoặc chạy dự báo nhanh cho kỳ `[period_from, period_to]` nếu chưa có).
   - **Tồn khả dụng (`stock_qty`):** Tổng `storages.qty_remaining` của chi nhánh đó, **LOẠI TRỪ** các lô đã hết hạn hoặc cận hạn $\le 7$ ngày (`expiry_date > today + 7 days`).
   - **Tồn an toàn (`safety_stock`):** Lấy `branch_products.min_stock` (mặc định `10`).
   - **Lượng đề xuất nhập (`proposed_qty`):**
     $$\text{proposed\_qty} = \max\Big(0,\; \lceil \text{forecast\_qty} + \text{safety\_stock} - \text{stock\_qty} \rceil\Big)$$
2. **Backend (`ReplenishmentService` + `ReplenishmentController`):**
   - `POST /api/replenishment-proposals/preview`: Nhận `branch_id`, `period_from`, `period_to` → tính toán bảng đề xuất (`forecast_qty`, `stock_qty`, `near_exp_excluded`, `safety_stock`, `proposed_qty`, `estimated_cost`) + gọi Gemini AI sinh đoạn giải thích (có `try/catch` timeout 5s; nếu Gemini lỗi trả `gemini_error = true` nhưng **vẫn trả đủ bảng số liệu**).
   - `POST /api/replenishment-proposals`: Lưu bản đề xuất đã chốt vào `replenishment_proposals` và `replenishment_items` trong `DB::transaction` (gắn `forecast_id`, `created_by`).
3. **Frontend (`renderChainReplenishmentPage`):**
   - Chọn chi nhánh + kỳ áp dụng → bấm **"Tạo đề xuất AI"** gọi `/preview`.
   - Kiểm tra bảng số liệu, biểu đồ 3 cột (*Dự báo vs Tồn khả dụng vs Đề xuất*), bấm dòng để xem Drawer giải thích công thức + các lô tồn kho.
   - Bấm **"Lưu đề xuất"** gọi `POST /api/replenishment-proposals`.

---

### Bước 6 — UC-10: Xem đề xuất nhập hàng chi nhánh
- **Vai trò:** Chủ chi nhánh (`BRANCH_OWNER`) — **Chỉ xem, không tự sửa/tạo**.
- **Mục tiêu:** Chủ chi nhánh xem được các đề xuất nhập hàng mà Quản lý chuỗi đã lưu cho chi nhánh mình, xem công thức tính và danh sách lô tồn kho của từng sản phẩm.

#### Quy trình thực hiện:
1. **Backend (`ReplenishmentController`):**
   - `GET /api/replenishment-proposals`:
     - Nếu là `BRANCH_OWNER`: **Bắt buộc** lọc `where('branch_id', $user->branch_id)` từ token server-side (chống xem chéo chi nhánh).
     - Nếu là `CHAIN_MANAGER`: Có thể lọc theo `branch_id` hoặc xem tất cả.
   - `GET /api/replenishment-proposals/{id}`: Kiểm tra `branch_id` thuộc quyền user → trả chi tiết `proposal`, `items` (kèm thông tin sản phẩm, `min_stock`), và `explanation`.
2. **Frontend (`renderBranchReplenishmentPage`):**
   - Gọi `GET /api/replenishment-proposals`. Nếu rỗng → hiển thị Empty State *"Chưa có đề xuất nhập hàng nào"*.
   - Cho chọn đề xuất trong dropdown (mặc định bản mới nhất) → gọi `GET /api/replenishment-proposals/{id}` hiển thị KPI, bảng chi tiết, giải thích và Drawer công thức + lô tồn kho (`GET /api/inventory/products/{id}/lots`).

---

## 4. Checklist 3 Điểm Cần Chốt Trước Khi Code Batch 5

Trước khi bắt đầu triển khai code Batch 5, bạn chỉ cần xác nhận nhanh 3 lựa chọn kỹ thuật sau:
1. **Engine dự báo (UC-22 / UC-26):** Dùng **Python (`pandas` + `scikit-learn`)** chạy song song qua HTTP/CLI, hay viết **thuật toán dự báo trực tiếp bằng PHP** trong Laravel để khỏi phải cài/bật thêm môi trường Python?
2. **Gemini API (UC-23 / UC-10):** Có tích hợp gọi **Gemini API thật** (cần `GEMINI_API_KEY` trong `backend/.env`) để sinh giải thích văn bản không, hay trước mắt dùng **tóm tắt có cấu trúc sinh từ số liệu thật**?
3. **Bổ sung cột ở bảng `forecasts`:** Đồng ý chạy 1 migration nhỏ thêm `category_id` và `product_id` (nullable) vào bảng `forecasts` để khớp 100% bộ lọc của UI hiện tại chứ?

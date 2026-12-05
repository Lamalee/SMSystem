<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ForecastService;
use App\Services\ModelTrainingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Controller cho phân hệ Dự báo AI & Quản lý phiên bản mô hình (UC-26, UC-22..25).
 * Tên lớp và tên hàm đặt khớp 1-1 với sơ đồ tuần tự UC-26 và UC-22.
 */
class DuBaoAIController extends Controller
{
    protected ModelTrainingService $trainingService;
    protected ForecastService $forecastService;

    public function __construct(ModelTrainingService $trainingService, ForecastService $forecastService)
    {
        $this->trainingService = $trainingService;
        $this->forecastService = $forecastService;
    }

    /**
     * Bước 3 -> 4a: Lấy danh sách phiên bản mô hình AI (UC-26)
     * GET /api/models/versions
     */
    public function LayDuLieuVersion(): JsonResponse
    {
        return response()->json($this->trainingService->LayDSVersion());
    }

    /**
     * Bước 8 -> 9a -> 9c -> 9e: Bắt đầu huấn luyện mô hình mới bằng Python (pandas + scikit-learn)
     * POST /api/models/retraining-jobs
     */
    public function BatDauTrain(Request $request): JsonResponse
    {
        $baseModelId = $request->input('base_model_id') ? (int) $request->input('base_model_id') : null;
        $salesRows = $this->trainingService->LayDoanhThu();
        $baseModel = $this->trainingService->LayModelCanTrain($baseModelId);

        $result = $this->trainingService->Training($salesRows, $baseModel);
        $status = $result['status'] ?? ($result['success'] ? 200 : 422);
        unset($result['status']);

        return response()->json($result, $status);
    }

    /**
     * Bước 9f: Lưu phiên bản mô hình mới vào bảng model_versions (kèm cờ activate)
     * POST /api/models/versions
     */
    public function SaveVersion(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'version' => ['required', 'string', 'max:50', 'unique:model_versions,version'],
            'trained_at' => ['nullable', 'date'],
            'metrics' => ['required', 'array'],
            'activate' => ['boolean'],
        ]);

        $activate = (bool) ($validated['activate'] ?? false);
        $result = $this->trainingService->SaveVersion($validated, $activate);

        return response()->json($result, 201);
    }

    /**
     * Bước 13 -> 14a -> 14c: Kích hoạt phiên bản mô hình đã lưu (không xóa bản cũ)
     * PATCH /api/models/versions/{id}/activate
     */
    public function ChayModel(int $id): JsonResponse
    {
        $model = $this->trainingService->LayModel($id);
        if (! $model) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy phiên bản mô hình cần kích hoạt.',
            ], 404);
        }

        $result = $this->trainingService->RunModel($model);
        return response()->json($result, 200);
    }

    /**
     * Metadata phục vụ form cấu hình UC-22 (branches, categories, products, active_model)
     * GET /api/forecasts/meta
     */
    public function getForecastMeta(): JsonResponse
    {
        return response()->json($this->forecastService->getFormMeta());
    }

    /**
     * UC-22 — Bước 5 -> 6a -> 6c -> 6e -> 6f -> 6h: Dự báo nhu cầu tiêu thụ bằng AI
     * POST /api/forecasts
     */
    public function layDuBaoTieuThu(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'product_id' => ['nullable', 'integer', 'exists:products,id'],
            'granularity' => ['required', Rule::in(['DAILY', 'WEEKLY', 'MONTHLY'])],
            'forecast_from' => ['required', 'date_format:Y-m-d'],
            'forecast_to' => ['required', 'date_format:Y-m-d', 'after_or_equal:forecast_from'],
        ]);

        // 6c. GoiModel(): Kiểm tra phiên bản mô hình đang kích hoạt
        $activeModel = $this->forecastService->GoiModel();
        if (! $activeModel) {
            return response()->json([
                'success' => false,
                'message' => 'Chưa có mô hình AI nào đang kích hoạt. Vui lòng huấn luyện và kích hoạt mô hình ở trang Huấn luyện mô hình (UC-26).',
            ], 422);
        }

        // 6a. LayDoanhThu(): Lấy lịch sử bán hàng từ bảng sales_records theo phạm vi lọc
        $filters = [
            'branch_id' => $validated['branch_id'] ?? null,
            'category_id' => $validated['category_id'] ?? null,
            'product_id' => $validated['product_id'] ?? null,
        ];
        $salesRows = $this->forecastService->LayDoanhThu(null, null, $filters);
        if ($salesRows->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Không có dữ liệu bán hàng lịch sử cho phạm vi đã chọn nên không thể dự báo.',
            ], 422);
        }

        // 6e. AIPhanTich(): Chạy Python (ml_service/forecast.py) nạp .joblib và dự báo
        $analysis = $this->forecastService->AIPhanTich(
            $activeModel,
            $salesRows,
            $filters,
            $validated['forecast_from'],
            $validated['forecast_to'],
            $validated['granularity']
        );

        if (empty($analysis['success'])) {
            return response()->json([
                'success' => false,
                'message' => $analysis['message'] ?? 'Không thể thực hiện dự báo.',
            ], $analysis['status'] ?? 422);
        }

        // 6f. LuuDuBao() + 6h. LuuDuBaoCT() trong DB::transaction
        $branchId = isset($validated['branch_id']) ? (int) $validated['branch_id'] : null;
        $userId = (int) $request->user()->id;

        $savedForecast = DB::transaction(function () use ($activeModel, $userId, $branchId, $validated, $analysis) {
            $fc = $this->forecastService->LuuDuBao(
                $activeModel->id,
                $userId,
                $branchId,
                $validated['granularity'],
                $validated['forecast_from'],
                $validated['forecast_to']
            );
            $this->forecastService->LuuDuBaoCT($fc->id, $analysis['details']);
            return $fc;
        });

        $productsMap = $analysis['products_map'];
        $enrichedDetails = array_map(function ($d) use ($productsMap) {
            $p = $productsMap->get($d['product_id']);
            return [
                'product_id' => (int) $d['product_id'],
                'product_code' => $p?->code ?? '',
                'product_name' => $p?->name ?? ('SP #' . $d['product_id']),
                'unit' => $p?->unit ?? '',
                'period_date' => $d['period_date'],
                'predicted_qty' => (float) $d['predicted_qty'],
            ];
        }, $analysis['details']);

        return response()->json([
            'success' => true,
            'message' => 'Đã thực hiện dự báo và lưu kết quả thành công.',
            'forecast' => [
                'id' => $savedForecast->id,
                'model_version_id' => $savedForecast->model_version_id,
                'model_version' => $activeModel->version,
                'branch_id' => $savedForecast->branch_id,
                'granularity' => $savedForecast->granularity,
                'forecast_from' => $savedForecast->forecast_from->format('Y-m-d'),
                'forecast_to' => $savedForecast->forecast_to->format('Y-m-d'),
                'status' => $savedForecast->status,
                'created_at' => $savedForecast->created_at->format('Y-m-d H:i:s'),
            ],
            'total_predicted' => (float) $analysis['total_predicted'],
            'period_totals' => $analysis['period_totals'],
            'historical_trends' => $analysis['historical_trends'],
            'details' => $enrichedDetails,
        ], 201);
    }

    /**
     * UC-25 — Bước 3 -> 4a: Lấy toàn bộ danh sách lịch sử dự báo đã lưu.
     * GET /api/forecasts
     */
    public function layDuLieuDuBao(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = max(1, min(50, (int) $request->query('per_page', 10)));

        $result = $this->forecastService->layDanhSachDuBao($page, $perPage);

        return response()->json([
            'success' => true,
            'has_data' => count($result['data']) > 0,
            'message' => count($result['data']) > 0 ? 'Đã tải danh sách lịch sử dự báo.' : 'Chưa có dự báo nào được lưu.',
            'data' => $result['data'],
            'meta' => $result['meta'],
        ], 200);
    }

    /**
     * UC-25 — Bước 8 -> 9a: Lọc lịch sử dự báo theo branch_id, product_id, model_version_id, date.
     * GET /api/forecasts/filter
     */
    public function LocDuBao(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'branch_id' => ['nullable', 'string', 'max:20'],
            'product_id' => ['nullable', 'integer', 'exists:products,id'],
            'model_version_id' => ['nullable', 'integer', 'exists:model_versions,id'],
            'granularity' => ['nullable', Rule::in(['DAILY', 'WEEKLY', 'MONTHLY'])],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        if (! empty($validated['branch_id']) && strtoupper($validated['branch_id']) !== 'CHAIN' && ! ctype_digit($validated['branch_id'])) {
            return response()->json([
                'success' => false,
                'message' => 'Tham số chi nhánh không hợp lệ.',
            ], 422);
        }

        $page = (int) ($validated['page'] ?? 1);
        $perPage = (int) ($validated['per_page'] ?? 10);

        $result = $this->forecastService->layDanhSachDuBaoLoc($validated, $page, $perPage);

        return response()->json([
            'success' => true,
            'has_data' => count($result['data']) > 0,
            'message' => count($result['data']) > 0 ? 'Đã lọc danh sách lịch sử dự báo.' : 'Không có bản dự báo nào phù hợp bộ lọc.',
            'data' => $result['data'],
            'meta' => $result['meta'],
        ], 200);
    }

    /**
     * UC-25 — Bước 13 -> 14a -> 14c: Xem chi tiết 1 bản dự báo cụ thể kèm toàn bộ forecast_details.
     * GET /api/forecasts/{id}
     */
    public function ChiTietDuBao(int $id): JsonResponse
    {
        // 14a. layDuBao()
        $forecast = $this->forecastService->layDuBao($id);
        if (! $forecast) {
            return response()->json([
                'success' => false,
                'message' => 'Dự báo lỗi hoặc không tồn tại trong hệ thống.',
            ], 404);
        }

        // 14c. layChiTietDuBao()
        $details = $this->forecastService->layChiTietDuBao($forecast->id);
        $totalPredicted = round((float) $details->sum('predicted_qty'), 2);
        $uniqueProducts = $details->pluck('product_id')->unique()->count();
        $targetLabel = $uniqueProducts === 0
            ? 'Không có chi tiết'
            : ($uniqueProducts === 1
                ? ($details->first()['product_code'] . ' - ' . $details->first()['product_name'])
                : ($details->pluck('category_name')->unique()->filter()->count() === 1
                    ? ('Nhóm: ' . $details->first()['category_name'] . ' (' . $uniqueProducts . ' SP)')
                    : ('Tất cả sản phẩm (' . $uniqueProducts . ' SP)')));

        return response()->json([
            'success' => true,
            'forecast' => [
                'id' => $forecast->id,
                'created_at' => $forecast->created_at ? $forecast->created_at->format('Y-m-d H:i:s') : null,
                'branch_id' => $forecast->branch_id,
                'branch_name' => $forecast->branch ? $forecast->branch->name : 'Toàn chuỗi',
                'target_label' => $targetLabel,
                'product_count' => $uniqueProducts,
                'forecast_from' => $forecast->forecast_from ? $forecast->forecast_from->format('Y-m-d') : null,
                'forecast_to' => $forecast->forecast_to ? $forecast->forecast_to->format('Y-m-d') : null,
                'granularity' => $forecast->granularity,
                'model_version_id' => $forecast->model_version_id,
                'model_version' => $forecast->modelVersion?->version ?? '—',
                'created_by_name' => $forecast->creator?->full_name ?? '—',
                'status' => $forecast->status,
                'total_predicted' => $totalPredicted,
                'details_count' => $details->count(),
            ],
            'details' => $details->values()->all(),
        ], 200);
    }

    /**
     * UC-24 — Bước 13 -> 14a -> 14c -> 14e -> 14f: Kiểm chứng & so sánh dự báo với doanh thu thực tế.
     * GET /api/forecasts/{id}/compare
     */
    public function LayDuLieuKiemChungDB(int $id): JsonResponse
    {
        $forecast = $this->forecastService->layDuBao($id);
        if (! $forecast) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy bản dự báo cần kiểm chứng.',
            ], 404);
        }

        // 14c. layChiTietDuBao()
        $details = $this->forecastService->layChiTietDuBao($forecast->id);
        if ($details->isEmpty()) {
            return response()->json([
                'success' => true,
                'has_actual' => false,
                'message' => 'Thiếu dữ liệu chi tiết dự báo để so sánh.',
                'forecast' => [
                    'id' => $forecast->id,
                    'branch_id' => $forecast->branch_id,
                    'branch_name' => $forecast->branch ? $forecast->branch->name : 'Toàn chuỗi',
                    'model_version' => $forecast->modelVersion?->version ?? '—',
                    'granularity' => $forecast->granularity,
                    'forecast_from' => $forecast->forecast_from?->format('Y-m-d'),
                    'forecast_to' => $forecast->forecast_to?->format('Y-m-d'),
                    'created_at' => $forecast->created_at?->format('Y-m-d H:i:s'),
                ],
                'evaluation' => null,
                'chart_series' => [],
                'rows' => [],
            ], 200);
        }

        // 14a. layDoanhThuThucTe()
        $productIds = $details->pluck('product_id')->unique()->values()->all();
        $actualSales = $this->forecastService->layDoanhThuThucTe($forecast, $productIds);

        // 14e. tinhChenhLech()
        $comparison = $this->forecastService->tinhChenhLech($forecast, $details, $actualSales);

        $forecastSummary = [
            'id' => $forecast->id,
            'branch_id' => $forecast->branch_id,
            'branch_name' => $forecast->branch ? $forecast->branch->name : 'Toàn chuỗi',
            'model_version' => $forecast->modelVersion?->version ?? '—',
            'granularity' => $forecast->granularity,
            'forecast_from' => $forecast->forecast_from?->format('Y-m-d'),
            'forecast_to' => $forecast->forecast_to?->format('Y-m-d'),
            'created_at' => $forecast->created_at?->format('Y-m-d H:i:s'),
        ];

        // 15.1 Không có dữ liệu thực tế -> không ghi bản ghi rác vào forecast_evaluations
        if (empty($comparison['has_actual'])) {
            return response()->json([
                'success' => true,
                'has_actual' => false,
                'message' => 'Thiếu dữ liệu bán hàng thực tế trong kỳ dự báo để so sánh.',
                'forecast' => $forecastSummary,
                'evaluation' => null,
                'chart_series' => $comparison['chart_series'],
                'rows' => $comparison['rows'],
            ], 200);
        }

        // 14f. SaveKiemChung() -> lưu kết quả đánh giá vào bảng forecast_evaluations
        $savedEval = $this->forecastService->SaveKiemChung($forecast->id, $comparison['metrics']);

        return response()->json([
            'success' => true,
            'has_actual' => true,
            'message' => 'Kiểm chứng dự báo thành công và đã lưu kết quả đánh giá.',
            'forecast' => $forecastSummary,
            'evaluation' => [
                'id' => $savedEval->id,
                'forecast_id' => $savedEval->forecast_id,
                'evaluated_at' => $savedEval->evaluated_at?->format('Y-m-d H:i:s'),
                'mae' => (float) $savedEval->mae,
                'rmse' => (float) $savedEval->rmse,
                'r2' => (float) $savedEval->r2,
                'mape' => $comparison['metrics']['mape'],
                'n_samples' => (int) $savedEval->n_samples,
            ],
            'chart_series' => $comparison['chart_series'],
            'rows' => $comparison['rows'],
        ], 200);
    }
}

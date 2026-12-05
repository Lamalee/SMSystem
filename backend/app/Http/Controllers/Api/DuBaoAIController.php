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
}

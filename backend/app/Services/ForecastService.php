<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\SalesRecord;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

class ForecastService
{
    protected ModelTrainingService $trainingService;

    public function __construct(ModelTrainingService $trainingService)
    {
        $this->trainingService = $trainingService;
    }

    /**
     * Metadata cho form cấu hình dự báo (UC-22) — lấy 100% từ MySQL thật.
     */
    public function getFormMeta(): array
    {
        $activeModel = $this->GoiModel();
        return [
            'active_model' => $activeModel ? [
                'id' => $activeModel->id,
                'version' => $activeModel->version,
                'trained_at' => $activeModel->trained_at ? $activeModel->trained_at->format('Y-m-d H:i:s') : null,
                'metrics' => $activeModel->metrics ?? [],
                'has_artifact' => $this->resolveModelFilePath($activeModel) !== null,
            ] : null,
            'branches' => Branch::where('status', 'ACTIVE')->orderBy('id')->get(['id', 'name', 'address']),
            'categories' => Category::orderBy('id')->get(['id', 'name']),
            'products' => Product::where('status', 'ACTIVE')->orderBy('id')->get(['id', 'code', 'name', 'category_id', 'unit', 'sale_price']),
        ];
    }

    /**
     * 6a. LayDoanhThu(dateStart, dateEnd): Lấy lịch sử bán hàng từ bảng sales_records theo phạm vi lọc.
     */
    public function LayDoanhThu(?string $dateStart, ?string $dateEnd, array $filters = []): Collection
    {
        $query = SalesRecord::join('products', 'sales_records.product_id', '=', 'products.id')
            ->select(
                'sales_records.branch_id',
                'sales_records.product_id',
                'products.category_id',
                'sales_records.sale_date',
                'sales_records.unit_price',
                'sales_records.quantity'
            )
            ->orderBy('sales_records.sale_date', 'asc');

        if ($dateStart && $dateEnd) {
            $query->whereBetween('sales_records.sale_date', [$dateStart, $dateEnd]);
        }
        if (! empty($filters['branch_id'])) {
            $query->where('sales_records.branch_id', (int) $filters['branch_id']);
        }
        if (! empty($filters['product_id'])) {
            $query->where('sales_records.product_id', (int) $filters['product_id']);
        }
        if (! empty($filters['category_id'])) {
            $query->where('products.category_id', (int) $filters['category_id']);
        }

        return $query->get();
    }

    /**
     * 6c. GoiModel(): Lấy phiên bản mô hình AI đang kích hoạt (is_active = true) từ bảng model_versions.
     */
    public function GoiModel(): ?ModelVersion
    {
        return ModelVersion::where('is_active', true)->orderByDesc('id')->first();
    }

    /**
     * 6e. AIPhanTich(): Xuất cấu hình & lịch sử ra JSON tạm, gọi ml_service/forecast.py nạp file .joblib để dự báo.
     */
    public function AIPhanTich(
        ModelVersion $modelVersion,
        Collection $salesRows,
        array $filters,
        string $forecastFrom,
        string $forecastTo,
        string $granularity
    ): array {
        $modelPath = $this->resolveModelFilePath($modelVersion);
        if (! $modelPath) {
            return [
                'success' => false,
                'status' => 422,
                'message' => "Phiên bản mô hình {$modelVersion->version} chưa có file mô hình (.joblib). Vui lòng vào trang Huấn luyện mô hình (UC-26) để huấn luyện và kích hoạt mô hình mới.",
            ];
        }

        if ($salesRows->isEmpty()) {
            return [
                'success' => false,
                'status' => 422,
                'message' => 'Không có dữ liệu bán hàng lịch sử cho phạm vi đã chọn để thực hiện dự báo.',
            ];
        }

        // Xác định danh sách cặp (branch_id, product_id) cần dự báo
        $branchIds = ! empty($filters['branch_id'])
            ? [(int) $filters['branch_id']]
            : Branch::where('status', 'ACTIVE')->pluck('id')->map(fn ($id) => (int) $id)->toArray();

        $prodQuery = Product::where('status', 'ACTIVE');
        if (! empty($filters['product_id'])) {
            $prodQuery->where('id', (int) $filters['product_id']);
        }
        if (! empty($filters['category_id'])) {
            $prodQuery->where('category_id', (int) $filters['category_id']);
        }
        $products = $prodQuery->get(['id', 'code', 'name', 'category_id', 'unit', 'sale_price']);

        if ($products->isEmpty() || empty($branchIds)) {
            return [
                'success' => false,
                'status' => 422,
                'message' => 'Không tìm thấy sản phẩm hoặc chi nhánh hợp lệ trong phạm vi dự báo.',
            ];
        }

        // Nếu dự báo toàn chuỗi, chỉ dự báo cho các chi nhánh có phát sinh dữ liệu lịch sử (hoặc chi nhánh được chọn)
        $activeHistoryBranches = $salesRows->pluck('branch_id')->unique()->map(fn ($id) => (int) $id)->values()->toArray();
        if (empty($filters['branch_id']) && ! empty($activeHistoryBranches)) {
            $branchIds = array_values(array_intersect($branchIds, $activeHistoryBranches));
        }

        $targets = [];
        foreach ($branchIds as $bId) {
            foreach ($products as $p) {
                $targets[] = [
                    'branch_id' => $bId,
                    'product_id' => (int) $p->id,
                    'category_id' => (int) $p->category_id,
                    'unit_price' => (float) $p->sale_price,
                ];
            }
        }

        // Gộp lịch sử theo (branch_id, product_id, sale_date) để tính lag_mean_7 chuẩn
        $groupedHistory = [];
        foreach ($salesRows as $row) {
            $d = is_object($row->sale_date) ? $row->sale_date->format('Y-m-d') : substr((string) $row->sale_date, 0, 10);
            $k = $row->branch_id . '|' . $row->product_id . '|' . $d;
            if (! isset($groupedHistory[$k])) {
                $groupedHistory[$k] = [
                    'branch_id' => (int) $row->branch_id,
                    'product_id' => (int) $row->product_id,
                    'sale_date' => $d,
                    'quantity' => 0.0,
                ];
            }
            $groupedHistory[$k]['quantity'] += (float) $row->quantity;
        }
        usort($groupedHistory, fn ($a, $b) => strcmp($a['sale_date'], $b['sale_date']));

        $tmpDir = storage_path('app/ml_tmp');
        if (! is_dir($tmpDir)) {
            mkdir($tmpDir, 0775, true);
        }
        $inputJsonPath = $tmpDir . DIRECTORY_SEPARATOR . 'forecast_' . uniqid() . '.json';
        file_put_contents($inputJsonPath, json_encode([
            'model_path' => $modelPath,
            'forecast_from' => $forecastFrom,
            'forecast_to' => $forecastTo,
            'granularity' => strtoupper($granularity),
            'targets' => $targets,
            'history' => array_values($groupedHistory),
        ], JSON_UNESCAPED_UNICODE));

        try {
            $pythonBin = $this->trainingService->resolvePythonBinary();
            $scriptPath = realpath(base_path('../ml_service/forecast.py'));
            if (! $scriptPath || ! file_exists($scriptPath)) {
                return [
                    'success' => false,
                    'status' => 500,
                    'message' => 'Không tìm thấy script dự báo ml_service/forecast.py.',
                ];
            }

            $processEnv = [
                'SystemRoot' => getenv('SystemRoot') ?: 'C:\\Windows',
                'SYSTEMROOT' => getenv('SystemRoot') ?: 'C:\\Windows',
                'WINDIR' => getenv('WINDIR') ?: 'C:\\Windows',
                'COMSPEC' => getenv('COMSPEC') ?: 'C:\\Windows\\system32\\cmd.exe',
                'TEMP' => getenv('TEMP') ?: sys_get_temp_dir(),
                'TMP' => getenv('TMP') ?: sys_get_temp_dir(),
                'PATH' => getenv('PATH') ?: 'C:\\Windows\\system32;C:\\Windows',
                'PYTHONIOENCODING' => 'utf-8',
            ];

            $process = Process::timeout(120)->env($processEnv)->run([
                $pythonBin,
                $scriptPath,
                '--input-json',
                $inputJsonPath,
            ]);

            $stdout = trim($process->output());
            $stderr = trim($process->errorOutput());
            $decoded = json_decode($stdout, true);

            if (! $process->successful() || ! is_array($decoded) || empty($decoded['success'])) {
                $errMsg = is_array($decoded) && ! empty($decoded['message'])
                    ? $decoded['message']
                    : ('Lỗi khi chạy Python dự báo: ' . ($stderr ?: $stdout ?: 'Không rõ nguyên nhân'));

                return [
                    'success' => false,
                    'status' => 422,
                    'message' => $errMsg,
                ];
            }

            // Chuỗi lịch sử gần nhất gộp đúng theo độ chi tiết (DAILY / WEEKLY / MONTHLY) để đồng bộ trục với dự báo
            $gran = strtoupper($granularity);
            $histByBucket = [];
            foreach ($groupedHistory as $h) {
                $d = $h['sale_date'];
                if ($gran === 'WEEKLY') {
                    $bucket = Carbon::parse($d)->startOfWeek(Carbon::MONDAY)->format('Y-m-d');
                } elseif ($gran === 'MONTHLY') {
                    $bucket = substr($d, 0, 7) . '-01';
                } else {
                    $bucket = $d;
                }
                $histByBucket[$bucket] = ($histByBucket[$bucket] ?? 0.0) + $h['quantity'];
            }
            ksort($histByBucket);
            $maxHistPoints = $gran === 'MONTHLY' ? 6 : ($gran === 'WEEKLY' ? 8 : 14);
            $recentHistDates = array_slice(array_keys($histByBucket), -$maxHistPoints);
            $historicalTrends = array_map(fn ($d) => [
                'date' => $d,
                'quantity' => round($histByBucket[$d], 2),
            ], $recentHistDates);

            return [
                'success' => true,
                'status' => 200,
                'total_predicted' => $decoded['total_predicted'] ?? 0,
                'details' => $decoded['details'] ?? [],
                'period_totals' => $decoded['period_totals'] ?? [],
                'historical_trends' => $historicalTrends,
                'products_map' => $products->keyBy('id'),
            ];
        } finally {
            if (file_exists($inputJsonPath)) {
                @unlink($inputJsonPath);
            }
        }
    }

    /**
     * 6f. LuuDuBao(): Lưu bản ghi tổng hợp phiên dự báo vào bảng forecasts.
     */
    public function LuuDuBao(
        int $modelVersionId,
        int $createdBy,
        ?int $branchId,
        string $granularity,
        string $forecastFrom,
        string $forecastTo
    ): Forecast {
        return Forecast::create([
            'model_version_id' => $modelVersionId,
            'created_by' => $createdBy,
            'branch_id' => $branchId,
            'granularity' => strtoupper($granularity),
            'forecast_from' => $forecastFrom,
            'forecast_to' => $forecastTo,
            'status' => 'COMPLETED',
            'created_at' => now(),
        ]);
    }

    /**
     * 6h. LuuDuBaoCT(): Lưu chi tiết từng dòng dự báo vào bảng forecast_details.
     */
    public function LuuDuBaoCT(int $forecastId, array $details): void
    {
        $rows = array_map(fn ($d) => [
            'forecast_id' => $forecastId,
            'product_id' => (int) $d['product_id'],
            'period_date' => $d['period_date'],
            'predicted_qty' => (float) $d['predicted_qty'],
        ], $details);

        foreach (array_chunk($rows, 200) as $chunk) {
            ForecastDetail::insert($chunk);
        }
    }

    public function resolveModelFilePath(ModelVersion $modelVersion): ?string
    {
        $metrics = is_array($modelVersion->metrics) ? $modelVersion->metrics : [];
        $fileName = $metrics['model_file'] ?? ($modelVersion->version . '.joblib');
        $fullPath = storage_path('app/models/' . $fileName);

        return file_exists($fullPath) ? $fullPath : null;
    }
}

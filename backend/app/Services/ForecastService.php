<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ForecastEvaluation;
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

    /**
     * UC-25 — Bước 4a: layDanhSachDuBao() — Lấy toàn bộ danh sách dự báo đã lưu (mới nhất trước).
     */
    public function layDanhSachDuBao(int $page = 1, int $perPage = 10): array
    {
        return $this->layDanhSachDuBaoLoc([], $page, $perPage);
    }

    /**
     * UC-25 — Bước 9a: layDanhSachDuBaoLoc() — Lọc danh sách dự báo theo branch_id, product_id, model_version_id, date.
     */
    public function layDanhSachDuBaoLoc(array $filters, int $page = 1, int $perPage = 10): array
    {
        $perPage = max(1, min(50, $perPage));
        $page = max(1, $page);

        $query = Forecast::query()
            ->with([
                'branch:id,name',
                'modelVersion:id,version',
                'creator:id,full_name',
            ])
            ->withCount('details')
            ->withSum('details as total_predicted', 'predicted_qty')
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (isset($filters['branch_id']) && $filters['branch_id'] !== '' && $filters['branch_id'] !== null) {
            if (strtoupper((string) $filters['branch_id']) === 'CHAIN') {
                $query->whereNull('branch_id');
            } else {
                $query->where('branch_id', (int) $filters['branch_id']);
            }
        }

        if (! empty($filters['product_id'])) {
            $productId = (int) $filters['product_id'];
            $query->whereHas('details', fn ($q) => $q->where('product_id', $productId));
        }

        if (! empty($filters['model_version_id'])) {
            $query->where('model_version_id', (int) $filters['model_version_id']);
        }

        if (! empty($filters['granularity'])) {
            $query->where('granularity', strtoupper((string) $filters['granularity']));
        }

        if (! empty($filters['date_from'])) {
            $query->whereDate('created_at', '>=', $filters['date_from']);
        }

        if (! empty($filters['date_to'])) {
            $query->whereDate('created_at', '<=', $filters['date_to']);
        }

        $paginator = $query->paginate($perPage, ['*'], 'page', $page);
        $items = $paginator->items();
        $forecastIds = array_map(fn ($f) => $f->id, $items);

        // Suy ra nhãn phạm vi sản phẩm / nhóm hàng từ bảng forecast_details (giữ nguyên ERD)
        $scopeMap = $this->resolveForecastTargetScopes($forecastIds);

        $rows = array_map(function (Forecast $f) use ($scopeMap) {
            $scope = $scopeMap[$f->id] ?? ['target_label' => 'Không có chi tiết', 'product_count' => 0];
            return [
                'id' => $f->id,
                'created_at' => $f->created_at ? $f->created_at->format('Y-m-d H:i:s') : null,
                'branch_id' => $f->branch_id,
                'branch_name' => $f->branch ? $f->branch->name : 'Toàn chuỗi',
                'target_label' => $scope['target_label'],
                'product_count' => $scope['product_count'],
                'forecast_from' => $f->forecast_from ? $f->forecast_from->format('Y-m-d') : null,
                'forecast_to' => $f->forecast_to ? $f->forecast_to->format('Y-m-d') : null,
                'granularity' => $f->granularity,
                'model_version_id' => $f->model_version_id,
                'model_version' => $f->modelVersion?->version ?? '—',
                'created_by_name' => $f->creator?->full_name ?? '—',
                'total_predicted' => round((float) ($f->total_predicted ?? 0), 2),
                'details_count' => (int) ($f->details_count ?? 0),
                'status' => $f->status,
            ];
        }, $items);

        return [
            'data' => $rows,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    /**
     * UC-25 — Bước 14a: layDuBao() — Lấy thông tin bản ghi tổng hợp từ bảng forecasts.
     */
    public function layDuBao(int $forecastId): ?Forecast
    {
        return Forecast::with([
            'branch:id,name',
            'modelVersion:id,version',
            'creator:id,full_name',
        ])->find($forecastId);
    }

    /**
     * UC-25 — Bước 14c: layChiTietDuBao() — Lấy danh sách chi tiết từ bảng forecast_details kèm thông tin sản phẩm.
     */
    public function layChiTietDuBao(int $forecastId): Collection
    {
        return DB::table('forecast_details')
            ->join('products', 'forecast_details.product_id', '=', 'products.id')
            ->leftJoin('categories', 'products.category_id', '=', 'categories.id')
            ->where('forecast_details.forecast_id', $forecastId)
            ->orderBy('forecast_details.period_date', 'asc')
            ->orderBy('products.code', 'asc')
            ->select(
                'forecast_details.id',
                'forecast_details.product_id',
                'products.code as product_code',
                'products.name as product_name',
                'products.unit',
                'categories.name as category_name',
                'forecast_details.period_date',
                'forecast_details.predicted_qty'
            )
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'product_id' => (int) $row->product_id,
                'product_code' => (string) $row->product_code,
                'product_name' => (string) $row->product_name,
                'unit' => (string) ($row->unit ?? ''),
                'category_name' => (string) ($row->category_name ?? ''),
                'period_date' => substr((string) $row->period_date, 0, 10),
                'predicted_qty' => round((float) $row->predicted_qty, 2),
            ]);
    }

    /**
     * Suy ra nhãn đối tượng dự báo (1 SP / 1 Nhóm hàng / Toàn bộ SP) cho nhiều phiên dự báo cùng lúc.
     */
    protected function resolveForecastTargetScopes(array $forecastIds): array
    {
        if (empty($forecastIds)) {
            return [];
        }

        $rows = DB::table('forecast_details')
            ->join('products', 'forecast_details.product_id', '=', 'products.id')
            ->leftJoin('categories', 'products.category_id', '=', 'categories.id')
            ->whereIn('forecast_details.forecast_id', $forecastIds)
            ->select(
                'forecast_details.forecast_id',
                'products.id as product_id',
                'products.code as product_code',
                'products.name as product_name',
                'products.category_id',
                'categories.name as category_name'
            )
            ->distinct()
            ->get()
            ->groupBy('forecast_id');

        $result = [];
        foreach ($forecastIds as $fid) {
            $group = $rows->get($fid, collect());
            $productCount = $group->count();
            if ($productCount === 0) {
                $result[$fid] = ['target_label' => 'Không có chi tiết', 'product_count' => 0];
            } elseif ($productCount === 1) {
                $p = $group->first();
                $result[$fid] = [
                    'target_label' => "{$p->product_code} - {$p->product_name}",
                    'product_count' => 1,
                ];
            } else {
                $catIds = $group->pluck('category_id')->unique()->filter();
                if ($catIds->count() === 1) {
                    $catName = $group->first()->category_name ?? ('Nhóm #' . $catIds->first());
                    $result[$fid] = [
                        'target_label' => "Nhóm: {$catName} ({$productCount} SP)",
                        'product_count' => $productCount,
                    ];
                } else {
                    $result[$fid] = [
                        'target_label' => "Tất cả sản phẩm ({$productCount} SP)",
                        'product_count' => $productCount,
                    ];
                }
            }
        }

        return $result;
    }

    /**
     * UC-24 — Bước 14a: layDoanhThuThucTe() — Lấy dữ liệu bán hàng thực tế từ sales_records
     * khớp phạm vi chi nhánh, danh sách sản phẩm và khoảng ngày của bản dự báo.
     */
    public function layDoanhThuThucTe(Forecast $forecast, array $productIds): Collection
    {
        if (empty($productIds) || ! $forecast->forecast_from || ! $forecast->forecast_to) {
            return collect();
        }

        $fromDate = $forecast->forecast_from->copy();
        $toDate = $forecast->forecast_to->copy();
        $gran = strtoupper((string) $forecast->granularity);

        // Nếu dự báo theo tuần/tháng, mở rộng biên lấy thực tế khớp trọn khoảng bucket của kỳ dự báo
        // nhưng vẫn giới hạn đúng trong [forecast_from, forecast_to] để so sánh công bằng với tổng dự báo trong kỳ
        $query = SalesRecord::query()
            ->whereIn('product_id', $productIds)
            ->whereBetween('sale_date', [$fromDate->format('Y-m-d'), $toDate->format('Y-m-d')])
            ->select('branch_id', 'product_id', 'sale_date', 'quantity');

        if ($forecast->branch_id !== null) {
            $query->where('branch_id', (int) $forecast->branch_id);
        }

        return $query->get();
    }

    /**
     * UC-24 — Bước 14e: tinhChenhLech() — Ghép từng dòng dự báo với thực tế theo đúng granularity,
     * tính MAE, RMSE, R², MAPE, số mẫu đối chiếu (n_samples) và dữ liệu vẽ biểu đồ 2 đường.
     */
    public function tinhChenhLech(Forecast $forecast, Collection $details, Collection $actualSales): array
    {
        $gran = strtoupper((string) $forecast->granularity);

        // Gom sản lượng thực tế theo (product_id|bucket)
        $actualMap = [];
        foreach ($actualSales as $sale) {
            $dStr = is_object($sale->sale_date)
                ? $sale->sale_date->format('Y-m-d')
                : substr((string) $sale->sale_date, 0, 10);

            if ($gran === 'WEEKLY') {
                $bucket = Carbon::parse($dStr)->startOfWeek(Carbon::MONDAY)->format('Y-m-d');
            } elseif ($gran === 'MONTHLY') {
                $bucket = substr($dStr, 0, 7) . '-01';
            } else {
                $bucket = $dStr;
            }

            $key = ((int) $sale->product_id) . '|' . $bucket;
            $actualMap[$key] = ($actualMap[$key] ?? 0.0) + (float) $sale->quantity;
        }

        $rows = [];
        $chartMap = [];
        $evalActuals = [];
        $evalPreds = [];

        foreach ($details as $d) {
            $pId = (int) $d['product_id'];
            $period = (string) $d['period_date'];
            $pred = (float) $d['predicted_qty'];
            $key = $pId . '|' . $period;

            $hasActual = array_key_exists($key, $actualMap);
            $actual = $hasActual ? round((float) $actualMap[$key], 2) : null;
            $diff = $hasActual ? round($actual - $pred, 2) : null;
            $errPct = ($hasActual && $actual > 0) ? round((abs($diff) / $actual) * 100, 1) : null;

            if ($hasActual) {
                $evalActuals[] = $actual;
                $evalPreds[] = $pred;
            }

            $rows[] = [
                'period_date' => $period,
                'product_id' => $pId,
                'product_code' => $d['product_code'] ?? '',
                'product_name' => $d['product_name'] ?? '',
                'unit' => $d['unit'] ?? '',
                'predicted_qty' => round($pred, 2),
                'has_actual' => $hasActual,
                'actual_qty' => $actual,
                'diff' => $diff,
                'error_pct' => $errPct,
            ];

            if (! isset($chartMap[$period])) {
                $chartMap[$period] = [
                    'period_date' => $period,
                    'predicted_qty' => 0.0,
                    'actual_qty' => 0.0,
                    'has_actual' => false,
                ];
            }
            $chartMap[$period]['predicted_qty'] += $pred;
            if ($hasActual) {
                $chartMap[$period]['actual_qty'] += $actual;
                $chartMap[$period]['has_actual'] = true;
            }
        }

        ksort($chartMap);
        $chartSeries = array_values(array_map(fn ($item) => [
            'period_date' => $item['period_date'],
            'predicted_qty' => round($item['predicted_qty'], 2),
            'actual_qty' => $item['has_actual'] ? round($item['actual_qty'], 2) : null,
            'has_actual' => $item['has_actual'],
        ], $chartMap));

        $nSamples = count($evalActuals);
        if ($nSamples === 0) {
            return [
                'has_actual' => false,
                'metrics' => null,
                'chart_series' => $chartSeries,
                'rows' => $rows,
            ];
        }

        $sumAbsErr = 0.0;
        $sumSqErr = 0.0;
        $sumPctErr = 0.0;
        $nonZeroActualCount = 0;

        for ($i = 0; $i < $nSamples; $i++) {
            $err = $evalActuals[$i] - $evalPreds[$i];
            $sumAbsErr += abs($err);
            $sumSqErr += $err * $err;
            if ($evalActuals[$i] > 0) {
                $sumPctErr += abs($err) / $evalActuals[$i];
                $nonZeroActualCount++;
            }
        }

        $mae = round($sumAbsErr / $nSamples, 4);
        $rmse = round(sqrt($sumSqErr / $nSamples), 4);
        $mape = $nonZeroActualCount > 0 ? round(($sumPctErr / $nonZeroActualCount) * 100, 2) : null;

        $meanActual = array_sum($evalActuals) / $nSamples;
        $ssTot = 0.0;
        foreach ($evalActuals as $y) {
            $ssTot += ($y - $meanActual) * ($y - $meanActual);
        }
        $r2 = ($nSamples >= 2 && $ssTot > 0) ? round(1 - ($sumSqErr / $ssTot), 4) : 0.0;

        return [
            'has_actual' => true,
            'metrics' => [
                'mae' => $mae,
                'rmse' => $rmse,
                'r2' => $r2,
                'mape' => $mape,
                'n_samples' => $nSamples,
            ],
            'chart_series' => $chartSeries,
            'rows' => $rows,
        ];
    }

    /**
     * UC-24 — Bước 14f: SaveKiemChung() — Lưu kết quả kiểm chứng vào bảng forecast_evaluations.
     */
    public function SaveKiemChung(int $forecastId, array $metrics): ForecastEvaluation
    {
        return ForecastEvaluation::updateOrCreate(
            ['forecast_id' => $forecastId],
            [
                'evaluated_at' => now(),
                'mae' => $metrics['mae'],
                'rmse' => $metrics['rmse'],
                'r2' => $metrics['r2'],
                'n_samples' => (int) $metrics['n_samples'],
            ]
        );
    }
}

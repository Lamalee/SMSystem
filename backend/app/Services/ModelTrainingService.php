<?php

namespace App\Services;

use App\Models\ModelVersion;
use App\Models\SalesRecord;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use RuntimeException;

class ModelTrainingService
{
    /**
     * 4a. LayDSVersion(): Lấy toàn bộ danh sách phiên bản mô hình (mới nhất trước) & bản đang kích hoạt.
     */
    public function LayDSVersion(): array
    {
        $versions = ModelVersion::orderByDesc('id')->get()->map(fn (ModelVersion $m) => $this->formatVersion($m))->values();
        $active = $versions->firstWhere('is_active', true) ?? $versions->first();

        return [
            'active_version' => $active,
            'versions' => $versions,
        ];
    }

    /**
     * 9a. LayDoanhThu(): Truy xuất dữ liệu bán hàng lịch sử từ bảng sales_records JOIN products.
     */
    public function LayDoanhThu(): Collection
    {
        return SalesRecord::join('products', 'sales_records.product_id', '=', 'products.id')
            ->select(
                'sales_records.branch_id',
                'sales_records.product_id',
                'products.category_id',
                'sales_records.sale_date',
                'sales_records.unit_price',
                'sales_records.quantity'
            )
            ->orderBy('sales_records.sale_date', 'asc')
            ->get();
    }

    /**
     * 9c. LayModelCanTrain(): Lấy phiên bản mô hình gốc (được chọn hoặc đang kích hoạt) làm mốc đối chiếu.
     */
    public function LayModelCanTrain(?int $baseModelId = null): ?ModelVersion
    {
        if ($baseModelId) {
            return ModelVersion::find($baseModelId);
        }

        return ModelVersion::where('is_active', true)->orderByDesc('id')->first()
            ?? ModelVersion::orderByDesc('id')->first();
    }

    /**
     * 9e. Training(): Xuất CSV tạm, gọi Python (pandas + scikit-learn) huấn luyện RandomForestRegressor,
     * trả về kết quả đánh giá (candidate) để đối chiếu với mô hình hiện hành trước khi lưu.
     */
    public function Training(Collection $salesRows, ?ModelVersion $baseModel = null): array
    {
        if ($salesRows->count() < 10) {
            return [
                'success' => false,
                'status' => 422,
                'message' => 'Không đủ dữ liệu bán hàng để huấn luyện (cần tối thiểu 10 bản ghi, hiện có ' . $salesRows->count() . ').',
            ];
        }

        // Tạo tên phiên bản mới không trùng
        $nextMinor = ModelVersion::count() + 2;
        $version = "v1.{$nextMinor}.0-sklearn-rf";
        while (ModelVersion::where('version', $version)->exists()) {
            $nextMinor++;
            $version = "v1.{$nextMinor}.0-sklearn-rf";
        }

        $tmpDir = storage_path('app/ml_tmp');
        $modelsDir = storage_path('app/models');
        if (! is_dir($tmpDir)) {
            mkdir($tmpDir, 0775, true);
        }
        if (! is_dir($modelsDir)) {
            mkdir($modelsDir, 0775, true);
        }

        $csvPath = $tmpDir . DIRECTORY_SEPARATOR . 'train_' . uniqid() . '.csv';
        $modelPath = $modelsDir . DIRECTORY_SEPARATOR . $version . '.joblib';

        $fp = fopen($csvPath, 'w');
        if ($fp === false) {
            throw new RuntimeException('Không thể tạo file dữ liệu tạm để huấn luyện.');
        }
        fputcsv($fp, ['branch_id', 'product_id', 'category_id', 'sale_date', 'unit_price', 'quantity']);
        foreach ($salesRows as $row) {
            $saleDate = is_object($row->sale_date) ? $row->sale_date->format('Y-m-d') : substr((string) $row->sale_date, 0, 10);
            fputcsv($fp, [
                $row->branch_id,
                $row->product_id,
                $row->category_id,
                $saleDate,
                (float) $row->unit_price,
                (float) $row->quantity,
            ]);
        }
        fclose($fp);

        try {
            $pythonBin = $this->resolvePythonBinary();
            $scriptPath = realpath(base_path('../ml_service/train.py'));
            if (! $scriptPath || ! file_exists($scriptPath)) {
                return [
                    'success' => false,
                    'status' => 500,
                    'message' => 'Không tìm thấy script huấn luyện ml_service/train.py.',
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
                '--input',
                $csvPath,
                '--output-model',
                $modelPath,
            ]);

            $stdout = trim($process->output());
            $stderr = trim($process->errorOutput());
            $decoded = json_decode($stdout, true);

            if (! $process->successful() || ! is_array($decoded) || empty($decoded['success'])) {
                $errMsg = is_array($decoded) && ! empty($decoded['message'])
                    ? $decoded['message']
                    : ('Lỗi khi chạy Python huấn luyện mô hình: ' . ($stderr ?: $stdout ?: 'Không rõ nguyên nhân'));

                return [
                    'success' => false,
                    'status' => 422,
                    'message' => $errMsg,
                ];
            }

            $metrics = $decoded['metrics'] ?? [];
            $metrics['algorithm'] = $decoded['algorithm'] ?? 'RandomForestRegressor';
            $metrics['model_file'] = basename($modelPath);

            return [
                'success' => true,
                'status' => 200,
                'message' => 'Đã huấn luyện xong mô hình mới. Vui lòng xem bảng đối chiếu trước khi lưu hoặc kích hoạt.',
                'current_active' => $baseModel ? $this->formatVersion($baseModel) : null,
                'candidate' => [
                    'version' => $version,
                    'trained_at' => now()->format('Y-m-d H:i:s'),
                    'metrics' => $metrics,
                    'model_file' => basename($modelPath),
                ],
            ];
        } finally {
            if (file_exists($csvPath)) {
                @unlink($csvPath);
            }
        }
    }

    /**
     * 9f. SaveVersion(): Lưu phiên bản mô hình mới vào bảng model_versions.
     */
    public function SaveVersion(array $data, bool $activate = false): array
    {
        return DB::transaction(function () use ($data, $activate) {
            if ($activate) {
                ModelVersion::query()->update(['is_active' => false]);
            }

            $version = ModelVersion::create([
                'version' => $data['version'],
                'trained_at' => $data['trained_at'] ?? now(),
                'metrics' => $data['metrics'] ?? [],
                'is_active' => $activate,
            ]);

            return [
                'success' => true,
                'message' => $activate
                    ? "Đã lưu và áp dụng mô hình {$version->version}."
                    : "Đã lưu mô hình {$version->version} vào kho lưu trữ.",
                'data' => $this->formatVersion($version),
            ];
        });
    }

    /**
     * 14a. LayModel(): Tìm phiên bản mô hình theo ID trong bảng model_versions.
     */
    public function LayModel(int $id): ?ModelVersion
    {
        return ModelVersion::find($id);
    }

    /**
     * 14c. RunModel(): Áp dụng (kích hoạt) phiên bản mô hình đã chọn, giữ nguyên các bản cũ.
     */
    public function RunModel(ModelVersion $target): array
    {
        return DB::transaction(function () use ($target) {
            ModelVersion::query()->update(['is_active' => false]);
            $target->is_active = true;
            $target->save();

            return [
                'success' => true,
                'message' => "Đã áp dụng phiên bản mô hình {$target->version}.",
                'data' => $this->formatVersion($target),
            ];
        });
    }

    public function resolvePythonBinary(): string
    {
        $configured = env('ML_PYTHON_BIN');
        if ($configured && file_exists($configured)) {
            return $configured;
        }

        $winVenv = base_path('../ml_service/.venv/Scripts/python.exe');
        if (file_exists($winVenv)) {
            return $winVenv;
        }

        $unixVenv = base_path('../ml_service/.venv/bin/python');
        if (file_exists($unixVenv)) {
            return $unixVenv;
        }

        return 'python';
    }

    protected function formatVersion(ModelVersion $m): array
    {
        $metrics = is_array($m->metrics) ? $m->metrics : [];
        return [
            'id' => $m->id,
            'version' => $m->version,
            'trained_at' => $m->trained_at ? $m->trained_at->format('Y-m-d H:i:s') : null,
            'is_active' => (bool) $m->is_active,
            'metrics' => [
                'mae' => isset($metrics['mae']) ? (float) $metrics['mae'] : 0,
                'rmse' => isset($metrics['rmse']) ? (float) $metrics['rmse'] : 0,
                'r2' => isset($metrics['r2']) ? (float) $metrics['r2'] : 0,
                'mape' => isset($metrics['mape']) ? (float) $metrics['mape'] : 0,
                'samples' => isset($metrics['samples']) ? (int) $metrics['samples'] : 0,
                'train_samples' => isset($metrics['train_samples']) ? (int) $metrics['train_samples'] : null,
                'test_samples' => isset($metrics['test_samples']) ? (int) $metrics['test_samples'] : null,
                'algorithm' => $metrics['algorithm'] ?? 'RandomForestRegressor',
                'model_file' => $metrics['model_file'] ?? null,
            ],
        ];
    }
}

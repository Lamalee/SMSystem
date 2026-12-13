<?php

namespace App\Services;

use App\Models\BranchProduct;
use App\Models\DataImport;
use App\Models\ImportError;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\Storage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage as FileStorage;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;

class ImportService
{
    /**
     * Preview CSV Nhập kho (STORAGE) - Chuẩn 5 cột:
     * product_code, batch_code, import_date, expiry_date, qty_remaining
     * Cho xác nhận khi còn dòng hợp lệ; các dòng lỗi được ghi vào import_errors.
     */
    public function previewStorage(UploadedFile $file, int $branchId, ?string $asOfDate = null): array
    {
        $rows = $this->parseImportFile($file->getRealPath(), $file->getClientOriginalName());
        if (empty($rows)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'File không có dữ liệu để import',
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }
        if (! $this->hasNonEmptyRow($rows)) {
            return $this->emptyImportResult();
        }

        $header = array_shift($rows);
        $expectedHeader = ['product_code', 'batch_code', 'import_date', 'expiry_date', 'qty_remaining'];
        if (! $this->validateHeader($header, $expectedHeader)) {
            $message = $this->headerErrorMessage($header, $expectedHeader);

            return [
                'success' => false,
                'can_confirm' => false,
                'message' => $message,
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }
        if (! $this->hasNonEmptyRow($rows)) {
            return $this->emptyImportResult();
        }

        $parsed = $this->validateStorageRows($rows);
        $fileHash = hash_file('sha256', $file->getRealPath());
        if ($fileHash === false) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'Không thể xác định mã kiểm tra của tệp. Vui lòng tải lên lại.',
                'summary' => ['total' => $parsed['total_rows'], 'valid' => 0, 'invalid' => $parsed['total_rows'], 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        if ($this->hasStoredImport($branchId, 'STORAGE', $fileHash)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'File đã được import',
                'summary' => [
                    'total' => $parsed['total_rows'],
                    'valid' => 0,
                    'invalid' => count(array_unique(array_column($parsed['errors'], 'row_no'))),
                    'duplicates' => 0,
                ],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $existingBatches = $this->excludeExistingStorageBatches($parsed['valid_rows'], $branchId);
        $parsed['valid_rows'] = $existingBatches['rows'];
        $parsed['duplicates_count'] += $existingBatches['duplicates_count'];
        $canConfirm = count($parsed['valid_rows']) > 0;

        // Keep the original file so the server can revalidate every row at confirmation.
        $tempPath = $canConfirm ? $this->storePreviewFile($file) : null;
        $message = count($parsed['errors']) > 0
            ? 'Tệp có dòng lỗi; các dòng hợp lệ vẫn có thể được import.'
            : ($parsed['duplicates_count'] > 0
                ? "Đã phát hiện {$parsed['duplicates_count']} dòng trùng và loại khỏi lô import. Chỉ các lô mới sẽ được lưu khi xác nhận."
                : ($canConfirm
                    ? 'Tệp dữ liệu hợp lệ 100%. Bạn có thể xác nhận nhập hàng.'
                    : 'Không có dòng dữ liệu mới để import.'));

        return [
            'success' => true,
            'can_confirm' => $canConfirm,
            'message' => $message,
            'file_name' => $file->getClientOriginalName(),
            'temp_path' => $tempPath,
            'file_hash' => $fileHash,
            'as_of_date' => $asOfDate ?: date('Y-m-d'),
            'summary' => [
                'total' => $parsed['total_rows'],
                'valid' => count($parsed['valid_rows']),
                'invalid' => count(array_unique(array_column($parsed['errors'], 'row_no'))),
                'duplicates' => $parsed['duplicates_count'],
            ],
            'valid_rows' => array_slice($parsed['valid_rows'], 0, 50),
            'valid_rows_count' => count($parsed['valid_rows']),
            'errors' => $parsed['errors'],
        ];
    }

    /**
     * Xác nhận lưu dữ liệu Nhập kho, bỏ qua lô trùng và chỉ tạo lô mới.
     */
    public function confirmStorage(int $branchId, int $userId, array $payload): array
    {
        $tempPath = $payload['temp_path'] ?? null;
        $fileName = $payload['file_name'] ?? 'storage_import.csv';
        $fileHash = $payload['file_hash'] ?? null;
        $asOfDate = $payload['as_of_date'] ?? date('Y-m-d');

        if (! $tempPath || ! FileStorage::exists($tempPath)) {
            return [
                'success' => false,
                'message' => 'Phiên xem trước đã hết hạn hoặc tệp không hợp lệ. Vui lòng chọn lại tệp.',
            ];
        }

        $tempFilePath = FileStorage::path($tempPath);
        $actualFileHash = hash_file('sha256', $tempFilePath);
        if ($actualFileHash === false) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Không thể xác định mã kiểm tra của tệp. Vui lòng tải lên lại.',
            ];
        }

        if ($fileHash !== null && ! hash_equals($actualFileHash, $fileHash)) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Tệp đã thay đổi sau khi xem trước. Vui lòng chọn lại tệp và kiểm tra lại dữ liệu.',
            ];
        }

        $fileHash = $actualFileHash;
        if ($this->hasStoredImport($branchId, 'STORAGE', $fileHash)) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'File đã được import',
            ];
        }

        $rows = $this->parseImportFile($tempFilePath, $fileName);
        array_shift($rows); // Bỏ dòng header
        $parsed = $this->validateStorageRows($rows);

        // Confirmation always reparses the original file; client preview data is not trusted.
        if (count($parsed['valid_rows']) === 0) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Không có dòng dữ liệu hợp lệ để import.',
                'errors' => $parsed['errors'],
            ];
        }

        $validRecords = $parsed['valid_rows'];
        $rowErrors = $parsed['errors'];
        $totalRows = $parsed['total_rows'];
        $fileDuplicatesCount = $parsed['duplicates_count'];
        $errorRows = count(array_unique(array_column($rowErrors, 'row_no')));

        try {
            return DB::transaction(function () use ($branchId, $userId, $fileName, $fileHash, $asOfDate, $totalRows, $fileDuplicatesCount, $validRecords, $rowErrors, $errorRows, $tempPath) {
                DB::table('branches')
                    ->where('id', $branchId)
                    ->lockForUpdate()
                    ->first();

                if ($this->hasStoredImport($branchId, 'STORAGE', $fileHash)) {
                    FileStorage::delete($tempPath);

                    return [
                        'success' => false,
                        'message' => 'File đã được import',
                    ];
                }

                $existingBatches = $this->excludeExistingStorageBatches($validRecords, $branchId);
                $validRecords = $existingBatches['rows'];
                $duplicateCount = $fileDuplicatesCount + $existingBatches['duplicates_count'];
                $validCount = count($validRecords);
                if ($validCount === 0) {
                    FileStorage::delete($tempPath);

                    return [
                        'success' => false,
                        'message' => 'Không có dòng dữ liệu hợp lệ để import.',
                    ];
                }

                $import = DataImport::create([
                    'branch_id' => $branchId,
                    'user_id' => $userId,
                    'import_type' => 'STORAGE',
                    'file_name' => $fileName,
                    'file_hash' => $fileHash,
                    'as_of_date' => $asOfDate,
                    'imported_at' => now(),
                    'total_rows' => $totalRows,
                    'valid_rows' => $validCount,
                    'error_rows' => $errorRows,
                    'duplicate_rows' => $duplicateCount,
                    'status' => $errorRows > 0 ? 'PARTIAL_SUCCESS' : 'SUCCESS',
                ]);

                foreach ($rowErrors as $rowError) {
                    ImportError::create([
                        'import_id' => $import->id,
                        'row_no' => $rowError['row_no'],
                        'field_name' => $rowError['field_name'],
                        'error_code' => $rowError['error_code'],
                        'reason' => $rowError['reason'],
                        'row_data' => $rowError['row_data'],
                    ]);
                }

                foreach ($validRecords as $rec) {
                    Storage::create([
                        'import_id' => $import->id,
                        'branch_id' => $branchId,
                        'product_id' => $rec['product_id'],
                        'code' => $rec['batch_code'],
                        'import_date' => $rec['import_date'],
                        'expiry_date' => $rec['expiry_date'],
                        'qty_remaining' => $rec['qty_remaining'],
                    ]);

                    BranchProduct::firstOrCreate(
                        ['branch_id' => $branchId, 'product_id' => $rec['product_id']],
                        ['min_stock' => 10, 'is_active' => true]
                    );
                }

                FileStorage::delete($tempPath);
                $message = $errorRows > 0
                    ? "Đã nhập {$validCount} lô hàng hợp lệ; bỏ qua {$errorRows} dòng lỗi."
                    : "Đã nhập kho thành công {$validCount} lô hàng vào hệ thống!";
                if ($duplicateCount > 0) {
                    $message .= " Đã bỏ qua {$duplicateCount} dòng trùng.";
                }

                return [
                    'success' => true,
                    'message' => $message,
                    'import_id' => $import->id,
                    'status' => $import->status,
                    'total_rows' => $totalRows,
                    'valid_rows' => $validCount,
                    'error_rows' => $errorRows,
                    'duplicate_rows' => $duplicateCount,
                    'file_name' => $fileName,
                    'import_type' => 'STORAGE',
                    'as_of_date' => $asOfDate,
                ];
            });
        } catch (\PDOException $exception) {
            FileStorage::delete($tempPath);
            $this->recordFailedImport($branchId, $userId, 'STORAGE', $fileName, $fileHash, $asOfDate, $totalRows);
            throw $exception;
        }
    }

    /**
     * Preview Bán hàng (SALES) - Chuẩn 5 cột, hỗ trợ thêm transaction_id ở cột 6:
     * product_code, sale_date, quantity, unit_price, unit_cost
     * Cho xác nhận khi còn dòng hợp lệ; các dòng lỗi được ghi vào import_errors.
     */
    public function previewSales(UploadedFile $file, int $branchId): array
    {
        $rows = $this->parseImportFile($file->getRealPath(), $file->getClientOriginalName());
        if (empty($rows)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'File không có dữ liệu để import',
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }
        if (! $this->hasNonEmptyRow($rows)) {
            return $this->emptyImportResult();
        }

        $header = array_shift($rows);
        $expectedHeader = ['product_code', 'sale_date', 'quantity', 'unit_price', 'unit_cost'];
        $headerWithTransactionId = [...$expectedHeader, 'transaction_id'];
        $hasTransactionId = count($header) === 6
            && $this->validateHeader($header, $headerWithTransactionId);
        if (! $this->validateHeader($header, $expectedHeader) && ! $hasTransactionId) {
            $message = $this->headerErrorMessage(
                $header,
                count($header) > count($expectedHeader) ? $headerWithTransactionId : $expectedHeader
            );

            return [
                'success' => false,
                'can_confirm' => false,
                'message' => $message,
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }
        if (! $this->hasNonEmptyRow($rows)) {
            return $this->emptyImportResult();
        }

        $parsed = $this->validateSalesRows($rows, $hasTransactionId);
        $fileHash = hash_file('sha256', $file->getRealPath());

        if ($fileHash === false) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'Không thể xác định mã kiểm tra của tệp. Vui lòng chọn lại tệp.',
                'summary' => ['total' => $parsed['total_rows'], 'valid' => 0, 'invalid' => $parsed['total_rows'], 'duplicates' => $parsed['duplicates_count']],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        if ($this->hasStoredImport($branchId, 'SALES', $fileHash)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'File đã được import',
                'summary' => [
                    'total' => $parsed['total_rows'],
                    'valid' => count($parsed['valid_rows']),
                    'invalid' => 0,
                    'duplicates' => $parsed['duplicates_count'],
                ],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $existingSales = $this->excludeExistingSalesRows($parsed['valid_rows'], $branchId);
        $parsed['valid_rows'] = $existingSales['rows'];
        $parsed['duplicates_count'] += $existingSales['duplicates_count'];
        $canConfirm = count($parsed['valid_rows']) > 0 && count($parsed['errors']) === 0;
        $tempPath = $canConfirm ? $this->storePreviewFile($file) : null;

        return [
            'success' => true,
            'can_confirm' => $canConfirm,
            'message' => count($parsed['errors']) > 0
                ? 'Tệp có dòng lỗi. Vui lòng sửa toàn bộ lỗi trước khi xác nhận; chưa có dữ liệu nào được lưu.'
                : ($parsed['duplicates_count'] > 0
                    ? "Đã phát hiện {$parsed['duplicates_count']} dòng trùng và loại khỏi lô import. Chỉ các dòng bán hàng mới sẽ được lưu khi xác nhận."
                    : ($canConfirm
                        ? 'Tệp dữ liệu bán hàng hợp lệ 100%. Bạn có thể xác nhận import.'
                        : 'Không có dòng dữ liệu mới để import.')),
            'file_name' => $file->getClientOriginalName(),
            'has_transaction_id' => $hasTransactionId,
            'temp_path' => $tempPath,
            'file_hash' => $fileHash,
            'summary' => [
                'total' => $parsed['total_rows'],
                'valid' => count($parsed['valid_rows']),
                'invalid' => count(array_unique(array_column($parsed['errors'], 'row_no'))),
                'duplicates' => $parsed['duplicates_count'],
            ],
            'valid_rows' => array_slice($parsed['valid_rows'], 0, 50),
            'valid_rows_count' => count($parsed['valid_rows']),
            'errors' => $parsed['errors'],
        ];
    }

    /**
     * Xác nhận lưu các dòng hợp lệ của dữ liệu bán hàng trong một transaction.
     */
    public function confirmSales(int $branchId, int $userId, array $payload): array
    {
        $tempPath = $payload['temp_path'] ?? null;
        $fileName = $payload['file_name'] ?? 'sales_import.csv';
        $fileHash = $payload['file_hash'] ?? null;
        $asOfDate = $payload['as_of_date'] ?? now()->toDateString();

        if (! $tempPath || ! FileStorage::exists($tempPath)) {
            return [
                'success' => false,
                'message' => 'Phiên xem trước đã hết hạn hoặc tệp không hợp lệ. Vui lòng chọn lại tệp.',
            ];
        }

        $tempFilePath = FileStorage::path($tempPath);
        $actualFileHash = hash_file('sha256', $tempFilePath);
        if ($actualFileHash === false) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Không thể xác định mã kiểm tra của tệp. Vui lòng tải lên lại.',
            ];
        }

        if ($fileHash !== null && ! hash_equals($actualFileHash, $fileHash)) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Tệp đã thay đổi sau khi xem trước. Vui lòng chọn lại tệp và kiểm tra lại dữ liệu.',
            ];
        }

        $fileHash = $actualFileHash;
        $rows = $this->parseImportFile($tempFilePath, $fileName);
        $header = array_shift($rows) ?? [];
        $expectedHeader = ['product_code', 'sale_date', 'quantity', 'unit_price', 'unit_cost'];
        $headerWithTransactionId = [...$expectedHeader, 'transaction_id'];
        $hasTransactionId = count($header) === 6
            && $this->validateHeader($header, $headerWithTransactionId);
        if (! $this->validateHeader($header, $expectedHeader) && ! $hasTransactionId) {
            FileStorage::delete($tempPath);
            $message = $this->headerErrorMessage(
                $header,
                count($header) > count($expectedHeader) ? $headerWithTransactionId : $expectedHeader
            );

            return [
                'success' => false,
                'message' => $message,
            ];
        }

        $parsed = $this->validateSalesRows($rows, $hasTransactionId);

        if (count($parsed['errors']) > 0) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'Tệp có dòng lỗi. Vui lòng sửa toàn bộ lỗi trước khi xác nhận; chưa có dữ liệu nào được lưu.',
                'errors' => $parsed['errors'],
                'summary' => [
                    'total' => $parsed['total_rows'],
                    'valid' => count($parsed['valid_rows']),
                    'invalid' => count(array_unique(array_column($parsed['errors'], 'row_no'))),
                ],
            ];
        }

        if (count($parsed['valid_rows']) === 0) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Không có dòng dữ liệu hợp lệ để import.',
                'errors' => $parsed['errors'],
            ];
        }

        $validRecords = $parsed['valid_rows'];
        $totalRows = $parsed['total_rows'];
        $validCount = count($validRecords);

        try {
            return DB::transaction(function () use ($branchId, $userId, $fileName, $fileHash, $asOfDate, $totalRows, $validCount, $validRecords, $tempPath) {
                DB::table('branches')
                    ->where('id', $branchId)
                    ->lockForUpdate()
                    ->first();

                if ($this->hasStoredImport($branchId, 'SALES', $fileHash)) {
                    FileStorage::delete($tempPath);

                    return [
                        'success' => false,
                        'message' => 'File đã được import',
                    ];
                }

                $existingSales = $this->excludeExistingSalesRows($validRecords, $branchId);
                $validRecords = $existingSales['rows'];
                $duplicateCount = $existingSales['duplicates_count'];
                $validCount = count($validRecords);
                if ($validCount === 0) {
                    FileStorage::delete($tempPath);

                    return [
                        'success' => false,
                        'message' => 'Không có dòng dữ liệu hợp lệ để import.',
                    ];
                }

                $import = DataImport::create([
                    'branch_id' => $branchId,
                    'user_id' => $userId,
                    'import_type' => 'SALES',
                    'file_name' => $fileName,
                    'file_hash' => $fileHash,
                    'as_of_date' => $asOfDate,
                    'imported_at' => now(),
                    'total_rows' => $totalRows,
                    'valid_rows' => $validCount,
                    'error_rows' => 0,
                    'duplicate_rows' => $duplicateCount,
                    'status' => 'SUCCESS',
                ]);

                $insertRows = array_map(function ($rec) use ($branchId, $import) {
                    return [
                        'import_id' => $import->id,
                        'branch_id' => $branchId,
                        'product_id' => $rec['product_id'],
                        'sale_date' => $rec['sale_date'],
                        'quantity' => $rec['quantity'],
                        'unit_price' => $rec['unit_price'],
                        'unit_cost' => $rec['unit_cost'],
                        'transaction_id' => $rec['transaction_id'],
                    ];
                }, $validRecords);

                foreach (array_chunk($insertRows, 500) as $chunk) {
                    SalesRecord::insert($chunk);
                }

                FileStorage::delete($tempPath);

                return [
                    'success' => true,
                    'message' => "Đã nạp thành công {$validCount} dòng dữ liệu bán hàng vào hệ thống!",
                    'import_id' => $import->id,
                    'status' => $import->status,
                    'total_rows' => $totalRows,
                    'valid_rows' => $validCount,
                    'error_rows' => 0,
                    'duplicate_rows' => $duplicateCount,
                    'file_name' => $fileName,
                    'import_type' => 'SALES',
                    'as_of_date' => $asOfDate,
                ];
            });
        } catch (\PDOException $exception) {
            FileStorage::delete($tempPath);
            $this->recordFailedImport($branchId, $userId, 'SALES', $fileName, $fileHash, null, $totalRows);
            throw $exception;
        }
    }

    private function recordFailedImport(
        int $branchId,
        int $userId,
        string $importType,
        string $fileName,
        string $fileHash,
        ?string $asOfDate,
        int $totalRows
    ): void {
        try {
            DataImport::create([
                'branch_id' => $branchId,
                'user_id' => $userId,
                'import_type' => $importType,
                'file_name' => $fileName,
                'file_hash' => $fileHash,
                'as_of_date' => $asOfDate,
                'imported_at' => now(),
                'total_rows' => $totalRows,
                'valid_rows' => 0,
                'error_rows' => 0,
                'duplicate_rows' => 0,
                'status' => 'FAILED',
                'error_message' => 'Không thể lưu dữ liệu do lỗi cơ sở dữ liệu.',
            ]);
        } catch (\PDOException $recordException) {
            Log::critical('Failed to persist failed import record after database rollback.', [
                'branch_id' => $branchId,
                'import_type' => $importType,
                'file_hash' => $fileHash,
                'original_exception' => get_class($recordException),
                'message' => $recordException->getMessage(),
            ]);
        }
    }

    private function hasStoredImport(int $branchId, string $importType, string $fileHash): bool
    {
        return DataImport::query()
            ->where('branch_id', $branchId)
            ->where('import_type', $importType)
            ->where('file_hash', $fileHash)
            ->whereIn('status', ['SUCCESS', 'PARTIAL_SUCCESS'])
            ->where('valid_rows', '>', 0)
            ->exists();
    }

    private function excludeExistingSalesRows(array $rows, int $branchId): array
    {
        $existingRows = [];

        foreach (array_chunk($rows, 100) as $chunk) {
            $existing = SalesRecord::query()
                ->where('branch_id', $branchId)
                ->where(function ($query) use ($chunk) {
                    foreach ($chunk as $row) {
                        $query->orWhere(function ($query) use ($row) {
                            $query->where('product_id', $row['product_id'])
                                ->where('sale_date', $row['sale_date'])
                                ->where('quantity', $row['quantity'])
                                ->where('unit_price', $row['unit_price'])
                                ->where('unit_cost', $row['unit_cost'])
                                ->when(
                                    $row['transaction_id'] === null,
                                    fn ($query) => $query->whereNull('transaction_id'),
                                    fn ($query) => $query->where('transaction_id', $row['transaction_id'])
                                );
                        });
                    }
                })
                ->get(['product_id', 'sale_date', 'quantity', 'unit_price', 'unit_cost', 'transaction_id']);

            foreach ($existing as $record) {
                $key = implode('|', [
                    $record->product_id,
                    $record->sale_date->format('Y-m-d'),
                    $this->normalizeDuplicateNumber((string) $record->quantity, 3),
                    $this->normalizeDuplicateNumber((string) $record->unit_price, 2),
                    $this->normalizeDuplicateNumber((string) $record->unit_cost, 2),
                    $record->transaction_id ?? '',
                ]);
                $existingRows[$key] = true;
            }
        }

        $newRows = [];
        $duplicatesCount = 0;
        foreach ($rows as $row) {
            $key = implode('|', [
                $row['product_id'],
                $row['sale_date'],
                $this->normalizeDuplicateNumber((string) $row['quantity'], 3),
                $this->normalizeDuplicateNumber((string) $row['unit_price'], 2),
                $this->normalizeDuplicateNumber((string) $row['unit_cost'], 2),
                $row['transaction_id'] ?? '',
            ]);

            if (isset($existingRows[$key])) {
                $duplicatesCount++;

                continue;
            }

            $newRows[] = $row;
        }

        return [
            'rows' => $newRows,
            'duplicates_count' => $duplicatesCount,
        ];
    }

    private function excludeExistingStorageBatches(array $rows, int $branchId): array
    {
        $existingBatches = [];

        foreach (array_chunk($rows, 100) as $chunk) {
            $existing = Storage::query()
                ->where('branch_id', $branchId)
                ->where(function ($query) use ($chunk) {
                    foreach ($chunk as $row) {
                        $query->orWhere(function ($query) use ($row) {
                            $query->where('product_id', $row['product_id'])
                                ->where('code', $row['batch_code']);
                        });
                    }
                })
                ->get(['product_id', 'code']);

            foreach ($existing as $storage) {
                $existingBatches[$storage->product_id][strtolower($storage->code)] = true;
            }
        }

        $newRows = [];
        $duplicatesCount = 0;
        foreach ($rows as $row) {
            if (isset($existingBatches[$row['product_id']][strtolower($row['batch_code'])])) {
                $duplicatesCount++;

                continue;
            }

            $newRows[] = $row;
        }

        return [
            'rows' => $newRows,
            'duplicates_count' => $duplicatesCount,
        ];
    }

    /**
     * Tra cứu Lịch sử Import
     */
    public function getImportHistory(
        ?int $branchId = null,
        ?string $type = null,
        int $perPage = 15,
        ?string $status = null
    ) {
        $query = DataImport::with(['branch', 'user', 'errors'])
            ->orderByDesc('id');

        if ($branchId) {
            $query->where('branch_id', $branchId);
        }

        if ($type) {
            $query->where('import_type', strtoupper($type));
        }

        if ($status) {
            $query->where('status', strtoupper($status));
        }

        return $query->paginate($perPage);
    }

    /**
     * Lấy chi tiết một phiên import kèm danh sách lỗi
     */
    public function getImportDetail(int $importId, ?int $branchId = null)
    {
        $query = DataImport::with(['branch', 'user', 'errors'])->where('id', $importId);
        if ($branchId) {
            $query->where('branch_id', $branchId);
        }

        return $query->first();
    }

    // --- Validation & Helper nội bộ ---

    private function validateStorageRows(array $rows): array
    {
        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');
        $validRows = [];
        $errors = [];
        $seenBatches = [];
        $duplicatesCount = 0;
        $totalRows = 0;

        foreach ($rows as $index => $row) {
            $rowNo = $index + 2;
            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $totalRows++;

            $productCode = trim($row[0] ?? '');
            $batchCode = trim($row[1] ?? '');
            $importDate = trim($row[2] ?? '');
            $expiryDate = trim($row[3] ?? '');
            $qtyRemaining = trim($row[4] ?? '');

            $rowErrors = [];

            if ($productCode === '') {
                $rowErrors[] = ['field' => 'product_code', 'code' => 'REQUIRED', 'reason' => 'Mã sản phẩm không được để trống'];
            } elseif (! isset($products[$productCode])) {
                $rowErrors[] = ['field' => 'product_code', 'code' => 'PRODUCT_NOT_FOUND', 'reason' => "Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng kinh doanh: {$productCode}"];
            }

            if ($batchCode === '') {
                $rowErrors[] = ['field' => 'batch_code', 'code' => 'REQUIRED', 'reason' => 'Mã lô hàng không được để trống'];
            }

            $normalizedImportDate = $this->normalizeDate($importDate);
            if ($normalizedImportDate === null) {
                $rowErrors[] = ['field' => 'import_date', 'code' => 'INVALID_DATE', 'reason' => 'Ngày nhập không hợp lệ (hỗ trợ YYYY-MM-DD hoặc DD/MM/YYYY)'];
            } else {
                $importDate = $normalizedImportDate;
            }

            if ($expiryDate === '') {
                $rowErrors[] = ['field' => 'expiry_date', 'code' => 'REQUIRED', 'reason' => 'Hạn sử dụng không được để trống (hỗ trợ YYYY-MM-DD hoặc DD/MM/YYYY)'];
            } else {
                $normalizedExpiryDate = $this->normalizeDate($expiryDate);
                if ($normalizedExpiryDate === null) {
                    $rowErrors[] = ['field' => 'expiry_date', 'code' => 'INVALID_DATE', 'reason' => 'Hạn sử dụng không hợp lệ (hỗ trợ YYYY-MM-DD hoặc DD/MM/YYYY)'];
                } else {
                    $expiryDate = $normalizedExpiryDate;
                    if ($normalizedImportDate !== null && $expiryDate < $importDate) {
                        $rowErrors[] = ['field' => 'expiry_date', 'code' => 'EXPIRY_BEFORE_IMPORT', 'reason' => "Hạn dùng ({$expiryDate}) không được trước ngày nhập ({$importDate})"];
                    }
                }
            }

            if (! is_numeric($qtyRemaining) || (float) $qtyRemaining < 0) {
                $rowErrors[] = ['field' => 'qty_remaining', 'code' => 'INVALID_QTY', 'reason' => 'Số lượng tồn kho phải là số không âm (>= 0)'];
            }

            if (! empty($rowErrors)) {
                foreach ($rowErrors as $err) {
                    $errors[] = [
                        'row_no' => $rowNo,
                        'field_name' => $err['field'],
                        'error_code' => $err['code'],
                        'reason' => $err['reason'],
                        'row_data' => [
                            'product_code' => $productCode,
                            'batch_code' => $batchCode,
                            'import_date' => $importDate,
                            'expiry_date' => $expiryDate,
                            'qty_remaining' => $qtyRemaining,
                        ],
                    ];
                }
            } else {
                $product = $products[$productCode];
                $normalizedBatchCode = strtolower($batchCode);
                if (isset($seenBatches[$product->id][$normalizedBatchCode])) {
                    $duplicatesCount++;

                    continue;
                }
                $seenBatches[$product->id][$normalizedBatchCode] = true;

                $validRows[] = [
                    'row_no' => $rowNo,
                    'product_id' => $product->id,
                    'product_code' => $productCode,
                    'product_name' => $product->name,
                    'batch_code' => $batchCode,
                    'import_date' => $importDate,
                    'expiry_date' => $expiryDate !== '' ? $expiryDate : null,
                    'qty_remaining' => (float) $qtyRemaining,
                ];
            }
        }

        return [
            'total_rows' => $totalRows,
            'valid_rows' => $validRows,
            'errors' => $errors,
            'duplicates_count' => $duplicatesCount,
        ];
    }

    private function validateSalesRows(array $rows, bool $hasTransactionId = false): array
    {
        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');
        $validRows = [];
        $errors = [];
        $duplicatesCount = 0;
        $totalRows = 0;
        $today = date('Y-m-d');

        foreach ($rows as $index => $row) {
            $rowNo = $index + 2;
            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $totalRows++;

            $productCode = trim($row[0] ?? '');
            $saleDate = trim($row[1] ?? '');
            $qty = trim($row[2] ?? '');
            $price = trim($row[3] ?? '');
            $cost = trim($row[4] ?? '');
            $transactionId = $hasTransactionId ? trim($row[5] ?? '') : '';

            $rowErrors = [];

            if ($productCode === '') {
                $rowErrors[] = [
                    'field' => 'product_code',
                    'code' => 'REQUIRED',
                    'value' => $productCode,
                    'reason' => 'Mã sản phẩm không được để trống.',
                    'suggestion' => 'Nhập mã sản phẩm đang hoạt động trong hệ thống.',
                ];
            } elseif (! isset($products[$productCode])) {
                $rowErrors[] = [
                    'field' => 'product_code',
                    'code' => 'PRODUCT_NOT_FOUND',
                    'value' => $productCode,
                    'reason' => "Mã sản phẩm không tồn tại hoặc ngừng kinh doanh: {$productCode}.",
                    'suggestion' => 'Kiểm tra lại mã sản phẩm hoặc liên hệ Quản lý chuỗi để bổ sung sản phẩm.',
                ];
            }

            $normalizedSaleDate = $this->normalizeDate($saleDate);
            if ($normalizedSaleDate === null) {
                $rowErrors[] = [
                    'field' => 'sale_date',
                    'code' => 'INVALID_DATE',
                    'value' => $saleDate,
                    'reason' => 'Ngày bán không đúng định dạng hoặc không tồn tại.',
                    'suggestion' => 'Nhập ngày hợp lệ theo định dạng YYYY-MM-DD hoặc DD/MM/YYYY.',
                ];
            } else {
                $saleDate = $normalizedSaleDate;
                if ($saleDate > $today) {
                    $rowErrors[] = [
                        'field' => 'sale_date',
                        'code' => 'FUTURE_DATE',
                        'value' => $saleDate,
                        'reason' => 'Ngày bán không được lớn hơn ngày hiện tại.',
                        'suggestion' => 'Sửa ngày bán về hôm nay hoặc một ngày trước đó.',
                    ];
                }
            }

            if (! is_numeric($qty) || (float) $qty <= 0) {
                $rowErrors[] = [
                    'field' => 'quantity',
                    'code' => 'INVALID_QTY',
                    'value' => $qty,
                    'reason' => 'Số lượng bán phải là số lớn hơn 0.',
                    'suggestion' => 'Nhập số lượng lớn hơn 0.',
                ];
            }

            if (! is_numeric($price) || (float) $price < 0) {
                $rowErrors[] = [
                    'field' => 'unit_price',
                    'code' => 'INVALID_PRICE',
                    'value' => $price,
                    'reason' => 'Đơn giá bán phải là số không âm.',
                    'suggestion' => 'Nhập giá bán bằng 0 hoặc lớn hơn.',
                ];
            }

            if (! is_numeric($cost) || (float) $cost < 0) {
                $rowErrors[] = [
                    'field' => 'unit_cost',
                    'code' => 'INVALID_COST',
                    'value' => $cost,
                    'reason' => 'Giá vốn phải là số không âm.',
                    'suggestion' => 'Nhập giá vốn bằng 0 hoặc lớn hơn.',
                ];
            }

            if (mb_strlen($transactionId) > 100) {
                $rowErrors[] = [
                    'field' => 'transaction_id',
                    'code' => 'INVALID_TRANSACTION_ID',
                    'value' => $transactionId,
                    'reason' => 'Mã đơn hàng không được vượt quá 100 ký tự.',
                    'suggestion' => 'Rút ngắn mã đơn hàng còn tối đa 100 ký tự.',
                ];
            }

            if (! empty($rowErrors)) {
                foreach ($rowErrors as $err) {
                    $errors[] = [
                        'row_no' => $rowNo,
                        'field_name' => $err['field'],
                        'error_code' => $err['code'],
                        'value' => $err['value'] ?? null,
                        'reason' => $err['reason'],
                        'suggestion' => $err['suggestion'] ?? $err['reason'],
                        'row_data' => [
                            'product_code' => $productCode,
                            'sale_date' => $saleDate,
                            'quantity' => $qty,
                            'unit_price' => $price,
                            'unit_cost' => $cost,
                            'transaction_id' => $transactionId,
                        ],
                    ];
                }
            } else {
                $product = $products[$productCode];
                $validRows[] = [
                    'row_no' => $rowNo,
                    'product_id' => $product->id,
                    'product_code' => $productCode,
                    'product_name' => $product->name,
                    'sale_date' => $saleDate,
                    'quantity' => (float) $qty,
                    'unit_price' => (float) $price,
                    'unit_cost' => (float) $cost,
                    'transaction_id' => $transactionId !== '' ? $transactionId : null,
                    'total_amount' => (float) $qty * (float) $price,
                ];
            }
        }

        return [
            'total_rows' => $totalRows,
            'valid_rows' => $validRows,
            'errors' => $errors,
            'duplicates_count' => $duplicatesCount,
        ];
    }

    private function normalizeDuplicateNumber(string $value, int $scale): string
    {
        return is_numeric($value)
            ? number_format((float) $value, $scale, '.', '')
            : trim($value);
    }

    private function parseCsv(string $path): array
    {
        $rows = [];
        if (($handle = fopen($path, 'r')) !== false) {
            while (($data = fgetcsv($handle, 2000, ',')) !== false) {
                $rows[] = $data;
            }
            fclose($handle);
        }

        return $rows;
    }

    private function parseImportFile(string $path, string $fileName): array
    {
        $extension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        if (! in_array($extension, ['xlsx', 'xls'], true)) {
            return $this->parseCsv($path);
        }

        try {
            $spreadsheet = IOFactory::load($path);
            $rows = $spreadsheet->getActiveSheet()->toArray(null, true, true, true);
            $spreadsheet->disconnectWorksheets();

            $normalized = array_map(function ($row) {
                return array_values($row);
            }, $rows);

            return array_values(array_filter($normalized, function ($row) {
                foreach ($row as $value) {
                    if (trim((string) $value) !== '') {
                        return true;
                    }
                }

                return false;
            }));
        } catch (\Throwable) {
            return [];
        }
    }

    private function hasNonEmptyRow(array $rows): bool
    {
        foreach ($rows as $row) {
            foreach ($row as $value) {
                if (trim((string) $value) !== '') {
                    return true;
                }
            }
        }

        return false;
    }

    private function emptyImportResult(): array
    {
        return [
            'success' => false,
            'can_confirm' => false,
            'message' => 'File không có dữ liệu để import',
            'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
            'valid_rows' => [],
            'errors' => [],
        ];
    }

    private function storePreviewFile(UploadedFile $file): string
    {
        $extension = strtolower($file->getClientOriginalExtension());
        $name = Str::uuid()->toString().'.'.$extension;

        return $file->storeAs('temp_imports', $name);
    }

    private function validateHeader(array $actual, array $expected): bool
    {
        return $this->normalizeHeader($actual) === array_map('strtolower', $expected);
    }

    private function headerErrorMessage(array $actual, array $expected): string
    {
        $actualClean = $this->normalizeHeader($actual);
        $expectedClean = array_map('strtolower', $expected);
        $missing = array_values(array_diff($expectedClean, $actualClean));
        $extra = array_values(array_diff($actualClean, $expectedClean));
        $details = [];

        if ($missing !== []) {
            $details[] = 'Thiếu cột: '.implode(', ', $missing).'.';
        }
        if ($extra !== []) {
            $extra = array_map(fn ($column) => $column === '' ? '(cột trống)' : $column, $extra);
            $details[] = 'Cột thừa hoặc không hỗ trợ: '.implode(', ', $extra).'.';
        }
        if ($missing === [] && $extra === []) {
            $details[] = 'Thứ tự cột hiện tại không đúng.';
        }

        return 'Header không hợp lệ. '.implode(' ', $details).' Thứ tự yêu cầu: '.implode(', ', $expected).'.';
    }

    private function normalizeHeader(array $header): array
    {
        return array_map(function ($val) {
            $clean = preg_replace('/^\xEF\xBB\xBF/', '', (string) $val);
            $clean = preg_replace('/[\x00-\x1F\x80-\xFF]/', '', $clean);

            return trim(strtolower($clean));
        }, $header);
    }

    private function normalizeDate(string $raw): ?string
    {
        $val = trim(preg_replace('/^\xEF\xBB\xBF/', '', $raw));
        if ($val === '') {
            return null;
        }

        // Bỏ phần giờ nếu có (VD: 2026-11-01T00:00:00Z hoặc 01/11/2026 08:30:00)
        $val = preg_replace('/[T\s].*$/', '', $val);

        // 1. YYYY-MM-DD hoặc YYYY/MM/DD (kể cả 1 chữ số tháng/ngày)
        if (preg_match('/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/', $val, $m)) {
            $y = (int) $m[1];
            $mo = (int) $m[2];
            $d = (int) $m[3];
            if ($y >= 1900 && $y <= 2100 && checkdate($mo, $d, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $mo, $d);
            }

            return null;
        }

        // 2. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (ưu tiên chuẩn Việt Nam; nếu phần 2 > 12 thì tự nhận diện MM/DD/YYYY của Excel US)
        if (preg_match('/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/', $val, $m)) {
            $p1 = (int) $m[1];
            $p2 = (int) $m[2];
            $y = (int) $m[3];
            if ($y < 1900 || $y > 2100) {
                return null;
            }
            // Chuẩn Việt Nam: DD/MM/YYYY
            if (checkdate($p2, $p1, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $p2, $p1);
            }
            // Fallback chuẩn Excel US: MM/DD/YYYY (VD: 11/25/2026)
            if (checkdate($p1, $p2, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $p1, $p2);
            }

            return null;
        }

        return null;
    }

    private function isValidDate(string $date): bool
    {
        return $this->normalizeDate($date) !== null;
    }
}

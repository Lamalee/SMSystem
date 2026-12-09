<?php

namespace App\Services;

use App\Models\BranchProduct;
use App\Models\DataImport;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\Storage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage as FileStorage;

class ImportService
{
    /**
     * Preview CSV Nhập kho (STORAGE) - Chuẩn 5 cột:
     * product_code, batch_code, import_date, expiry_date, qty_remaining
     * Quy tắc All-or-Nothing: Chỉ cho xác nhận khi 0 lỗi và có ít nhất 1 dòng hợp lệ.
     */
    public function previewStorage(UploadedFile $file, int $branchId, ?string $asOfDate = null): array
    {
        $rows = $this->parseCsv($file->getRealPath());
        if (empty($rows)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'File CSV không có dữ liệu hoặc không đúng định dạng.',
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $header = array_shift($rows);
        $expectedHeader = ['product_code', 'batch_code', 'import_date', 'expiry_date', 'qty_remaining'];
        if (! $this->validateHeader($header, $expectedHeader)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'Cột tiêu đề không đúng chuẩn 5 cột: ' . implode(', ', $expectedHeader),
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $parsed = $this->validateStorageRows($rows);
        $canConfirm = count($parsed['valid_rows']) > 0 && count($parsed['errors']) === 0;

        // Chỉ lưu file tạm nếu file 100% hợp lệ và sẵn sàng xác nhận
        $tempPath = $canConfirm ? $file->store('temp_imports') : null;
        $fileHash = hash_file('sha256', $file->getRealPath());

        return [
            'success' => true,
            'can_confirm' => $canConfirm,
            'message' => $canConfirm
                ? 'Tệp dữ liệu hợp lệ 100%. Bạn có thể xác nhận nhập hàng.'
                : 'Tệp dữ liệu có lỗi. Hệ thống không hỗ trợ import một phần, vui lòng sửa lỗi và chọn lại tệp.',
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
     * Xác nhận lưu dữ liệu Nhập kho (All-or-Nothing trong DB::transaction).
     * Lô chưa có -> tạo mới; Lô đã có -> cập nhật số lượng tồn thực tế qty_remaining.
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

        $rows = $this->parseCsv(FileStorage::path($tempPath));
        array_shift($rows); // Bỏ dòng header
        $parsed = $this->validateStorageRows($rows);

        // Chặn cứng All-or-Nothing ở phía Backend
        if (count($parsed['errors']) > 0 || count($parsed['valid_rows']) === 0) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Tệp dữ liệu vẫn còn lỗi. Hệ thống không cho phép import một phần, vui lòng sửa file và tải lại.',
                'errors' => $parsed['errors'],
            ];
        }

        $validRecords = $parsed['valid_rows'];
        $totalRows = $parsed['total_rows'];
        $validCount = count($validRecords);

        return DB::transaction(function () use ($branchId, $userId, $fileName, $fileHash, $asOfDate, $totalRows, $validCount, $validRecords, $tempPath) {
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
                'error_rows' => 0,
                'duplicate_rows' => 0,
                'status' => 'SUCCESS',
            ]);

            foreach ($validRecords as $rec) {
                // Nếu chưa có lô (branch_id, product_id, code) -> tạo mới; đã có -> cập nhật qty_remaining
                Storage::updateOrCreate(
                    [
                        'branch_id' => $branchId,
                        'product_id' => $rec['product_id'],
                        'code' => $rec['batch_code'],
                    ],
                    [
                        'import_id' => $import->id,
                        'import_date' => $rec['import_date'],
                        'expiry_date' => $rec['expiry_date'],
                        'qty_remaining' => $rec['qty_remaining'],
                    ]
                );

                BranchProduct::firstOrCreate(
                    ['branch_id' => $branchId, 'product_id' => $rec['product_id']],
                    ['min_stock' => 10, 'is_active' => true]
                );
            }

            FileStorage::delete($tempPath);

            return [
                'success' => true,
                'message' => "Đã nhập kho thành công {$validCount} lô hàng vào hệ thống!",
                'import_id' => $import->id,
                'status' => $import->status,
                'total_rows' => $totalRows,
                'valid_rows' => $validCount,
                'error_rows' => 0,
                'duplicate_rows' => 0,
                'file_name' => $fileName,
                'import_type' => 'STORAGE',
                'as_of_date' => $asOfDate,
            ];
        });
    }

    /**
     * Preview CSV Bán hàng (SALES) - Chuẩn 5 cột:
     * product_code, sale_date, quantity, unit_price, unit_cost
     * Quy tắc All-or-Nothing: Chỉ cho xác nhận khi 0 lỗi và có ít nhất 1 dòng hợp lệ.
     */
    public function previewSales(UploadedFile $file, int $branchId): array
    {
        $rows = $this->parseCsv($file->getRealPath());
        if (empty($rows)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'File CSV không có dữ liệu hoặc không đúng định dạng.',
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $header = array_shift($rows);
        $expectedHeader = ['product_code', 'sale_date', 'quantity', 'unit_price', 'unit_cost'];
        if (! $this->validateHeader($header, $expectedHeader)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'Cột tiêu đề không đúng chuẩn 5 cột: ' . implode(', ', $expectedHeader),
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $parsed = $this->validateSalesRows($rows);
        $canConfirm = count($parsed['valid_rows']) > 0 && count($parsed['errors']) === 0;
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

        if ($canConfirm && $this->hasSuccessfulImport($branchId, 'SALES', $fileHash)) {
            return [
                'success' => false,
                'can_confirm' => false,
                'message' => 'Tệp này đã được import thành công cho chi nhánh. Hệ thống từ chối import lại để tránh trùng doanh số.',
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

        $tempPath = $canConfirm ? $file->store('temp_imports') : null;

        return [
            'success' => true,
            'can_confirm' => $canConfirm,
            'message' => $canConfirm
                ? 'Tệp dữ liệu bán hàng hợp lệ 100%. Bạn có thể xác nhận import.'
                : 'Tệp dữ liệu có lỗi. Hệ thống không hỗ trợ import một phần, vui lòng sửa lỗi và chọn lại tệp.',
            'file_name' => $file->getClientOriginalName(),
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
     * Xác nhận lưu dữ liệu Bán hàng (All-or-Nothing trong DB::transaction)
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
        $rows = $this->parseCsv($tempFilePath);
        array_shift($rows);
        $parsed = $this->validateSalesRows($rows);

        if (count($parsed['errors']) > 0 || count($parsed['valid_rows']) === 0) {
            FileStorage::delete($tempPath);

            return [
                'success' => false,
                'message' => 'Tệp dữ liệu vẫn còn lỗi. Hệ thống không cho phép import một phần, vui lòng sửa file và tải lại.',
                'errors' => $parsed['errors'],
            ];
        }

        $validRecords = $parsed['valid_rows'];
        $totalRows = $parsed['total_rows'];
        $validCount = count($validRecords);

        return DB::transaction(function () use ($branchId, $userId, $fileName, $fileHash, $asOfDate, $totalRows, $validCount, $validRecords, $tempPath) {
            DB::table('branches')
                ->where('id', $branchId)
                ->lockForUpdate()
                ->first();

            if ($this->hasSuccessfulImport($branchId, 'SALES', $fileHash)) {
                FileStorage::delete($tempPath);

                return [
                    'success' => false,
                    'message' => 'Tệp này đã được import thành công cho chi nhánh. Hệ thống từ chối import lại để tránh trùng doanh số.',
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
                'duplicate_rows' => 0,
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
                'duplicate_rows' => 0,
                'file_name' => $fileName,
                'import_type' => 'SALES',
                'as_of_date' => $asOfDate,
            ];
        });
    }

    private function hasSuccessfulImport(int $branchId, string $importType, string $fileHash): bool
    {
        return DataImport::query()
            ->where('branch_id', $branchId)
            ->where('import_type', $importType)
            ->where('file_hash', $fileHash)
            ->where('status', 'SUCCESS')
            ->exists();
    }

    /**
     * Tra cứu Lịch sử Import
     */
    public function getImportHistory(?int $branchId = null, ?string $type = null, int $perPage = 15)
    {
        $query = DataImport::with(['branch', 'user', 'errors'])
            ->orderByDesc('id');

        if ($branchId) {
            $query->where('branch_id', $branchId);
        }

        if ($type) {
            $query->where('import_type', strtoupper($type));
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

            if ($productCode !== '' && $batchCode !== '') {
                $batchKey = $productCode . '|' . $batchCode;
                if (isset($seenBatches[$batchKey])) {
                    $duplicatesCount++;
                    $rowErrors[] = ['field' => 'batch_code', 'code' => 'DUPLICATE_BATCH', 'reason' => "Trùng mã lô {$batchCode} của sản phẩm {$productCode} trong cùng tệp"];
                } else {
                    $seenBatches[$batchKey] = true;
                }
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

    private function validateSalesRows(array $rows): array
    {
        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');
        $validRows = [];
        $errors = [];
        $seenRows = [];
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

            $rowErrors = [];

            if ($productCode === '' || ! isset($products[$productCode])) {
                $rowErrors[] = ['field' => 'product_code', 'code' => 'PRODUCT_NOT_FOUND', 'reason' => "Mã sản phẩm không tồn tại hoặc ngừng kinh doanh: {$productCode}"];
            }

            $normalizedSaleDate = $this->normalizeDate($saleDate);
            if ($normalizedSaleDate === null) {
                $rowErrors[] = ['field' => 'sale_date', 'code' => 'INVALID_DATE', 'reason' => 'Ngày bán không hợp lệ (hỗ trợ YYYY-MM-DD hoặc DD/MM/YYYY)'];
            } else {
                $saleDate = $normalizedSaleDate;
                if ($saleDate > $today) {
                    $rowErrors[] = ['field' => 'sale_date', 'code' => 'FUTURE_DATE', 'reason' => 'Ngày bán không được lớn hơn ngày hiện tại'];
                }
            }

            if (! is_numeric($qty) || (float) $qty <= 0) {
                $rowErrors[] = ['field' => 'quantity', 'code' => 'INVALID_QTY', 'reason' => 'Số lượng bán phải lớn hơn 0'];
            }

            if (! is_numeric($price) || (float) $price < 0) {
                $rowErrors[] = ['field' => 'unit_price', 'code' => 'INVALID_PRICE', 'reason' => 'Đơn giá bán không được âm'];
            }

            if (! is_numeric($cost) || (float) $cost < 0) {
                $rowErrors[] = ['field' => 'unit_cost', 'code' => 'INVALID_COST', 'reason' => 'Giá vốn không được âm'];
            }

            $lineKey = implode('|', [
                $productCode,
                $saleDate,
                $this->normalizeDuplicateNumber($qty, 3),
                $this->normalizeDuplicateNumber($price, 2),
                $this->normalizeDuplicateNumber($cost, 2),
            ]);
            if (isset($seenRows[$lineKey])) {
                $duplicatesCount++;
                $rowErrors[] = [
                    'field' => 'product_code',
                    'code' => 'DUPLICATE_ROW',
                    'reason' => 'Dòng bán hàng bị trùng trong cùng tệp',
                ];
            } else {
                $seenRows[$lineKey] = true;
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
                            'sale_date' => $saleDate,
                            'quantity' => $qty,
                            'unit_price' => $price,
                            'unit_cost' => $cost,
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

    private function validateHeader(array $actual, array $expected): bool
    {
        $actualClean = array_map(function ($val) {
            $clean = preg_replace('/^\xEF\xBB\xBF/', '', (string) $val);
            $clean = preg_replace('/[\x00-\x1F\x80-\xFF]/', '', $clean);

            return trim(strtolower($clean));
        }, $actual);

        $expectedClean = array_map('strtolower', $expected);

        return $actualClean === $expectedClean;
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

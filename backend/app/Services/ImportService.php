<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\BranchProduct;
use App\Models\DataImport;
use App\Models\ImportError;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\Storage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage as FileStorage;

class ImportService
{
    /**
     * Preview CSV Nhập kho (Storage)
     */
    public function previewStorage(UploadedFile $file, int $branchId, ?string $asOfDate = null): array
    {
        $rows = $this->parseCsv($file);
        if (empty($rows)) {
            return [
                'success' => false,
                'message' => 'File CSV không có dữ liệu hoặc không đúng định dạng.',
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $header = array_shift($rows);
        $expectedHeader = ['product_code', 'batch_code', 'import_date', 'expiry_date', 'qty_received', 'qty_remaining'];
        if (!$this->validateHeader($header, $expectedHeader)) {
            return [
                'success' => false,
                'message' => 'Cột tiêu đề không đúng chuẩn: ' . implode(',', $expectedHeader),
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');
        $validRows = [];
        $errors = [];
        $seenBatches = [];
        $duplicatesCount = 0;

        foreach ($rows as $index => $row) {
            $rowNo = $index + 2; // Dòng 1 là header
            if (count(array_filter($row)) === 0) {
                continue; // Bỏ qua dòng trống
            }

            $productCode = trim($row[0] ?? '');
            $batchCode = trim($row[1] ?? '');
            $importDate = trim($row[2] ?? '');
            $expiryDate = trim($row[3] ?? '');
            $qtyReceived = trim($row[4] ?? '');
            $qtyRemaining = trim($row[5] ?? '');

            $rowErrors = [];

            // 1. Kiểm tra sản phẩm
            if (empty($productCode)) {
                $rowErrors[] = ['field' => 'product_code', 'code' => 'REQUIRED', 'reason' => 'Mã sản phẩm không được để trống'];
            } elseif (!isset($products[$productCode])) {
                $rowErrors[] = ['field' => 'product_code', 'code' => 'PRODUCT_NOT_FOUND', 'reason' => "Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng kinh doanh: {$productCode}"];
            }

            // 2. Kiểm tra mã lô
            if (empty($batchCode)) {
                $rowErrors[] = ['field' => 'batch_code', 'code' => 'REQUIRED', 'reason' => 'Mã lô không được để trống'];
            }

            // 3. Kiểm tra ngày nhập
            if (empty($importDate) || !$this->isValidDate($importDate)) {
                $rowErrors[] = ['field' => 'import_date', 'code' => 'INVALID_DATE', 'reason' => 'Ngày nhập không hợp lệ (định dạng YYYY-MM-DD)'];
            }

            // 4. Kiểm tra ngày hết hạn
            if (!empty($expiryDate)) {
                if (!$this->isValidDate($expiryDate)) {
                    $rowErrors[] = ['field' => 'expiry_date', 'code' => 'INVALID_DATE', 'reason' => 'Hạn sử dụng không hợp lệ (định dạng YYYY-MM-DD)'];
                } elseif (!empty($importDate) && $expiryDate < $importDate) {
                    $rowErrors[] = ['field' => 'expiry_date', 'code' => 'EXPIRY_BEFORE_IMPORT', 'reason' => "Hạn dùng ({$expiryDate}) không được trước ngày nhập ({$importDate})"];
                }
            }

            // 5. Kiểm tra số lượng
            if (!is_numeric($qtyReceived) || (float)$qtyReceived <= 0) {
                $rowErrors[] = ['field' => 'qty_received', 'code' => 'INVALID_QTY', 'reason' => 'Số lượng nhập phải lớn hơn 0'];
            }

            if (!is_numeric($qtyRemaining) || (float)$qtyRemaining < 0) {
                $rowErrors[] = ['field' => 'qty_remaining', 'code' => 'INVALID_QTY', 'reason' => 'Số lượng còn lại không được âm'];
            } elseif (is_numeric($qtyReceived) && (float)$qtyRemaining > (float)$qtyReceived) {
                $rowErrors[] = ['field' => 'qty_remaining', 'code' => 'REMAINING_EXCEEDS_RECEIVED', 'reason' => 'Số lượng còn lại không được lớn hơn số lượng nhập'];
            }

            // 6. Kiểm tra trùng mã lô trong cùng file
            $batchKey = $productCode . '|' . $batchCode;
            if (isset($seenBatches[$batchKey])) {
                $duplicatesCount++;
            } else {
                $seenBatches[$batchKey] = true;
            }

            if (!empty($rowErrors)) {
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
                            'qty_received' => $qtyReceived,
                            'qty_remaining' => $qtyRemaining,
                        ]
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
                    'expiry_date' => !empty($expiryDate) ? $expiryDate : null,
                    'qty_received' => (float)$qtyReceived,
                    'qty_remaining' => (float)$qtyRemaining,
                ];
            }
        }

        // Lưu tạm file để xác nhận sau
        $tempPath = $file->store('temp_imports');
        $fileHash = hash_file('sha256', $file->getRealPath());

        return [
            'success' => true,
            'file_name' => $file->getClientOriginalName(),
            'temp_path' => $tempPath,
            'file_hash' => $fileHash,
            'as_of_date' => $asOfDate ?: date('Y-m-d'),
            'summary' => [
                'total' => count($rows),
                'valid' => count($validRows),
                'invalid' => count(array_unique(array_column($errors, 'row_no'))),
                'duplicates' => $duplicatesCount,
            ],
            'valid_rows' => array_slice($validRows, 0, 50), // Trả tối đa 50 dòng để xem trước nhanh
            'valid_rows_count' => count($validRows),
            'errors' => $errors,
        ];
    }

    /**
     * Xác nhận lưu dữ liệu Nhập kho (Storage Confirm)
     */
    public function confirmStorage(int $branchId, int $userId, array $payload): array
    {
        $tempPath = $payload['temp_path'] ?? null;
        $fileName = $payload['file_name'] ?? 'storage_import.csv';
        $fileHash = $payload['file_hash'] ?? null;
        $asOfDate = $payload['as_of_date'] ?? date('Y-m-d');

        if (!$tempPath || !FileStorage::exists($tempPath)) {
            return ['success' => false, 'message' => 'Phiên xem trước đã hết hạn. Vui lòng tải lại file.'];
        }

        $fullPath = FileStorage::path($tempPath);
        $handle = fopen($fullPath, 'r');
        $header = fgetcsv($handle);
        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');

        $totalRows = 0;
        $validCount = 0;
        $errorCount = 0;
        $errorRecords = [];
        $validRecords = [];

        $rowNo = 1;
        while (($row = fgetcsv($handle)) !== false) {
            $rowNo++;
            if (count(array_filter($row)) === 0) continue;
            $totalRows++;

            $productCode = trim($row[0] ?? '');
            $batchCode = trim($row[1] ?? '');
            $importDate = trim($row[2] ?? '');
            $expiryDate = trim($row[3] ?? '');
            $qtyReceived = trim($row[4] ?? '');
            $qtyRemaining = trim($row[5] ?? '');

            // Thẩm định
            $isProductValid = !empty($productCode) && isset($products[$productCode]);
            $isBatchValid = !empty($batchCode);
            $isDateValid = !empty($importDate) && $this->isValidDate($importDate);
            $isExpiryValid = empty($expiryDate) || ($this->isValidDate($expiryDate) && $expiryDate >= $importDate);
            $isQtyValid = is_numeric($qtyReceived) && (float)$qtyReceived > 0 && is_numeric($qtyRemaining) && (float)$qtyRemaining >= 0 && (float)$qtyRemaining <= (float)$qtyReceived;

            if ($isProductValid && $isBatchValid && $isDateValid && $isExpiryValid && $isQtyValid) {
                $validCount++;
                $validRecords[] = [
                    'branch_id' => $branchId,
                    'product_id' => $products[$productCode]->id,
                    'code' => $batchCode,
                    'import_date' => $importDate,
                    'expiry_date' => !empty($expiryDate) ? $expiryDate : null,
                    'qty_received' => (float)$qtyReceived,
                    'qty_remaining' => (float)$qtyRemaining,
                ];
            } else {
                $errorCount++;
                $errorRecords[] = [
                    'row_no' => $rowNo,
                    'reason' => 'Dữ liệu không hợp lệ hoặc thiếu thông tin bắt buộc',
                    'row_data' => json_encode($row),
                ];
            }
        }
        fclose($handle);

        // Lưu vào CSDL trong Database Transaction
        return DB::transaction(function () use ($branchId, $userId, $fileName, $fileHash, $asOfDate, $totalRows, $validCount, $errorCount, $validRecords, $errorRecords, $tempPath) {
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
                'error_rows' => $errorCount,
                'duplicate_rows' => 0,
                'status' => $errorCount === 0 ? 'SUCCESS' : ($validCount > 0 ? 'PARTIAL_SUCCESS' : 'FAILED'),
            ]);

            // Cập nhật hoặc thêm mới vào bảng storages (Upsert theo branch_id, product_id, code)
            foreach ($validRecords as $rec) {
                Storage::updateOrCreate(
                    [
                        'branch_id' => $rec['branch_id'],
                        'product_id' => $rec['product_id'],
                        'code' => $rec['code'],
                    ],
                    [
                        'import_id' => $import->id,
                        'import_date' => $rec['import_date'],
                        'expiry_date' => $rec['expiry_date'],
                        'qty_received' => $rec['qty_received'],
                        'qty_remaining' => $rec['qty_remaining'],
                    ]
                );

                // Đảm bảo sản phẩm có trong bảng liên kết branch_products
                BranchProduct::firstOrCreate(
                    ['branch_id' => $rec['branch_id'], 'product_id' => $rec['product_id']],
                    ['min_stock' => 10, 'is_active' => true]
                );
            }

            // Lưu các dòng lỗi vào bảng import_errors
            foreach ($errorRecords as $err) {
                ImportError::create([
                    'import_id' => $import->id,
                    'row_no' => $err['row_no'],
                    'reason' => $err['reason'],
                    'row_data' => $err['row_data'],
                ]);
            }

            // Xóa file tạm
            FileStorage::delete($tempPath);

            return [
                'success' => true,
                'message' => "Đã hoàn tất nạp dữ liệu nhập kho! {$validCount} dòng thành công, {$errorCount} dòng lỗi.",
                'import_id' => $import->id,
                'status' => $import->status,
                'valid_rows' => $validCount,
                'error_rows' => $errorCount,
            ];
        });
    }

    /**
     * Preview CSV Bán hàng (Sales)
     */
    public function previewSales(UploadedFile $file, int $branchId): array
    {
        $rows = $this->parseCsv($file);
        if (empty($rows)) {
            return [
                'success' => false,
                'message' => 'File CSV không có dữ liệu hoặc không đúng định dạng.',
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $header = array_shift($rows);
        $expectedHeader = ['product_code', 'sale_date', 'quantity', 'unit_price', 'unit_cost'];
        if (!$this->validateHeader($header, $expectedHeader)) {
            return [
                'success' => false,
                'message' => 'Cột tiêu đề không đúng chuẩn: ' . implode(',', $expectedHeader),
                'summary' => ['total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicates' => 0],
                'valid_rows' => [],
                'errors' => [],
            ];
        }

        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');
        $validRows = [];
        $errors = [];
        $duplicatesCount = 0;
        $seenRows = [];
        $today = date('Y-m-d');

        foreach ($rows as $index => $row) {
            $rowNo = $index + 2;
            if (count(array_filter($row)) === 0) continue;

            $productCode = trim($row[0] ?? '');
            $saleDate = trim($row[1] ?? '');
            $qty = trim($row[2] ?? '');
            $price = trim($row[3] ?? '');
            $cost = trim($row[4] ?? '');

            $rowErrors = [];

            if (empty($productCode) || !isset($products[$productCode])) {
                $rowErrors[] = ['field' => 'product_code', 'code' => 'PRODUCT_NOT_FOUND', 'reason' => "Mã sản phẩm không tồn tại: {$productCode}"];
            }

            if (empty($saleDate) || !$this->isValidDate($saleDate)) {
                $rowErrors[] = ['field' => 'sale_date', 'code' => 'INVALID_DATE', 'reason' => 'Ngày bán không hợp lệ (YYYY-MM-DD)'];
            } elseif ($saleDate > $today) {
                $rowErrors[] = ['field' => 'sale_date', 'code' => 'FUTURE_DATE', 'reason' => 'Ngày bán không được lớn hơn ngày hiện tại'];
            }

            if (!is_numeric($qty) || (float)$qty <= 0) {
                $rowErrors[] = ['field' => 'quantity', 'code' => 'INVALID_QTY', 'reason' => 'Số lượng bán phải lớn hơn 0'];
            }

            if (!is_numeric($price) || (float)$price < 0) {
                $rowErrors[] = ['field' => 'unit_price', 'code' => 'INVALID_PRICE', 'reason' => 'Đơn giá bán không được âm'];
            }

            if (!is_numeric($cost) || (float)$cost < 0) {
                $rowErrors[] = ['field' => 'unit_cost', 'code' => 'INVALID_COST', 'reason' => 'Giá vốn không được âm'];
            }

            $lineKey = "{$productCode}|{$saleDate}|{$qty}|{$price}|{$cost}";
            if (isset($seenRows[$lineKey])) {
                $duplicatesCount++;
            } else {
                $seenRows[$lineKey] = true;
            }

            if (!empty($rowErrors)) {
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
                        ]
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
                    'quantity' => (float)$qty,
                    'unit_price' => (float)$price,
                    'unit_cost' => (float)$cost,
                    'total_amount' => (float)$qty * (float)$price,
                ];
            }
        }

        $tempPath = $file->store('temp_imports');
        $fileHash = hash_file('sha256', $file->getRealPath());

        return [
            'success' => true,
            'file_name' => $file->getClientOriginalName(),
            'temp_path' => $tempPath,
            'file_hash' => $fileHash,
            'summary' => [
                'total' => count($rows),
                'valid' => count($validRows),
                'invalid' => count(array_unique(array_column($errors, 'row_no'))),
                'duplicates' => $duplicatesCount,
            ],
            'valid_rows' => array_slice($validRows, 0, 50),
            'valid_rows_count' => count($validRows),
            'errors' => $errors,
        ];
    }

    /**
     * Xác nhận lưu dữ liệu Bán hàng (Sales Confirm)
     */
    public function confirmSales(int $branchId, int $userId, array $payload): array
    {
        $tempPath = $payload['temp_path'] ?? null;
        $fileName = $payload['file_name'] ?? 'sales_import.csv';
        $fileHash = $payload['file_hash'] ?? null;

        if (!$tempPath || !FileStorage::exists($tempPath)) {
            return ['success' => false, 'message' => 'Phiên xem trước đã hết hạn. Vui lòng tải lại file.'];
        }

        $fullPath = FileStorage::path($tempPath);
        $handle = fopen($fullPath, 'r');
        $header = fgetcsv($handle);
        $products = Product::where('status', 'ACTIVE')->get()->keyBy('code');

        $totalRows = 0;
        $validCount = 0;
        $errorCount = 0;
        $errorRecords = [];
        $validRecords = [];

        $rowNo = 1;
        $today = date('Y-m-d');
        while (($row = fgetcsv($handle)) !== false) {
            $rowNo++;
            if (count(array_filter($row)) === 0) continue;
            $totalRows++;

            $productCode = trim($row[0] ?? '');
            $saleDate = trim($row[1] ?? '');
            $qty = trim($row[2] ?? '');
            $price = trim($row[3] ?? '');
            $cost = trim($row[4] ?? '');

            $isProductValid = !empty($productCode) && isset($products[$productCode]);
            $isDateValid = !empty($saleDate) && $this->isValidDate($saleDate) && $saleDate <= $today;
            $isQtyValid = is_numeric($qty) && (float)$qty > 0;
            $isPriceValid = is_numeric($price) && (float)$price >= 0;
            $isCostValid = is_numeric($cost) && (float)$cost >= 0;

            if ($isProductValid && $isDateValid && $isQtyValid && $isPriceValid && $isCostValid) {
                $validCount++;
                $validRecords[] = [
                    'branch_id' => $branchId,
                    'product_id' => $products[$productCode]->id,
                    'sale_date' => $saleDate,
                    'quantity' => (float)$qty,
                    'unit_price' => (float)$price,
                    'unit_cost' => (float)$cost,
                ];
            } else {
                $errorCount++;
                $errorRecords[] = [
                    'row_no' => $rowNo,
                    'reason' => 'Dữ liệu bán hàng không hợp lệ',
                    'row_data' => json_encode($row),
                ];
            }
        }
        fclose($handle);

        return DB::transaction(function () use ($branchId, $userId, $fileName, $fileHash, $totalRows, $validCount, $errorCount, $validRecords, $errorRecords, $tempPath) {
            $import = DataImport::create([
                'branch_id' => $branchId,
                'user_id' => $userId,
                'import_type' => 'SALES',
                'file_name' => $fileName,
                'file_hash' => $fileHash,
                'as_of_date' => now()->toDateString(),
                'imported_at' => now(),
                'total_rows' => $totalRows,
                'valid_rows' => $validCount,
                'error_rows' => $errorCount,
                'duplicate_rows' => 0,
                'status' => $errorCount === 0 ? 'SUCCESS' : ($validCount > 0 ? 'PARTIAL_SUCCESS' : 'FAILED'),
            ]);

            // Thêm các dòng bán hàng vào sales_records
            $chunkSize = 500;
            foreach (array_chunk($validRecords, $chunkSize) as $chunk) {
                foreach ($chunk as &$rec) {
                    $rec['import_id'] = $import->id;
                }
                SalesRecord::insert($chunk);
            }

            foreach ($errorRecords as $err) {
                ImportError::create([
                    'import_id' => $import->id,
                    'row_no' => $err['row_no'],
                    'reason' => $err['reason'],
                    'row_data' => $err['row_data'],
                ]);
            }

            FileStorage::delete($tempPath);

            return [
                'success' => true,
                'message' => "Đã hoàn tất nạp dữ liệu bán hàng! {$validCount} dòng thành công, {$errorCount} dòng lỗi.",
                'import_id' => $import->id,
                'status' => $import->status,
                'valid_rows' => $validCount,
                'error_rows' => $errorCount,
            ];
        });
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

    // --- Helper nội bộ ---

    private function parseCsv(UploadedFile $file): array
    {
        $rows = [];
        if (($handle = fopen($file->getRealPath(), 'r')) !== false) {
            while (($data = fgetcsv($handle, 1000, ',')) !== false) {
                $rows[] = $data;
            }
            fclose($handle);
        }
        return $rows;
    }

    private function validateHeader(array $actual, array $expected): bool
    {
        $actualClean = array_map(function ($val) {
            return trim(strtolower(preg_replace('/[\x00-\x1F\x80-\xFF]/', '', $val)));
        }, $actual);

        $expectedClean = array_map('strtolower', $expected);
        return $actualClean === $expectedClean;
    }

    private function isValidDate(string $date): bool
    {
        $d = \DateTime::createFromFormat('Y-m-d', $date);
        return $d && $d->format('Y-m-d') === $date;
    }
}

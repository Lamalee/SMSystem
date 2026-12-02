<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoOperationalDataSeeder extends Seeder
{
    /**
     * Seed dữ liệu vận hành vừa đủ nhưng đầy đủ mọi kịch bản kiểm thử (Batch 1 - 4):
     * - data_imports (SUCCESS & FAILED cho STORAGE và SALES) + import_errors
     * - storages (đủ trạng thái: Quá hạn, Sắp hết hạn khẩn cấp <= 7d, Cận hạn <= 15d, Tồn ổn định, Nhiều lô/SP, Tồn thấp, Hết hàng)
     * - sales_records (trải đều 2 kỳ: 30 ngày gần nhất & 31-60 ngày trước, đủ 5 nhóm hàng, đủ 3 nhóm FAST/MEDIUM/SLOW)
     * - Chi nhánh 4 cố tình để trống dữ liệu để test case "Chưa có dữ liệu" khi so sánh chi nhánh (UC-19).
     */
    public function run(): void
    {
        // Idempotent: nếu đã seed bộ dữ liệu mẫu này rồi thì bỏ qua để không tạo trùng
        if (DB::table('data_imports')->where('file_name', 'seed_storage_cn1.csv')->exists()) {
            return;
        }

        $today = date('Y-m-d');
        $shift = static fn (int $days): string => date('Y-m-d', strtotime("{$today} {$days} days"));

        // Map giá vốn / giá bán từ bảng products
        $products = DB::table('products')->get()->keyBy('id');

        // =====================================================================
        // 1. DATA_IMPORTS + IMPORT_ERRORS (UC-04, UC-08)
        // =====================================================================
        $impStorageCn1 = DB::table('data_imports')->insertGetId([
            'branch_id' => 1,
            'user_id' => 1,
            'import_type' => 'STORAGE',
            'file_name' => 'seed_storage_cn1.csv',
            'file_hash' => hash('sha256', 'seed_storage_cn1.csv'),
            'as_of_date' => $shift(-1),
            'imported_at' => $shift(-1) . ' 08:30:00',
            'total_rows' => 12,
            'valid_rows' => 12,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
            'error_message' => null,
        ]);

        $impStorageFailedCn1 = DB::table('data_imports')->insertGetId([
            'branch_id' => 1,
            'user_id' => 1,
            'import_type' => 'STORAGE',
            'file_name' => 'seed_storage_cn1_loi.csv',
            'file_hash' => hash('sha256', 'seed_storage_cn1_loi.csv'),
            'as_of_date' => $shift(-2),
            'imported_at' => $shift(-2) . ' 14:15:00',
            'total_rows' => 3,
            'valid_rows' => 1,
            'error_rows' => 2,
            'duplicate_rows' => 0,
            'status' => 'FAILED',
            'error_message' => 'Tệp chứa 2 dòng lỗi nên đã hủy toàn bộ phiên nhập.',
        ]);

        DB::table('import_errors')->insert([
            [
                'import_id' => $impStorageFailedCn1,
                'row_no' => 2,
                'field_name' => 'product_code',
                'error_code' => 'PRODUCT_NOT_FOUND',
                'reason' => 'Mã sản phẩm SP999 không tồn tại trong hệ thống.',
                'row_data' => json_encode(['product_code' => 'SP999', 'batch_code' => 'LO-ERR-01', 'qty_remaining' => 10]),
            ],
            [
                'import_id' => $impStorageFailedCn1,
                'row_no' => 3,
                'field_name' => 'qty_remaining',
                'error_code' => 'INVALID_QTY',
                'reason' => 'Số lượng tồn kho phải lớn hơn hoặc bằng 0.',
                'row_data' => json_encode(['product_code' => 'SP001', 'batch_code' => 'LO-ERR-02', 'qty_remaining' => -5]),
            ],
        ]);

        $impSalesCn1 = DB::table('data_imports')->insertGetId([
            'branch_id' => 1,
            'user_id' => 1,
            'import_type' => 'SALES',
            'file_name' => 'seed_sales_cn1.csv',
            'file_hash' => hash('sha256', 'seed_sales_cn1.csv'),
            'as_of_date' => $shift(-1),
            'imported_at' => $shift(-1) . ' 18:00:00',
            'total_rows' => 24,
            'valid_rows' => 24,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
            'error_message' => null,
        ]);

        $impStorageCn2 = DB::table('data_imports')->insertGetId([
            'branch_id' => 2,
            'user_id' => 3,
            'import_type' => 'STORAGE',
            'file_name' => 'seed_storage_cn2.csv',
            'file_hash' => hash('sha256', 'seed_storage_cn2.csv'),
            'as_of_date' => $shift(-1),
            'imported_at' => $shift(-1) . ' 09:00:00',
            'total_rows' => 8,
            'valid_rows' => 8,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
            'error_message' => null,
        ]);

        $impSalesCn2 = DB::table('data_imports')->insertGetId([
            'branch_id' => 2,
            'user_id' => 3,
            'import_type' => 'SALES',
            'file_name' => 'seed_sales_cn2.csv',
            'file_hash' => hash('sha256', 'seed_sales_cn2.csv'),
            'as_of_date' => $shift(-1),
            'imported_at' => $shift(-1) . ' 18:10:00',
            'total_rows' => 16,
            'valid_rows' => 16,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
            'error_message' => null,
        ]);

        $impStorageCn3 = DB::table('data_imports')->insertGetId([
            'branch_id' => 3,
            'user_id' => 4,
            'import_type' => 'STORAGE',
            'file_name' => 'seed_storage_cn3.csv',
            'file_hash' => hash('sha256', 'seed_storage_cn3.csv'),
            'as_of_date' => $shift(-1),
            'imported_at' => $shift(-1) . ' 09:20:00',
            'total_rows' => 6,
            'valid_rows' => 6,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
            'error_message' => null,
        ]);

        $impSalesCn3 = DB::table('data_imports')->insertGetId([
            'branch_id' => 3,
            'user_id' => 4,
            'import_type' => 'SALES',
            'file_name' => 'seed_sales_cn3.csv',
            'file_hash' => hash('sha256', 'seed_sales_cn3.csv'),
            'as_of_date' => $shift(-1),
            'imported_at' => $shift(-1) . ' 18:20:00',
            'total_rows' => 12,
            'valid_rows' => 12,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
            'error_message' => null,
        ]);

        // =====================================================================
        // 2. STORAGES (26 lô — đủ mọi trạng thái tồn & hạn sử dụng cho UC-05, UC-06, UC-14, UC-15)
        // =====================================================================
        $storages = [
            // --- Chi nhánh 1 (12 lô) ---
            // SP001: 2 lô (tổng 65 >= min 28 -> Ổn định, test Drawer có nhiều lô)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 1, 'code' => 'CN1-SP001-L01', 'import_date' => $shift(-20), 'expiry_date' => $shift(120), 'qty_remaining' => 25],
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 1, 'code' => 'CN1-SP001-L02', 'import_date' => $shift(-5),  'expiry_date' => $shift(180), 'qty_remaining' => 40],
            // SP002: Ổn định (35 >= 22)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 2, 'code' => 'CN1-SP002-L01', 'import_date' => $shift(-12), 'expiry_date' => $shift(150), 'qty_remaining' => 35],
            // SP003: Ổn định (42 >= 30)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 3, 'code' => 'CN1-SP003-L01', 'import_date' => $shift(-10), 'expiry_date' => $shift(110), 'qty_remaining' => 42],
            // SP004: ĐÃ QUÁ HẠN (-2 ngày) + Tồn thấp (8 < 20)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 4, 'code' => 'CN1-SP004-L01', 'import_date' => $shift(-8),  'expiry_date' => $shift(-2),  'qty_remaining' => 8],
            // SP005: SẮP HẾT HẠN KHẨN CẤP (+3 ngày) + Tồn đủ (30 >= 24)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 5, 'code' => 'CN1-SP005-L01', 'import_date' => $shift(-4),  'expiry_date' => $shift(3),   'qty_remaining' => 30],
            // SP006: 2 lô (1 lô cận hạn +10 ngày, 1 lô bình thường +45 ngày, tổng 58 >= 36)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 6, 'code' => 'CN1-SP006-L01', 'import_date' => $shift(-14), 'expiry_date' => $shift(10),  'qty_remaining' => 18],
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 6, 'code' => 'CN1-SP006-L02', 'import_date' => $shift(-3),  'expiry_date' => $shift(45),  'qty_remaining' => 40],
            // SP007: SẮP HẾT HẠN KHẨN CẤP (+5 ngày) + Tồn thấp (14 < 28)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 7, 'code' => 'CN1-SP007-L01', 'import_date' => $shift(-9),  'expiry_date' => $shift(5),   'qty_remaining' => 14],
            // SP008: CẬN HẠN (+12 ngày) + Tồn thấp (6 < 16)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 8, 'code' => 'CN1-SP008-L01', 'import_date' => $shift(-15), 'expiry_date' => $shift(12),  'qty_remaining' => 6],
            // SP009: Ổn định (22 >= 14)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 9, 'code' => 'CN1-SP009-L01', 'import_date' => $shift(-18), 'expiry_date' => $shift(200), 'qty_remaining' => 22],
            // SP010: Tồn thấp (12 < 40)
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 10, 'code' => 'CN1-SP010-L01', 'import_date' => $shift(-7), 'expiry_date' => $shift(90),  'qty_remaining' => 12],
            // SP011: Ổn định (26 >= 18) — lưu ý SP012 cố tình chưa có lô ở CN1 để test OUT_OF_STOCK!
            ['import_id' => $impStorageCn1, 'branch_id' => 1, 'product_id' => 11, 'code' => 'CN1-SP011-L01', 'import_date' => $shift(-25), 'expiry_date' => $shift(300), 'qty_remaining' => 26],

            // --- Chi nhánh 2 (8 lô) ---
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 1, 'code' => 'CN2-SP001-L01', 'import_date' => $shift(-15), 'expiry_date' => $shift(140), 'qty_remaining' => 45],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 2, 'code' => 'CN2-SP002-L01', 'import_date' => $shift(-12), 'expiry_date' => $shift(130), 'qty_remaining' => 28],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 3, 'code' => 'CN2-SP003-L01', 'import_date' => $shift(-10), 'expiry_date' => $shift(95),  'qty_remaining' => 18],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 6, 'code' => 'CN2-SP006-L01', 'import_date' => $shift(-6),  'expiry_date' => $shift(6),   'qty_remaining' => 40],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 7, 'code' => 'CN2-SP007-L01', 'import_date' => $shift(-8),  'expiry_date' => $shift(14),  'qty_remaining' => 32],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 9, 'code' => 'CN2-SP009-L01', 'import_date' => $shift(-20), 'expiry_date' => $shift(180), 'qty_remaining' => 19],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 10, 'code' => 'CN2-SP010-L01', 'import_date' => $shift(-9), 'expiry_date' => $shift(85),  'qty_remaining' => 55],
            ['import_id' => $impStorageCn2, 'branch_id' => 2, 'product_id' => 12, 'code' => 'CN2-SP012-L01', 'import_date' => $shift(-22), 'expiry_date' => $shift(280), 'qty_remaining' => 24],

            // --- Chi nhánh 3 (6 lô) ---
            ['import_id' => $impStorageCn3, 'branch_id' => 3, 'product_id' => 1, 'code' => 'CN3-SP001-L01', 'import_date' => $shift(-14), 'expiry_date' => $shift(160), 'qty_remaining' => 36],
            ['import_id' => $impStorageCn3, 'branch_id' => 3, 'product_id' => 3, 'code' => 'CN3-SP003-L01', 'import_date' => $shift(-11), 'expiry_date' => $shift(100), 'qty_remaining' => 34],
            ['import_id' => $impStorageCn3, 'branch_id' => 3, 'product_id' => 5, 'code' => 'CN3-SP005-L01', 'import_date' => $shift(-3),  'expiry_date' => $shift(4),   'qty_remaining' => 15],
            ['import_id' => $impStorageCn3, 'branch_id' => 3, 'product_id' => 6, 'code' => 'CN3-SP006-L01', 'import_date' => $shift(-7),  'expiry_date' => $shift(35),  'qty_remaining' => 44],
            ['import_id' => $impStorageCn3, 'branch_id' => 3, 'product_id' => 10, 'code' => 'CN3-SP010-L01', 'import_date' => $shift(-8), 'expiry_date' => $shift(70),  'qty_remaining' => 25],
            ['import_id' => $impStorageCn3, 'branch_id' => 3, 'product_id' => 11, 'code' => 'CN3-SP011-L01', 'import_date' => $shift(-19), 'expiry_date' => $shift(250), 'qty_remaining' => 20],
        ];

        DB::table('storages')->insert($storages);

        // =====================================================================
        // 3. SALES_RECORDS (52 dòng — trải đều 2 kỳ để test Dashboard, Doanh thu, Sức bán, So sánh)
        // =====================================================================
        $makeSale = static function (int $importId, int $branchId, int $productId, string $saleDate, float $qty) use ($products): array {
            $p = $products->get($productId);
            return [
                'import_id' => $importId,
                'branch_id' => $branchId,
                'product_id' => $productId,
                'sale_date' => $saleDate,
                'quantity' => $qty,
                'unit_price' => (float) ($p->sale_price ?? 0),
                'unit_cost' => (float) ($p->cost_price ?? 0),
            ];
        };

        $sales = [
            // --- Chi nhánh 1: Kỳ hiện tại (30 ngày gần nhất) ---
            $makeSale($impSalesCn1, 1, 1,  $shift(-24), 22), // SP001 FAST
            $makeSale($impSalesCn1, 1, 1,  $shift(-12), 20),
            $makeSale($impSalesCn1, 1, 1,  $shift(-3),  18), // Tổng CN1 SP001 = 60 (FAST)
            $makeSale($impSalesCn1, 1, 2,  $shift(-18), 12),
            $makeSale($impSalesCn1, 1, 2,  $shift(-6),  10), // SP002 = 22 (MEDIUM)
            $makeSale($impSalesCn1, 1, 3,  $shift(-15), 14),
            $makeSale($impSalesCn1, 1, 3,  $shift(-4),  12), // SP003 = 26 (MEDIUM)
            $makeSale($impSalesCn1, 1, 4,  $shift(-10), 10),
            $makeSale($impSalesCn1, 1, 4,  $shift(-2),   8), // SP004 = 18 (MEDIUM)
            $makeSale($impSalesCn1, 1, 5,  $shift(-7),   8), // SP005 = 8 (SLOW)
            $makeSale($impSalesCn1, 1, 6,  $shift(-21), 25),
            $makeSale($impSalesCn1, 1, 6,  $shift(-9),  22),
            $makeSale($impSalesCn1, 1, 6,  $shift(-1),  18), // SP006 = 65 (FAST)
            $makeSale($impSalesCn1, 1, 7,  $shift(-14), 16), // SP007 = 16 (MEDIUM)
            $makeSale($impSalesCn1, 1, 8,  $shift(-11),  6), // SP008 = 6 (SLOW)
            $makeSale($impSalesCn1, 1, 9,  $shift(-5),   5), // SP009 = 5 (SLOW)
            $makeSale($impSalesCn1, 1, 10, $shift(-16), 30),
            $makeSale($impSalesCn1, 1, 10, $shift(-2),  26), // SP010 = 56 (FAST)
            $makeSale($impSalesCn1, 1, 11, $shift(-8),   7), // SP011 = 7 (SLOW)

            // --- Chi nhánh 1: Kỳ trước (31-60 ngày trước) để có % tăng trưởng & UC-21 ---
            $makeSale($impSalesCn1, 1, 1,  $shift(-48), 35),
            $makeSale($impSalesCn1, 1, 2,  $shift(-44), 16),
            $makeSale($impSalesCn1, 1, 6,  $shift(-40), 42),
            $makeSale($impSalesCn1, 1, 10, $shift(-36), 38),
            $makeSale($impSalesCn1, 1, 11, $shift(-33),  9),

            // --- Chi nhánh 2: Kỳ hiện tại & kỳ trước ---
            $makeSale($impSalesCn2, 2, 1,  $shift(-22), 18),
            $makeSale($impSalesCn2, 2, 1,  $shift(-8),  16),
            $makeSale($impSalesCn2, 2, 2,  $shift(-17), 11),
            $makeSale($impSalesCn2, 2, 3,  $shift(-13), 15),
            $makeSale($impSalesCn2, 2, 6,  $shift(-19), 20),
            $makeSale($impSalesCn2, 2, 6,  $shift(-4),  18),
            $makeSale($impSalesCn2, 2, 7,  $shift(-10), 12),
            $makeSale($impSalesCn2, 2, 9,  $shift(-6),   4),
            $makeSale($impSalesCn2, 2, 10, $shift(-15), 24),
            $makeSale($impSalesCn2, 2, 10, $shift(-2),  20),
            $makeSale($impSalesCn2, 2, 12, $shift(-5),   6),
            // Kỳ trước CN2
            $makeSale($impSalesCn2, 2, 1,  $shift(-50), 25),
            $makeSale($impSalesCn2, 2, 3,  $shift(-45), 12),
            $makeSale($impSalesCn2, 2, 6,  $shift(-41), 28),
            $makeSale($impSalesCn2, 2, 10, $shift(-37), 30),
            $makeSale($impSalesCn2, 2, 12, $shift(-34),  5),

            // --- Chi nhánh 3: Kỳ hiện tại & kỳ trước ---
            $makeSale($impSalesCn3, 3, 1,  $shift(-20), 14),
            $makeSale($impSalesCn3, 3, 1,  $shift(-5),  12),
            $makeSale($impSalesCn3, 3, 3,  $shift(-14), 10),
            $makeSale($impSalesCn3, 3, 5,  $shift(-9),   9),
            $makeSale($impSalesCn3, 3, 6,  $shift(-16), 16),
            $makeSale($impSalesCn3, 3, 6,  $shift(-3),  14),
            $makeSale($impSalesCn3, 3, 10, $shift(-11), 18),
            $makeSale($impSalesCn3, 3, 11, $shift(-4),   5),
            // Kỳ trước CN3
            $makeSale($impSalesCn3, 3, 1,  $shift(-49), 18),
            $makeSale($impSalesCn3, 3, 6,  $shift(-42), 20),
            $makeSale($impSalesCn3, 3, 10, $shift(-38), 15),
            $makeSale($impSalesCn3, 3, 11, $shift(-32),  4),
        ];

        DB::table('sales_records')->insert($sales);
    }
}


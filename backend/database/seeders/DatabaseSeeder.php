<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database with S_Market foundational data.
     */
    public function run(): void
    {
        // 1. Branches (4 chi nhánh)
        DB::table('branches')->insertOrIgnore([
            ['id' => 1, 'name' => 'Chi nhánh Quận 1', 'address' => '128 Nguyễn Huệ, P. Bến Nghé, Q.1, TP.HCM', 'status' => 'ACTIVE'],
            ['id' => 2, 'name' => 'Chi nhánh Quận 3', 'address' => '45 Võ Văn Tần, P. 6, Q.3, TP.HCM', 'status' => 'ACTIVE'],
            ['id' => 3, 'name' => 'Chi nhánh Thủ Đức', 'address' => '210 Võ Văn Ngân, P. Bình Thọ, TP. Thủ Đức', 'status' => 'ACTIVE'],
            ['id' => 4, 'name' => 'Chi nhánh Bình Thạnh', 'address' => '88 Điện Biên Phủ, P. 17, Q. Bình Thạnh, TP.HCM', 'status' => 'ACTIVE'],
        ]);

        // 2. Categories (5 danh mục ngành hàng)
        DB::table('categories')->insertOrIgnore([
            ['id' => 1, 'name' => 'Đồ uống & Giải khát'],
            ['id' => 2, 'name' => 'Thực phẩm tươi sống'],
            ['id' => 3, 'name' => 'Sữa & Chế phẩm sữa'],
            ['id' => 4, 'name' => 'Bánh kẹo & Đồ ăn vặt'],
            ['id' => 5, 'name' => 'Hóa mỹ phẩm & Gia dụng'],
        ]);

        // 3. Model Versions (Phiên bản mô hình AI)
        DB::table('model_versions')->insertOrIgnore([
            [
                'id' => 1,
                'version' => 'v1.2.0-lightgbm',
                'trained_at' => '2026-11-20 03:00:00',
                'metrics' => json_encode(['mae' => 2.14, 'rmse' => 3.05, 'r2' => 0.885, 'samples' => 12500]),
                'is_active' => true,
            ]
        ]);

        // 4. Users (5 tài khoản mẫu, mật khẩu '123456')
        $hashedPassword = Hash::make('123456');
        DB::table('users')->insertOrIgnore([
            [
                'id' => 1,
                'branch_id' => 1,
                'username' => 'chunhanh',
                'password_hash' => $hashedPassword,
                'full_name' => 'Nguyễn Minh Tuấn',
                'email' => 'chunhanh.q1@smarket.vn',
                'phone' => '0901234567',
                'role' => 'BRANCH_OWNER',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => 2,
                'branch_id' => null,
                'username' => 'quanly',
                'password_hash' => $hashedPassword,
                'full_name' => 'Trần Thị Lan Anh',
                'email' => 'quanly@smarket.vn',
                'phone' => '0909888999',
                'role' => 'CHAIN_MANAGER',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => 3,
                'branch_id' => 2,
                'username' => 'chinhanh2',
                'password_hash' => $hashedPassword,
                'full_name' => 'Lê Hoàng Nam',
                'email' => 'chunhanh.q3@smarket.vn',
                'phone' => '0903456789',
                'role' => 'BRANCH_OWNER',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => 4,
                'branch_id' => 3,
                'username' => 'chinhanh3',
                'password_hash' => $hashedPassword,
                'full_name' => 'Phạm Thu Thảo',
                'email' => 'chunhanh.thuduc@smarket.vn',
                'phone' => '0912678901',
                'role' => 'BRANCH_OWNER',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => 5,
                'branch_id' => 4,
                'username' => 'chinhanh4_khoa',
                'password_hash' => $hashedPassword,
                'full_name' => 'Võ Đức Huy',
                'email' => 'chunhanh.binhthanh@smarket.vn',
                'phone' => '0988112233',
                'role' => 'BRANCH_OWNER',
                'status' => 'LOCKED',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        // 5. Products (12 sản phẩm cốt lõi)
        $products = [
            ['id' => 1, 'category_id' => 1, 'code' => 'SP001', 'name' => 'Nước suối Lavie 500ml (Thùng 24)', 'unit' => 'Thùng', 'cost_price' => 68000, 'sale_price' => 95000, 'status' => 'ACTIVE', 'min_stock' => 28],
            ['id' => 2, 'category_id' => 1, 'code' => 'SP002', 'name' => 'Trà xanh Không Độ 455ml', 'unit' => 'Thùng', 'cost_price' => 145000, 'sale_price' => 192000, 'status' => 'ACTIVE', 'min_stock' => 22],
            ['id' => 3, 'category_id' => 1, 'code' => 'SP003', 'name' => 'Cà phê sữa Highlands lon', 'unit' => 'Lốc 6', 'cost_price' => 52000, 'sale_price' => 72000, 'status' => 'ACTIVE', 'min_stock' => 30],
            ['id' => 4, 'category_id' => 2, 'code' => 'SP004', 'name' => 'Thịt ba rọi heo CP 500g', 'unit' => 'Khay', 'cost_price' => 58000, 'sale_price' => 79000, 'status' => 'ACTIVE', 'min_stock' => 20],
            ['id' => 5, 'category_id' => 2, 'code' => 'SP005', 'name' => 'Rau cải ngọt hữu cơ 300g', 'unit' => 'Gói', 'cost_price' => 14000, 'sale_price' => 22000, 'status' => 'ACTIVE', 'min_stock' => 24],
            ['id' => 6, 'category_id' => 3, 'code' => 'SP006', 'name' => 'Sữa tươi Vinamilk 100% ít đường', 'unit' => 'Lốc 4', 'cost_price' => 26000, 'sale_price' => 35000, 'status' => 'ACTIVE', 'min_stock' => 36],
            ['id' => 7, 'category_id' => 3, 'code' => 'SP007', 'name' => 'Sữa chua uống Yakult', 'unit' => 'Lốc 5', 'cost_price' => 19500, 'sale_price' => 27000, 'status' => 'ACTIVE', 'min_stock' => 28],
            ['id' => 8, 'category_id' => 3, 'code' => 'SP008', 'name' => 'Phô mai Con Bò Cười 8 miếng', 'unit' => 'Hộp', 'cost_price' => 28000, 'sale_price' => 39000, 'status' => 'ACTIVE', 'min_stock' => 16],
            ['id' => 9, 'category_id' => 4, 'code' => 'SP009', 'name' => 'Bánh quy bơ Danisa 454g', 'unit' => 'Hộp', 'cost_price' => 112000, 'sale_price' => 149000, 'status' => 'ACTIVE', 'min_stock' => 14],
            ['id' => 10, 'category_id' => 4, 'code' => 'SP010', 'name' => 'Snack khoai tây Lay\'s 95g', 'unit' => 'Gói', 'cost_price' => 15000, 'sale_price' => 22000, 'status' => 'ACTIVE', 'min_stock' => 40],
            ['id' => 11, 'category_id' => 5, 'code' => 'SP011', 'name' => 'Nước giặt OMO Matic 3.6kg', 'unit' => 'Túi', 'cost_price' => 148000, 'sale_price' => 195000, 'status' => 'ACTIVE', 'min_stock' => 18],
            ['id' => 12, 'category_id' => 5, 'code' => 'SP012', 'name' => 'Nước rửa chén Sunlight chanh 3.6kg', 'unit' => 'Can', 'cost_price' => 82000, 'sale_price' => 112000, 'status' => 'ACTIVE', 'min_stock' => 16],
        ];

        foreach ($products as $p) {
            $minStock = $p['min_stock'];
            unset($p['min_stock']);
            DB::table('products')->insertOrIgnore($p);

            // Cấu hình tồn kho an toàn cho cả 4 chi nhánh
            for ($bId = 1; $bId <= 4; $bId++) {
                DB::table('branch_products')->insertOrIgnore([
                    'branch_id' => $bId,
                    'product_id' => $p['id'],
                    'min_stock' => $minStock,
                    'is_active' => true,
                ]);
            }
        }

        // 6. Seed dữ liệu vận hành mẫu (nhập kho, bán hàng, lịch sử import & lỗi) để kiểm thử đầy đủ
        $this->call(DemoOperationalDataSeeder::class);
    }
}

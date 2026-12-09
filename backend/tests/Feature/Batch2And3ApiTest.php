<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Product;
use App\Models\Storage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage as StorageFacade;
use Tests\TestCase;

class Batch2And3ApiTest extends TestCase
{
    use RefreshDatabase;
    protected User $branchOwner;
    protected User $chainManager;
    protected Branch $branch;
    protected Product $product1;
    protected Product $product2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch = Branch::firstOrCreate(
            ['code' => 'CN_TEST'],
            ['name' => 'Chi nhánh Test', 'address' => 'Hồ Chí Minh', 'is_active' => true]
        );

        $category = Category::firstOrCreate(
            ['code' => 'CAT_TEST'],
            ['name' => 'Thực phẩm Test']
        );

        $this->product1 = Product::firstOrCreate(
            ['code' => 'SP_TEST_01'],
            [
                'category_id' => $category->id,
                'name' => 'Sữa chua dâu',
                'unit' => 'Hộp',
                'cost_price' => 8000,
                'sale_price' => 12000,
                'default_expiry_warning_days' => 10,
                'status' => 'ACTIVE',
            ]
        );

        $this->product2 = Product::firstOrCreate(
            ['code' => 'SP_TEST_02'],
            [
                'category_id' => $category->id,
                'name' => 'Bánh bông lan',
                'unit' => 'Cái',
                'cost_price' => 15000,
                'sale_price' => 20000,
                'default_expiry_warning_days' => 15,
                'status' => 'ACTIVE',
            ]
        );

        $this->branchOwner = User::firstOrCreate(
            ['username' => 'test_owner'],
            [
                'full_name' => 'Chủ Chi Nhánh Test',
                'role' => 'BRANCH_OWNER',
                'branch_id' => $this->branch->id,
                'password_hash' => Hash::make('123456'),
                'is_active' => true,
            ]
        );

        $this->chainManager = User::firstOrCreate(
            ['username' => 'test_manager'],
            [
                'full_name' => 'Quản Lý Chuỗi Test',
                'role' => 'CHAIN_MANAGER',
                'branch_id' => null,
                'password_hash' => Hash::make('123456'),
                'is_active' => true,
            ]
        );
    }

    /**
     * Test UC-03: Preview & Confirm Storage CSV (chuẩn 5 cột, tạo mới lô chưa có)
     */
    public function test_can_preview_and_confirm_storage_import(): void
    {
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    . "SP_TEST_01,LOT_A01,2026-11-01,2026-12-05,45\n"
                    . "SP_TEST_02,LOT_A02,2026-11-10,2026-11-15,20\n";

        $file = UploadedFile::fake()->createWithContent('storage_test.csv', $csvContent);

        // Bước 1: Preview
        $previewRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', ['file' => $file]);

        $previewRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 2)
            ->assertJsonPath('summary.invalid', 0);

        $tempPath = $previewRes->json('temp_path');
        $fileName = $previewRes->json('file_name');

        // Bước 2: Confirm
        $confirmRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $tempPath,
                'file_name' => $fileName,
                'as_of_date' => '2026-11-28',
            ]);

        $confirmRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('valid_rows', 2);

        // Kiểm tra tồn kho đã vào bảng storages
        $this->assertDatabaseHas('storages', [
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'code' => 'LOT_A01',
            'qty_remaining' => 45,
        ]);
    }

    /**
     * Test UC-03 All-or-Nothing: File có 1 dòng lỗi thì can_confirm = false, không lưu bất kỳ dòng nào
     */
    public function test_storage_import_blocks_partial_import_when_file_has_errors(): void
    {
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    . "SP_TEST_01,LOT_OK_01,2026-11-01,2027-01-01,50\n"
                    . "SP_KHONG_TON_TAI,LOT_BAD_01,2026-11-01,2027-01-01,10\n";

        $file = UploadedFile::fake()->createWithContent('storage_partial_error.csv', $csvContent);

        $previewRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', ['file' => $file]);

        $previewRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', false)
            ->assertJsonPath('summary.valid', 1)
            ->assertJsonPath('summary.invalid', 1);

        $this->assertNull($previewRes->json('temp_path'));
        $this->assertDatabaseMissing('storages', ['code' => 'LOT_OK_01']);
    }

    /**
     * Test UC-07: Preview & Confirm Sales CSV
     */
    public function test_can_preview_and_confirm_sales_import(): void
    {
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    . "SP_TEST_01,2026-11-25,10,12000,8000\n"
                    . "SP_TEST_02,2026-11-26,5,20000,15000\n";

        $file = UploadedFile::fake()->createWithContent('sales_test.csv', $csvContent);

        // Bước 1: Preview
        $previewRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', ['file' => $file]);

        $previewRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('summary.valid', 2);

        $tempPath = $previewRes->json('temp_path');
        $fileName = $previewRes->json('file_name');

        // Bước 2: Confirm
        $confirmRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $tempPath,
                'file_name' => $fileName,
            ]);

        $confirmRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('valid_rows', 2);

        // Kiểm tra doanh số đã vào sales_records
        $this->assertDatabaseHas('sales_records', [
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'quantity' => 10,
        ]);
    }

    public function test_sales_import_rejects_duplicate_rows_in_the_same_file(): void
    {
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    . "SP_TEST_01,2026-11-25,5,12000,8000\n"
                    . "SP_TEST_01,2026-11-25,5.000,12000.00,8000.0\n";
        $file = UploadedFile::fake()->createWithContent('sales_duplicate_rows.csv', $csvContent);

        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', ['file' => $file]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', false)
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.valid', 1)
            ->assertJsonPath('summary.invalid', 1)
            ->assertJsonPath('summary.duplicates', 1)
            ->assertJsonPath('errors.0.error_code', 'DUPLICATE_ROW');

        $this->assertNull($response->json('temp_path'));
        $this->assertDatabaseCount('sales_records', 0);
        $this->assertDatabaseCount('data_imports', 0);
    }

    public function test_sales_import_rejects_a_file_that_was_already_confirmed(): void
    {
        StorageFacade::fake();

        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    . "SP_TEST_01,2026-11-25,5,12000,8000\n";
        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_once.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_once_again.csv', $csvContent),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        StorageFacade::put('temp_imports/replayed_sales.csv', $csvContent);
        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => 'temp_imports/replayed_sales.csv',
                'file_name' => 'sales_once_again.csv',
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertDatabaseCount('sales_records', 1);
        $this->assertDatabaseCount('data_imports', 1);
    }

    public function test_sales_confirm_rejects_a_file_that_changed_after_preview(): void
    {
        StorageFacade::fake();

        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    . "SP_TEST_01,2026-11-25,5,12000,8000\n";
        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_changed.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => str_repeat('0', 64),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertDatabaseCount('sales_records', 0);
        $this->assertDatabaseCount('data_imports', 0);
    }

    /**
     * Test UC-04, UC-08: Lịch sử import
     */
    public function test_can_view_import_history(): void
    {
        $res = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/imports/history');

        $res->assertStatus(200)
            ->assertJsonStructure(['data', 'current_page', 'total']);
    }

    /**
     * Test UC-05, UC-06: Tồn kho & Cảnh báo chi nhánh
     */
    public function test_can_view_branch_inventory_and_alerts(): void
    {
        // Xem tồn kho chi nhánh
        $invRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/inventory/branch');

        $invRes->assertStatus(200)
            ->assertJsonStructure(['data', 'products', 'categories', 'total']);

        // Xem chi tiết lô của 1 sản phẩm (Drawer)
        $lotsRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson("/api/inventory/products/{$this->product1->id}/lots");

        $lotsRes->assertStatus(200)
            ->assertJsonStructure(['product', 'scope', 'summary', 'lots']);

        // Xem cảnh báo chi nhánh
        $alertRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/inventory/branch/alerts');

        $alertRes->assertStatus(200)
            ->assertJsonStructure(['summary', 'expired_batches', 'expiring_batches', 'low_stock_products']);
    }

    /**
     * Test Tùy chỉnh cài đặt cảnh báo cận date & tồn tối thiểu
     */
    public function test_can_update_alert_settings(): void
    {
        $updateRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->patchJson("/api/inventory/settings/{$this->product1->id}", [
                'min_stock' => 25,
                'expiry_warning_days' => 20,
            ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('min_stock', 25)
            ->assertJsonPath('expiry_warning_days', 20);

        $this->assertDatabaseHas('branch_products', [
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'min_stock' => 25,
            'expiry_warning_days' => 20,
        ]);

        // Quản lý chuỗi chỉ được xem, không được điều chỉnh ngưỡng cảnh báo (403)
        $this->actingAs($this->chainManager, 'sanctum')
            ->patchJson("/api/inventory/settings/{$this->product1->id}", [
                'min_stock' => 99,
                'expiry_warning_days' => 30,
                'branch_id' => $this->branch->id,
            ])
            ->assertStatus(403);
    }

    /**
     * Test UC-14, UC-15: Quản lý chuỗi xem tồn kho và cảnh báo toàn chuỗi
     */
    public function test_chain_manager_can_view_chain_inventory_and_alerts(): void
    {
        $chainInvRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/inventory/chain');

        $chainInvRes->assertStatus(200)
            ->assertJsonStructure(['data', 'total']);

        $chainAlertRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/inventory/chain/alerts');

        $chainAlertRes->assertStatus(200)
            ->assertJsonStructure(['summary', 'branches']);
    }

    /**
     * Test chỉ Quản lý chuỗi được xử lý & xóa lô hết hạn; Chủ chi nhánh bị từ chối 403
     */
    public function test_only_chain_manager_can_resolve_and_delete_expired_lot(): void
    {
        $import = \App\Models\DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'STORAGE',
            'file_name' => 'exp.csv',
            'as_of_date' => now()->toDateString(),
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 1,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        $product = Product::firstOrFail();

        $lot = \App\Models\Storage::create([
            'import_id' => $import->id,
            'branch_id' => $this->branch->id,
            'product_id' => $product->id,
            'code' => 'LOT_EXP_OWN',
            'import_date' => now()->subDays(10)->toDateString(),
            'expiry_date' => now()->subDays(1)->toDateString(),
            'qty_remaining' => 5,
        ]);

        // Chủ chi nhánh chỉ xem, không được xóa -> 403
        $this->actingAs($this->branchOwner, 'sanctum')
            ->deleteJson('/api/inventory/lots/' . $lot->id)
            ->assertStatus(403);
        $this->assertDatabaseHas('storages', ['id' => $lot->id]);

        // Quản lý chuỗi được xử lý & xóa -> 200
        $this->actingAs($this->chainManager, 'sanctum')
            ->deleteJson('/api/inventory/lots/' . $lot->id)
            ->assertStatus(200)
            ->assertJson(['success' => true]);
        $this->assertDatabaseMissing('storages', ['id' => $lot->id]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\Storage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage as StorageFacade;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

class Batch2And3ApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $branchOwner;

    protected User $chainManager;

    protected Branch $branch;

    protected Product $product1;

    protected Product $product2;

    private function importTemplateContent(string $fileName): string
    {
        $path = dirname(base_path()).DIRECTORY_SEPARATOR.'docs'
            .DIRECTORY_SEPARATOR.'database'.DIRECTORY_SEPARATOR.'import_templates'
            .DIRECTORY_SEPARATOR.$fileName;
        $contents = file_get_contents($path);

        if ($contents === false) {
            self::fail("Import test fixture not found: {$path}");
        }

        return $contents;
    }

    private function ensureActiveProducts(array $codes): void
    {
        foreach ($codes as $code) {
            Product::updateOrCreate(
                ['code' => $code],
                [
                    'category_id' => $this->product1->category_id,
                    'name' => "Test product {$code}",
                    'unit' => 'Cái',
                    'cost_price' => 10000,
                    'sale_price' => 12000,
                    'status' => 'ACTIVE',
                ]
            );
        }
    }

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

    private function createStorageLot(string $batchCode, float $qtyRemaining): Storage
    {
        $import = DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'STORAGE',
            'file_name' => 'existing_storage.csv',
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 1,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        return Storage::create([
            'import_id' => $import->id,
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'code' => $batchCode,
            'import_date' => '2026-11-01',
            'expiry_date' => '2027-01-01',
            'qty_remaining' => $qtyRemaining,
        ]);
    }

    /**
     * Test UC-03: Preview & Confirm Storage CSV (chuẩn 5 cột, tạo mới lô chưa có)
     */
    public function test_can_preview_and_confirm_storage_import(): void
    {
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_A01,2026-11-01,2026-12-05,45\n"
                    ."SP_TEST_02,LOT_A02,2026-11-10,2026-11-15,20\n";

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

    public function test_storage_import_skips_existing_batches_without_overwriting_them(): void
    {
        StorageFacade::fake();
        $existingLot = $this->createStorageLot('LOT_EXISTING', 12);
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_EXISTING,2026-11-01,2027-01-01,999\n"
                    ."SP_TEST_02,LOT_NEW,2026-11-10,2027-01-10,25\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', [
                'file' => UploadedFile::fake()->createWithContent('storage_duplicate_existing.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.valid', 1)
            ->assertJsonPath('summary.duplicates', 1);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('valid_rows', 1)
            ->assertJsonPath('duplicate_rows', 1)
            ->assertJsonPath('message', 'Đã nhập kho thành công 1 lô hàng vào hệ thống! Đã bỏ qua 1 dòng trùng.');

        $this->assertDatabaseCount('storages', 2);
        $this->assertSame(12.0, (float) $existingLot->fresh()->qty_remaining);
        $this->assertDatabaseHas('storages', [
            'branch_id' => $this->branch->id,
            'product_id' => $this->product2->id,
            'code' => 'LOT_NEW',
            'qty_remaining' => 25,
        ]);
        $this->assertDatabaseHas('data_imports', [
            'import_type' => 'STORAGE',
            'valid_rows' => 1,
            'duplicate_rows' => 1,
        ]);
    }

    public function test_storage_import_rejects_a_file_that_was_already_confirmed(): void
    {
        StorageFacade::fake();
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_IMPORTED_ONCE,2026-11-01,2027-01-01,12\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', [
                'file' => UploadedFile::fake()->createWithContent('storage_once.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', [
                'file' => UploadedFile::fake()->createWithContent('storage_once_renamed.csv', $csvContent),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('can_confirm', false)
            ->assertJsonPath('message', 'File đã được import');

        $this->assertDatabaseCount('storages', 1);
        $this->assertDatabaseCount('data_imports', 1);
    }

    public function test_storage_confirm_rechecks_file_hash_and_failed_import_does_not_block_retry(): void
    {
        StorageFacade::fake();
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_CONFIRM_RECHECK,2026-11-01,2027-01-01,12\n";
        $fileHash = hash('sha256', $csvContent);

        DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'STORAGE',
            'file_name' => 'failed_attempt.csv',
            'file_hash' => $fileHash,
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 0,
            'error_rows' => 1,
            'duplicate_rows' => 0,
            'status' => 'FAILED',
        ]);
        DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'same_hash_sales.csv',
            'file_hash' => $fileHash,
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 1,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', [
                'file' => UploadedFile::fake()->createWithContent('storage_retry.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true);

        $successfulImport = DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'STORAGE',
            'file_name' => 'stored_by_another_confirmation.csv',
            'file_hash' => $fileHash,
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 1,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);
        Storage::create([
            'import_id' => $successfulImport->id,
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'code' => 'LOT_CONFIRM_RECHECK',
            'import_date' => '2026-11-01',
            'expiry_date' => '2027-01-01',
            'qty_remaining' => 12,
        ]);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'File đã được import');

        $this->assertDatabaseCount('storages', 1);
        $this->assertDatabaseCount('data_imports', 3);
    }

    public function test_storage_import_counts_and_skips_duplicate_batches_in_the_same_file(): void
    {
        StorageFacade::fake();
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_REPEAT,2026-11-01,2027-01-01,5\n"
                    ."SP_TEST_01,LOT_REPEAT,2026-11-01,2027-01-01,99\n"
                    ."SP_TEST_02,LOT_OTHER,2026-11-02,2027-01-02,7\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', [
                'file' => UploadedFile::fake()->createWithContent('storage_duplicate_rows.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 2)
            ->assertJsonPath('summary.invalid', 0)
            ->assertJsonPath('summary.duplicates', 1);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('valid_rows', 2)
            ->assertJsonPath('duplicate_rows', 1);

        $this->assertDatabaseCount('storages', 2);
        $this->assertDatabaseHas('storages', [
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'code' => 'LOT_REPEAT',
            'qty_remaining' => 5,
        ]);
    }

    public function test_storage_confirm_rechecks_batches_that_were_added_after_preview(): void
    {
        StorageFacade::fake();
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_ADDED_AFTER_PREVIEW,2026-11-01,2027-01-01,999\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', [
                'file' => UploadedFile::fake()->createWithContent('storage_confirm_recheck.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.duplicates', 0);

        $existingLot = $this->createStorageLot('LOT_ADDED_AFTER_PREVIEW', 12);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Không có dòng dữ liệu hợp lệ để import.');

        $this->assertDatabaseCount('storages', 1);
        $this->assertSame(12.0, (float) $existingLot->fresh()->qty_remaining);
        $this->assertDatabaseCount('data_imports', 1);
    }

    /**
     * Mixed valid and invalid rows commit only valid rows and retain row errors.
     */
    public function test_storage_import_saves_valid_rows_and_records_invalid_rows(): void
    {
        StorageFacade::fake();
        $csvContent = "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                    ."SP_TEST_01,LOT_OK_01,2026-11-01,2027-01-01,50\n"
                    ."SP_KHONG_TON_TAI,LOT_BAD_01,2026-11-01,2027-01-01,10\n";

        $file = UploadedFile::fake()->createWithContent('storage_partial_error.csv', $csvContent);

        $previewRes = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', ['file' => $file]);

        $previewRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 1)
            ->assertJsonPath('summary.invalid', 1);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $previewRes->json('temp_path'),
                'file_name' => $previewRes->json('file_name'),
                'file_hash' => $previewRes->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('status', 'PARTIAL_SUCCESS')
            ->assertJsonPath('valid_rows', 1)
            ->assertJsonPath('error_rows', 1);

        $this->assertDatabaseHas('storages', ['code' => 'LOT_OK_01']);
        $this->assertDatabaseMissing('storages', ['code' => 'LOT_BAD_01']);
        $this->assertDatabaseHas('data_imports', [
            'import_type' => 'STORAGE',
            'status' => 'PARTIAL_SUCCESS',
            'valid_rows' => 1,
            'error_rows' => 1,
        ]);
        $this->assertDatabaseHas('import_errors', [
            'row_no' => 3,
            'error_code' => 'PRODUCT_NOT_FOUND',
        ]);
    }

    public function test_storage_database_error_rolls_back_and_records_failed_import_when_connection_recovers(): void
    {
        $file = UploadedFile::fake()->createWithContent(
            'storage_db_failure.csv',
            "product_code,batch_code,import_date,expiry_date,qty_remaining\n"
                .'SP_TEST_01,LOT_DB_FAIL,'.date('Y-m-d').','.date('Y-m-d', strtotime('+30 days')).",5\n"
        );
        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/preview', ['file' => $file])
            ->assertOk();

        Storage::creating(function (Storage $storage): void {
            if ($storage->code === 'LOT_DB_FAIL') {
                throw new \PDOException('SQLSTATE[HY000]: database unavailable');
            }
        });

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/storage/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(503)
            ->assertJsonPath('message', 'Không thể lưu dữ liệu nhập hàng, vui lòng thử lại sau');

        $this->assertDatabaseCount('storages', 0);
        $this->assertDatabaseHas('data_imports', [
            'branch_id' => $this->branch->id,
            'import_type' => 'STORAGE',
            'file_hash' => $preview->json('file_hash'),
            'status' => 'FAILED',
            'valid_rows' => 0,
        ]);
    }

    public function test_sales_database_error_rolls_back_and_records_failed_import_when_connection_recovers(): void
    {
        $file = UploadedFile::fake()->createWithContent(
            'sales_db_failure.csv',
            "product_code,sale_date,quantity,unit_price,unit_cost\n"
                .'SP_TEST_01,'.date('Y-m-d').",1,12000,8000\n"
        );
        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', ['file' => $file])
            ->assertOk();

        $failedSalesInsert = false;
        DB::listen(function ($query) use (&$failedSalesInsert): void {
            if (
                ! $failedSalesInsert
                && preg_match('/^\s*insert\s+into.*sales_records/i', $query->sql)
            ) {
                $failedSalesInsert = true;
                throw new \PDOException('SQLSTATE[HY000]: database unavailable');
            }
        });

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(503)
            ->assertJsonPath('message', 'Không thể lưu dữ liệu bán hàng, vui lòng thử lại sau');

        $this->assertTrue($failedSalesInsert);
        $this->assertDatabaseCount('sales_records', 0);
        $this->assertDatabaseHas('data_imports', [
            'branch_id' => $this->branch->id,
            'import_type' => 'SALES',
            'file_hash' => $preview->json('file_hash'),
            'status' => 'FAILED',
            'valid_rows' => 0,
        ]);
    }

    public function test_storage_and_sales_preview_reject_empty_csv_files_clearly(): void
    {
        StorageFacade::fake();
        $imports = [
            [
                'endpoint' => '/api/imports/storage/preview',
                'header' => "product_code,batch_code,import_date,expiry_date,qty_remaining\n",
            ],
            [
                'endpoint' => '/api/imports/sales/preview',
                'header' => "product_code,sale_date,quantity,unit_price,unit_cost\n",
            ],
        ];

        foreach ($imports as $import) {
            foreach (['', $import['header'], "\n\n"] as $index => $content) {
                $this->actingAs($this->branchOwner, 'sanctum')
                    ->postJson($import['endpoint'], [
                        'file' => UploadedFile::fake()->createWithContent("empty_{$index}.csv", $content),
                    ])
                    ->assertStatus(422)
                    ->assertJsonPath('success', false)
                    ->assertJsonPath('can_confirm', false)
                    ->assertJsonPath('message', 'File không có dữ liệu để import');
            }
        }

        $this->assertDatabaseCount('storages', 0);
        $this->assertDatabaseCount('sales_records', 0);
        $this->assertDatabaseCount('data_imports', 0);
    }

    /**
     * Test UC-07: Preview & Confirm Sales CSV
     */
    public function test_can_preview_and_confirm_sales_import(): void
    {
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    ."SP_TEST_01,2026-11-25,10,12000,8000\n"
                    ."SP_TEST_02,2026-11-26,5,20000,15000\n";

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

    public function test_sales_import_accepts_optional_transaction_id_column(): void
    {
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost,transaction_id\n"
            .'SP_TEST_01,'.date('Y-m-d').",1,12000,8000,ORDER-001\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_with_orders.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 1);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertDatabaseHas('sales_records', [
            'branch_id' => $this->branch->id,
            'transaction_id' => 'ORDER-001',
        ]);
    }

    public function test_sales_import_keeps_identical_lines_from_different_transactions(): void
    {
        $saleDate = date('Y-m-d');
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost,transaction_id\n"
            ."SP_TEST_01,{$saleDate},1,12000,8000,ORDER-001\n"
            ."SP_TEST_01,{$saleDate},1,12000,8000,ORDER-002\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_separate_orders.csv', $csvContent),
            ])
            ->assertOk()
            ->assertJsonPath('summary.valid', 2)
            ->assertJsonPath('summary.duplicates', 0);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertOk()
            ->assertJsonPath('valid_rows', 2);

        $this->assertDatabaseCount('sales_records', 2);
    }

    public function test_sales_import_accepts_xlsx_preview_and_confirm(): void
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->fromArray([
            ['product_code', 'sale_date', 'quantity', 'unit_price', 'unit_cost'],
            ['SP_TEST_01', '2026-11-25', 10, 12000, 8000],
            ['SP_TEST_02', '2026-11-26', 5, 20000, 15000],
        ]);

        $path = sys_get_temp_dir().'/sales_test_'.uniqid('', true).'.xlsx';
        (new Xlsx($spreadsheet))->save($path);
        $spreadsheet->disconnectWorksheets();

        $file = new UploadedFile($path, 'sales_test.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', ['file' => $file])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 2);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('valid_rows', 2);

        @unlink($path);
        $this->assertDatabaseCount('sales_records', 2);
    }

    public function test_sales_import_fixture_reports_all_row_errors_and_blocks_confirmation(): void
    {
        StorageFacade::fake();
        $this->ensureActiveProducts(['SP001', 'SP002']);
        $csvContent = $this->importTemplateContent('04_sales_co_loi.csv');
        $futureDate = date('Y-m-d', strtotime('+1 day'));
        $csvContent = str_replace('SP001,2026-12-25,10,95000,68000', "SP001,{$futureDate},10,95000,68000", $csvContent);
        $csvContent .= 'SP001,'.date('Y-m-d', strtotime('-1 day')).",1,95000,68000\n";

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('04_sales_co_loi.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('can_confirm', false)
            ->assertJsonPath('summary.total', 4)
            ->assertJsonPath('summary.valid', 1)
            ->assertJsonPath('summary.invalid', 3);

        $errors = $preview->json('errors');
        $this->assertCount(3, $errors);
        $this->assertSame(
            [
                [2, 'sale_date', $futureDate, 'FUTURE_DATE'],
                [3, 'quantity', '0', 'INVALID_QTY'],
                [4, 'product_code', 'SP888', 'PRODUCT_NOT_FOUND'],
            ],
            array_map(
                fn (array $error) => [$error['row_no'], $error['field_name'], $error['value'], $error['error_code']],
                $errors
            )
        );
        $this->assertNotEmpty($errors[0]['suggestion']);
        $this->assertNotEmpty($errors[1]['suggestion']);
        $this->assertNotEmpty($errors[2]['suggestion']);

        StorageFacade::put('temp_imports/sales_with_errors.csv', $csvContent);
        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => 'temp_imports/sales_with_errors.csv',
                'file_name' => '04_sales_co_loi.csv',
                'file_hash' => hash('sha256', $csvContent),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('can_confirm', false)
            ->assertJsonCount(3, 'errors');

        $this->assertDatabaseCount('sales_records', 0);
        $this->assertDatabaseCount('data_imports', 0);
    }

    public function test_sales_valid_template_03_can_still_be_imported(): void
    {
        StorageFacade::fake();
        $this->ensureActiveProducts(['SP001', 'SP006', 'SP010']);
        $csvContent = $this->importTemplateContent('03_sales_hop_le.csv');

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('03_sales_hop_le.csv', $csvContent),
            ])
            ->assertOk()
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 6)
            ->assertJsonPath('summary.invalid', 0);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('status', 'SUCCESS')
            ->assertJsonPath('valid_rows', 6);

        $this->assertDatabaseCount('sales_records', 6);
    }

    public function test_sales_preview_explains_missing_and_extra_header_columns(): void
    {
        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent(
                    'sales_bad_header.csv',
                    "product_code,sale_date,quantity,unit_price,wrong_col\nSP_TEST_01,2026-11-25,1,12000,8000\n"
                ),
            ])
            ->assertStatus(422);

        $this->assertStringContainsString('Thiếu cột: unit_cost', $response->json('message'));
        $this->assertStringContainsString('Cột thừa hoặc không hỗ trợ: wrong_col', $response->json('message'));
    }

    public function test_sales_import_keeps_identical_rows_from_the_same_file(): void
    {
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    ."SP_TEST_01,2026-11-25,5,12000,8000\n"
                    ."SP_TEST_01,2026-11-25,5.000,12000.00,8000.0\n";
        $file = UploadedFile::fake()->createWithContent('sales_duplicate_rows.csv', $csvContent);

        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', ['file' => $file]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.valid', 2)
            ->assertJsonPath('summary.invalid', 0)
            ->assertJsonPath('summary.duplicates', 0);

        $this->assertNotNull($response->json('temp_path'));
        $this->assertDatabaseCount('sales_records', 0);
        $this->assertDatabaseCount('data_imports', 0);
    }

    public function test_sales_import_skips_rows_already_saved_and_keeps_new_rows(): void
    {
        $existingImport = DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'existing_sales.csv',
            'file_hash' => hash('sha256', 'existing'),
            'as_of_date' => '2026-11-25',
            'imported_at' => now(),
            'total_rows' => 2,
            'valid_rows' => 2,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        SalesRecord::insert([
            [
                'import_id' => $existingImport->id,
                'branch_id' => $this->branch->id,
                'product_id' => $this->product1->id,
                'sale_date' => '2026-11-25',
                'quantity' => 5,
                'unit_price' => 12000,
                'unit_cost' => 8000,
            ],
            [
                'import_id' => $existingImport->id,
                'branch_id' => $this->branch->id,
                'product_id' => $this->product2->id,
                'sale_date' => '2026-11-26',
                'quantity' => 3,
                'unit_price' => 20000,
                'unit_cost' => 15000,
            ],
        ]);

        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    ."SP_TEST_01,2026-11-25,5,12000,8000\n"
                    ."SP_TEST_02,2026-11-26,3,20000,15000\n"
                    ."SP_TEST_01,2026-11-27,7,12000,8000\n";
        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_mixed.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', true)
            ->assertJsonPath('summary.valid', 1)
            ->assertJsonPath('summary.duplicates', 2);

        $confirm = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('valid_rows', 1)
            ->assertJsonPath('duplicate_rows', 2);

        $this->assertDatabaseCount('sales_records', 3);
        $this->assertDatabaseHas('sales_records', [
            'branch_id' => $this->branch->id,
            'product_id' => $this->product1->id,
            'sale_date' => '2026-11-27',
            'quantity' => 7,
        ]);
    }

    public function test_sales_import_rejects_a_file_that_was_already_confirmed(): void
    {
        StorageFacade::fake();

        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    ."SP_TEST_01,2026-11-25,5,12000,8000\n";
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
            ->assertJsonPath('success', false)
            ->assertJsonPath('can_confirm', false)
            ->assertJsonPath('message', 'File đã được import');

        StorageFacade::put('temp_imports/replayed_sales.csv', $csvContent);
        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => 'temp_imports/replayed_sales.csv',
                'file_name' => 'sales_once_again.csv',
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'File đã được import');

        $this->assertDatabaseCount('sales_records', 1);
        $this->assertDatabaseCount('data_imports', 1);
    }

    public function test_failed_or_other_scope_sales_import_does_not_block_retry(): void
    {
        StorageFacade::fake();
        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    ."SP_TEST_01,2026-11-25,5,12000,8000\n";
        $fileHash = hash('sha256', $csvContent);

        DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'failed_sales.csv',
            'file_hash' => $fileHash,
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 0,
            'error_rows' => 1,
            'duplicate_rows' => 0,
            'status' => 'FAILED',
        ]);
        DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'STORAGE',
            'file_name' => 'same_hash_storage.csv',
            'file_hash' => $fileHash,
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 1,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);
        $otherBranch = Branch::create([
            'code' => 'CN_OTHER_TEST',
            'name' => 'Chi nhánh khác',
            'address' => 'Hồ Chí Minh',
            'is_active' => true,
        ]);
        DataImport::create([
            'branch_id' => $otherBranch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'other_branch_sales.csv',
            'file_hash' => $fileHash,
            'imported_at' => now(),
            'total_rows' => 1,
            'valid_rows' => 1,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        $preview = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/preview', [
                'file' => UploadedFile::fake()->createWithContent('sales_retry.csv', $csvContent),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('can_confirm', true);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/imports/sales/confirm', [
                'temp_path' => $preview->json('temp_path'),
                'file_name' => $preview->json('file_name'),
                'file_hash' => $preview->json('file_hash'),
            ])
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('valid_rows', 1);

        $this->assertDatabaseCount('sales_records', 1);
        $this->assertDatabaseCount('data_imports', 4);
    }

    public function test_sales_confirm_rejects_a_file_that_changed_after_preview(): void
    {
        StorageFacade::fake();

        $csvContent = "product_code,sale_date,quantity,unit_price,unit_cost\n"
                    ."SP_TEST_01,2026-11-25,5,12000,8000\n";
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

    public function test_import_history_filters_by_type_and_partial_status(): void
    {
        foreach ([
            ['SALES', 'PARTIAL_SUCCESS'],
            ['SALES', 'SUCCESS'],
            ['STORAGE', 'PARTIAL_SUCCESS'],
        ] as [$type, $status]) {
            DataImport::create([
                'branch_id' => $this->branch->id,
                'user_id' => $this->branchOwner->id,
                'import_type' => $type,
                'file_name' => strtolower($type).'.csv',
                'imported_at' => now(),
                'total_rows' => 2,
                'valid_rows' => 1,
                'error_rows' => 1,
                'duplicate_rows' => 0,
                'status' => $status,
            ]);
        }

        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/imports/history?type=SALES&status=PARTIAL_SUCCESS&per_page=100')
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.import_type', 'SALES')
            ->assertJsonPath('data.0.status', 'PARTIAL_SUCCESS');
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
            ->assertJsonStructure(['data', 'products', 'categories', 'total'])
            ->assertJsonPath('has_inventory', false);

        $this->createStorageLot('LOT_ZERO_QTY', 0);
        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/inventory/branch')
            ->assertOk()
            ->assertJsonPath('has_inventory', true);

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
            ->assertJsonStructure(['data', 'total'])
            ->assertJsonPath('has_inventory', false);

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
        $import = DataImport::create([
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

        $lot = Storage::create([
            'import_id' => $import->id,
            'branch_id' => $this->branch->id,
            'product_id' => $product->id,
            'code' => 'MT-CN1-SP004-EXP',
            'import_date' => now()->subDays(10)->toDateString(),
            'expiry_date' => now()->subDays(1)->toDateString(),
            'qty_remaining' => 5,
        ]);

        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/inventory/chain/alerts')
            ->assertOk()
            ->assertJsonPath('expired_batches.0.id', $lot->id)
            ->assertJsonPath('expired_batches.0.batch_code', 'MT-CN1-SP004-EXP');

        // Chủ chi nhánh chỉ xem, không được xóa -> 403
        $this->actingAs($this->branchOwner, 'sanctum')
            ->deleteJson('/api/inventory/lots/'.$lot->id)
            ->assertStatus(403);
        $this->assertDatabaseHas('storages', ['id' => $lot->id, 'code' => 'MT-CN1-SP004-EXP']);

        // Quản lý chuỗi được xử lý & xóa -> 200
        $this->actingAs($this->chainManager, 'sanctum')
            ->deleteJson('/api/inventory/lots/'.$lot->id)
            ->assertStatus(200)
            ->assertJson(['success' => true]);
        $this->assertDatabaseMissing('storages', ['code' => 'MT-CN1-SP004-EXP']);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch5ModelTrainingApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $branchOwner;
    protected User $chainManager;
    protected Branch $branch;
    protected Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch = Branch::create([
            'name' => 'Chi nhánh Quận 1',
            'address' => 'Quận 1, TP.HCM',
            'status' => 'ACTIVE',
        ]);

        $category = Category::create(['name' => 'Đồ uống']);

        $this->product = Product::create([
            'category_id' => $category->id,
            'code' => 'SP001',
            'name' => 'Nước suối Lavie',
            'unit' => 'Thùng',
            'cost_price' => 68000,
            'sale_price' => 95000,
            'status' => 'ACTIVE',
        ]);

        $this->branchOwner = User::create([
            'username' => 'owner_ml_test',
            'full_name' => 'Chủ CN Test',
            'role' => 'BRANCH_OWNER',
            'branch_id' => $this->branch->id,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->chainManager = User::create([
            'username' => 'manager_ml_test',
            'full_name' => 'Quản lý chuỗi Test',
            'role' => 'CHAIN_MANAGER',
            'branch_id' => null,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        ModelVersion::create([
            'version' => 'v1.0.0-seed',
            'trained_at' => now()->subDays(10),
            'metrics' => ['mae' => 4.5, 'rmse' => 6.1, 'r2' => 0.72, 'mape' => 18.0, 'samples' => 20],
            'is_active' => true,
        ]);

        $import = DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'ml_train_seed.csv',
            'as_of_date' => now()->toDateString(),
            'imported_at' => now(),
            'total_rows' => 15,
            'valid_rows' => 15,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        // Tạo 15 ngày bán hàng liên tiếp đủ cho Python train/test split (80/20)
        for ($i = 15; $i >= 1; $i--) {
            SalesRecord::create([
                'import_id' => $import->id,
                'branch_id' => $this->branch->id,
                'product_id' => $this->product->id,
                'sale_date' => now()->subDays($i)->toDateString(),
                'quantity' => 15 + (($i % 5) * 3),
                'unit_price' => 95000,
                'unit_cost' => 68000,
            ]);
        }
    }

    public function test_branch_owner_cannot_access_model_training_endpoints(): void
    {
        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/models/versions')
            ->assertStatus(403);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/models/retraining-jobs')
            ->assertStatus(403);
    }

    public function test_chain_manager_can_retrain_save_and_switch_model_versions(): void
    {
        // 1. Xem danh sách hiện tại
        $listRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/models/versions')
            ->assertStatus(200)
            ->assertJsonStructure(['active_version', 'versions']);

        $initialId = $listRes->json('active_version.id');

        // 2. Chạy huấn luyện thực bằng Python (pandas + scikit-learn)
        $trainRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/models/retraining-jobs')
            ->assertStatus(200)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'candidate' => [
                    'version',
                    'trained_at',
                    'model_file',
                    'metrics' => ['mae', 'rmse', 'r2', 'mape', 'samples'],
                ],
            ]);

        $candidate = $trainRes->json('candidate');
        $modelFile = storage_path('app/models/' . $candidate['model_file']);
        $this->assertFileExists($modelFile);

        // 3. Lưu và kích hoạt phiên bản mới
        $saveRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/models/versions', [
                'version' => $candidate['version'],
                'trained_at' => $candidate['trained_at'],
                'metrics' => $candidate['metrics'],
                'activate' => true,
            ])
            ->assertStatus(201)
            ->assertJson(['success' => true]);

        $newId = $saveRes->json('data.id');

        // Đảm bảo chỉ có đúng 1 phiên bản active và bản cũ KHÔNG bị xóa
        $this->assertEquals(2, ModelVersion::count());
        $this->assertEquals(1, ModelVersion::where('is_active', true)->count());
        $this->assertTrue(ModelVersion::find($newId)->is_active);
        $this->assertFalse(ModelVersion::find($initialId)->is_active);

        // 4. Kích hoạt lại phiên bản cũ
        $this->actingAs($this->chainManager, 'sanctum')
            ->patchJson('/api/models/versions/' . $initialId . '/activate')
            ->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertTrue(ModelVersion::find($initialId)->is_active);
        $this->assertFalse(ModelVersion::find($newId)->is_active);

        // Dọn file artifact test
        @unlink($modelFile);
    }
}

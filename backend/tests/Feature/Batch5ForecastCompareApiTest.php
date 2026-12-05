<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ForecastEvaluation;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch5ForecastCompareApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $branchOwner;
    protected User $chainManager;
    protected Branch $branch;
    protected Product $product;
    protected ModelVersion $model;
    protected DataImport $import;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch = Branch::create([
            'name' => 'Chi nhánh Quận 1',
            'address' => 'Quận 1, TP.HCM',
            'status' => 'ACTIVE',
        ]);

        $cat = Category::create(['name' => 'Đồ uống']);
        $this->product = Product::create([
            'category_id' => $cat->id,
            'code' => 'SP001',
            'name' => 'Nước suối Lavie',
            'unit' => 'Thùng',
            'cost_price' => 68000,
            'sale_price' => 95000,
            'status' => 'ACTIVE',
        ]);

        $this->branchOwner = User::create([
            'username' => 'owner_cmp_test',
            'full_name' => 'Chủ CN Test',
            'role' => 'BRANCH_OWNER',
            'branch_id' => $this->branch->id,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->chainManager = User::create([
            'username' => 'manager_cmp_test',
            'full_name' => 'Quản lý chuỗi Test',
            'role' => 'CHAIN_MANAGER',
            'branch_id' => null,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->model = ModelVersion::create([
            'version' => 'v1.4.0-sklearn-rf',
            'trained_at' => now()->subDay(),
            'metrics' => ['r2' => 0.95],
            'is_active' => true,
        ]);

        $this->import = DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'cmp_sales.csv',
            'as_of_date' => '2026-12-04',
            'imported_at' => now(),
            'total_rows' => 3,
            'valid_rows' => 3,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);
    }

    public function test_branch_owner_cannot_compare_forecast(): void
    {
        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/forecasts/1/compare')
            ->assertStatus(403);
    }

    public function test_chain_manager_can_compare_forecast_and_persist_evaluation(): void
    {
        // 1. Bản dự báo kỳ tương lai -> chưa có thực tế -> has_actual = false, không lưu evaluation
        $futureFc = Forecast::create([
            'model_version_id' => $this->model->id,
            'created_by' => $this->chainManager->id,
            'branch_id' => $this->branch->id,
            'granularity' => 'DAILY',
            'forecast_from' => '2026-12-10',
            'forecast_to' => '2026-12-11',
            'status' => 'COMPLETED',
            'created_at' => now(),
        ]);
        ForecastDetail::insert([
            ['forecast_id' => $futureFc->id, 'product_id' => $this->product->id, 'period_date' => '2026-12-10', 'predicted_qty' => 15],
            ['forecast_id' => $futureFc->id, 'product_id' => $this->product->id, 'period_date' => '2026-12-11', 'predicted_qty' => 18],
        ]);

        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/' . $futureFc->id . '/compare')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'has_actual' => false]);

        $this->assertEquals(0, ForecastEvaluation::count());

        // 2. Bản dự báo kỳ đã có bán hàng thực tế -> tính đúng MAE/RMSE/R2 và lưu forecast_evaluations
        $pastFc = Forecast::create([
            'model_version_id' => $this->model->id,
            'created_by' => $this->chainManager->id,
            'branch_id' => $this->branch->id,
            'granularity' => 'DAILY',
            'forecast_from' => '2026-12-01',
            'forecast_to' => '2026-12-03',
            'status' => 'COMPLETED',
            'created_at' => now(),
        ]);
        ForecastDetail::insert([
            ['forecast_id' => $pastFc->id, 'product_id' => $this->product->id, 'period_date' => '2026-12-01', 'predicted_qty' => 10],
            ['forecast_id' => $pastFc->id, 'product_id' => $this->product->id, 'period_date' => '2026-12-02', 'predicted_qty' => 20],
            ['forecast_id' => $pastFc->id, 'product_id' => $this->product->id, 'period_date' => '2026-12-03', 'predicted_qty' => 30],
        ]);

        SalesRecord::insert([
            ['import_id' => $this->import->id, 'branch_id' => $this->branch->id, 'product_id' => $this->product->id, 'sale_date' => '2026-12-01', 'quantity' => 12, 'unit_price' => 95000, 'unit_cost' => 68000],
            ['import_id' => $this->import->id, 'branch_id' => $this->branch->id, 'product_id' => $this->product->id, 'sale_date' => '2026-12-02', 'quantity' => 18, 'unit_price' => 95000, 'unit_cost' => 68000],
            ['import_id' => $this->import->id, 'branch_id' => $this->branch->id, 'product_id' => $this->product->id, 'sale_date' => '2026-12-03', 'quantity' => 30, 'unit_price' => 95000, 'unit_cost' => 68000],
        ]);

        $cmpRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/' . $pastFc->id . '/compare')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'has_actual' => true])
            ->assertJsonPath('evaluation.n_samples', 3);

        // Sai số tuyệt đối: |12-10|=2, |18-20|=2, |30-30|=0 -> MAE = 4/3 = 1.3333
        $this->assertEqualsWithDelta(1.3333, (float) $cmpRes->json('evaluation.mae'), 0.001);
        $this->assertGreaterThan(0.9, (float) $cmpRes->json('evaluation.r2'));
        $this->assertCount(3, $cmpRes->json('chart_series'));
        $this->assertEquals(1, ForecastEvaluation::where('forecast_id', $pastFc->id)->count());

        // 3. ID không tồn tại -> 404
        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/99999/compare')
            ->assertStatus(404);
    }
}

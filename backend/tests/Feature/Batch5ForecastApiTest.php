<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch5ForecastApiTest extends TestCase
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
            'username' => 'owner_fc_test',
            'full_name' => 'Chủ CN Test',
            'role' => 'BRANCH_OWNER',
            'branch_id' => $this->branch->id,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->chainManager = User::create([
            'username' => 'manager_fc_test',
            'full_name' => 'Quản lý chuỗi Test',
            'role' => 'CHAIN_MANAGER',
            'branch_id' => null,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $import = DataImport::create([
            'branch_id' => $this->branch->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'fc_seed.csv',
            'as_of_date' => now()->toDateString(),
            'imported_at' => now(),
            'total_rows' => 14,
            'valid_rows' => 14,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        for ($i = 14; $i >= 1; $i--) {
            SalesRecord::create([
                'import_id' => $import->id,
                'branch_id' => $this->branch->id,
                'product_id' => $this->product->id,
                'sale_date' => now()->subDays($i)->toDateString(),
                'quantity' => 12 + (($i % 4) * 2),
                'unit_price' => 95000,
                'unit_cost' => 68000,
            ]);
        }
    }

    public function test_branch_owner_cannot_run_chain_forecast(): void
    {
        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/forecasts/meta')
            ->assertStatus(403);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/forecasts', [
                'branch_id' => $this->branch->id,
                'granularity' => 'DAILY',
                'forecast_from' => now()->addDay()->toDateString(),
                'forecast_to' => now()->addDays(7)->toDateString(),
            ])
            ->assertStatus(403);
    }

    public function test_chain_manager_can_run_daily_and_weekly_forecast_and_persist_results(): void
    {
        // 1. Train & kích hoạt 1 mô hình thật (UC-26)
        $trainRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/models/retraining-jobs')
            ->assertStatus(200);
        $candidate = $trainRes->json('candidate');
        $modelFile = storage_path('app/models/' . $candidate['model_file']);

        $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/models/versions', [
                'version' => $candidate['version'],
                'trained_at' => $candidate['trained_at'],
                'metrics' => $candidate['metrics'],
                'activate' => true,
            ])
            ->assertStatus(201);

        // 2. Lấy metadata form
        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/meta')
            ->assertStatus(200)
            ->assertJsonPath('active_model.has_artifact', true);

        // 3. Chạy dự báo theo ngày (7 ngày tới)
        $from = now()->addDay()->toDateString();
        $to = now()->addDays(7)->toDateString();

        $dailyRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/forecasts', [
                'branch_id' => $this->branch->id,
                'product_id' => $this->product->id,
                'granularity' => 'DAILY',
                'forecast_from' => $from,
                'forecast_to' => $to,
            ])
            ->assertStatus(201)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'forecast' => ['id', 'model_version', 'granularity', 'forecast_from', 'forecast_to'],
                'total_predicted',
                'period_totals',
                'historical_trends',
                'details',
            ]);

        $fcId = $dailyRes->json('forecast.id');
        $this->assertEquals(7, ForecastDetail::where('forecast_id', $fcId)->count());
        $this->assertGreaterThan(0, (float) $dailyRes->json('total_predicted'));

        // 4. Chạy dự báo theo tuần (14 ngày tới)
        $weeklyRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/forecasts', [
                'branch_id' => $this->branch->id,
                'granularity' => 'WEEKLY',
                'forecast_from' => now()->addDay()->toDateString(),
                'forecast_to' => now()->addDays(14)->toDateString(),
            ])
            ->assertStatus(201)
            ->assertJson(['success' => true]);

        $this->assertEquals(2, Forecast::count());
        $this->assertGreaterThanOrEqual(2, count($weeklyRes->json('period_totals')));
        // Lịch sử ở chế độ WEEKLY phải gom theo tuần (<= 4 tuần với 14 ngày seed, ít hơn số ngày)
        $this->assertLessThanOrEqual(4, count($weeklyRes->json('historical_trends')));

        // 5. Chạy dự báo TOÀN CHUỖI (branch_id = null, category_id = null, product_id = null) theo tháng (MONTHLY)
        $chainMonthlyRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/forecasts', [
                'branch_id' => null,
                'category_id' => null,
                'product_id' => null,
                'granularity' => 'MONTHLY',
                'forecast_from' => now()->addDay()->toDateString(),
                'forecast_to' => now()->addDays(45)->toDateString(),
            ])
            ->assertStatus(201)
            ->assertJson(['success' => true])
            ->assertJsonPath('forecast.branch_id', null)
            ->assertJsonPath('forecast.granularity', 'MONTHLY');

        $this->assertEquals(3, Forecast::count());
        foreach ($chainMonthlyRes->json('historical_trends') as $pt) {
            $this->assertStringEndsWith('-01', $pt['date']);
        }

        @unlink($modelFile);
    }
}

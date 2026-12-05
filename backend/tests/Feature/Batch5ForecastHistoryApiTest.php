<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch5ForecastHistoryApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $branchOwner;
    protected User $chainManager;
    protected Branch $branch1;
    protected Product $product1;
    protected Product $product2;
    protected ModelVersion $modelV1;
    protected ModelVersion $modelV2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch1 = Branch::create([
            'name' => 'Chi nhánh Quận 1',
            'address' => 'Quận 1, TP.HCM',
            'status' => 'ACTIVE',
        ]);

        $cat = Category::create(['name' => 'Đồ uống']);

        $this->product1 = Product::create([
            'category_id' => $cat->id,
            'code' => 'SP001',
            'name' => 'Nước suối Lavie',
            'unit' => 'Thùng',
            'cost_price' => 68000,
            'sale_price' => 95000,
            'status' => 'ACTIVE',
        ]);

        $this->product2 = Product::create([
            'category_id' => $cat->id,
            'code' => 'SP002',
            'name' => 'Trà xanh Không Độ',
            'unit' => 'Thùng',
            'cost_price' => 145000,
            'sale_price' => 192000,
            'status' => 'ACTIVE',
        ]);

        $this->branchOwner = User::create([
            'username' => 'owner_fh_test',
            'full_name' => 'Chủ CN Test',
            'role' => 'BRANCH_OWNER',
            'branch_id' => $this->branch1->id,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->chainManager = User::create([
            'username' => 'manager_fh_test',
            'full_name' => 'Quản lý chuỗi Test',
            'role' => 'CHAIN_MANAGER',
            'branch_id' => null,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->modelV1 = ModelVersion::create([
            'version' => 'v1.0.0-sklearn-rf',
            'trained_at' => now()->subDays(5),
            'metrics' => ['r2' => 0.88],
            'is_active' => false,
        ]);

        $this->modelV2 = ModelVersion::create([
            'version' => 'v1.1.0-sklearn-rf',
            'trained_at' => now()->subDay(),
            'metrics' => ['r2' => 0.95],
            'is_active' => true,
        ]);
    }

    public function test_branch_owner_cannot_access_forecast_history_endpoints(): void
    {
        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/forecasts')
            ->assertStatus(403);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/forecasts/filter')
            ->assertStatus(403);

        $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/forecasts/1')
            ->assertStatus(403);
    }

    public function test_chain_manager_can_list_filter_and_view_forecast_detail(): void
    {
        // Chưa có dự báo -> has_data = false
        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'has_data' => false]);

        // Tạo 2 phiên dự báo: 1 cho CN1 (SP001, v1.0.0), 1 cho Toàn chuỗi (SP001+SP002, v1.1.0)
        $fc1 = Forecast::create([
            'model_version_id' => $this->modelV1->id,
            'created_by' => $this->chainManager->id,
            'branch_id' => $this->branch1->id,
            'granularity' => 'DAILY',
            'forecast_from' => '2026-12-06',
            'forecast_to' => '2026-12-07',
            'status' => 'COMPLETED',
            'created_at' => '2026-11-20 09:00:00',
        ]);
        ForecastDetail::insert([
            ['forecast_id' => $fc1->id, 'product_id' => $this->product1->id, 'period_date' => '2026-12-06', 'predicted_qty' => 20],
            ['forecast_id' => $fc1->id, 'product_id' => $this->product1->id, 'period_date' => '2026-12-07', 'predicted_qty' => 25],
        ]);

        $fc2 = Forecast::create([
            'model_version_id' => $this->modelV2->id,
            'created_by' => $this->chainManager->id,
            'branch_id' => null,
            'granularity' => 'WEEKLY',
            'forecast_from' => '2026-12-07',
            'forecast_to' => '2026-12-20',
            'status' => 'COMPLETED',
            'created_at' => '2026-12-05 10:30:00',
        ]);
        ForecastDetail::insert([
            ['forecast_id' => $fc2->id, 'product_id' => $this->product1->id, 'period_date' => '2026-12-07', 'predicted_qty' => 150],
            ['forecast_id' => $fc2->id, 'product_id' => $this->product2->id, 'period_date' => '2026-12-07', 'predicted_qty' => 90],
        ]);

        // 1. layDuLieuDuBao (GET /api/forecasts)
        $listRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'has_data' => true]);
        $this->assertCount(2, $listRes->json('data'));
        $this->assertEquals($fc2->id, $listRes->json('data.0.id')); // Mới nhất lên đầu
        $this->assertEquals('Toàn chuỗi', $listRes->json('data.0.branch_name'));

        // 2. LocDuBao (GET /api/forecasts/filter) theo CHAIN
        $chainFilterRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/filter?branch_id=CHAIN')
            ->assertStatus(200);
        $this->assertCount(1, $chainFilterRes->json('data'));
        $this->assertEquals($fc2->id, $chainFilterRes->json('data.0.id'));

        // 3. LocDuBao theo product_id = SP002 (chỉ có trong fc2)
        $prodFilterRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/filter?product_id=' . $this->product2->id)
            ->assertStatus(200);
        $this->assertCount(1, $prodFilterRes->json('data'));
        $this->assertEquals($fc2->id, $prodFilterRes->json('data.0.id'));

        // 4. LocDuBao theo khoảng ngày tạo
        $dateFilterRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/filter?date_from=2026-11-01&date_to=2026-11-30')
            ->assertStatus(200);
        $this->assertCount(1, $dateFilterRes->json('data'));
        $this->assertEquals($fc1->id, $dateFilterRes->json('data.0.id'));

        // 5. ChiTietDuBao (GET /api/forecasts/{id})
        $detailRes = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/' . $fc2->id)
            ->assertStatus(200)
            ->assertJsonPath('forecast.id', $fc2->id)
            ->assertJsonPath('forecast.branch_name', 'Toàn chuỗi')
            ->assertJsonPath('forecast.total_predicted', 240);
        $this->assertCount(2, $detailRes->json('details'));

        // 6. ChiTietDuBao với ID không tồn tại -> 404
        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/forecasts/99999')
            ->assertStatus(404)
            ->assertJson(['success' => false]);
    }
}

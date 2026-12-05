<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\BranchProduct;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\ReplenishmentItem;
use App\Models\ReplenishmentProposal;
use App\Models\Storage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch5ReplenishmentApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $chainManager;
    protected User $ownerCn1;
    protected User $ownerCn2;
    protected Branch $branch1;
    protected Branch $branch2;
    protected Product $product1;
    protected ModelVersion $model;
    protected Forecast $forecastCn1;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch1 = Branch::create(['name' => 'Chi nhánh Quận 1', 'address' => 'Q1', 'status' => 'ACTIVE']);
        $this->branch2 = Branch::create(['name' => 'Chi nhánh Quận 3', 'address' => 'Q3', 'status' => 'ACTIVE']);

        $cat = Category::create(['name' => 'Sữa']);
        $this->product1 = Product::create([
            'category_id' => $cat->id,
            'code' => 'SP006',
            'name' => 'Sữa tươi Vinamilk',
            'unit' => 'Lốc 4',
            'cost_price' => 26000,
            'sale_price' => 35000,
            'status' => 'ACTIVE',
        ]);

        BranchProduct::create([
            'branch_id' => $this->branch1->id,
            'product_id' => $this->product1->id,
            'min_stock' => 30, // safety_buffer = round(30 * 0.4) = 12
            'is_active' => true,
        ]);

        $this->chainManager = User::create([
            'username' => 'manager_rp_test',
            'full_name' => 'Quản lý chuỗi Test',
            'role' => 'CHAIN_MANAGER',
            'branch_id' => null,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->ownerCn1 = User::create([
            'username' => 'owner_rp_cn1',
            'full_name' => 'Chủ CN1 Test',
            'role' => 'BRANCH_OWNER',
            'branch_id' => $this->branch1->id,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->ownerCn2 = User::create([
            'username' => 'owner_rp_cn2',
            'full_name' => 'Chủ CN2 Test',
            'role' => 'BRANCH_OWNER',
            'branch_id' => $this->branch2->id,
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->model = ModelVersion::create([
            'version' => 'v1.4.0-sklearn-rf',
            'trained_at' => now()->subDay(),
            'metrics' => ['r2' => 0.957],
            'is_active' => true,
        ]);

        $imp = DataImport::create([
            'branch_id' => $this->branch1->id,
            'user_id' => $this->ownerCn1->id,
            'import_type' => 'STORAGE',
            'file_name' => 'rp_storage.csv',
            'as_of_date' => now()->toDateString(),
            'imported_at' => now(),
            'total_rows' => 2,
            'valid_rows' => 2,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        // 1 lô khả dụng (+30 ngày): 40 lốc; 1 lô cận hạn (+3 ngày): 20 lốc (phải bị loại trừ!)
        Storage::create([
            'import_id' => $imp->id,
            'branch_id' => $this->branch1->id,
            'product_id' => $this->product1->id,
            'code' => 'LO-OK-01',
            'import_date' => now()->subDays(5)->toDateString(),
            'expiry_date' => now()->addDays(30)->toDateString(),
            'qty_remaining' => 40,
        ]);
        Storage::create([
            'import_id' => $imp->id,
            'branch_id' => $this->branch1->id,
            'product_id' => $this->product1->id,
            'code' => 'LO-NEAR-02',
            'import_date' => now()->subDays(10)->toDateString(),
            'expiry_date' => now()->addDays(3)->toDateString(),
            'qty_remaining' => 20,
        ]);

        // Tạo sẵn bản dự báo cho CN1 kỳ [tomorrow .. +7d] với tổng nhu cầu dự báo = 100
        $this->forecastCn1 = Forecast::create([
            'model_version_id' => $this->model->id,
            'created_by' => $this->chainManager->id,
            'branch_id' => $this->branch1->id,
            'granularity' => 'DAILY',
            'forecast_from' => now()->addDay()->toDateString(),
            'forecast_to' => now()->addDays(7)->toDateString(),
            'status' => 'COMPLETED',
            'created_at' => now(),
        ]);
        ForecastDetail::insert([
            ['forecast_id' => $this->forecastCn1->id, 'product_id' => $this->product1->id, 'period_date' => now()->addDay()->toDateString(), 'predicted_qty' => 50],
            ['forecast_id' => $this->forecastCn1->id, 'product_id' => $this->product1->id, 'period_date' => now()->addDays(2)->toDateString(), 'predicted_qty' => 50],
        ]);
    }

    public function test_rbac_blocks_unauthorized_roles_on_uc23_and_uc10(): void
    {
        $this->actingAs($this->ownerCn1, 'sanctum')
            ->postJson('/api/replenishments', [
                'branch_id' => $this->branch1->id,
                'period_from' => now()->addDay()->toDateString(),
                'period_to' => now()->addDays(7)->toDateString(),
            ])
            ->assertStatus(403);

        $this->actingAs($this->ownerCn1, 'sanctum')
            ->postJson('/api/replenishments/1/send')
            ->assertStatus(403);

        $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/branch/replenishments')
            ->assertStatus(403);
    }

    public function test_uc23_generate_send_and_uc10_branch_owner_view_with_isolation(): void
    {
        // 1. UC-23: Quản lý chuỗi tạo đề xuất nhập hàng cho CN1
        $genRes = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/replenishments', [
                'branch_id' => $this->branch1->id,
                'period_from' => now()->addDay()->toDateString(),
                'period_to' => now()->addDays(7)->toDateString(),
                'simulate_gemini_error' => true,
            ])
            ->assertStatus(201)
            ->assertJson(['success' => true]);

        $proposalId = $genRes->json('proposal.id');
        $item = $genRes->json('items.0');

        // Công thức: forecast_qty (100) + safety_buffer (12) - usable_stock (40) = 72; lô cận hạn 20 bị loại trừ
        $this->assertEquals(100, (float) $item['forecast_qty']);
        $this->assertEquals(40, (float) $item['stock_qty']);
        $this->assertEquals(20, (float) $item['near_exp_excluded']);
        $this->assertEquals(72, (int) $item['proposed_qty']);
        $this->assertEquals(1, ReplenishmentProposal::count());
        $this->assertEquals(1, ReplenishmentItem::where('proposal_id', $proposalId)->count());

        // 2. UC-23: Duyệt & gửi đề xuất xuống chi nhánh (GuiDX)
        $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/replenishments/' . $proposalId . '/send')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'proposal_id' => $proposalId]);

        // 3. UC-10: Chủ CN1 xem đề xuất nhập hàng mới nhất
        $cn1Res = $this->actingAs($this->ownerCn1, 'sanctum')
            ->getJson('/api/branch/replenishments')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'has_data' => true])
            ->assertJsonPath('latest.id', $proposalId);

        $this->assertCount(1, $cn1Res->json('proposals'));

        // 4. UC-10: Chủ CN1 xem căn cứ dự báo chi tiết cho SP006 (xemCanCuDeXuat)
        $basisRes = $this->actingAs($this->ownerCn1, 'sanctum')
            ->getJson("/api/branch/replenishments/{$proposalId}/products/{$this->product1->id}")
            ->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonPath('basis.item.proposed_qty', 72);

        $this->assertCount(2, $basisRes->json('basis.forecast_details'));
        $this->assertCount(2, $basisRes->json('basis.lots'));

        // 5. UC-10 Cô lập chi nhánh: Chủ CN2 không thấy đề xuất của CN1 và bị 404 khi gọi thẳng ID của CN1
        $this->actingAs($this->ownerCn2, 'sanctum')
            ->getJson('/api/branch/replenishments')
            ->assertStatus(200)
            ->assertJson(['success' => true, 'has_data' => false]);

        $this->actingAs($this->ownerCn2, 'sanctum')
            ->getJson("/api/branch/replenishments/{$proposalId}/products/{$this->product1->id}")
            ->assertStatus(404);
    }
}

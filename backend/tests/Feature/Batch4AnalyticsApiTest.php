<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch4AnalyticsApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $branchOwner;

    protected User $chainManager;

    protected Branch $branch1;

    protected Branch $branch2;

    protected Product $product1;

    protected Product $product2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch1 = Branch::firstOrCreate(
            ['code' => 'CN_Q1'],
            ['name' => 'Chi nhánh Quận 1', 'address' => 'Quận 1', 'is_active' => true]
        );

        $this->branch2 = Branch::firstOrCreate(
            ['code' => 'CN_Q5'],
            ['name' => 'Chi nhánh Quận 5', 'address' => 'Quận 5', 'is_active' => true]
        );

        $category = Category::firstOrCreate(
            ['code' => 'CAT_FOOD'],
            ['name' => 'Thực phẩm']
        );

        $this->product1 = Product::firstOrCreate(
            ['code' => 'SP001'],
            [
                'category_id' => $category->id,
                'name' => 'Sữa chua dâu',
                'unit' => 'Hộp',
                'cost_price' => 10000,
                'sale_price' => 15000,
                'status' => 'ACTIVE',
            ]
        );

        $this->product2 = Product::firstOrCreate(
            ['code' => 'SP002'],
            [
                'category_id' => $category->id,
                'name' => 'Bánh mì sandwich',
                'unit' => 'Gói',
                'cost_price' => 12000,
                'sale_price' => 18000,
                'status' => 'ACTIVE',
            ]
        );

        $this->branchOwner = User::firstOrCreate(
            ['username' => 'chunhanh'],
            [
                'full_name' => 'Chủ Chi Nhánh Q1',
                'role' => 'BRANCH_OWNER',
                'branch_id' => $this->branch1->id,
                'password_hash' => Hash::make('123456'),
                'is_active' => true,
            ]
        );

        $this->chainManager = User::firstOrCreate(
            ['username' => 'quanly'],
            [
                'full_name' => 'Quản Lý Chuỗi',
                'role' => 'CHAIN_MANAGER',
                'branch_id' => null,
                'password_hash' => Hash::make('123456'),
                'is_active' => true,
            ]
        );

        // Tạo dữ liệu bán hàng mẫu
        $import = DataImport::create([
            'branch_id' => $this->branch1->id,
            'user_id' => $this->branchOwner->id,
            'import_type' => 'SALES',
            'file_name' => 'sales_sample.csv',
            'as_of_date' => now()->toDateString(),
            'imported_at' => now(),
            'total_rows' => 4,
            'valid_rows' => 4,
            'error_rows' => 0,
            'duplicate_rows' => 0,
            'status' => 'SUCCESS',
        ]);

        SalesRecord::create([
            'import_id' => $import->id,
            'branch_id' => $this->branch1->id,
            'product_id' => $this->product1->id,
            'sale_date' => date('Y-m-d', strtotime('-5 days')),
            'quantity' => 20,
            'unit_price' => 15000,
            'unit_cost' => 10000,
        ]);

        SalesRecord::create([
            'import_id' => $import->id,
            'branch_id' => $this->branch1->id,
            'product_id' => $this->product2->id,
            'sale_date' => date('Y-m-d', strtotime('-2 days')),
            'quantity' => 10,
            'unit_price' => 18000,
            'unit_cost' => 12000,
        ]);

        SalesRecord::create([
            'import_id' => $import->id,
            'branch_id' => $this->branch2->id,
            'product_id' => $this->product1->id,
            'sale_date' => date('Y-m-d', strtotime('-3 days')),
            'quantity' => 15,
            'unit_price' => 15000,
            'unit_cost' => 10000,
        ]);
    }

    /**
     * Test UC-09: Doanh thu chi nhánh
     */
    public function test_branch_owner_can_view_branch_revenue(): void
    {
        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/analytics/branch/revenue');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'period' => ['from', 'to'],
                'kpi' => ['revenue', 'cost', 'profit', 'profit_margin'],
                'daily_trends',
                'top_products',
            ]);

        // Doanh thu chi nhánh 1 = (20 * 15,000) + (10 * 18,000) = 300,000 + 180,000 = 480,000
        $this->assertEquals(480000, $response->json('kpi.revenue'));
    }

    /**
     * Test UC-16: Doanh thu toàn chuỗi (Quản lý chuỗi)
     */
    public function test_chain_manager_can_view_chain_revenue(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/revenue');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'kpi' => ['revenue', 'profit', 'profit_margin'],
                'branch_contributions',
                'daily_trends',
            ])
            ->assertJsonPath('branch_contributions.0.branch_code', null);

        // Tổng chuỗi = CN1 (480,000) + CN2 (15 * 15,000 = 225,000) = 705,000
        $this->assertEquals(705000, $response->json('kpi.revenue'));
    }

    public function test_chain_revenue_includes_zero_sales_branches_and_totals_reconcile(): void
    {
        $emptyBranch = Branch::firstOrCreate(
            ['code' => 'CN_EMPTY_REV'],
            ['name' => 'Chi nhánh chưa bán', 'address' => 'Hồ Chí Minh', 'is_active' => true]
        );
        $emptyBranch->update(['status' => 'ACTIVE']);

        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/revenue')
            ->assertOk();

        $contributions = collect($response->json('branch_contributions'));
        $this->assertEquals(0, $contributions->firstWhere('branch_id', $emptyBranch->id)['revenue']);
        $this->assertEquals($response->json('kpi.revenue'), $contributions->sum('revenue'));
    }

    /**
     * Test UC-17: Doanh thu theo sản phẩm toàn chuỗi
     */
    public function test_chain_manager_can_view_product_revenue(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/products');

        $response->assertStatus(200)
            ->assertJsonStructure(['data', 'current_page', 'total']);
    }

    public function test_empty_product_analytics_returns_zero_kpis_and_no_performance_products(): void
    {
        SalesRecord::query()->delete();

        $revenue = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/products')
            ->assertOk()
            ->assertJsonPath('has_sales_data', false)
            ->assertJsonPath('summary.total_revenue', 0)
            ->assertJsonPath('summary.total_quantity', 0);

        $this->assertSame([], $revenue->json('data'));

        $performance = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/analytics/performance')
            ->assertOk()
            ->assertJsonPath('has_sales_data', false)
            ->assertJsonPath('summary.total_products', 0);

        $this->assertSame([], $performance->json('products'));
    }

    /**
     * Test UC-18: Đánh giá hiệu suất bán hàng FAST/MEDIUM/SLOW
     */
    public function test_can_view_sales_performance(): void
    {
        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/analytics/performance');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'summary' => ['fast_moving', 'medium_moving', 'slow_moving'],
                'products',
            ]);
    }

    /**
     * Test UC-19: So sánh hiệu suất giữa các chi nhánh
     */
    public function test_chain_manager_can_compare_branches(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/analytics/chain/compare-branches', [
                'branch_ids' => [$this->branch1->id, $this->branch2->id],
            ]);

        $response->assertStatus(200)
            ->assertJsonStructure(['period', 'comparison']);

        $this->assertCount(2, $response->json('comparison'));
    }

    public function test_branch_comparison_counts_orders_by_transaction_id_and_marks_legacy_counts_unavailable(): void
    {
        $legacy = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/analytics/chain/compare-branches', [
                'branch_ids' => [$this->branch1->id, $this->branch2->id],
            ])
            ->assertOk()
            ->json('comparison');

        $this->assertNull(collect($legacy)->firstWhere('branch_id', $this->branch1->id)['transactions']);

        SalesRecord::where('branch_id', $this->branch1->id)->update(['transaction_id' => 'ORDER-001']);
        SalesRecord::where('branch_id', $this->branch2->id)->update(['transaction_id' => 'ORDER-002']);

        $comparison = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/analytics/chain/compare-branches', [
                'branch_ids' => [$this->branch1->id, $this->branch2->id],
            ])
            ->assertOk()
            ->json('comparison');

        $this->assertSame(1, collect($comparison)->firstWhere('branch_id', $this->branch1->id)['transactions']);
        $this->assertSame(1, collect($comparison)->firstWhere('branch_id', $this->branch2->id)['transactions']);
    }

    public function test_branch_comparison_accepts_one_branch_and_rejects_empty_selection(): void
    {
        $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/analytics/chain/compare-branches', ['branch_ids' => []])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Vui lòng chọn ít nhất một chi nhánh để so sánh');

        $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/analytics/chain/compare-branches', ['branch_ids' => [$this->branch1->id]])
            ->assertOk()
            ->assertJsonCount(1, 'comparison');
    }

    public function test_product_revenue_search_and_numeric_sort_are_applied_before_pagination(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/products?search=SP002&sort_by=quantity&sort_direction=asc&per_page=1')
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.product_code', 'SP002');

        $this->assertEquals(10, $response->json('data.0.total_sold'));
    }

    public function test_branch_revenue_returns_requested_grouped_trends(): void
    {
        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->getJson('/api/analytics/branch/revenue?granularity=QUARTER')
            ->assertOk();

        $groups = $response->json('grouped_trends');
        $this->assertCount(1, $groups);
        $this->assertStringContainsString('-Q', $groups[0]['period']);
    }

    /**
     * Test UC-20: So sánh doanh thu 2 kỳ kinh doanh
     */
    public function test_can_compare_two_periods(): void
    {
        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/analytics/compare-periods', [
                'period_1' => [
                    'from' => date('Y-m-d', strtotime('-30 days')),
                    'to' => date('Y-m-d', strtotime('-15 days')),
                ],
                'period_2' => [
                    'from' => date('Y-m-d', strtotime('-14 days')),
                    'to' => date('Y-m-d'),
                ],
            ]);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'period_1' => ['revenue', 'profit', 'quantity'],
                'period_2' => ['revenue', 'profit', 'quantity'],
                'growth' => ['revenue_growth_pct', 'profit_growth_pct'],
            ]);
    }

    /**
     * Test UC-21: Bảng điều khiển tổng quan toàn chuỗi
     */
    public function test_chain_manager_can_view_executive_dashboard(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/dashboard');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'executive_kpi' => ['current_revenue', 'current_profit', 'current_quantity', 'total_stock', 'total_branches'],
                'branch_contributions',
                'daily_trends',
                'forecast',
                'forecast_details',
            ]);

        $response->assertJsonPath('forecast_details', []);
    }

    public function test_executive_dashboard_uses_saved_forecast_and_actual_sales(): void
    {
        $forecastDate = date('Y-m-d', strtotime('-5 days'));
        $model = ModelVersion::create([
            'version' => 'v-dashboard-test',
            'trained_at' => now(),
            'metrics' => ['r2' => 0.9],
            'is_active' => true,
        ]);
        $forecast = Forecast::create([
            'model_version_id' => $model->id,
            'created_by' => $this->chainManager->id,
            'branch_id' => null,
            'granularity' => 'DAILY',
            'forecast_from' => $forecastDate,
            'forecast_to' => $forecastDate,
            'status' => 'COMPLETED',
            'created_at' => now(),
        ]);
        ForecastDetail::create([
            'forecast_id' => $forecast->id,
            'product_id' => $this->product1->id,
            'period_date' => $forecastDate,
            'predicted_qty' => 23,
        ]);
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->getJson('/api/analytics/chain/dashboard')
            ->assertOk()
            ->assertJsonPath('forecast.id', $forecast->id)
            ->assertJsonPath('forecast_details.0.predicted_qty', 23);
        $this->assertEquals(20, $response->json('forecast_details.0.actual_qty'), json_encode($response->json()));
    }
}

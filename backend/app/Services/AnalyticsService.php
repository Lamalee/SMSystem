<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Product;
use App\Models\SalesRecord;
use App\Models\Storage;
use Illuminate\Support\Facades\DB;

class AnalyticsService
{
    protected function getFilterMeta(): array
    {
        return [
            'branches' => Branch::where('status', 'ACTIVE')->orderBy('id')->get(['id', 'name', 'address']),
            'categories' => Category::orderBy('id')->get(['id', 'name']),
            'products' => Product::where('status', 'ACTIVE')->orderBy('id')->get(['id', 'code', 'name', 'category_id', 'unit']),
        ];
    }

    protected function buildDashboardExtras(?int $branchId, string $from, string $to, ?int $categoryId = null, ?int $productId = null): array
    {
        $fromTs = strtotime($from);
        $toTs = strtotime($to);
        $spanDays = max(1, (int)round(($toTs - $fromTs) / 86400) + 1);
        $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
        $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($spanDays - 1) . ' days'));

        $prevQuery = SalesRecord::whereBetween('sale_date', [$prevFrom, $prevTo]);
        if ($branchId) {
            $prevQuery->where('branch_id', $branchId);
        }
        if ($productId) {
            $prevQuery->where('product_id', $productId);
        }
        if ($categoryId) {
            $prevQuery->whereHas('product', fn ($pq) => $pq->where('category_id', $categoryId));
        }

        $prevTotals = $prevQuery->select(
            DB::raw('SUM(quantity * unit_price) as total_revenue'),
            DB::raw('SUM(quantity * unit_cost) as total_cost'),
            DB::raw('SUM(quantity) as total_quantity')
        )->first();
        $prevRev = (float)($prevTotals->total_revenue ?? 0);
        $prevCost = (float)($prevTotals->total_cost ?? 0);
        $prevProfit = $prevRev - $prevCost;
        $prevMargin = $prevRev > 0 ? round(($prevProfit / $prevRev) * 100, 2) : 0;

        // Total current stock & stock value matching filters
        $stockAggQuery = Storage::join('products', 'storages.product_id', '=', 'products.id')
            ->where('storages.qty_remaining', '>', 0);
        if ($branchId) {
            $stockAggQuery->where('storages.branch_id', $branchId);
        }
        if ($productId) {
            $stockAggQuery->where('storages.product_id', $productId);
        }
        if ($categoryId) {
            $stockAggQuery->where('products.category_id', $categoryId);
        }
        $stockTotals = (clone $stockAggQuery)->select(
            DB::raw('SUM(storages.qty_remaining) as total_qty'),
            DB::raw('SUM(storages.qty_remaining * products.cost_price) as total_value')
        )->first();
        $totalStock = (float)($stockTotals->total_qty ?? 0);
        $totalStockValue = (float)($stockTotals->total_value ?? 0);

        $stockByProduct = (clone $stockAggQuery)->select(
            'storages.product_id',
            DB::raw('SUM(storages.qty_remaining) as stock_qty'),
            DB::raw('SUM(storages.qty_remaining * products.cost_price) as stock_value'),
            DB::raw('MIN(storages.import_date) as oldest_import_date')
        )->groupBy('storages.product_id')->get()->keyBy('product_id');

        // Category breakdown in current period
        $catSalesQuery = SalesRecord::join('products', 'sales_records.product_id', '=', 'products.id')
            ->join('categories', 'products.category_id', '=', 'categories.id')
            ->whereBetween('sales_records.sale_date', [$from, $to]);
        if ($branchId) {
            $catSalesQuery->where('sales_records.branch_id', $branchId);
        }
        if ($productId) {
            $catSalesQuery->where('sales_records.product_id', $productId);
        }
        if ($categoryId) {
            $catSalesQuery->where('products.category_id', $categoryId);
        }

        $categoryBreakdown = $catSalesQuery->select(
            'categories.id as category_id',
            'categories.name as category_name',
            DB::raw('SUM(sales_records.quantity) as total_sold'),
            DB::raw('SUM(sales_records.quantity * sales_records.unit_price) as revenue'),
            DB::raw('SUM(sales_records.quantity * sales_records.unit_cost) as cost'),
            DB::raw('SUM(sales_records.quantity * (sales_records.unit_price - sales_records.unit_cost)) as profit')
        )
        ->groupBy('categories.id', 'categories.name')
        ->orderByDesc('revenue')
        ->get()
        ->map(function ($row) {
            $rev = (float)$row->revenue;
            $prof = (float)$row->profit;
            return [
                'category_id' => (int)$row->category_id,
                'category_name' => $row->category_name,
                'total_sold' => (float)$row->total_sold,
                'revenue' => $rev,
                'cost' => (float)$row->cost,
                'profit' => $prof,
                'profit_margin' => $rev > 0 ? round(($prof / $rev) * 100, 2) : 0,
            ];
        })
        ->values();

        // Top slow products & overstock / aged inventory products
        $prodQuery = Product::with('category')->where('status', 'ACTIVE');
        if ($categoryId) {
            $prodQuery->where('category_id', $categoryId);
        }
        if ($productId) {
            $prodQuery->where('id', $productId);
        }
        $activeProducts = $prodQuery->get();

        $soldByProductQuery = SalesRecord::whereBetween('sale_date', [$from, $to]);
        if ($branchId) {
            $soldByProductQuery->where('branch_id', $branchId);
        }
        $soldByProduct = $soldByProductQuery->select(
            'product_id',
            DB::raw('SUM(quantity) as total_sold'),
            DB::raw('SUM(quantity * unit_price) as revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as profit')
        )->groupBy('product_id')->get()->keyBy('product_id');

        $slowProducts = $activeProducts->map(function ($p) use ($soldByProduct) {
            $s = $soldByProduct->get($p->id);
            return [
                'product_id' => $p->id,
                'product_code' => $p->code,
                'product_name' => $p->name,
                'category_name' => $p->category?->name,
                'unit' => $p->unit,
                'total_sold' => (float)($s->total_sold ?? 0),
                'revenue' => (float)($s->revenue ?? 0),
                'profit' => (float)($s->profit ?? 0),
            ];
        })->sortBy('total_sold')->take(5)->values();

        $overstockProducts = $activeProducts->map(function ($p) use ($soldByProduct, $stockByProduct, $spanDays) {
            $st = $stockByProduct->get($p->id);
            $stockQty = (float)($st->stock_qty ?? 0);
            if ($stockQty <= 0) {
                return null;
            }
            $s = $soldByProduct->get($p->id);
            $soldQty = (float)($s->total_sold ?? 0);
            $avgDaily = $soldQty / max($spanDays, 1);
            $daysOfStock = $avgDaily > 0 ? round($stockQty / $avgDaily, 1) : 999;
            return [
                'product_id' => $p->id,
                'product_code' => $p->code,
                'product_name' => $p->name,
                'category_name' => $p->category?->name,
                'unit' => $p->unit,
                'current_stock' => $stockQty,
                'stock_value' => (float)($st->stock_value ?? 0),
                'total_sold' => $soldQty,
                'days_of_stock' => $daysOfStock,
                'oldest_import_date' => $st->oldest_import_date ? substr((string)$st->oldest_import_date, 0, 10) : null,
            ];
        })->filter()->sortByDesc(function ($item) {
            return [$item['days_of_stock'], $item['stock_value']];
        })->take(5)->values();

        return [
            'prev_kpi' => [
                'revenue' => $prevRev,
                'cost' => $prevCost,
                'profit' => $prevProfit,
                'profit_margin' => $prevMargin,
                'total_quantity' => (float)($prevTotals->total_quantity ?? 0),
            ],
            'total_stock' => $totalStock,
            'total_stock_value' => $totalStockValue,
            'managed_products_count' => $activeProducts->count(),
            'category_breakdown' => $categoryBreakdown,
            'slow_products' => $slowProducts,
            'overstock_products' => $overstockProducts,
            'meta' => $this->getFilterMeta(),
        ];
    }

    /**
     * Báo cáo doanh thu & lợi nhuận chi nhánh (UC-09)
     */
    public function getBranchRevenue(int $branchId, array $filters = []): array
    {
        $from = $filters['from'] ?? date('Y-m-d', strtotime('-30 days'));
        $to = $filters['to'] ?? date('Y-m-d');
        $categoryId = !empty($filters['category_id']) ? (int)$filters['category_id'] : null;
        $productId = !empty($filters['product_id']) ? (int)$filters['product_id'] : null;

        $query = SalesRecord::with(['product.category'])
            ->where('branch_id', $branchId)
            ->whereBetween('sale_date', [$from, $to]);

        if ($categoryId) {
            $query->whereHas('product', function ($pq) use ($categoryId) {
                $pq->where('category_id', $categoryId);
            });
        }

        if ($productId) {
            $query->where('product_id', $productId);
        }

        // Tính tổng quan KPI
        $totals = (clone $query)->select(
            DB::raw('SUM(quantity * unit_price) as total_revenue'),
            DB::raw('SUM(quantity * unit_cost) as total_cost'),
            DB::raw('SUM(quantity) as total_quantity'),
            DB::raw('COUNT(id) as total_transactions')
        )->first();

        $revenue = (float)($totals->total_revenue ?? 0);
        $cost = (float)($totals->total_cost ?? 0);
        $profit = $revenue - $cost;
        $profitMargin = $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0;

        // Biểu đồ doanh thu theo ngày
        $dailyTrends = (clone $query)->select(
            'sale_date',
            DB::raw('SUM(quantity * unit_price) as daily_revenue'),
            DB::raw('SUM(quantity * unit_cost) as daily_cost'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as daily_profit'),
            DB::raw('SUM(quantity) as daily_quantity')
        )
        ->groupBy('sale_date')
        ->orderBy('sale_date', 'asc')
        ->get()
        ->map(fn ($row) => [
            'sale_date' => is_object($row->sale_date) ? $row->sale_date->format('Y-m-d') : substr((string) $row->sale_date, 0, 10),
            'daily_revenue' => (float) $row->daily_revenue,
            'daily_cost' => (float) $row->daily_cost,
            'daily_profit' => (float) $row->daily_profit,
            'daily_quantity' => (float) $row->daily_quantity,
        ])
        ->values();

        // Top sản phẩm bán chạy nhất chi nhánh
        $topProducts = (clone $query)->select(
            'product_id',
            DB::raw('SUM(quantity) as total_sold'),
            DB::raw('SUM(quantity * unit_price) as product_revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as product_profit')
        )
        ->groupBy('product_id')
        ->orderByDesc('product_revenue')
        ->limit(10)
        ->with('product.category')
        ->get()
        ->map(function ($item) {
            return [
                'product_id' => $item->product_id,
                'product_code' => $item->product?->code,
                'product_name' => $item->product?->name,
                'category_name' => $item->product?->category?->name,
                'unit' => $item->product?->unit,
                'total_sold' => (float)$item->total_sold,
                'revenue' => (float)$item->product_revenue,
                'profit' => (float)$item->product_profit,
            ];
        });

        $extras = $this->buildDashboardExtras($branchId, $from, $to, $categoryId, $productId);

        return array_merge([
            'period' => ['from' => $from, 'to' => $to],
            'kpi' => [
                'revenue' => $revenue,
                'cost' => $cost,
                'profit' => $profit,
                'profit_margin' => $profitMargin,
                'total_quantity' => (float)($totals->total_quantity ?? 0),
                'total_transactions' => (int)($totals->total_transactions ?? 0),
            ],
            'daily_trends' => $dailyTrends,
            'top_products' => $topProducts,
        ], $extras);
    }

    /**
     * Báo cáo doanh thu toàn chuỗi & Tỷ trọng từng chi nhánh (UC-16)
     */
    public function getChainRevenue(array $filters = []): array
    {
        $from = $filters['from'] ?? date('Y-m-d', strtotime('-30 days'));
        $to = $filters['to'] ?? date('Y-m-d');
        $branchId = !empty($filters['branch_id']) ? (int)$filters['branch_id'] : null;
        $categoryId = !empty($filters['category_id']) ? (int)$filters['category_id'] : null;
        $productId = !empty($filters['product_id']) ? (int)$filters['product_id'] : null;

        $query = SalesRecord::whereBetween('sale_date', [$from, $to]);
        if ($branchId) {
            $query->where('branch_id', $branchId);
        }
        if ($categoryId) {
            $query->whereHas('product', fn ($pq) => $pq->where('category_id', $categoryId));
        }
        if ($productId) {
            $query->where('product_id', $productId);
        }

        $totals = (clone $query)->select(
            DB::raw('SUM(quantity * unit_price) as total_revenue'),
            DB::raw('SUM(quantity * unit_cost) as total_cost'),
            DB::raw('SUM(quantity) as total_quantity'),
            DB::raw('COUNT(id) as total_transactions')
        )->first();

        $revenue = (float)($totals->total_revenue ?? 0);
        $cost = (float)($totals->total_cost ?? 0);
        $profit = $revenue - $cost;
        $profitMargin = $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0;

        // Tỷ trọng doanh thu theo từng chi nhánh (trên tập filter category/product hiện tại)
        $branchQuery = SalesRecord::whereBetween('sale_date', [$from, $to]);
        if ($categoryId) {
            $branchQuery->whereHas('product', fn ($pq) => $pq->where('category_id', $categoryId));
        }
        if ($productId) {
            $branchQuery->where('product_id', $productId);
        }

        $branchContributions = $branchQuery->select(
            'branch_id',
            DB::raw('SUM(quantity * unit_price) as branch_revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as branch_profit'),
            DB::raw('SUM(quantity) as branch_quantity')
        )
        ->groupBy('branch_id')
        ->with('branch')
        ->get()
        ->map(function ($b) use ($revenue) {
            $bRevenue = (float)$b->branch_revenue;
            return [
                'branch_id' => $b->branch_id,
                'branch_name' => $b->branch?->name,
                'branch_code' => $b->branch?->code,
                'revenue' => $bRevenue,
                'profit' => (float)$b->branch_profit,
                'quantity' => (float)$b->branch_quantity,
                'contribution_pct' => $revenue > 0 ? round(($bRevenue / $revenue) * 100, 2) : 0,
            ];
        });

        // Doanh thu theo ngày trên toàn chuỗi
        $dailyTrends = (clone $query)->select(
            'sale_date',
            DB::raw('SUM(quantity * unit_price) as daily_revenue'),
            DB::raw('SUM(quantity * unit_cost) as daily_cost'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as daily_profit'),
            DB::raw('SUM(quantity) as daily_quantity')
        )
        ->groupBy('sale_date')
        ->orderBy('sale_date', 'asc')
        ->get()
        ->map(fn ($row) => [
            'sale_date' => is_object($row->sale_date) ? $row->sale_date->format('Y-m-d') : substr((string) $row->sale_date, 0, 10),
            'daily_revenue' => (float) $row->daily_revenue,
            'daily_cost' => (float) $row->daily_cost,
            'daily_profit' => (float) $row->daily_profit,
            'daily_quantity' => (float) $row->daily_quantity,
        ])
        ->values();

        // Top sản phẩm bán chạy toàn chuỗi
        $topProducts = (clone $query)->select(
            'product_id',
            DB::raw('SUM(quantity) as total_sold'),
            DB::raw('SUM(quantity * unit_price) as product_revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as product_profit')
        )
        ->groupBy('product_id')
        ->orderByDesc('product_revenue')
        ->limit(10)
        ->with('product.category')
        ->get()
        ->map(function ($item) {
            return [
                'product_id' => $item->product_id,
                'product_code' => $item->product?->code,
                'product_name' => $item->product?->name,
                'category_name' => $item->product?->category?->name,
                'unit' => $item->product?->unit,
                'total_sold' => (float)$item->total_sold,
                'revenue' => (float)$item->product_revenue,
                'profit' => (float)$item->product_profit,
            ];
        });

        $extras = $this->buildDashboardExtras($branchId, $from, $to, $categoryId, $productId);

        return array_merge([
            'period' => ['from' => $from, 'to' => $to],
            'kpi' => [
                'revenue' => $revenue,
                'cost' => $cost,
                'profit' => $profit,
                'profit_margin' => $profitMargin,
                'total_quantity' => (float)($totals->total_quantity ?? 0),
                'total_transactions' => (int)($totals->total_transactions ?? 0),
            ],
            'branch_contributions' => $branchContributions,
            'daily_trends' => $dailyTrends,
            'top_products' => $topProducts,
        ], $extras);
    }

    /**
     * Phân tích doanh thu theo sản phẩm toàn chuỗi (UC-17)
     */
    public function getChainProductRevenue(array $filters = []): array
    {
        $from = $filters['from'] ?? date('Y-m-d', strtotime('-30 days'));
        $to = $filters['to'] ?? date('Y-m-d');
        $branchId = !empty($filters['branch_id']) ? (int)$filters['branch_id'] : null;
        $categoryId = !empty($filters['category_id']) ? (int)$filters['category_id'] : null;
        $search = $filters['search'] ?? null;

        $query = SalesRecord::with(['product.category'])
            ->whereBetween('sale_date', [$from, $to]);

        if ($branchId) {
            $query->where('branch_id', $branchId);
        }

        if ($categoryId) {
            $query->whereHas('product', function ($pq) use ($categoryId) {
                $pq->where('category_id', $categoryId);
            });
        }

        if ($search) {
            $query->whereHas('product', function ($pq) use ($search) {
                $pq->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%");
            });
        }

        $totals = (clone $query)->select(
            DB::raw('SUM(quantity) as total_sold'),
            DB::raw('SUM(quantity * unit_price) as total_revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as total_profit')
        )->first();

        $catQuery = SalesRecord::join('products', 'sales_records.product_id', '=', 'products.id')
            ->join('categories', 'products.category_id', '=', 'categories.id')
            ->whereBetween('sales_records.sale_date', [$from, $to]);
        if ($branchId) {
            $catQuery->where('sales_records.branch_id', $branchId);
        }
        if ($categoryId) {
            $catQuery->where('products.category_id', $categoryId);
        }
        $categoriesBreakdown = $catQuery->select(
            'categories.id as category_id',
            'categories.name as category_name',
            DB::raw('SUM(sales_records.quantity) as total_sold'),
            DB::raw('SUM(sales_records.quantity * sales_records.unit_price) as revenue'),
            DB::raw('SUM(sales_records.quantity * (sales_records.unit_price - sales_records.unit_cost)) as profit')
        )
        ->groupBy('categories.id', 'categories.name')
        ->orderByDesc('revenue')
        ->get()
        ->map(fn ($c) => [
            'category_id' => (int)$c->category_id,
            'category_name' => $c->category_name,
            'total_sold' => (float)$c->total_sold,
            'revenue' => (float)$c->revenue,
            'profit' => (float)$c->profit,
        ])
        ->values();

        $items = $query->select(
            'product_id',
            DB::raw('SUM(quantity) as total_sold'),
            DB::raw('SUM(quantity * unit_price) as total_revenue'),
            DB::raw('SUM(quantity * unit_cost) as total_cost'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as total_profit')
        )
        ->groupBy('product_id')
        ->orderByDesc('total_revenue')
        ->paginate($filters['per_page'] ?? 15);

        $mapped = $items->getCollection()->map(function ($item) {
            $p = $item->product;
            $rev = (float)$item->total_revenue;
            $prof = (float)$item->total_profit;
            return [
                'product_id' => $item->product_id,
                'product_code' => $p?->code,
                'product_name' => $p?->name,
                'category_id' => $p?->category_id,
                'category_name' => $p?->category?->name,
                'unit' => $p?->unit,
                'cost_price' => (float)($p?->cost_price ?? 0),
                'sale_price' => (float)($p?->sale_price ?? 0),
                'total_sold' => (float)$item->total_sold,
                'revenue' => $rev,
                'profit' => $prof,
                'profit_margin' => $rev > 0 ? round(($prof / $rev) * 100, 2) : 0,
            ];
        });

        return [
            'data' => $mapped,
            'current_page' => $items->currentPage(),
            'last_page' => $items->lastPage(),
            'total' => $items->total(),
            'summary' => [
                'total_revenue' => (float)($totals->total_revenue ?? 0),
                'total_quantity' => (float)($totals->total_sold ?? 0),
                'total_profit' => (float)($totals->total_profit ?? 0),
            ],
            'categories_breakdown' => $categoriesBreakdown,
            'meta' => $this->getFilterMeta(),
        ];
    }

    /**
     * Đánh giá hiệu suất bán hàng & phân loại FAST / MEDIUM / SLOW (UC-18)
     */
    public function getSalesPerformance(?int $branchId = null, array $filters = []): array
    {
        if (!empty($filters['from']) && !empty($filters['to'])) {
            $from = $filters['from'];
            $to = $filters['to'];
            $days = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);
        } else {
            $days = max(1, (int)($filters['days'] ?? 30));
            $from = date('Y-m-d', strtotime("-{$days} days"));
            $to = date('Y-m-d');
        }
        $categoryId = !empty($filters['category_id']) ? (int)$filters['category_id'] : null;

        $query = SalesRecord::with(['product.category'])
            ->whereBetween('sale_date', [$from, $to]);

        if ($branchId) {
            $query->where('branch_id', $branchId);
        }

        // Lấy tổng tồn kho hiện tại
        $stockQuery = Storage::where('qty_remaining', '>', 0);
        if ($branchId) {
            $stockQuery->where('branch_id', $branchId);
        }
        $currentStocks = $stockQuery->select('product_id', DB::raw('SUM(qty_remaining) as stock_qty'))
            ->groupBy('product_id')
            ->pluck('stock_qty', 'product_id');

        $sales = $query->select(
            'product_id',
            DB::raw('SUM(quantity) as total_sold'),
            DB::raw('MAX(sale_date) as last_sale_date')
        )
        ->groupBy('product_id')
        ->get();

        $prodQuery = Product::with('category')->where('status', 'ACTIVE');
        if ($categoryId) {
            $prodQuery->where('category_id', $categoryId);
        }
        $activeProducts = $prodQuery->get();
        $performanceList = [];
        $fastCount = 0;
        $mediumCount = 0;
        $slowCount = 0;
        $toTs = strtotime($to);

        foreach ($activeProducts as $p) {
            $saleData = $sales->firstWhere('product_id', $p->id);
            $totalSold = (float)($saleData?->total_sold ?? 0);
            $avgDaily = round($totalSold / max($days, 1), 2);
            $currentStock = (float)($currentStocks->get($p->id) ?? 0);

            // Số ngày tồn kho ước tính (Days of Inventory)
            $daysOfStock = $avgDaily > 0 ? round($currentStock / $avgDaily, 1) : 999;

            // Số ngày kể từ lần bán cuối trong kỳ
            $daysSinceLastSale = $saleData?->last_sale_date
                ? max(0, (int)round(($toTs - strtotime($saleData->last_sale_date)) / 86400))
                : $days;

            // Tỷ lệ tiêu thụ (Sell-through %)
            $denom = $totalSold + $currentStock;
            $sellThroughRate = $denom > 0 ? round(($totalSold / $denom) * 100, 1) : 0;

            // Phân loại tốc độ bán hàng (Fast / Medium / Slow)
            if ($totalSold >= 50) {
                $classSell = 'FAST'; // Bán rất chạy
                $fastCount++;
            } elseif ($totalSold >= 15) {
                $classSell = 'MEDIUM'; // Bán đều
                $mediumCount++;
            } else {
                $classSell = 'SLOW'; // Bán chậm / Tồn đọng
                $slowCount++;
            }

            $performanceList[] = [
                'product_id' => $p->id,
                'product_code' => $p->code,
                'product_name' => $p->name,
                'category_id' => $p->category_id,
                'category_name' => $p->category?->name,
                'unit' => $p->unit,
                'total_sold' => $totalSold,
                'avg_daily_sales' => $avgDaily,
                'current_stock' => $currentStock,
                'days_of_stock' => $daysOfStock,
                'days_since_last_sale' => $daysSinceLastSale,
                'sell_through_rate' => $sellThroughRate,
                'last_sale_date' => $saleData?->last_sale_date,
                'class_sell' => $classSell,
            ];
        }

        // Sắp xếp theo số lượng bán giảm dần
        usort($performanceList, function ($a, $b) {
            return $b['total_sold'] <=> $a['total_sold'];
        });

        return [
            'period' => ['from' => $from, 'to' => $to, 'days' => $days],
            'summary' => [
                'fast_moving' => $fastCount,
                'medium_moving' => $mediumCount,
                'slow_moving' => $slowCount,
                'total_products' => count($activeProducts),
            ],
            'products' => $performanceList,
            'meta' => $this->getFilterMeta(),
        ];
    }

    /**
     * So sánh hiệu suất giữa các chi nhánh (UC-19)
     */
    public function compareBranches(array $branchIds, array $filters = []): array
    {
        $from = $filters['from'] ?? date('Y-m-d', strtotime('-30 days'));
        $to = $filters['to'] ?? date('Y-m-d');

        if (empty($branchIds)) {
            $branchIds = Branch::where('status', 'ACTIVE')->pluck('id')->toArray();
        }

        $branches = Branch::whereIn('id', $branchIds)->get();
        $comparison = [];

        foreach ($branches as $branch) {
            $sales = SalesRecord::where('branch_id', $branch->id)
                ->whereBetween('sale_date', [$from, $to])
                ->select(
                    DB::raw('SUM(quantity * unit_price) as revenue'),
                    DB::raw('SUM(quantity * (unit_price - unit_cost)) as profit'),
                    DB::raw('SUM(quantity) as quantity'),
                    DB::raw('COUNT(id) as transactions')
                )->first();

            $rev = (float)($sales->revenue ?? 0);
            $prof = (float)($sales->profit ?? 0);

            $comparison[] = [
                'branch_id' => $branch->id,
                'branch_name' => $branch->name,
                'branch_code' => $branch->code,
                'revenue' => $rev,
                'profit' => $prof,
                'profit_margin' => $rev > 0 ? round(($prof / $rev) * 100, 2) : 0,
                'quantity' => (float)($sales->quantity ?? 0),
                'transactions' => (int)($sales->transactions ?? 0),
            ];
        }

        return [
            'period' => ['from' => $from, 'to' => $to],
            'comparison' => $comparison,
        ];
    }

    /**
     * So sánh doanh thu giữa 2 kỳ kinh doanh (UC-20)
     */
    public function comparePeriods(array $period1, array $period2, ?int $branchId = null): array
    {
        $query1 = SalesRecord::whereBetween('sale_date', [$period1['from'], $period1['to']]);
        $query2 = SalesRecord::whereBetween('sale_date', [$period2['from'], $period2['to']]);

        if ($branchId) {
            $query1->where('branch_id', $branchId);
            $query2->where('branch_id', $branchId);
        }

        $calc1 = $query1->select(
            DB::raw('SUM(quantity * unit_price) as revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as profit'),
            DB::raw('SUM(quantity) as quantity')
        )->first();

        $calc2 = $query2->select(
            DB::raw('SUM(quantity * unit_price) as revenue'),
            DB::raw('SUM(quantity * (unit_price - unit_cost)) as profit'),
            DB::raw('SUM(quantity) as quantity')
        )->first();

        $rev1 = (float)($calc1->revenue ?? 0);
        $rev2 = (float)($calc2->revenue ?? 0);
        $revGrowth = $rev1 > 0 ? round((($rev2 - $rev1) / $rev1) * 100, 2) : 0;

        $prof1 = (float)($calc1->profit ?? 0);
        $prof2 = (float)($calc2->profit ?? 0);
        $profGrowth = $prof1 > 0 ? round((($prof2 - $prof1) / $prof1) * 100, 2) : 0;

        $qty1 = (float)($calc1->quantity ?? 0);
        $qty2 = (float)($calc2->quantity ?? 0);
        $qtyGrowth = $qty1 > 0 ? round((($qty2 - $qty1) / $qty1) * 100, 2) : 0;

        return [
            'period_1' => [
                'from' => $period1['from'],
                'to' => $period1['to'],
                'revenue' => $rev1,
                'profit' => $prof1,
                'quantity' => $qty1,
            ],
            'period_2' => [
                'from' => $period2['from'],
                'to' => $period2['to'],
                'revenue' => $rev2,
                'profit' => $prof2,
                'quantity' => $qty2,
            ],
            'growth' => [
                'revenue_growth_pct' => $revGrowth,
                'profit_growth_pct' => $profGrowth,
                'quantity_growth_pct' => $qtyGrowth,
            ],
        ];
    }

    /**
     * Bảng điều khiển tổng quan toàn chuỗi (UC-21)
     */
    public function getExecutiveDashboard(): array
    {
        $last30Days = [
            'from' => date('Y-m-d', strtotime('-30 days')),
            'to' => date('Y-m-d')
        ];

        $prev30Days = [
            'from' => date('Y-m-d', strtotime('-60 days')),
            'to' => date('Y-m-d', strtotime('-31 days'))
        ];

        // So sánh 30 ngày gần nhất với 30 ngày trước đó
        $periodComparison = $this->comparePeriods($prev30Days, $last30Days);

        // Doanh thu chi tiết 30 ngày qua
        $revenueData = $this->getChainRevenue($last30Days);

        // Tổng số sản phẩm và chi nhánh hoạt động
        $totalBranches = Branch::where('status', 'ACTIVE')->count();
        $totalProducts = Product::where('status', 'ACTIVE')->count();

        return [
            'executive_kpi' => [
                'current_revenue' => $periodComparison['period_2']['revenue'],
                'current_profit' => $periodComparison['period_2']['profit'],
                'revenue_growth_pct' => $periodComparison['growth']['revenue_growth_pct'],
                'profit_growth_pct' => $periodComparison['growth']['profit_growth_pct'],
                'total_branches' => $totalBranches,
                'total_products' => $totalProducts,
            ],
            'branch_contributions' => $revenueData['branch_contributions'],
            'daily_trends' => $revenueData['daily_trends'],
        ];
    }
}

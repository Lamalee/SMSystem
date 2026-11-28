<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\BranchProduct;
use App\Models\Product;
use App\Models\Storage;
use Illuminate\Support\Facades\DB;

class InventoryService
{
    /**
     * Lấy danh sách tồn kho theo lô của chi nhánh (UC-05)
     */
    public function getBranchInventory(int $branchId, array $filters = []): array
    {
        $query = Storage::with(['product.category'])
            ->where('branch_id', $branchId);

        // Lọc theo từ khóa (mã sp, tên sp, mã lô)
        if (!empty($filters['search'])) {
            $search = '%' . trim($filters['search']) . '%';
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', $search)
                  ->orWhereHas('product', function ($pq) use ($search) {
                      $pq->where('name', 'like', $search)
                         ->orWhere('code', 'like', $search);
                  });
            });
        }

        // Lọc theo danh mục
        if (!empty($filters['category_id'])) {
            $query->whereHas('product', function ($pq) use ($filters) {
                $pq->where('category_id', $filters['category_id']);
            });
        }

        // Lấy ngưỡng cảnh báo của chi nhánh cho từng sản phẩm
        $branchSettings = BranchProduct::where('branch_id', $branchId)
            ->get()
            ->keyBy('product_id');

        $today = date('Y-m-d');

        // Phân loại trạng thái date
        $items = $query->orderBy('expiry_date', 'asc')->paginate($filters['per_page'] ?? 15);

        $mappedItems = $items->getCollection()->map(function ($storage) use ($branchSettings, $today) {
            $product = $storage->product;
            $setting = $branchSettings->get($storage->product_id);

            // Ngưỡng cảnh báo: Lấy của chi nhánh nếu có thiết lập, không thì lấy mặc định sản phẩm, tối thiểu 15 ngày
            $warningDays = $setting?->expiry_warning_days ?? $product->default_expiry_warning_days ?? 15;
            $minStock = $setting?->min_stock ?? 10;

            $daysUntilExpiry = null;
            $expiryStatus = 'NORMAL'; // NORMAL, EXPIRING_SOON, EXPIRED, NO_EXPIRY

            if ($storage->expiry_date) {
                $expTime = strtotime($storage->expiry_date);
                $todayTime = strtotime($today);
                $daysUntilExpiry = (int)round(($expTime - $todayTime) / 86400);

                if ($daysUntilExpiry < 0) {
                    $expiryStatus = 'EXPIRED'; // Đã hết hạn
                } elseif ($daysUntilExpiry <= $warningDays) {
                    $expiryStatus = 'EXPIRING_SOON'; // Cận hạn
                } else {
                    $expiryStatus = 'NORMAL'; // Bình thường
                }
            } else {
                $expiryStatus = 'NO_EXPIRY'; // Không có HSD
            }

            return [
                'id' => $storage->id,
                'batch_code' => $storage->code,
                'product_id' => $product->id,
                'product_code' => $product->code,
                'product_name' => $product->name,
                'category_name' => $product->category?->name,
                'unit' => $product->unit,
                'import_date' => $storage->import_date,
                'expiry_date' => $storage->expiry_date,
                'days_until_expiry' => $daysUntilExpiry,
                'warning_threshold_days' => $warningDays,
                'min_stock_threshold' => $minStock,
                'expiry_status' => $expiryStatus,
                'qty_received' => (float)$storage->qty_received,
                'qty_remaining' => (float)$storage->qty_remaining,
                'cost_price' => (float)$product->cost_price,
                'sale_price' => (float)$product->sale_price,
                'total_remaining_value' => (float)$storage->qty_remaining * (float)$product->cost_price,
            ];
        });

        // Lọc trạng thái date sau khi tính toán nếu có query
        if (!empty($filters['expiry_status'])) {
            $mappedItems = $mappedItems->filter(function ($item) use ($filters) {
                return $item['expiry_status'] === strtoupper($filters['expiry_status']);
            })->values();
        }

        return [
            'data' => $mappedItems,
            'current_page' => $items->currentPage(),
            'last_page' => $items->lastPage(),
            'per_page' => $items->perPage(),
            'total' => $items->total(),
        ];
    }

    /**
     * Cảnh báo tồn kho chi nhánh: Cận date + Tồn kho dưới định mức (UC-06)
     */
    public function getBranchAlerts(int $branchId): array
    {
        $today = date('Y-m-d');

        // 1. Cảnh báo Lô hàng cận date & hết date
        $storages = Storage::with(['product.category'])
            ->where('branch_id', $branchId)
            ->where('qty_remaining', '>', 0)
            ->whereNotNull('expiry_date')
            ->get();

        $branchSettings = BranchProduct::where('branch_id', $branchId)->get()->keyBy('product_id');

        $expiredBatches = [];
        $expiringBatches = [];
        $totalAtRiskValue = 0;

        foreach ($storages as $storage) {
            $product = $storage->product;
            $setting = $branchSettings->get($storage->product_id);
            $warningDays = $setting?->expiry_warning_days ?? $product->default_expiry_warning_days ?? 15;

            $days = (int)round((strtotime($storage->expiry_date) - strtotime($today)) / 86400);
            $riskValue = (float)$storage->qty_remaining * (float)$product->cost_price;

            $itemData = [
                'id' => $storage->id,
                'product_code' => $product->code,
                'product_name' => $product->name,
                'category_name' => $product->category?->name,
                'batch_code' => $storage->code,
                'expiry_date' => $storage->expiry_date,
                'days_until_expiry' => $days,
                'warning_threshold_days' => $warningDays,
                'qty_remaining' => (float)$storage->qty_remaining,
                'cost_price' => (float)$product->cost_price,
                'at_risk_value' => $riskValue,
            ];

            if ($days < 0) {
                $expiredBatches[] = $itemData;
                $totalAtRiskValue += $riskValue;
            } elseif ($days <= $warningDays) {
                $expiringBatches[] = $itemData;
                $totalAtRiskValue += $riskValue;
            }
        }

        // 2. Cảnh báo Tồn kho thấp (Low Stock) so với min_stock thiết lập
        $lowStockProducts = [];
        $activeProducts = Product::where('status', 'ACTIVE')->get();

        $remainingByProduct = Storage::where('branch_id', $branchId)
            ->select('product_id', DB::raw('SUM(qty_remaining) as total_qty'))
            ->groupBy('product_id')
            ->pluck('total_qty', 'product_id');

        foreach ($activeProducts as $p) {
            $setting = $branchSettings->get($p->id);
            $minStock = $setting?->min_stock ?? 10;
            $currentStock = (float)($remainingByProduct->get($p->id) ?? 0);

            if ($currentStock < $minStock) {
                $lowStockProducts[] = [
                    'product_id' => $p->id,
                    'product_code' => $p->code,
                    'product_name' => $p->name,
                    'unit' => $p->unit,
                    'current_stock' => $currentStock,
                    'min_stock' => $minStock,
                    'deficit_quantity' => $minStock - $currentStock,
                    'status' => $currentStock == 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
                ];
            }
        }

        return [
            'summary' => [
                'total_expired_batches' => count($expiredBatches),
                'total_expiring_batches' => count($expiringBatches),
                'total_low_stock_products' => count($lowStockProducts),
                'total_at_risk_value' => $totalAtRiskValue,
            ],
            'expired_batches' => $expiredBatches,
            'expiring_batches' => $expiringBatches,
            'low_stock_products' => $lowStockProducts,
        ];
    }

    /**
     * Quản lý tồn kho toàn chuỗi (UC-14)
     */
    public function getChainInventory(array $filters = []): array
    {
        $productsQuery = Product::with(['category'])->where('status', 'ACTIVE');

        if (!empty($filters['search'])) {
            $search = '%' . trim($filters['search']) . '%';
            $productsQuery->where(function ($q) use ($search) {
                $q->where('name', 'like', $search)
                  ->orWhere('code', 'like', $search);
            });
        }

        if (!empty($filters['category_id'])) {
            $productsQuery->where('category_id', $filters['category_id']);
        }

        $products = $productsQuery->paginate($filters['per_page'] ?? 15);
        $productIds = $products->pluck('id')->toArray();

        // Lấy tồn kho theo từng chi nhánh
        $storages = Storage::with('branch')
            ->whereIn('product_id', $productIds)
            ->where('qty_remaining', '>', 0)
            ->select('product_id', 'branch_id', DB::raw('SUM(qty_remaining) as total_branch_qty'))
            ->groupBy('product_id', 'branch_id')
            ->get();

        $data = $products->getCollection()->map(function ($product) use ($storages) {
            $branchDistribution = $storages->where('product_id', $product->id)->map(function ($item) {
                return [
                    'branch_id' => $item->branch_id,
                    'branch_name' => $item->branch?->name,
                    'quantity' => (float)$item->total_branch_qty,
                ];
            })->values();

            $totalChainStock = $branchDistribution->sum('quantity');

            return [
                'product_id' => $product->id,
                'product_code' => $product->code,
                'product_name' => $product->name,
                'category_name' => $product->category?->name,
                'unit' => $product->unit,
                'cost_price' => (float)$product->cost_price,
                'sale_price' => (float)$product->sale_price,
                'default_expiry_warning_days' => $product->default_expiry_warning_days,
                'total_chain_stock' => (float)$totalChainStock,
                'total_chain_value' => (float)$totalChainStock * (float)$product->cost_price,
                'branch_distribution' => $branchDistribution,
            ];
        });

        return [
            'data' => $data,
            'current_page' => $products->currentPage(),
            'last_page' => $products->lastPage(),
            'per_page' => $products->perPage(),
            'total' => $products->total(),
        ];
    }

    /**
     * Cảnh báo rủi ro toàn chuỗi (UC-15)
     */
    public function getChainAlerts(): array
    {
        $branches = Branch::where('is_active', true)->get();
        $chainAlertsByBranch = [];
        $totalExpiredAll = 0;
        $totalExpiringAll = 0;
        $totalLowStockAll = 0;
        $totalValueAtRiskAll = 0;

        foreach ($branches as $branch) {
            $alert = $this->getBranchAlerts($branch->id);
            $summary = $alert['summary'];

            $totalExpiredAll += $summary['total_expired_batches'];
            $totalExpiringAll += $summary['total_expiring_batches'];
            $totalLowStockAll += $summary['total_low_stock_products'];
            $totalValueAtRiskAll += $summary['total_at_risk_value'];

            $chainAlertsByBranch[] = [
                'branch_id' => $branch->id,
                'branch_name' => $branch->name,
                'expired_count' => $summary['total_expired_batches'],
                'expiring_count' => $summary['total_expiring_batches'],
                'low_stock_count' => $summary['total_low_stock_products'],
                'at_risk_value' => $summary['total_at_risk_value'],
            ];
        }

        return [
            'summary' => [
                'total_expired_batches' => $totalExpiredAll,
                'total_expiring_batches' => $totalExpiringAll,
                'total_low_stock_products' => $totalLowStockAll,
                'total_at_risk_value' => $totalValueAtRiskAll,
            ],
            'branches' => $chainAlertsByBranch,
        ];
    }

    /**
     * Tùy chỉnh cấu hình ngưỡng cảnh báo cho sản phẩm (Cận date & Tồn tối thiểu)
     * Có thể thiết lập mức chung toàn chuỗi (Product) hoặc riêng từng chi nhánh (BranchProduct)
     */
    public function updateAlertSettings(int $productId, array $data, ?int $branchId = null): array
    {
        $product = Product::findOrFail($productId);

        // Nếu có branchId -> Cập nhật cấu hình riêng cho chi nhánh
        if ($branchId) {
            $branchProduct = BranchProduct::firstOrCreate(
                ['branch_id' => $branchId, 'product_id' => $productId],
                ['min_stock' => 10, 'is_active' => true]
            );

            if (isset($data['min_stock'])) {
                $branchProduct->min_stock = (int)$data['min_stock'];
            }
            if (array_key_exists('expiry_warning_days', $data)) {
                $branchProduct->expiry_warning_days = $data['expiry_warning_days'] !== null ? (int)$data['expiry_warning_days'] : null;
            }
            $branchProduct->save();

            return [
                'success' => true,
                'message' => "Đã lưu cài đặt cảnh báo riêng cho chi nhánh!",
                'scope' => 'BRANCH',
                'min_stock' => $branchProduct->min_stock,
                'expiry_warning_days' => $branchProduct->expiry_warning_days ?? $product->default_expiry_warning_days,
            ];
        }

        // Nếu không có branchId -> Quản lý chuỗi cập nhật ngưỡng mặc định cho sản phẩm
        if (isset($data['default_expiry_warning_days'])) {
            $product->default_expiry_warning_days = (int)$data['default_expiry_warning_days'];
        }
        $product->save();

        return [
            'success' => true,
            'message' => "Đã cập nhật ngưỡng cảnh báo mặc định toàn chuỗi cho sản phẩm {$product->name}!",
            'scope' => 'CHAIN_DEFAULT',
            'default_expiry_warning_days' => $product->default_expiry_warning_days,
        ];
    }
}

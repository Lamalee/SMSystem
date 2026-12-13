<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\BranchProduct;
use App\Models\Category;
use App\Models\Product;
use App\Models\Storage;
use Illuminate\Support\Facades\DB;

class InventoryService
{
    /**
     * Lấy danh sách tồn kho của chi nhánh (UC-05):
     * - Trả về `data` (danh sách theo lô, tương thích API cũ)
     * - Trả về `products` (tổng hợp theo sản phẩm phục vụ giao diện 2 cấp: Sản phẩm -> Drawer lô)
     * - Trả về `categories` (danh mục thật từ DB để lọc)
     */
    public function getBranchInventory(int $branchId, array $filters = []): array
    {
        $query = Storage::with(['product.category'])
            ->where('branch_id', $branchId);

        if (! empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', $search)
                    ->orWhereHas('product', function ($pq) use ($search) {
                        $pq->where('name', 'like', $search)
                            ->orWhere('code', 'like', $search);
                    });
            });
        }

        if (! empty($filters['category_id'])) {
            $query->whereHas('product', function ($pq) use ($filters) {
                $pq->where('category_id', $filters['category_id']);
            });
        }

        $branchSettings = BranchProduct::where('branch_id', $branchId)
            ->get()
            ->keyBy('product_id');

        $today = date('Y-m-d');
        $items = $query->orderBy('expiry_date', 'asc')->paginate($filters['per_page'] ?? 50);

        $mappedItems = $items->getCollection()->map(function ($storage) use ($branchSettings, $today) {
            $product = $storage->product;
            $setting = $branchSettings->get($storage->product_id);

            $warningDays = $setting?->expiry_warning_days ?? $product->default_expiry_warning_days ?? 15;
            $minStock = $setting?->min_stock ?? 10;

            $daysUntilExpiry = null;
            $expiryStatus = 'NO_EXPIRY';
            $expStr = $storage->expiry_date ? $storage->expiry_date->format('Y-m-d') : null;
            $impStr = $storage->import_date ? $storage->import_date->format('Y-m-d') : null;

            if ($expStr) {
                $daysUntilExpiry = (int) round((strtotime($expStr) - strtotime($today)) / 86400);
                if ($daysUntilExpiry < 0) {
                    $expiryStatus = 'EXPIRED';
                } elseif ($daysUntilExpiry <= $warningDays) {
                    $expiryStatus = 'EXPIRING_SOON';
                } else {
                    $expiryStatus = 'NORMAL';
                }
            }

            return [
                'id' => $storage->id,
                'batch_code' => $storage->code,
                'product_id' => $product->id,
                'product_code' => $product->code,
                'product_name' => $product->name,
                'category_id' => $product->category_id,
                'category_name' => $product->category?->name,
                'unit' => $product->unit,
                'import_date' => $impStr,
                'expiry_date' => $expStr,
                'days_until_expiry' => $daysUntilExpiry,
                'warning_threshold_days' => $warningDays,
                'min_stock_threshold' => $minStock,
                'expiry_status' => $expiryStatus,
                'qty_remaining' => (float) $storage->qty_remaining,
                'cost_price' => (float) $product->cost_price,
                'sale_price' => (float) $product->sale_price,
                'total_remaining_value' => (float) $storage->qty_remaining * (float) $product->cost_price,
            ];
        });

        if (! empty($filters['expiry_status'])) {
            $mappedItems = $mappedItems->filter(function ($item) use ($filters) {
                return $item['expiry_status'] === strtoupper($filters['expiry_status']);
            })->values();
        }

        // Tổng hợp theo sản phẩm (để giao diện 2 cấp hiển thị đủ cả sản phẩm chưa có lô)
        $allProducts = Product::with('category')->where('status', 'ACTIVE')->get();
        $lotsByProduct = Storage::where('branch_id', $branchId)->get()->groupBy('product_id');

        $productsSummary = $allProducts->map(function ($p) use ($lotsByProduct, $branchSettings) {
            $lots = $lotsByProduct->get($p->id, collect());
            $setting = $branchSettings->get($p->id);
            $minStock = (int) ($setting?->min_stock ?? 10);
            $warningDays = (int) ($setting?->expiry_warning_days ?? $p->default_expiry_warning_days ?? 15);
            $totalQty = (float) $lots->sum('qty_remaining');

            return [
                'product_id' => $p->id,
                'product_code' => $p->code,
                'product_name' => $p->name,
                'category_id' => $p->category_id,
                'category_name' => $p->category?->name ?? 'Chưa phân loại',
                'unit' => $p->unit,
                'cost_price' => (float) $p->cost_price,
                'sale_price' => (float) $p->sale_price,
                'total_qty' => $totalQty,
                'lot_count' => $lots->count(),
                'min_stock' => $minStock,
                'expiry_warning_days' => $warningDays,
                'is_low' => $totalQty < $minStock,
            ];
        })->values();

        return [
            'data' => $mappedItems,
            'products' => $productsSummary,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'has_inventory' => Storage::where('branch_id', $branchId)->exists(),
            'current_page' => $items->currentPage(),
            'last_page' => $items->lastPage(),
            'per_page' => $items->perPage(),
            'total' => $items->total(),
        ];
    }

    /**
     * Lấy chi tiết các lô hàng và cấu hình cảnh báo của 1 sản phẩm (cho Drawer chi tiết lô)
     */
    public function getProductLots(int $productId, ?int $branchId = null): array
    {
        $product = Product::with('category')->findOrFail($productId);
        $today = date('Y-m-d');

        $lotsQuery = Storage::with('branch')
            ->where('product_id', $productId)
            ->orderBy('expiry_date', 'asc');

        if ($branchId) {
            $lotsQuery->where('branch_id', $branchId);
        }

        $setting = $branchId
            ? BranchProduct::where('branch_id', $branchId)->where('product_id', $productId)->first()
            : null;

        $warningDays = (int) ($setting?->expiry_warning_days ?? $product->default_expiry_warning_days ?? 15);
        $minStock = (int) ($setting?->min_stock ?? 10);

        $lots = $lotsQuery->get()->map(function ($s) use ($today, $warningDays) {
            $expStr = $s->expiry_date ? $s->expiry_date->format('Y-m-d') : null;
            $impStr = $s->import_date ? $s->import_date->format('Y-m-d') : null;
            $daysLeft = $expStr ? (int) round((strtotime($expStr) - strtotime($today)) / 86400) : null;

            $status = 'NO_EXPIRY';
            if ($daysLeft !== null) {
                $status = $daysLeft < 0 ? 'EXPIRED' : ($daysLeft <= $warningDays ? 'EXPIRING_SOON' : 'NORMAL');
            }

            return [
                'id' => $s->id,
                'branch_id' => $s->branch_id,
                'branch_name' => $s->branch?->name ?? 'Chi nhánh #'.$s->branch_id,
                'code' => $s->code,
                'import_date' => $impStr,
                'expiry_date' => $expStr,
                'qty_remaining' => (float) $s->qty_remaining,
                'days_until_expiry' => $daysLeft,
                'expiry_status' => $status,
            ];
        })->values();

        $totalStock = (float) $lots->sum('qty_remaining');
        $usableStock = (float) $lots->filter(function ($l) {
            return $l['days_until_expiry'] === null || $l['days_until_expiry'] > 7;
        })->sum('qty_remaining');
        $nearExpCount = $lots->filter(function ($l) use ($warningDays) {
            return $l['days_until_expiry'] !== null && $l['days_until_expiry'] <= $warningDays;
        })->count();

        $activeBranchesCount = Branch::where('status', 'ACTIVE')->count();

        return [
            'product' => [
                'id' => $product->id,
                'code' => $product->code,
                'name' => $product->name,
                'category_name' => $product->category?->name ?? 'Chưa phân loại',
                'unit' => $product->unit,
                'cost_price' => (float) $product->cost_price,
                'sale_price' => (float) $product->sale_price,
                'min_stock' => $minStock,
                'expiry_warning_days' => $warningDays,
                'default_expiry_warning_days' => (int) ($product->default_expiry_warning_days ?? 15),
            ],
            'scope' => [
                'branch_id' => $branchId,
                'branch_name' => $branchId ? (Branch::find($branchId)?->name ?? 'Chi nhánh') : ('Toàn chuỗi ('.$activeBranchesCount.' chi nhánh)'),
                'active_branches_count' => $activeBranchesCount,
            ],
            'summary' => [
                'total_stock' => $totalStock,
                'usable_stock' => $usableStock,
                'near_expiry_lot_count' => $nearExpCount,
                'total_lot_count' => $lots->count(),
                'is_low' => $branchId ? ($totalStock < $minStock) : ($totalStock < $minStock * max($activeBranchesCount, 1)),
            ],
            'lots' => $lots,
        ];
    }

    /**
     * Cảnh báo tồn kho chi nhánh: Cận date + Tồn kho dưới định mức (UC-06)
     */
    public function getBranchAlerts(int $branchId): array
    {
        $today = date('Y-m-d');
        $branch = Branch::find($branchId);
        $branchName = $branch?->name ?? ('Chi nhánh #'.$branchId);
        $branchAddress = $branch?->address ?? '';

        $storages = Storage::with(['product.category'])
            ->where('branch_id', $branchId)
            ->where('qty_remaining', '>', 0)
            ->whereNotNull('expiry_date')
            ->orderBy('expiry_date', 'asc')
            ->get();

        $branchSettings = BranchProduct::where('branch_id', $branchId)->get()->keyBy('product_id');

        $expiredBatches = [];
        $expiringBatches = [];
        $totalAtRiskValue = 0;

        foreach ($storages as $storage) {
            $product = $storage->product;
            $setting = $branchSettings->get($storage->product_id);
            $warningDays = (int) ($setting?->expiry_warning_days ?? $product->default_expiry_warning_days ?? 15);

            $expStr = $storage->expiry_date->format('Y-m-d');
            $impStr = $storage->import_date ? $storage->import_date->format('Y-m-d') : null;
            $days = (int) round((strtotime($expStr) - strtotime($today)) / 86400);
            $riskValue = (float) $storage->qty_remaining * (float) $product->cost_price;

            $itemData = [
                'id' => $storage->id,
                'branch_id' => $branchId,
                'branch_name' => $branchName,
                'branch_address' => $branchAddress,
                'product_id' => $product->id,
                'product_code' => $product->code,
                'product_name' => $product->name,
                'category_name' => $product->category?->name ?? 'Chưa phân loại',
                'batch_code' => $storage->code,
                'import_date' => $impStr,
                'expiry_date' => $expStr,
                'days_until_expiry' => $days,
                'warning_threshold_days' => $warningDays,
                'qty_remaining' => (float) $storage->qty_remaining,
                'cost_price' => (float) $product->cost_price,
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

        $lowStockProducts = [];
        $activeProducts = Product::with('category')->where('status', 'ACTIVE')->get();

        $remainingByProduct = Storage::where('branch_id', $branchId)
            ->select('product_id', DB::raw('SUM(qty_remaining) as total_qty'))
            ->groupBy('product_id')
            ->pluck('total_qty', 'product_id');

        foreach ($activeProducts as $p) {
            $setting = $branchSettings->get($p->id);
            $minStock = (int) ($setting?->min_stock ?? 10);
            $currentStock = (float) ($remainingByProduct->get($p->id) ?? 0);

            if ($currentStock < $minStock) {
                $lowStockProducts[] = [
                    'branch_id' => $branchId,
                    'branch_name' => $branchName,
                    'branch_address' => $branchAddress,
                    'product_id' => $p->id,
                    'product_code' => $p->code,
                    'product_name' => $p->name,
                    'category_name' => $p->category?->name ?? 'Chưa phân loại',
                    'unit' => $p->unit,
                    'cost_price' => (float) $p->cost_price,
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

        if (! empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $productsQuery->where(function ($q) use ($search) {
                $q->where('name', 'like', $search)
                    ->orWhere('code', 'like', $search);
            });
        }

        if (! empty($filters['category_id'])) {
            $productsQuery->where('category_id', $filters['category_id']);
        }

        $products = $productsQuery->paginate($filters['per_page'] ?? 50);
        $productIds = $products->pluck('id')->toArray();

        $activeBranches = Branch::where('status', 'ACTIVE')->orderBy('id')->get(['id', 'name', 'address']);
        $branchSettingsAll = BranchProduct::whereIn('product_id', $productIds)->get();

        $storages = Storage::whereIn('product_id', $productIds)
            ->select('product_id', 'branch_id', DB::raw('SUM(qty_remaining) as total_branch_qty'), DB::raw('COUNT(id) as lot_count'))
            ->groupBy('product_id', 'branch_id')
            ->get();

        $data = $products->getCollection()->map(function ($product) use ($storages, $activeBranches, $branchSettingsAll) {
            $branchDistribution = $activeBranches->map(function ($b) use ($product, $storages, $branchSettingsAll) {
                $st = $storages->first(fn ($x) => $x->product_id === $product->id && $x->branch_id === $b->id);
                $setting = $branchSettingsAll->first(fn ($x) => $x->product_id === $product->id && $x->branch_id === $b->id);
                $qty = (float) ($st?->total_branch_qty ?? 0);
                $minStock = (int) ($setting?->min_stock ?? 10);

                return [
                    'branch_id' => $b->id,
                    'branch_name' => $b->name,
                    'quantity' => $qty,
                    'lot_count' => (int) ($st?->lot_count ?? 0),
                    'min_stock' => $minStock,
                    'is_low' => $qty < $minStock,
                ];
            })->values();

            $totalChainStock = (float) $branchDistribution->sum('quantity');
            $totalLots = (int) $branchDistribution->sum('lot_count');

            return [
                'product_id' => $product->id,
                'product_code' => $product->code,
                'product_name' => $product->name,
                'category_id' => $product->category_id,
                'category_name' => $product->category?->name ?? 'Chưa phân loại',
                'unit' => $product->unit,
                'cost_price' => (float) $product->cost_price,
                'sale_price' => (float) $product->sale_price,
                'default_expiry_warning_days' => (int) ($product->default_expiry_warning_days ?? 15),
                'total_chain_stock' => $totalChainStock,
                'total_lot_count' => $totalLots,
                'is_low' => $branchDistribution->contains('is_low', true),
                'total_chain_value' => $totalChainStock * (float) $product->cost_price,
                'branch_distribution' => $branchDistribution,
            ];
        });

        return [
            'data' => $data,
            'branches' => $activeBranches,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'has_inventory' => Storage::exists(),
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
        $branches = Branch::where('status', 'ACTIVE')->orderBy('id')->get();
        $chainAlertsByBranch = [];
        $allExpired = [];
        $allExpiring = [];
        $allLowStock = [];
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

            $allExpired = array_merge($allExpired, $alert['expired_batches']);
            $allExpiring = array_merge($allExpiring, $alert['expiring_batches']);
            $allLowStock = array_merge($allLowStock, $alert['low_stock_products']);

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
            'expired_batches' => $allExpired,
            'expiring_batches' => $allExpiring,
            'low_stock_products' => $allLowStock,
        ];
    }

    /**
     * Tùy chỉnh cấu hình ngưỡng cảnh báo cho sản phẩm (Cận date & Tồn tối thiểu)
     */
    public function updateAlertSettings(int $productId, array $data, ?int $branchId = null): array
    {
        $product = Product::findOrFail($productId);

        if ($branchId) {
            $branchProduct = BranchProduct::firstOrCreate(
                ['branch_id' => $branchId, 'product_id' => $productId],
                ['min_stock' => 10, 'is_active' => true]
            );

            if (isset($data['min_stock'])) {
                $branchProduct->min_stock = (int) $data['min_stock'];
            }
            if (array_key_exists('expiry_warning_days', $data)) {
                $branchProduct->expiry_warning_days = $data['expiry_warning_days'] !== null ? (int) $data['expiry_warning_days'] : null;
            }
            $branchProduct->save();

            return [
                'success' => true,
                'message' => 'Đã lưu cài đặt cảnh báo riêng cho chi nhánh!',
                'scope' => 'BRANCH',
                'min_stock' => $branchProduct->min_stock,
                'expiry_warning_days' => $branchProduct->expiry_warning_days ?? $product->default_expiry_warning_days,
            ];
        }

        if (isset($data['default_expiry_warning_days'])) {
            $product->default_expiry_warning_days = (int) $data['default_expiry_warning_days'];
        }
        $product->save();

        return [
            'success' => true,
            'message' => "Đã cập nhật ngưỡng cảnh báo mặc định toàn chuỗi cho sản phẩm {$product->name}!",
            'scope' => 'CHAIN_DEFAULT',
            'default_expiry_warning_days' => $product->default_expiry_warning_days,
        ];
    }

    /**
     * Xác nhận đã xử lý và xóa lô hàng cận hạn / hết hạn khỏi bảng storages
     */
    public function deleteStorageLot(int $storageId, ?int $scopedBranchId = null): array
    {
        $lot = Storage::with('product')->find($storageId);
        if (! $lot) {
            return [
                'success' => false,
                'status' => 404,
                'message' => 'Không tìm thấy lô hàng cần xử lý.',
            ];
        }

        if ($scopedBranchId !== null && (int) $lot->branch_id !== $scopedBranchId) {
            return [
                'success' => false,
                'status' => 403,
                'message' => 'Bạn không có quyền xử lý lô hàng thuộc chi nhánh khác.',
            ];
        }

        $batchCode = $lot->code;
        $productName = $lot->product?->name ?? 'sản phẩm';
        $lot->delete();

        return [
            'success' => true,
            'status' => 200,
            'message' => "Đã đánh dấu xử lý và xóa lô {$batchCode} ({$productName}) khỏi kho.",
        ];
    }
}

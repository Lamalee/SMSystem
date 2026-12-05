<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TonKhoChiNhanhController extends Controller
{
    protected InventoryService $inventoryService;

    public function __construct(InventoryService $inventoryService)
    {
        $this->inventoryService = $inventoryService;
    }

    /**
     * UC-05 — Bước 3 -> 4: GetYeuCauXemTonKho() — Truy vấn tồn kho theo sản phẩm & lô của chi nhánh.
     * GET /api/inventory/branch
     */
    public function GetYeuCauXemTonKho(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ?: $user->branch_id);

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần xem tồn kho.'], 422);
        }

        $filters = [
            'search' => $request->query('search'),
            'category_id' => $request->query('category_id'),
            'expiry_status' => $request->query('expiry_status'),
            'per_page' => $request->query('per_page', 15),
        ];

        $data = $this->inventoryService->getBranchInventory((int) $branchId, $filters);

        return response()->json($data);
    }

    /**
     * UC-05 — Bước 11 -> 12: TonKhoTheoThoiGian() — Xem tồn kho chi nhánh theo bộ lọc thời gian/hạn dùng.
     */
    public function TonKhoTheoThoiGian(Request $request): JsonResponse
    {
        return $this->GetYeuCauXemTonKho($request);
    }

    /**
     * Chi tiết các lô hàng của 1 sản phẩm (Drawer tồn kho).
     * GET /api/inventory/products/{productId}/lots
     */
    public function LayChiTietLoHang(Request $request, int $productId): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ? (int) $request->query('branch_id') : null);

        $data = $this->inventoryService->getProductLots($productId, $branchId ? (int) $branchId : null);

        return response()->json($data);
    }
}

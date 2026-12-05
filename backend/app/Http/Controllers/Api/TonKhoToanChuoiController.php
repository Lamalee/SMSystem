<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TonKhoToanChuoiController extends Controller
{
    protected InventoryService $inventoryService;

    public function __construct(InventoryService $inventoryService)
    {
        $this->inventoryService = $inventoryService;
    }

    /**
     * UC-14 — Bước 3 -> 4a -> 5: layDuLieuTonKhoChuoi() — Truy vấn & tổng hợp tồn kho toàn chuỗi.
     * GET /api/inventory/chain
     */
    public function layDuLieuTonKhoChuoi(Request $request): JsonResponse
    {
        $filters = [
            'search' => $request->query('search'),
            'category_id' => $request->query('category_id'),
            'per_page' => $request->query('per_page', 15),
        ];

        $data = $this->inventoryService->getChainInventory($filters);

        return response()->json($data);
    }

    /**
     * UC-14 — Bước 9 -> 10a -> 11: Loc(branch_id, product_id) — Lọc tồn kho theo chi nhánh / sản phẩm.
     */
    public function Loc(Request $request): JsonResponse
    {
        return $this->layDuLieuTonKhoChuoi($request);
    }

    /**
     * UC-15 — Bước 3 -> 4a -> 5: layDuLieuCBTonKhoChuoi() — Tổng hợp cảnh báo tồn kho & hạn dùng toàn chuỗi.
     * GET /api/inventory/chain/alerts
     */
    public function layDuLieuCBTonKhoChuoi(Request $request): JsonResponse
    {
        $alerts = $this->inventoryService->getChainAlerts();

        return response()->json($alerts);
    }

    /**
     * UC-15 — Bước 9 -> 10a -> 11: LocCB(branch_id, product_id) — Lọc cảnh báo theo chi nhánh / sản phẩm.
     */
    public function LocCB(Request $request): JsonResponse
    {
        return $this->layDuLieuCBTonKhoChuoi($request);
    }

    /**
     * Xác nhận xử lý & xóa lô hàng cận hạn / quá hạn khỏi kho (chỉ Quản lý chuỗi).
     * DELETE /api/inventory/lots/{storageId}
     */
    public function XoaLoHetHan(Request $request, int $storageId): JsonResponse
    {
        $user = $request->user();
        $scopedBranchId = $user->role === 'BRANCH_OWNER' ? (int) $user->branch_id : null;

        $result = $this->inventoryService->deleteStorageLot($storageId, $scopedBranchId);
        $status = $result['status'] ?? ($result['success'] ? 200 : 400);
        unset($result['status']);

        return response()->json($result, $status);
    }
}

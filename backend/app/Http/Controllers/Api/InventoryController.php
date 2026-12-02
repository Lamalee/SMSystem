<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    protected InventoryService $inventoryService;

    public function __construct(InventoryService $inventoryService)
    {
        $this->inventoryService = $inventoryService;
    }

    /**
     * Tồn kho theo lô của Chi nhánh (UC-05)
     * GET /api/inventory/branch
     */
    public function branchInventory(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ?: $user->branch_id);

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần xem tồn kho.'], 422);
        }

        $filters = [
            'search' => $request->query('search'),
            'category_id' => $request->query('category_id'),
            'expiry_status' => $request->query('expiry_status'),
            'per_page' => $request->query('per_page', 15),
        ];

        $data = $this->inventoryService->getBranchInventory((int)$branchId, $filters);
        return response()->json($data);
    }

    /**
     * Cảnh báo tồn kho & Cận hạn của Chi nhánh (UC-06)
     * GET /api/inventory/branch/alerts
     */
    public function branchAlerts(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ?: $user->branch_id);

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần xem cảnh báo.'], 422);
        }

        $alerts = $this->inventoryService->getBranchAlerts((int)$branchId);
        return response()->json($alerts);
    }

    /**
     * Tồn kho toàn chuỗi (UC-14)
     * GET /api/inventory/chain
     */
    public function chainInventory(Request $request): JsonResponse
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
     * Cảnh báo rủi ro toàn chuỗi (UC-15)
     * GET /api/inventory/chain/alerts
     */
    public function chainAlerts(Request $request): JsonResponse
    {
        $alerts = $this->inventoryService->getChainAlerts();
        return response()->json($alerts);
    }

    /**
     * Chi tiết các lô hàng của 1 sản phẩm (cho Drawer Tồn kho)
     * GET /api/inventory/products/{productId}/lots
     */
    public function productLots(Request $request, int $productId): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ? (int) $request->query('branch_id') : null);

        $data = $this->inventoryService->getProductLots($productId, $branchId ? (int) $branchId : null);
        return response()->json($data);
    }

    /**
     * Cài đặt ngưỡng cảnh báo (Cận date & Tồn kho tối thiểu)
     * PUT/PATCH /api/inventory/settings/{productId}
     */
    public function updateSettings(Request $request, int $productId): JsonResponse
    {
        $request->validate([
            'min_stock' => 'nullable|integer|min:0',
            'expiry_warning_days' => 'nullable|integer|min:1|max:365',
            'default_expiry_warning_days' => 'nullable|integer|min:1|max:365',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : $request->input('branch_id');

        $result = $this->inventoryService->updateAlertSettings($productId, $request->all(), $branchId ? (int)$branchId : null);

        return response()->json($result);
    }

    /**
     * Đánh dấu đã xử lý và xóa lô hàng cận hạn / hết hạn khỏi kho
     * DELETE /api/inventory/lots/{storageId}
     */
    public function deleteLot(Request $request, int $storageId): JsonResponse
    {
        $user = $request->user();
        $scopedBranchId = $user->role === 'BRANCH_OWNER' ? (int) $user->branch_id : null;

        $result = $this->inventoryService->deleteStorageLot($storageId, $scopedBranchId);
        $status = $result['status'] ?? ($result['success'] ? 200 : 400);
        unset($result['status']);

        return response()->json($result, $status);
    }
}

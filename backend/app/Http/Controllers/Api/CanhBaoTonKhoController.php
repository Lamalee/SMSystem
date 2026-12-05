<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CanhBaoTonKhoController extends Controller
{
    protected InventoryService $inventoryService;

    public function __construct(InventoryService $inventoryService)
    {
        $this->inventoryService = $inventoryService;
    }

    /**
     * UC-06 — Bước 3 -> 4a -> 4c: GetCanhBao() — Truy vấn cảnh báo tồn thấp & cận hạn của chi nhánh.
     * GET /api/inventory/branch/alerts
     */
    public function GetCanhBao(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ?: $user->branch_id);

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần xem cảnh báo.'], 422);
        }

        $alerts = $this->inventoryService->getBranchAlerts((int) $branchId);

        return response()->json($alerts);
    }

    /**
     * UC-06 — Bước 10 -> 11: GetXemTonKhoTheoThoiGian() — Xem cảnh báo tồn kho & hạn dùng theo khoảng thời gian.
     */
    public function GetXemTonKhoTheoThoiGian(Request $request): JsonResponse
    {
        return $this->GetCanhBao($request);
    }

    /**
     * Cài đặt ngưỡng cảnh báo (min_stock & expiry_warning_days).
     * PATCH /api/inventory/settings/{productId}
     */
    public function CapNhatNguongCanhBao(Request $request, int $productId): JsonResponse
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

        $result = $this->inventoryService->updateAlertSettings($productId, $request->all(), $branchId ? (int) $branchId : null);

        return response()->json($result);
    }
}

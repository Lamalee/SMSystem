<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ReplenishmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChienLuocChiNhanhController extends Controller
{
    protected ReplenishmentService $replenishmentService;

    public function __construct(ReplenishmentService $replenishmentService)
    {
        $this->replenishmentService = $replenishmentService;
    }

    /**
     * UC-10 — Bước 3 -> 4 -> 5: Chủ chi nhánh xem đề xuất nhập hàng mới nhất của đúng chi nhánh mình (chỉ xem).
     * GET /api/branch/replenishments
     */
    public function layDeXuatNhapHang(Request $request): JsonResponse
    {
        $branchId = $request->user()?->branch_id;
        if (! $branchId) {
            return response()->json([
                'success' => false,
                'message' => 'Tài khoản chưa được gán chi nhánh hợp lệ.',
            ], 403);
        }

        // 4. truyVanDeXuatMoiNhat() — luôn lọc theo branch_id từ server-side identity
        $proposals = $this->replenishmentService->truyVanDeXuatMoiNhat((int) $branchId);

        if (empty($proposals)) {
            return response()->json([
                'success' => true,
                'has_data' => false,
                'message' => 'Chưa có đề xuất nhập hàng cho chi nhánh này.',
                'proposals' => [],
                'latest' => null,
            ], 200);
        }

        return response()->json([
            'success' => true,
            'has_data' => true,
            'message' => 'Đã tải đề xuất nhập hàng cho chi nhánh.',
            'proposals' => $proposals,
            'latest' => $proposals[0],
        ], 200);
    }

    /**
     * UC-10 — Bước 11 -> 12 -> 13: Xem căn cứ dự báo chi tiết (forecast_details) & tồn kho cho 1 sản phẩm.
     * GET /api/branch/replenishments/{proposalId}/products/{productId}
     */
    public function xemCanCuDeXuat(Request $request, int $proposalId, int $productId): JsonResponse
    {
        $branchId = $request->user()?->branch_id;
        if (! $branchId) {
            return response()->json([
                'success' => false,
                'message' => 'Tài khoản chưa được gán chi nhánh hợp lệ.',
            ], 403);
        }

        // 12. truyVanKetQuaDuBao() — kiểm tra quyền sở hữu chi nhánh ở tầng Service
        $basis = $this->replenishmentService->truyVanKetQuaDuBao((int) $branchId, $proposalId, $productId);
        if (! $basis) {
            return response()->json([
                'success' => false,
                'message' => 'Chưa có căn cứ đề xuất cho sản phẩm này hoặc đề xuất không thuộc chi nhánh của bạn.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'basis' => $basis,
        ], 200);
    }
}

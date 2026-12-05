<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DoanhThuController extends Controller
{
    protected AnalyticsService $analyticsService;

    public function __construct(AnalyticsService $analyticsService)
    {
        $this->analyticsService = $analyticsService;
    }

    /**
     * UC-09: Doanh thu chi nhánh.
     * GET /api/analytics/branch/revenue
     */
    public function GetDoanhThuChiNhanh(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ?: $user->branch_id);

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần xem báo cáo.'], 422);
        }

        $filters = [
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'category_id' => $request->query('category_id'),
            'product_id' => $request->query('product_id'),
        ];

        $data = $this->analyticsService->getBranchRevenue((int) $branchId, $filters);

        return response()->json($data);
    }

    /**
     * UC-16 — Bước 5 -> 6a -> 6c: GetDoanhThuTheoChiNhanh() — Doanh thu toàn chuỗi / từng chi nhánh.
     * GET /api/analytics/chain/revenue
     */
    public function GetDoanhThuTheoChiNhanh(Request $request): JsonResponse
    {
        $filters = [
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'branch_id' => $request->query('branch_id'),
            'category_id' => $request->query('category_id'),
            'product_id' => $request->query('product_id'),
        ];

        $data = $this->analyticsService->getChainRevenue($filters);

        return response()->json($data);
    }

    /**
     * UC-17 — Bước 5 -> 6a: GetYeuCauPhanTich() — Phân tích doanh thu theo sản phẩm / nhóm hàng.
     * GET /api/analytics/chain/products
     */
    public function GetYeuCauPhanTich(Request $request): JsonResponse
    {
        $filters = [
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'branch_id' => $request->query('branch_id'),
            'category_id' => $request->query('category_id'),
            'search' => $request->query('search'),
            'per_page' => $request->query('per_page', 15),
        ];

        $data = $this->analyticsService->getChainProductRevenue($filters);

        return response()->json($data);
    }

    /**
     * UC-18 — Bước 5 -> 6a: GetYeuCauPhanTichSP() — Phân tích sản phẩm bán chạy / bán chậm (FAST/MEDIUM/SLOW).
     * GET /api/analytics/performance
     */
    public function GetYeuCauPhanTichSP(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : $request->query('branch_id');

        $filters = [
            'days' => $request->query('days', 30),
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'category_id' => $request->query('category_id'),
        ];

        $data = $this->analyticsService->getSalesPerformance($branchId ? (int) $branchId : null, $filters);

        return response()->json($data);
    }

    /**
     * UC-19 — Bước 5 -> 6a -> 6c -> 7: GetYeuCauSoSanh() — So sánh hiệu quả kinh doanh giữa các chi nhánh.
     * POST /api/analytics/chain/compare-branches
     */
    public function GetYeuCauSoSanh(Request $request): JsonResponse
    {
        $branchIds = $request->input('branch_ids', []);
        $filters = [
            'from' => $request->input('from'),
            'to' => $request->input('to'),
        ];

        $data = $this->analyticsService->compareBranches($branchIds, $filters);

        return response()->json($data);
    }
}

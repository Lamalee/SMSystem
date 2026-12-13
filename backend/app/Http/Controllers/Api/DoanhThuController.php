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
        $validated = $request->validate([
            'granularity' => 'nullable|in:DAY,WEEK,MONTH,QUARTER,YEAR',
        ]);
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
            'granularity' => $validated['granularity'] ?? 'DAY',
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
        $validated = $request->validate([
            'granularity' => 'nullable|in:DAY,WEEK,MONTH,QUARTER,YEAR',
        ]);
        $filters = [
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'branch_id' => $request->query('branch_id'),
            'category_id' => $request->query('category_id'),
            'product_id' => $request->query('product_id'),
            'granularity' => $validated['granularity'] ?? 'DAY',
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
        $validated = $request->validate([
            'per_page' => 'nullable|integer|min:1|max:200',
            'sort_by' => 'nullable|in:revenue,quantity',
            'sort_direction' => 'nullable|in:asc,desc',
            'search' => 'nullable|string|max:100',
        ]);
        $filters = [
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'branch_id' => $request->query('branch_id'),
            'category_id' => $request->query('category_id'),
            'search' => $validated['search'] ?? null,
            'per_page' => $validated['per_page'] ?? 15,
            'sort_by' => $validated['sort_by'] ?? 'revenue',
            'sort_direction' => $validated['sort_direction'] ?? 'desc',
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
        $validated = $request->validate([
            'branch_ids' => 'required|array|min:1',
            'branch_ids.*' => 'integer|exists:branches,id',
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d',
        ], [
            'branch_ids.required' => 'Vui lòng chọn ít nhất một chi nhánh để so sánh',
            'branch_ids.min' => 'Vui lòng chọn ít nhất một chi nhánh để so sánh',
        ]);
        if (! empty($validated['from']) && ! empty($validated['to']) && $validated['from'] > $validated['to']) {
            return response()->json(['message' => 'Ngày bắt đầu không được lớn hơn ngày kết thúc'], 422);
        }

        $branchIds = $validated['branch_ids'];
        $filters = [
            'from' => $validated['from'] ?? null,
            'to' => $validated['to'] ?? null,
        ];

        $data = $this->analyticsService->compareBranches($branchIds, $filters);

        return response()->json($data);
    }
}

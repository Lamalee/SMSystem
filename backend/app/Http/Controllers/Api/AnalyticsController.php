<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AnalyticsController extends Controller
{
    protected AnalyticsService $analyticsService;

    public function __construct(AnalyticsService $analyticsService)
    {
        $this->analyticsService = $analyticsService;
    }

    /**
     * Doanh thu chi nhánh (UC-09)
     * GET /api/analytics/branch/revenue
     */
    public function branchRevenue(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : ($request->query('branch_id') ?: $user->branch_id);

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần xem báo cáo.'], 422);
        }

        $filters = [
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'category_id' => $request->query('category_id'),
            'product_id' => $request->query('product_id'),
        ];

        $data = $this->analyticsService->getBranchRevenue((int)$branchId, $filters);
        return response()->json($data);
    }

    /**
     * Doanh thu toàn chuỗi (UC-16)
     * GET /api/analytics/chain/revenue
     */
    public function chainRevenue(Request $request): JsonResponse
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
     * Doanh thu theo sản phẩm toàn chuỗi (UC-17)
     * GET /api/analytics/chain/products
     */
    public function chainProductRevenue(Request $request): JsonResponse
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
     * Đánh giá hiệu suất bán hàng FAST/MEDIUM/SLOW (UC-18)
     * GET /api/analytics/performance
     */
    public function salesPerformance(Request $request): JsonResponse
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

        $data = $this->analyticsService->getSalesPerformance($branchId ? (int)$branchId : null, $filters);
        return response()->json($data);
    }

    /**
     * So sánh hiệu suất giữa các chi nhánh (UC-19)
     * POST /api/analytics/chain/compare-branches
     */
    public function compareBranches(Request $request): JsonResponse
    {
        $branchIds = $request->input('branch_ids', []);
        $filters = [
            'from' => $request->input('from'),
            'to' => $request->input('to'),
        ];

        $data = $this->analyticsService->compareBranches($branchIds, $filters);
        return response()->json($data);
    }

    /**
     * So sánh doanh thu 2 kỳ (UC-20)
     * POST /api/analytics/compare-periods
     */
    public function comparePeriods(Request $request): JsonResponse
    {
        $request->validate([
            'period_1.from' => 'required|date_format:Y-m-d',
            'period_1.to' => 'required|date_format:Y-m-d',
            'period_2.from' => 'required|date_format:Y-m-d',
            'period_2.to' => 'required|date_format:Y-m-d',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER'
            ? $user->branch_id
            : $request->input('branch_id');

        $data = $this->analyticsService->comparePeriods(
            $request->input('period_1'),
            $request->input('period_2'),
            $branchId ? (int)$branchId : null
        );

        return response()->json($data);
    }

    /**
     * Bảng điều khiển tổng quan toàn chuỗi (UC-21)
     * GET /api/analytics/chain/dashboard
     */
    public function executiveDashboard(): JsonResponse
    {
        $data = $this->analyticsService->getExecutiveDashboard();
        return response()->json($data);
    }
}

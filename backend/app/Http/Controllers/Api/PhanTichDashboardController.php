<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PhanTichDashboardController extends Controller
{
    protected AnalyticsService $analyticsService;

    public function __construct(AnalyticsService $analyticsService)
    {
        $this->analyticsService = $analyticsService;
    }

    /**
     * UC-21 (Dashboard tổng quan toàn chuỗi) — Bước 3 -> 3a -> 3c -> 3e -> 4: layDuLieuDashboard()
     * GET /api/analytics/chain/dashboard
     */
    public function layDuLieuDashboard(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);
        if (! empty($validated['from']) && ! empty($validated['to']) && $validated['from'] > $validated['to']) {
            return response()->json(['message' => 'Ngày bắt đầu không được lớn hơn ngày kết thúc'], 422);
        }

        $data = $this->analyticsService->getExecutiveDashboard($validated);

        return response()->json($data);
    }

    /**
     * UC-21 — Bước 10 -> 11: locDuLieu(phamVi, ky) — Lọc dữ liệu Dashboard tổng quan theo phạm vi & kỳ.
     */
    public function locDuLieu(Request $request): JsonResponse
    {
        return $this->layDuLieuDashboard($request);
    }

    /**
     * UC-20 (So sánh 2 giai đoạn) — Bước 5 -> 6 -> 8: soSanh(gd1, gd2)
     * POST /api/analytics/compare-periods
     */
    public function soSanh(Request $request): JsonResponse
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
            $branchId ? (int) $branchId : null
        );

        return response()->json($data);
    }
}

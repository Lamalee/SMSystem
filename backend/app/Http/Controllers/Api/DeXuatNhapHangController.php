<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ReplenishmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DeXuatNhapHangController extends Controller
{
    protected ReplenishmentService $replenishmentService;

    public function __construct(ReplenishmentService $replenishmentService)
    {
        $this->replenishmentService = $replenishmentService;
    }

    /**
     * UC-23 — Bước 5 -> 6a..6l: Tính toán đề xuất nhập hàng (AI + Tồn khả dụng loại trừ <= 7 ngày + Gemini)
     * và lưu vào replenishment_proposals + replenishment_items trong DB::transaction.
     * POST /api/replenishments
     */
    public function layDeXuat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'period_from' => ['required', 'date_format:Y-m-d'],
            'period_to' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_from'],
            'simulate_gemini_error' => ['nullable', 'boolean'],
        ]);

        $branchId = (int) $validated['branch_id'];
        $userId = (int) $request->user()->id;
        $simulateErr = (bool) ($validated['simulate_gemini_error'] ?? false);

        // 6a. LayTonKho() -> 6c. LayDuBao() -> 6e. LayCTDuBao() -> 6g. GoiModel() -> 6i. TinhToanDeXuat()
        $calc = $this->replenishmentService->TinhToanDeXuat(
            $branchId,
            $userId,
            $validated['period_from'],
            $validated['period_to'],
            $simulateErr
        );

        if (empty($calc['success'])) {
            return response()->json([
                'success' => false,
                'message' => $calc['message'] ?? 'Không có dữ liệu hoặc mô hình hợp lệ để tạo đề xuất nhập hàng.',
            ], $calc['status'] ?? 422);
        }

        // 6j. LuuDeXuat() + 6l. LuuDeXuatCT() trong DB::transaction
        $proposal = DB::transaction(function () use ($branchId, $userId, $validated, $calc) {
            $prop = $this->replenishmentService->LuuDeXuat(
                $branchId,
                $calc['forecast']->id,
                $userId,
                $validated['period_from'],
                $validated['period_to'],
                $calc['explanation']
            );
            $this->replenishmentService->LuuDeXuatCT($prop->id, $calc['items']);
            return $prop;
        });

        return response()->json([
            'success' => true,
            'message' => 'Đã tạo và lưu đề xuất nhập hàng thành công.',
            'proposal' => [
                'id' => $proposal->id,
                'branch_id' => $proposal->branch_id,
                'branch_name' => $calc['branch']->name,
                'forecast_id' => $proposal->forecast_id,
                'model_version' => $calc['model_version'],
                'period_from' => $proposal->period_from->format('Y-m-d'),
                'period_to' => $proposal->period_to->format('Y-m-d'),
                'explanation' => $proposal->explanation,
                'gemini_used' => (bool) $calc['gemini_used'],
                'gemini_warning' => $calc['gemini_warning'],
                'created_at' => $proposal->created_at->format('Y-m-d H:i:s'),
            ],
            'items' => $calc['items'],
        ], 201);
    }

    /**
     * UC-23 — Bước 10 -> 11 -> 12: Duyệt và gửi đề xuất nhập hàng xuống chi nhánh.
     * POST /api/replenishments/{id}/send
     */
    public function GuiDX(int $id): JsonResponse
    {
        $proposal = $this->replenishmentService->GuiDeXuatChoChiNhanh($id);
        if (! $proposal) {
            return response()->json([
                'success' => false,
                'message' => 'Không tìm thấy bản đề xuất nhập hàng cần gửi.',
            ], 404);
        }

        $branchName = $proposal->branch?->name ?? ('Chi nhánh #' . $proposal->branch_id);

        return response()->json([
            'success' => true,
            'message' => "Đã gửi đề xuất nhập hàng #{$proposal->id} xuống {$branchName}. Chủ chi nhánh đã có thể xem đề xuất này.",
            'proposal_id' => $proposal->id,
            'sent_at' => $proposal->created_at->format('Y-m-d H:i:s'),
        ], 200);
    }
}

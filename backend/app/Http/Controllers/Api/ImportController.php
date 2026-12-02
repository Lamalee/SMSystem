<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ImportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ImportController extends Controller
{
    protected ImportService $importService;

    public function __construct(ImportService $importService)
    {
        $this->importService = $importService;
    }

    /**
     * Preview CSV Nhập kho
     * POST /api/imports/storage/preview
     */
    public function previewStorage(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt|max:10240',
            'as_of_date' => 'nullable|date_format:Y-m-d',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'CHAIN_MANAGER'
            ? ($request->input('branch_id') ?: $user->branch_id)
            : $user->branch_id;

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần nhập kho.'], 422);
        }

        $result = $this->importService->previewStorage($request->file('file'), (int)$branchId, $request->input('as_of_date'));

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * Xác nhận nạp Nhập kho
     * POST /api/imports/storage/confirm
     */
    public function confirmStorage(Request $request): JsonResponse
    {
        $request->validate([
            'temp_path' => 'required|string',
            'file_name' => 'required|string',
            'file_hash' => 'nullable|string',
            'as_of_date' => 'nullable|date_format:Y-m-d',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'CHAIN_MANAGER'
            ? ($request->input('branch_id') ?: $user->branch_id)
            : $user->branch_id;

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh.'], 422);
        }

        $result = $this->importService->confirmStorage((int)$branchId, $user->id, $request->all());

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * Preview CSV Bán hàng
     * POST /api/imports/sales/preview
     */
    public function previewSales(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt|max:10240',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'CHAIN_MANAGER'
            ? ($request->input('branch_id') ?: $user->branch_id)
            : $user->branch_id;

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần nhập doanh số.'], 422);
        }

        $result = $this->importService->previewSales($request->file('file'), (int)$branchId);

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * Xác nhận nạp Bán hàng
     * POST /api/imports/sales/confirm
     */
    public function confirmSales(Request $request): JsonResponse
    {
        $request->validate([
            'temp_path' => 'required|string',
            'file_name' => 'required|string',
            'file_hash' => 'nullable|string',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'CHAIN_MANAGER'
            ? ($request->input('branch_id') ?: $user->branch_id)
            : $user->branch_id;

        if (!$branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh.'], 422);
        }

        $result = $this->importService->confirmSales((int)$branchId, $user->id, $request->all());

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * Tra cứu lịch sử Import
     * GET /api/imports/history
     */
    public function history(Request $request): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER' ? $user->branch_id : $request->query('branch_id');
        $type = $request->query('type'); // STORAGE, SALES

        $history = $this->importService->getImportHistory($branchId ? (int)$branchId : null, $type);

        return response()->json($history);
    }

    /**
     * Xem chi tiết một đợt import
     * GET /api/imports/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER' ? $user->branch_id : null;

        $detail = $this->importService->getImportDetail($id, $branchId);
        if (!$detail) {
            return response()->json(['message' => 'Không tìm thấy đợt import này.'], 404);
        }

        return response()->json($detail);
    }
}

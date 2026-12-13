<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ImportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NhapHangController extends Controller
{
    protected ImportService $importService;

    public function __construct(ImportService $importService)
    {
        $this->importService = $importService;
    }

    /**
     * UC-03 — Bước 7 -> 8: importNhapHang(file) — Kiểm tra cấu trúc & xem trước CSV Nhập hàng.
     * POST /api/imports/storage/preview
     */
    public function importNhapHang(Request $request): JsonResponse
    {
        $file = $request->file('file');
        $allowedExtensions = ['csv', 'txt', 'xlsx', 'xls'];
        $isEmptySupportedFile = $file
            && $file->getSize() === 0
            && in_array(strtolower($file->getClientOriginalExtension()), $allowedExtensions, true);

        $request->validate([
            'file' => array_merge(
                ['required', 'file', 'max:10240'],
                $isEmptySupportedFile ? [] : ['mimes:csv,txt,xlsx,xls']
            ),
            'as_of_date' => 'nullable|date_format:Y-m-d',
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'CHAIN_MANAGER'
            ? ($request->input('branch_id') ?: $user->branch_id)
            : $user->branch_id;

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần nhập kho.'], 422);
        }

        $result = $this->importService->previewStorage($file, (int) $branchId, $request->input('as_of_date'));

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * UC-03 — Bước 16 -> 17 -> 19: xacNhanImport() — Lưu bản ghi hợp lệ & cập nhật tồn kho (storages).
     * POST /api/imports/storage/confirm
     */
    public function xacNhanImport(Request $request): JsonResponse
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

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh.'], 422);
        }

        $result = $this->importService->confirmStorage((int) $branchId, $user->id, $request->all());

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * UC-04 — Bước 3 -> 3a: layDanhSachImport() — Truy vấn lịch sử import theo chi nhánh (hỗ trợ lọc).
     * GET /api/imports/history
     */
    public function layDanhSachImport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => 'nullable|in:STORAGE,SALES',
            'status' => 'nullable|in:SUCCESS,PARTIAL_SUCCESS,FAILED',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER' ? $user->branch_id : $request->query('branch_id');

        $history = $this->importService->getImportHistory(
            $branchId ? (int) $branchId : null,
            $validated['type'] ?? null,
            (int) ($validated['per_page'] ?? 15),
            $validated['status'] ?? null
        );

        return response()->json($history);
    }

    /**
     * UC-04 — Bước 9 -> 10: locLichSuImport(boLoc) — Lọc lịch sử import theo thời gian & trạng thái.
     */
    public function locLichSuImport(Request $request): JsonResponse
    {
        return $this->layDanhSachImport($request);
    }

    /**
     * UC-04 — Bước 15 -> 15a -> 15c: layChiTietImport(maImport) — Xem chi tiết lần import kèm lỗi đã ghi nhận.
     * GET /api/imports/{id}
     */
    public function layChiTietImport(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->role === 'BRANCH_OWNER' ? $user->branch_id : null;

        $detail = $this->importService->getImportDetail($id, $branchId);
        if (! $detail) {
            return response()->json(['message' => 'Không tìm thấy đợt import này.'], 404);
        }

        return response()->json($detail);
    }
}

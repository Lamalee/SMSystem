<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ImportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BanHangController extends Controller
{
    protected ImportService $importService;

    public function __construct(ImportService $importService)
    {
        $this->importService = $importService;
    }

    /**
     * UC-07 — Bước 5 -> 6: importBanHang(file) — Kiểm tra cấu trúc & xem trước CSV Bán hàng.
     * POST /api/imports/sales/preview
     */
    public function importBanHang(Request $request): JsonResponse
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
            'branch_id' => 'nullable|integer|exists:branches,id',
        ]);

        $user = $request->user();
        $branchId = $user->role === 'CHAIN_MANAGER'
            ? ($request->input('branch_id') ?: $user->branch_id)
            : $user->branch_id;

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh cần nhập doanh số.'], 422);
        }

        $result = $this->importService->previewSales($file, (int) $branchId);

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * UC-07 — Bước 14 -> 19 -> 23: xacNhanImport() — Lưu bản ghi bán hàng hợp lệ (sales_records) & lịch sử (data_imports).
     * POST /api/imports/sales/confirm
     */
    public function xacNhanImport(Request $request): JsonResponse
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

        if (! $branchId) {
            return response()->json(['message' => 'Vui lòng chọn chi nhánh.'], 422);
        }

        $result = $this->importService->confirmSales((int) $branchId, $user->id, $request->all());

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    /**
     * UC-08 — Bước 3 -> 4: layDanhSachImport() — Truy vấn lịch sử import bán hàng.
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
        $type = $validated['type'] ?? 'SALES';

        $history = $this->importService->getImportHistory(
            $branchId ? (int) $branchId : null,
            $type,
            (int) ($validated['per_page'] ?? 15),
            $validated['status'] ?? null
        );

        return response()->json($history);
    }

    /**
     * UC-08 — Bước 11 -> 12: locLichSuImport(boLoc) — Lọc lịch sử import bán hàng theo bộ lọc.
     */
    public function locLichSuImport(Request $request): JsonResponse
    {
        return $this->layDanhSachImport($request);
    }

    /**
     * UC-08 — Bước 17 -> 18 -> 20: xemChiTietImport(maImport) — Xem chi tiết lần import bán hàng & lỗi đã ghi nhận.
     */
    public function xemChiTietImport(Request $request, int $id): JsonResponse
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

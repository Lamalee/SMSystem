<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\UserService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    protected UserService $userService;

    public function __construct(UserService $userService)
    {
        $this->userService = $userService;
    }

    /**
     * Danh sách tài khoản (hỗ trợ lọc theo vai trò, chi nhánh, trạng thái và tìm kiếm).
     * Tương ứng với layDanhSachTaiKhoan() trong Note.
     */
    public function index(Request $request): JsonResponse
    {
        $filters = [
            'role' => $request->query('role'),
            'status' => $request->query('status'),
            'branch_id' => $request->query('branch_id'),
            'search' => $request->query('search'),
        ];

        $users = $this->userService->layDanhSach($filters, (int) $request->query('per_page', 20));

        return response()->json([
            'code' => 'SUCCESS',
            'data' => $users,
        ]);
    }

    public function layDanhSach(Request $request): JsonResponse
    {
        return $this->index($request);
    }

    /**
     * Tạo tài khoản Chủ chi nhánh mới (UC-11).
     * Tương ứng với taoTaiKhoan() / xacNhanLuuTaiKhoan() trong Note.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'username' => ['required', 'string', 'max:50', 'unique:users,username'],
            'password' => ['required', 'string', 'min:6'],
            'full_name' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:100', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:20'],
            'role' => ['required', Rule::in(['CHAIN_MANAGER', 'BRANCH_OWNER'])],
            'branch_id' => [
                'nullable',
                Rule::requiredIf($request->input('role') === 'BRANCH_OWNER'),
                'exists:branches,id',
            ],
            'status' => ['required', Rule::in(['ACTIVE', 'LOCKED'])],
        ]);

        $user = $this->userService->taoMoi($validated);

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Tạo tài khoản thành công.',
            'data' => $user,
        ], 201);
    }

    public function taoTaiKhoan(Request $request): JsonResponse
    {
        return $this->store($request);
    }

    /**
     * Cập nhật thông tin tài khoản (UC-12).
     * Tương ứng với capNhatTaiKhoan() / XacNhanluuDuLieu() trong Note.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $validated = $request->validate([
            'full_name' => ['sometimes', 'string', 'max:100'],
            'email' => ['sometimes', 'nullable', 'email', 'max:100', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20'],
            'branch_id' => ['sometimes', 'nullable', 'exists:branches,id'],
            'password' => ['sometimes', 'nullable', 'string', 'min:6'],
        ]);

        $updated = $this->userService->capNhat($id, $validated);

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Cập nhật tài khoản thành công.',
            'data' => $updated,
        ]);
    }

    public function capNhatTaiKhoan(Request $request, int $id): JsonResponse
    {
        return $this->update($request, $id);
    }

    /**
     * Khóa / Mở khóa tài khoản (UC-13).
     * Tương ứng với doiTrangThaiTaiKhoan() / capNhatTrangThai() trong Note.
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(['ACTIVE', 'LOCKED'])],
        ]);

        $updated = $this->userService->doiTrangThai($id, $validated['status']);

        $msg = $validated['status'] === 'LOCKED'
            ? 'Đã khóa tài khoản thành công.'
            : 'Đã mở khóa tài khoản thành công.';

        return response()->json([
            'code' => 'SUCCESS',
            'message' => $msg,
            'data' => $updated,
        ]);
    }

    public function doiTrangThai(Request $request, int $id): JsonResponse
    {
        return $this->updateStatus($request, $id);
    }
}

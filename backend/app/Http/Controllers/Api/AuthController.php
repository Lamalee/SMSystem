<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    protected AuthService $authService;

    public function __construct(AuthService $authService)
    {
        $this->authService = $authService;
    }

    /**
     * Tiếp nhận yêu cầu đăng nhập và trả về Sanctum Token.
     * Tương ứng với hàm dangNhap() trong Note workflow.
     */
    public function dangNhap(LoginRequest $request): JsonResponse
    {
        $validated = $request->validated();

        try {
            // Bước 1: Kiểm tra thông tin đăng nhập và trạng thái tài khoản
            $user = $this->authService->kiemTra($validated['username'], $validated['password']);

            // Bước 2: Tạo phiên đăng nhập (Sanctum Token)
            $sessionData = $this->authService->taoSession($user);

            return response()->json([
                'code' => 'SUCCESS',
                'message' => 'Đăng nhập thành công.',
                'data' => $sessionData,
            ], 200);

        } catch (ValidationException $e) {
            $status = $e->status;
            $code = $status === 403 ? 'ACCOUNT_LOCKED' : 'INVALID_CREDENTIALS';
            $errors = $e->errors();
            $message = reset($errors)[0] ?? 'Đăng nhập không thành công.';

            return response()->json([
                'code' => $code,
                'message' => $message,
                'details' => $errors,
            ], $status);
        }
    }

    /**
     * Alias cho dangNhap() theo chuẩn API RESTful thông thường.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        return $this->dangNhap($request);
    }

    /**
     * Lấy thông tin tài khoản đang đăng nhập kèm chi nhánh được gán.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('branch');

        return response()->json([
            'code' => 'SUCCESS',
            'data' => [
                'user' => [
                    'id' => $user->id,
                    'username' => $user->username,
                    'full_name' => $user->full_name,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'role' => $user->role,
                    'status' => $user->status,
                    'branch_id' => $user->branch_id,
                    'branch' => $user->branch ? [
                        'id' => $user->branch->id,
                        'name' => $user->branch->name,
                        'address' => $user->branch->address,
                    ] : null,
                ],
            ],
        ]);
    }

    /**
     * Cập nhật thông tin hồ sơ cá nhân của tài khoản đang đăng nhập.
     * PATCH /api/auth/profile
     */
    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:100', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['nullable', 'string', 'max:20'],
            'current_password' => ['nullable', 'string'],
            'new_password' => ['nullable', 'string', 'min:6'],
        ]);

        if (! empty($validated['new_password'])) {
            if (empty($validated['current_password']) || ! Hash::check($validated['current_password'], $user->password_hash)) {
                return response()->json([
                    'code' => 'INVALID_CURRENT_PASSWORD',
                    'message' => 'Mật khẩu hiện tại không đúng.',
                ], 422);
            }
            $user->password_hash = Hash::make($validated['new_password']);
        }

        $user->full_name = $validated['full_name'];
        $user->email = $validated['email'] ?? null;
        $user->phone = $validated['phone'] ?? null;
        $user->save();
        $user->load('branch');

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Đã cập nhật thông tin hồ sơ thành công.',
            'data' => [
                'user' => [
                    'id' => $user->id,
                    'username' => $user->username,
                    'full_name' => $user->full_name,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'role' => $user->role,
                    'status' => $user->status,
                    'branch_id' => $user->branch_id,
                    'branch' => $user->branch ? [
                        'id' => $user->branch->id,
                        'name' => $user->branch->name,
                        'address' => $user->branch->address,
                    ] : null,
                ],
            ],
        ]);
    }

    /**
     * Đăng xuất: thu hồi Sanctum Token của phiên làm việc hiện tại.
     * Tương ứng với hàm dangXuat() / huySession() trong Note workflow.
     */
    public function dangXuat(Request $request): JsonResponse
    {
        $this->authService->huySession($request->user());

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Đăng xuất thành công.',
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        return $this->dangXuat($request);
    }
}

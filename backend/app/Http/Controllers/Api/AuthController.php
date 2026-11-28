<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    /**
     * Authenticate user and issue personal access token.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $user = User::with('branch')->where('username', $validated['username'])->first();

        if (! $user || ! Hash::check($validated['password'], $user->password_hash)) {
            return response()->json([
                'code' => 'INVALID_CREDENTIALS',
                'message' => 'Tên đăng nhập hoặc mật khẩu không chính xác.',
                'details' => null,
            ], 401);
        }

        if ($user->status !== 'ACTIVE') {
            return response()->json([
                'code' => 'ACCOUNT_LOCKED',
                'message' => 'Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động.',
                'details' => null,
            ], 403);
        }

        // Revoke any existing tokens for this user for security
        $user->tokens()->delete();

        // Create new token
        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Đăng nhập thành công.',
            'data' => [
                'token' => $token,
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
     * Return authenticated user profile and branch scope.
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
     * Invalidate current token and log out.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Đăng xuất thành công.',
        ]);
    }
}

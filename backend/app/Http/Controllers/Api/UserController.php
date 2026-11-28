<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    /**
     * List users (supports filtering by role and status).
     */
    public function index(Request $request): JsonResponse
    {
        $users = User::with('branch')
            ->when($request->query('role'), function ($q, $role) {
                $q->where('role', $role);
            })
            ->when($request->query('status'), function ($q, $status) {
                $q->where('status', $status);
            })
            ->when($request->query('branch_id'), function ($q, $branchId) {
                $q->where('branch_id', $branchId);
            })
            ->orderBy('id')
            ->paginate($request->query('per_page', 20));

        return response()->json([
            'code' => 'SUCCESS',
            'data' => $users,
        ]);
    }

    /**
     * Create a new user (Chain Manager only).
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

        $user = User::create([
            'username' => $validated['username'],
            'password_hash' => Hash::make($validated['password']),
            'full_name' => $validated['full_name'],
            'email' => $validated['email'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'role' => $validated['role'],
            'branch_id' => $validated['role'] === 'BRANCH_OWNER' ? $validated['branch_id'] : null,
            'status' => $validated['status'],
        ]);

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Tạo tài khoản thành công.',
            'data' => $user->load('branch'),
        ], 201);
    }

    /**
     * Update user details.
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

        if (! empty($validated['password'])) {
            $validated['password_hash'] = Hash::make($validated['password']);
            unset($validated['password']);
        }

        $user->update($validated);

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Cập nhật tài khoản thành công.',
            'data' => $user->fresh('branch'),
        ]);
    }

    /**
     * Update user status (lock/unlock - Soft delete/status toggle).
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $validated = $request->validate([
            'status' => ['required', Rule::in(['ACTIVE', 'LOCKED'])],
        ]);

        $user->update(['status' => $validated['status']]);

        // If locked, revoke active tokens
        if ($validated['status'] === 'LOCKED') {
            $user->tokens()->delete();
        }

        return response()->json([
            'code' => 'SUCCESS',
            'message' => 'Cập nhật trạng thái tài khoản thành công.',
            'data' => $user->fresh('branch'),
        ]);
    }
}

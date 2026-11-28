<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    /**
     * List all branches.
     */
    public function index(Request $request): JsonResponse
    {
        $branches = Branch::with(['users' => function ($q) {
            $q->where('role', 'BRANCH_OWNER')->where('status', 'ACTIVE');
        }])
        ->when($request->query('status'), function ($q, $status) {
            $q->where('status', $status);
        })
        ->get();

        return response()->json([
            'code' => 'SUCCESS',
            'data' => $branches,
        ]);
    }

    /**
     * Show single branch details.
     */
    public function show(int $id): JsonResponse
    {
        $branch = Branch::with(['users' => function ($q) {
            $q->where('role', 'BRANCH_OWNER');
        }])
        ->withCount(['users', 'branchProducts'])
        ->findOrFail($id);

        return response()->json([
            'code' => 'SUCCESS',
            'data' => $branch,
        ]);
    }

    /**
     * Tạo mới chi nhánh và tùy chọn tạo luôn tài khoản Chủ chi nhánh quản lý (UC mở rộng - Quản lý chuỗi)
     * POST /api/branches
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'name' => 'required|string|max:150|unique:branches,name',
            'address' => 'required|string|max:255',
            'status' => ['nullable', Rule::in(['ACTIVE', 'INACTIVE'])],
            
            // Thông tin chủ chi nhánh (tùy chọn tạo ngay hoặc gán tài khoản có sẵn)
            'owner_mode' => 'nullable|in:NEW,EXISTING,NONE',
            'owner_user_id' => 'nullable|required_if:owner_mode,EXISTING|exists:users,id',
            'owner_username' => 'nullable|required_if:owner_mode,NEW|string|max:50|unique:users,username',
            'owner_full_name' => 'nullable|required_if:owner_mode,NEW|string|max:100',
            'owner_password' => 'nullable|required_if:owner_mode,NEW|string|min:6',
        ]);

        return DB::transaction(function () use ($request) {
            // 1. Tạo chi nhánh
            $branch = Branch::create([
                'name' => trim($request->input('name')),
                'address' => trim($request->input('address')),
                'status' => $request->input('status', 'ACTIVE'),
            ]);

            $ownerMode = $request->input('owner_mode', 'NONE');
            $owner = null;

            // 2. Gán hoặc tạo mới Chủ chi nhánh
            if ($ownerMode === 'NEW') {
                $owner = User::create([
                    'branch_id' => $branch->id,
                    'username' => trim($request->input('owner_username')),
                    'password_hash' => Hash::make($request->input('owner_password')),
                    'full_name' => trim($request->input('owner_full_name')),
                    'role' => 'BRANCH_OWNER',
                    'status' => 'ACTIVE',
                ]);
            } elseif ($ownerMode === 'EXISTING' && $request->input('owner_user_id')) {
                $owner = User::findOrFail($request->input('owner_user_id'));
                $owner->branch_id = $branch->id;
                $owner->role = 'BRANCH_OWNER';
                $owner->save();
            }

            return response()->json([
                'code' => 'SUCCESS',
                'message' => 'Đã thêm chi nhánh thành công!' . ($owner ? ' và phân công Chủ chi nhánh: ' . $owner->full_name : ''),
                'data' => [
                    'branch' => $branch,
                    'owner' => $owner,
                ],
            ], 201);
        });
    }

    /**
     * Bổ sung hoặc thay đổi người chủ quản lý cho chi nhánh
     * POST /api/branches/{id}/assign-owner
     */
    public function assignOwner(Request $request, int $id): JsonResponse
    {
        $branch = Branch::findOrFail($id);

        $request->validate([
            'owner_mode' => 'required|in:NEW,EXISTING',
            'owner_user_id' => 'required_if:owner_mode,EXISTING|nullable|exists:users,id',
            'owner_username' => 'required_if:owner_mode,NEW|nullable|string|max:50|unique:users,username',
            'owner_full_name' => 'required_if:owner_mode,NEW|nullable|string|max:100',
            'owner_password' => 'required_if:owner_mode,NEW|nullable|string|min:6',
        ]);

        return DB::transaction(function () use ($request, $branch) {
            $owner = null;
            if ($request->input('owner_mode') === 'NEW') {
                $owner = User::create([
                    'branch_id' => $branch->id,
                    'username' => trim($request->input('owner_username')),
                    'password_hash' => Hash::make($request->input('owner_password')),
                    'full_name' => trim($request->input('owner_full_name')),
                    'role' => 'BRANCH_OWNER',
                    'status' => 'ACTIVE',
                ]);
            } else {
                $owner = User::findOrFail($request->input('owner_user_id'));
                $owner->branch_id = $branch->id;
                $owner->role = 'BRANCH_OWNER';
                $owner->save();
            }

            return response()->json([
                'code' => 'SUCCESS',
                'message' => 'Đã cập nhật Chủ chi nhánh quản lý cho ' . $branch->name . ' thành công!',
                'data' => [
                    'branch' => $branch,
                    'owner' => $owner,
                ],
            ]);
        });
    }
}

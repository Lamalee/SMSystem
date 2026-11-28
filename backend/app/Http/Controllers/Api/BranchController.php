<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BranchController extends Controller
{
    /**
     * List all branches.
     */
    public function index(Request $request): JsonResponse
    {
        $branches = Branch::query()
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
        $branch = Branch::withCount(['users', 'branchProducts'])->findOrFail($id);

        return response()->json([
            'code' => 'SUCCESS',
            'data' => $branch,
        ]);
    }
}

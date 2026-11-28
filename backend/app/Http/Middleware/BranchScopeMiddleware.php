<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class BranchScopeMiddleware
{
    /**
     * Handle an incoming request.
     * Enforce strict branch-level isolation:
     * - BRANCH_OWNER: Always locked to their server-assigned branch_id. Any branch_id sent from client is overridden.
     * - CHAIN_MANAGER: Can query a specific branch_id or query all branches (branch_id = null).
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'code' => 'UNAUTHENTICATED',
                'message' => 'Vui lòng đăng nhập để tiếp tục.',
                'details' => null,
            ], 401);
        }

        if ($user->role === 'BRANCH_OWNER') {
            if (empty($user->branch_id)) {
                return response()->json([
                    'code' => 'BRANCH_NOT_ASSIGNED',
                    'message' => 'Tài khoản chưa được gán chi nhánh quản lý.',
                    'details' => null,
                ], 403);
            }

            // Force override branch_id from user identity
            $request->merge(['branch_id' => $user->branch_id]);
        }

        return $next($request);
    }
}

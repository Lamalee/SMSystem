<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     * @param  string  ...$roles
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'code' => 'UNAUTHENTICATED',
                'message' => 'Vui lòng đăng nhập để tiếp tục.',
                'details' => null,
            ], 401);
        }

        if (! in_array($user->role, $roles, true)) {
            return response()->json([
                'code' => 'FORBIDDEN',
                'message' => 'Bạn không có quyền thực hiện thao tác này.',
                'details' => [
                    'required_roles' => $roles,
                    'current_role' => $user->role,
                ],
            ], 403);
        }

        return $next($request);
    }
}

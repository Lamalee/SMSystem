<?php

use App\Http\Middleware\BranchScopeMiddleware;
use App\Http\Middleware\RoleMiddleware;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'role' => RoleMiddleware::class,
            'branch.scope' => BranchScopeMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (PDOException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            Log::error('Database operation failed while handling API request.', [
                'exception' => get_class($e),
                'message' => $e->getMessage(),
                'path' => $request->path(),
            ]);

            $path = $request->path();
            $message = match (true) {
                $path === 'api/auth/login' => 'Không thể đăng nhập, vui lòng thử lại sau',
                $path === 'api/imports/storage/confirm' => 'Không thể lưu dữ liệu nhập hàng, vui lòng thử lại sau',
                $path === 'api/imports/sales/confirm' => 'Không thể lưu dữ liệu bán hàng, vui lòng thử lại sau',
                str_starts_with($path, 'api/inventory/'),
                str_starts_with($path, 'api/analytics/chain/products') => 'Không thể tải dữ liệu, vui lòng thử lại sau',
                $path === 'api/analytics/chain/dashboard' => 'Không thể tải dữ liệu tổng quan, vui lòng thử lại sau',
                default => 'Không thể xử lý yêu cầu do lỗi cơ sở dữ liệu. Vui lòng thử lại sau.',
            };

            return response()->json([
                'code' => 'DATABASE_UNAVAILABLE',
                'message' => $message,
                'details' => null,
            ], 503);
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'code' => 'UNAUTHENTICATED',
                    'message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
                    'details' => null,
                ], 401);
            }
        });

        $exceptions->render(function (ValidationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $errors = $e->errors();
                $firstGroup = reset($errors);
                $firstMessage = is_array($firstGroup) && ! empty($firstGroup)
                    ? $firstGroup[0]
                    : 'Vui lòng kiểm tra lại thông tin đã nhập.';

                return response()->json([
                    'code' => 'VALIDATION_FAILED',
                    'message' => $firstMessage,
                    'details' => $errors,
                ], 422);
            }
        });

        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'code' => 'NOT_FOUND',
                    'message' => 'Tài nguyên hoặc endpoint không tồn tại.',
                    'details' => null,
                ], 404);
            }
        });
    })->create();

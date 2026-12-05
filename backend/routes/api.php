<?php

use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BranchController;
use App\Http\Controllers\Api\ChienLuocChiNhanhController;
use App\Http\Controllers\Api\DeXuatNhapHangController;
use App\Http\Controllers\Api\ImportController;
use App\Http\Controllers\Api\DuBaoAIController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public API Routes
|--------------------------------------------------------------------------
*/
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'dangNhap']);
});

/*
|--------------------------------------------------------------------------
| Protected API Routes (Requires Bearer Token)
|--------------------------------------------------------------------------
*/
Route::middleware('auth:sanctum')->group(function () {
    // Auth endpoints
    Route::prefix('auth')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::patch('/profile', [AuthController::class, 'updateProfile']);
        Route::post('/logout', [AuthController::class, 'dangXuat']);
    });

    // Branches
    Route::get('/branches', [BranchController::class, 'index']);
    Route::get('/branches/{id}', [BranchController::class, 'show']);

    // ----------------------------------------------------------------------
    // ĐỢT 2: Import & Lịch sử dữ liệu (UC-03, UC-04, UC-07, UC-08)
    // ----------------------------------------------------------------------
    Route::prefix('imports')->group(function () {
        Route::post('/storage/preview', [ImportController::class, 'previewStorage']);
        Route::post('/storage/confirm', [ImportController::class, 'confirmStorage']);
        Route::post('/sales/preview', [ImportController::class, 'previewSales']);
        Route::post('/sales/confirm', [ImportController::class, 'confirmSales']);
        Route::get('/history', [ImportController::class, 'history']);
        Route::get('/{id}', [ImportController::class, 'show']);
    });

    // ----------------------------------------------------------------------
    // ĐỢT 3: Tồn kho & Cảnh báo (UC-05, UC-06, UC-14, UC-15)
    // ----------------------------------------------------------------------
    Route::prefix('inventory')->group(function () {
        // Chi nhánh (UC-05, UC-06)
        Route::get('/branch', [InventoryController::class, 'branchInventory']);
        Route::get('/branch/alerts', [InventoryController::class, 'branchAlerts']);
        Route::get('/products/{productId}/lots', [InventoryController::class, 'productLots']);
        
        // Cài đặt ngưỡng cảnh báo linh hoạt (cận date & tồn tối thiểu)
        Route::patch('/settings/{productId}', [InventoryController::class, 'updateSettings']);

        // Toàn chuỗi (UC-14, UC-15) - Chỉ dành cho Quản lý chuỗi
        Route::middleware('role:CHAIN_MANAGER')->group(function () {
            Route::get('/chain', [InventoryController::class, 'chainInventory']);
            Route::get('/chain/alerts', [InventoryController::class, 'chainAlerts']);
            // Xác nhận đã xử lý & xóa lô hàng cận hạn / hết hạn (Chỉ Quản lý chuỗi)
            Route::delete('/lots/{storageId}', [InventoryController::class, 'deleteLot']);
        });
    });

    // ----------------------------------------------------------------------
    // ĐỢT 4: Báo cáo Doanh thu & Hiệu suất bán hàng (UC-09, 16, 17, 18, 19, 20, 21)
    // ----------------------------------------------------------------------
    Route::prefix('analytics')->group(function () {
        // Chi nhánh (UC-09)
        Route::get('/branch/revenue', [AnalyticsController::class, 'branchRevenue']);

        // Đánh giá hiệu suất bán hàng (UC-18)
        Route::get('/performance', [AnalyticsController::class, 'salesPerformance']);

        // So sánh 2 kỳ kinh doanh (UC-20)
        Route::post('/compare-periods', [AnalyticsController::class, 'comparePeriods']);

        // Toàn chuỗi (UC-16, UC-17, UC-19, UC-21) - Quản lý chuỗi
        Route::middleware('role:CHAIN_MANAGER')->group(function () {
            Route::get('/chain/revenue', [AnalyticsController::class, 'chainRevenue']);
            Route::get('/chain/products', [AnalyticsController::class, 'chainProductRevenue']);
            Route::post('/chain/compare-branches', [AnalyticsController::class, 'compareBranches']);
            Route::get('/chain/dashboard', [AnalyticsController::class, 'executiveDashboard']);
        });
    });

    // Chain Manager only: User, Branch, Account Management & AI Model Versioning (UC-11..13, UC-26)
    Route::middleware('role:CHAIN_MANAGER')->group(function () {
        Route::post('/branches', [BranchController::class, 'store']);
        Route::post('/branches/{id}/assign-owner', [BranchController::class, 'assignOwner']);

        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::patch('/users/{id}', [UserController::class, 'update']);
        Route::patch('/users/{id}/status', [UserController::class, 'updateStatus']);

        // ĐỢT 5: UC-26 Quản lý phiên bản mô hình & Huấn luyện lại (khớp sơ đồ tuần tự DuBaoAIController)
        Route::prefix('models')->group(function () {
            Route::get('/versions', [DuBaoAIController::class, 'LayDuLieuVersion']);
            Route::post('/retraining-jobs', [DuBaoAIController::class, 'BatDauTrain']);
            Route::post('/versions', [DuBaoAIController::class, 'SaveVersion']);
            Route::patch('/versions/{id}/activate', [DuBaoAIController::class, 'ChayModel']);
        });

        // ĐỢT 5: UC-22 Dự báo nhu cầu tiêu thụ, UC-25 Lịch sử dự báo, UC-24 So sánh với thực tế
        Route::prefix('forecasts')->group(function () {
            Route::get('/meta', [DuBaoAIController::class, 'getForecastMeta']);
            Route::get('/', [DuBaoAIController::class, 'layDuLieuDuBao']);
            Route::get('/filter', [DuBaoAIController::class, 'LocDuBao']);
            Route::get('/{id}', [DuBaoAIController::class, 'ChiTietDuBao'])->whereNumber('id');
            Route::get('/{id}/compare', [DuBaoAIController::class, 'LayDuLieuKiemChungDB'])->whereNumber('id');
            Route::post('/', [DuBaoAIController::class, 'layDuBaoTieuThu']);
        });

        // ĐỢT 5: UC-23 Đề xuất số lượng nhập hàng (khớp sơ đồ tuần tự DeXuatNhapHangController)
        Route::prefix('replenishments')->group(function () {
            Route::post('/', [DeXuatNhapHangController::class, 'layDeXuat']);
            Route::post('/{id}/send', [DeXuatNhapHangController::class, 'GuiDX'])->whereNumber('id');
        });
    });

    // Branch Owner only: UC-10 Xem đề xuất nhập hàng của chi nhánh (khớp sơ đồ tuần tự ChienLuocChiNhanhController)
    Route::middleware('role:BRANCH_OWNER')->group(function () {
        Route::prefix('branch/replenishments')->group(function () {
            Route::get('/', [ChienLuocChiNhanhController::class, 'layDeXuatNhapHang']);
            Route::get('/{proposalId}/products/{productId}', [ChienLuocChiNhanhController::class, 'xemCanCuDeXuat'])
                ->whereNumber('proposalId')
                ->whereNumber('productId');
        });
    });
});

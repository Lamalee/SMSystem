<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Thêm ngưỡng cảnh báo cận date mặc định cho sản phẩm (chuỗi hoặc chuẩn ngành)
        Schema::table('products', function (Blueprint $table) {
            $table->integer('default_expiry_warning_days')->default(15)->after('sale_price');
        });

        // Thêm ngưỡng cảnh báo cận date tùy chỉnh riêng cho từng chi nhánh
        Schema::table('branch_products', function (Blueprint $table) {
            $table->integer('expiry_warning_days')->nullable()->after('min_stock');
        });
    }

    public function down(): void
    {
        Schema::table('branch_products', function (Blueprint $table) {
            $table->dropColumn('expiry_warning_days');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('default_expiry_warning_days');
        });
    }
};

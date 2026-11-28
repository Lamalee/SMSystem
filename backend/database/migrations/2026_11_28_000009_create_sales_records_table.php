<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('import_id')->constrained('data_imports')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->date('sale_date')->index();
            $table->decimal('quantity', 12, 3);
            $table->decimal('unit_price', 15, 2);
            $table->decimal('unit_cost', 15, 2);

            $table->index(['branch_id', 'sale_date'], 'idx_sales_branch_date');
            $table->index(['product_id', 'sale_date'], 'idx_sales_product_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_records');
    }
};

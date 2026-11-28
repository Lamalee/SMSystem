<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('branch_products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->decimal('min_stock', 12, 3)->default(10);
            $table->boolean('is_active')->default(true);

            $table->unique(['branch_id', 'product_id'], 'uq_branch_product');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branch_products');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sale_performance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->date('analysis_date')->index();
            $table->date('period_from');
            $table->date('period_to');
            $table->decimal('total_sold', 12, 3);
            $table->decimal('avg_daily_sales', 12, 3);
            $table->decimal('days_of_stock', 8, 2)->nullable();
            $table->integer('days_since_last_sale')->nullable();
            $table->decimal('sell_through_rate', 6, 2)->nullable();
            $table->string('class_sell', 20)->index(); // FAST, MEDIUM, SLOW
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_performance');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('forecast_details', function (Blueprint $table) {
            $table->id();
            $table->foreignId('forecast_id')->constrained('forecasts')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->date('period_date')->index();
            $table->decimal('predicted_qty', 12, 3);

            $table->unique(['forecast_id', 'product_id', 'period_date'], 'uq_forecast_product_period');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('forecast_details');
    }
};

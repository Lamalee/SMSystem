<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('replenishment_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proposal_id')->constrained('replenishment_proposals')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->decimal('forecast_qty', 12, 3);
            $table->decimal('stock_qty', 12, 3);
            $table->decimal('proposed_qty', 12, 3);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('replenishment_items');
    }
};

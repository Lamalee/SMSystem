<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained('categories')->restrictOnDelete();
            $table->string('code', 50)->unique();
            $table->string('name', 200)->index();
            $table->string('unit', 30);
            $table->decimal('cost_price', 15, 2);
            $table->decimal('sale_price', 15, 2);
            $table->string('status', 30)->default('ACTIVE'); // ACTIVE, INACTIVE
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};

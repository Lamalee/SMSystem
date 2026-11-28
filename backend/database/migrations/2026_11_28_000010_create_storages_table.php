<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('storages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('import_id')->constrained('data_imports')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->string('code', 60);
            $table->date('import_date')->index();
            $table->date('expiry_date')->nullable()->index();
            $table->decimal('qty_received', 12, 3);
            $table->decimal('qty_remaining', 12, 3)->index();

            $table->unique(['branch_id', 'product_id', 'code'], 'uq_storage_batch');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('storages');
    }
};

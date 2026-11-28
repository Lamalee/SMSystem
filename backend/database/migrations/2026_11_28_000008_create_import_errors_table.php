<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('import_errors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('import_id')->constrained('data_imports')->cascadeOnDelete();
            $table->integer('row_no');
            $table->string('field_name', 50)->nullable();
            $table->string('error_code', 50)->nullable();
            $table->text('reason');
            $table->json('row_data')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('import_errors');
    }
};

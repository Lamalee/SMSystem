<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('data_imports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->string('import_type', 30)->index(); // SALES, STORAGE
            $table->string('file_name', 255);
            $table->string('file_path', 255)->nullable();
            $table->string('file_hash', 64)->nullable()->index();
            $table->date('as_of_date')->nullable()->index(); // Required for STORAGE
            $table->dateTime('imported_at')->index();
            $table->integer('total_rows')->default(0);
            $table->integer('valid_rows')->default(0);
            $table->integer('error_rows')->default(0);
            $table->integer('duplicate_rows')->default(0);
            $table->string('status', 30)->index(); // SUCCESS, PARTIAL_SUCCESS, FAILED
            $table->text('error_message')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('data_imports');
    }
};

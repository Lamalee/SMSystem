<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('forecasts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('model_version_id')->constrained('model_versions')->restrictOnDelete();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->restrictOnDelete();
            $table->string('granularity', 20); // DAILY, WEEKLY, MONTHLY
            $table->date('forecast_from');
            $table->date('forecast_to');
            $table->string('status', 30)->default('PROCESSING'); // PROCESSING, COMPLETED, FAILED
            $table->dateTime('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('forecasts');
    }
};

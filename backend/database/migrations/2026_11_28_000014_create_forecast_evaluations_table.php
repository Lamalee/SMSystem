<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('forecast_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('forecast_id')->constrained('forecasts')->cascadeOnDelete();
            $table->dateTime('evaluated_at');
            $table->decimal('mae', 10, 4);
            $table->decimal('rmse', 10, 4);
            $table->decimal('r2', 6, 4);
            $table->integer('n_samples');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('forecast_evaluations');
    }
};

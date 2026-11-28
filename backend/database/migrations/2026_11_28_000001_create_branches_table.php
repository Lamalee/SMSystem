<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150)->index();
            $table->string('address', 255);
            $table->string('status', 30)->default('ACTIVE');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branches');
    }
};

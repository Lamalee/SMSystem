<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('username', 60)->unique();
            $table->string('password_hash', 255);
            $table->string('full_name', 150);
            $table->string('email', 150)->nullable();
            $table->string('phone', 25)->nullable();
            $table->string('role', 30)->index(); // CHAIN_MANAGER, BRANCH_OWNER
            $table->string('status', 30)->default('ACTIVE'); // ACTIVE, LOCKED
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};

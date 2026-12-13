<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales_records', function (Blueprint $table) {
            $table->string('transaction_id', 100)->nullable()->after('product_id');
            $table->index(['branch_id', 'transaction_id'], 'idx_sales_branch_transaction');
        });
    }

    public function down(): void
    {
        Schema::table('sales_records', function (Blueprint $table) {
            $table->dropIndex('idx_sales_branch_transaction');
            $table->dropColumn('transaction_id');
        });
    }
};

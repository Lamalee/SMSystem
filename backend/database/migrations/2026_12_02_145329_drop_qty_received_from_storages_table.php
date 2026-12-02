<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('storages', 'qty_received')) {
            Schema::table('storages', function (Blueprint $table) {
                $table->dropColumn('qty_received');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasColumn('storages', 'qty_received')) {
            Schema::table('storages', function (Blueprint $table) {
                $table->decimal('qty_received', 12, 3)->default(0)->after('expiry_date');
            });
        }
    }
};

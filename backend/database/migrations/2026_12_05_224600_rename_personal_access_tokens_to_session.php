<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Đổi tên bảng personal_access_tokens sang session (không làm mất dữ liệu hiện có).
     */
    public function up(): void
    {
        if (Schema::hasTable('personal_access_tokens') && ! Schema::hasTable('session')) {
            Schema::rename('personal_access_tokens', 'session');
        }
    }

    /**
     * Hoàn tác đổi tên bảng về personal_access_tokens.
     */
    public function down(): void
    {
        if (Schema::hasTable('session') && ! Schema::hasTable('personal_access_tokens')) {
            Schema::rename('session', 'personal_access_tokens');
        }
    }
};

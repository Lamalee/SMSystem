<?php

namespace App\Models;

use Laravel\Sanctum\PersonalAccessToken as SanctumPersonalAccessToken;

class SessionToken extends SanctumPersonalAccessToken
{
    /**
     * Đổi tên bảng lưu phiên đăng nhập (Sanctum token) từ personal_access_tokens sang session.
     */
    protected $table = 'session';
}

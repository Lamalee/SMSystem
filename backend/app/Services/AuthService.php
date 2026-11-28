<?php

namespace App\Services;

use App\Models\User;
use App\Repositories\UserRepository;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    protected UserRepository $userRepository;

    public function __construct(UserRepository $userRepository)
    {
        $this->userRepository = $userRepository;
    }

    /**
     * Kiểm tra thông tin đăng nhập:
     * 1. Tìm người dùng theo username qua UserRepository.
     * 2. Kiểm tra mật khẩu mã hóa bcrypt qua Hash::check().
     * 3. Kiểm tra trạng thái tài khoản có đang hoạt động (ACTIVE) hay không.
     *
     * Tương ứng với hàm kiemTra() trong Note workflow.
     */
    public function kiemTra(string $username, string $password): User
    {
        $user = $this->userRepository->layThongTin($username);

        // Trường hợp 1: Không tìm thấy username hoặc sai mật khẩu
        if (! $user || ! Hash::check($password, $user->password_hash)) {
            throw ValidationException::withMessages([
                'auth' => ['Tên đăng nhập hoặc mật khẩu không chính xác.'],
            ])->status(401);
        }

        // Trường hợp 2: Tài khoản bị khóa (Soft Lock)
        if ($user->status !== 'ACTIVE') {
            throw ValidationException::withMessages([
                'auth' => ['Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ Quản lý chuỗi.'],
            ])->status(403);
        }

        return $user;
    }

    /**
     * Tạo phiên đăng nhập (Sanctum Token) và định dạng dữ liệu trả về cho client.
     * Tương ứng với hàm taoSession() trong Note workflow.
     */
    public function taoSession(User $user): array
    {
        // Thu hồi các token cũ nếu có để đảm bảo an toàn
        $user->tokens()->delete();

        // Cấp Bearer Token mới thông qua Laravel Sanctum
        $token = $user->createToken('auth_token')->plainTextToken;

        return [
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'full_name' => $user->full_name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'status' => $user->status,
                'branch_id' => $user->branch_id,
                'branch' => $user->branch ? [
                    'id' => $user->branch->id,
                    'name' => $user->branch->name,
                    'address' => $user->branch->address,
                ] : null,
            ],
        ];
    }

    /**
     * Thu hồi phiên đăng nhập (xóa Sanctum Token).
     * Tương ứng với hàm huySession() trong Note workflow.
     */
    public function huySession(User $user): bool
    {
        if ($user->currentAccessToken()) {
            $user->currentAccessToken()->delete();
        } else {
            $user->tokens()->delete();
        }

        return true;
    }
}

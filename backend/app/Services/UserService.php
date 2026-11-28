<?php

namespace App\Services;

use App\Models\User;
use App\Repositories\UserRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class UserService
{
    protected UserRepository $userRepository;

    public function __construct(UserRepository $userRepository)
    {
        $this->userRepository = $userRepository;
    }

    /**
     * Lấy danh sách tài khoản theo bộ lọc.
     * Tương ứng với hàm layDanhSachTaiKhoan() trong luồng nghiệp vụ.
     */
    public function layDanhSach(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        return $this->userRepository->truyVanDanhSach($filters, $perPage);
    }

    /**
     * Tạo mới tài khoản (UC-11).
     * Tương ứng với hàm taoTaiKhoan() / LuuTaiKhoan().
     */
    public function taoMoi(array $data): User
    {
        $payload = [
            'username' => $data['username'],
            'password_hash' => Hash::make($data['password']),
            'full_name' => $data['full_name'],
            'email' => $data['email'] ?? null,
            'phone' => $data['phone'] ?? null,
            'role' => $data['role'],
            'branch_id' => $data['role'] === 'BRANCH_OWNER' ? ($data['branch_id'] ?? null) : null,
            'status' => $data['status'] ?? 'ACTIVE',
        ];

        return $this->userRepository->luuTaiKhoan($payload)->load('branch');
    }

    /**
     * Cập nhật thông tin tài khoản (UC-12).
     * Tương ứng với hàm capNhatTaiKhoan() / luuDuLieu().
     */
    public function capNhat(int $id, array $data): User
    {
        $user = $this->userRepository->timTheoId($id);

        if (! $user) {
            throw ValidationException::withMessages([
                'user' => ['Không tìm thấy tài khoản cần cập nhật.'],
            ])->status(404);
        }

        $payload = [];

        if (isset($data['full_name'])) {
            $payload['full_name'] = $data['full_name'];
        }
        if (array_key_exists('email', $data)) {
            $payload['email'] = $data['email'];
        }
        if (array_key_exists('phone', $data)) {
            $payload['phone'] = $data['phone'];
        }
        if (array_key_exists('branch_id', $data) && $user->role === 'BRANCH_OWNER') {
            $payload['branch_id'] = $data['branch_id'];
        }
        if (! empty($data['password'])) {
            $payload['password_hash'] = Hash::make($data['password']);
        }

        return $this->userRepository->capNhat($user, $payload);
    }

    /**
     * Khóa / Mở khóa tài khoản (UC-13).
     * Tương ứng với hàm doiTrangThaiTaiKhoan() / capNhatTrangThai().
     */
    public function doiTrangThai(int $id, string $status): User
    {
        $user = $this->userRepository->timTheoId($id);

        if (! $user) {
            throw ValidationException::withMessages([
                'user' => ['Không tìm thấy tài khoản cần thay đổi trạng thái.'],
            ])->status(404);
        }

        $updated = $this->userRepository->capNhatTrangThai($user, $status);

        // Bảo mật: Nếu tài khoản bị KHÓA (LOCKED), thu hồi toàn bộ token đang hoạt động
        if ($status === 'LOCKED') {
            $user->tokens()->delete();
        }

        return $updated;
    }
}

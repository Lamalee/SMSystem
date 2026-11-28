<?php

namespace App\Repositories;

use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;

class UserRepository
{
    /**
     * Lấy thông tin tài khoản kèm chi nhánh từ cơ sở dữ liệu MySQL theo username.
     * Tương ứng với hàm layThongTin() trong luồng nghiệp vụ.
     */
    public function layThongTin(string $username): ?User
    {
        return User::with('branch')
            ->where('username', $username)
            ->first();
    }

    /**
     * Tìm tài khoản theo ID.
     */
    public function timTheoId(int $id): ?User
    {
        return User::with('branch')->find($id);
    }

    /**
     * Truy vấn danh sách tài khoản theo bộ lọc và phân trang.
     * Tương ứng với hàm truyVanDanhSach() trong luồng nghiệp vụ.
     */
    public function truyVanDanhSach(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        return User::with('branch')
            ->when(! empty($filters['role']), function ($q) use ($filters) {
                $q->where('role', $filters['role']);
            })
            ->when(! empty($filters['status']), function ($q) use ($filters) {
                $q->where('status', $filters['status']);
            })
            ->when(! empty($filters['branch_id']), function ($q) use ($filters) {
                $q->where('branch_id', $filters['branch_id']);
            })
            ->when(! empty($filters['search']), function ($q) use ($filters) {
                $search = $filters['search'];
                $q->where(function ($sub) use ($search) {
                    $sub->where('full_name', 'like', "%{$search}%")
                        ->orWhere('username', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->orderBy('id', 'asc')
            ->paginate($perPage);
    }

    /**
     * Lưu bản ghi tài khoản mới vào bảng users.
     * Tương ứng với hàm luuTaiKhoan() trong luồng nghiệp vụ.
     */
    public function luuTaiKhoan(array $data): User
    {
        return User::create($data);
    }

    /**
     * Cập nhật thông tin tài khoản.
     * Tương ứng với hàm capNhat() trong luồng nghiệp vụ.
     */
    public function capNhat(User $user, array $data): User
    {
        $user->update($data);
        return $user->fresh('branch');
    }

    /**
     * Cập nhật trạng thái tài khoản (ACTIVE / LOCKED).
     * Tương ứng với hàm capNhatTrangThai() trong luồng nghiệp vụ.
     */
    public function capNhatTrangThai(User $user, string $status): User
    {
        $user->update(['status' => $status]);
        return $user->fresh('branch');
    }
}

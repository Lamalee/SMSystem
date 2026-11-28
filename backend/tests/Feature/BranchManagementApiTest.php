<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class BranchManagementApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $chainManager;
    protected User $branchOwner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->chainManager = User::create([
            'username' => 'quanly_test',
            'full_name' => 'Quản Lý Chuỗi Test',
            'role' => 'CHAIN_MANAGER',
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);

        $this->branchOwner = User::create([
            'username' => 'chunhanh_test',
            'full_name' => 'Chủ Chi Nhánh Cũ',
            'role' => 'BRANCH_OWNER',
            'password_hash' => Hash::make('123456'),
            'status' => 'ACTIVE',
        ]);
    }

    /**
     * Test Quản lý chuỗi thêm chi nhánh và tạo mới Chủ chi nhánh
     */
    public function test_chain_manager_can_create_branch_with_new_owner(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/branches', [
                'name' => 'Chi nhánh Gò Vấp',
                'address' => '123 Quang Trung, Gò Vấp',
                'owner_mode' => 'NEW',
                'owner_username' => 'chunhanh_govap',
                'owner_full_name' => 'Trần Văn Nam',
                'owner_password' => '123456',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('code', 'SUCCESS');

        $this->assertDatabaseHas('branches', [
            'name' => 'Chi nhánh Gò Vấp',
        ]);

        $this->assertDatabaseHas('users', [
            'username' => 'chunhanh_govap',
            'full_name' => 'Trần Văn Nam',
            'role' => 'BRANCH_OWNER',
        ]);
    }

    /**
     * Test Quản lý chuỗi thêm chi nhánh và gán Chủ chi nhánh có sẵn
     */
    public function test_chain_manager_can_create_branch_and_assign_existing_owner(): void
    {
        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson('/api/branches', [
                'name' => 'Chi nhánh Tân Bình',
                'address' => '456 Cộng Hòa, Tân Bình',
                'owner_mode' => 'EXISTING',
                'owner_user_id' => $this->branchOwner->id,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('code', 'SUCCESS');

        $branch = Branch::where('name', 'Chi nhánh Tân Bình')->first();
        $this->assertNotNull($branch);

        $this->assertDatabaseHas('users', [
            'id' => $this->branchOwner->id,
            'branch_id' => $branch->id,
        ]);
    }

    /**
     * Test Bổ sung Chủ chi nhánh cho chi nhánh đã có
     */
    public function test_chain_manager_can_assign_owner_to_existing_branch(): void
    {
        $branch = Branch::create([
            'name' => 'Chi nhánh Bình Tân',
            'address' => '789 Tên Lửa',
            'status' => 'ACTIVE',
        ]);

        $response = $this->actingAs($this->chainManager, 'sanctum')
            ->postJson("/api/branches/{$branch->id}/assign-owner", [
                'owner_mode' => 'NEW',
                'owner_username' => 'chunhanh_binhtan',
                'owner_full_name' => 'Lê Thị Mai',
                'owner_password' => '123456',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('code', 'SUCCESS');

        $this->assertDatabaseHas('users', [
            'username' => 'chunhanh_binhtan',
            'branch_id' => $branch->id,
        ]);
    }

    /**
     * Test Chủ chi nhánh thường không được phép tạo chi nhánh
     */
    public function test_branch_owner_cannot_create_branch(): void
    {
        $response = $this->actingAs($this->branchOwner, 'sanctum')
            ->postJson('/api/branches', [
                'name' => 'Chi nhánh Trái Phép',
                'address' => 'Không rõ',
            ]);

        $response->assertStatus(403);
    }
}

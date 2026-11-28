<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_chain_manager_can_create_branch_owner(): void
    {
        $admin = User::where('username', 'quanly')->first();
        $token = $admin->createToken('admin_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/users', [
                'username' => 'new_owner',
                'password' => 'secret123',
                'full_name' => 'Trần Văn Mới',
                'email' => 'new_owner@smarket.vn',
                'phone' => '0911223344',
                'role' => 'BRANCH_OWNER',
                'branch_id' => 1,
                'status' => 'ACTIVE',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('code', 'SUCCESS')
            ->assertJsonPath('data.username', 'new_owner');

        $this->assertDatabaseHas('users', [
            'username' => 'new_owner',
            'role' => 'BRANCH_OWNER',
            'branch_id' => 1,
        ]);
    }

    public function test_cannot_create_user_with_duplicate_username(): void
    {
        $admin = User::where('username', 'quanly')->first();
        $token = $admin->createToken('admin_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/users', [
                'username' => 'chunhanh', // already exists
                'password' => 'secret123',
                'full_name' => 'Trùng Tên',
                'role' => 'BRANCH_OWNER',
                'branch_id' => 1,
                'status' => 'ACTIVE',
            ]);

        $response->assertStatus(422)
            ->assertJsonPath('code', 'VALIDATION_FAILED');
    }

    public function test_can_update_user_status_to_locked(): void
    {
        $admin = User::where('username', 'quanly')->first();
        $token = $admin->createToken('admin_token')->plainTextToken;
        $targetUser = User::where('username', 'chinhanh3')->first();

        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->patchJson('/api/users/'.$targetUser->id.'/status', [
                'status' => 'LOCKED',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('code', 'SUCCESS')
            ->assertJsonPath('data.status', 'LOCKED');

        $this->assertDatabaseHas('users', [
            'id' => $targetUser->id,
            'status' => 'LOCKED',
        ]);
    }
}

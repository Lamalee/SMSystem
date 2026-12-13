<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\AuthService;
use App\Services\InventoryService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_user_can_login_with_valid_credentials(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => 'quanly',
            'password' => '123456',
        ]);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'code',
                'message',
                'data' => [
                    'token',
                    'user' => [
                        'id',
                        'username',
                        'full_name',
                        'role',
                        'status',
                    ],
                ],
            ]);

        $this->assertEquals('CHAIN_MANAGER', $response->json('data.user.role'));
    }

    public function test_login_database_failure_returns_safe_retry_message(): void
    {
        $this->mock(AuthService::class, function ($mock): void {
            $mock->shouldReceive('kiemTra')
                ->once()
                ->andThrow(new \PDOException('SQLSTATE[HY000]: database unavailable'));
        });

        $this->postJson('/api/auth/login', [
            'username' => 'quanly',
            'password' => '123456',
        ])
            ->assertStatus(503)
            ->assertJson([
                'code' => 'DATABASE_UNAVAILABLE',
                'message' => 'Không thể đăng nhập, vui lòng thử lại sau',
                'details' => null,
            ])
            ->assertDontSee('SQLSTATE');
    }

    public function test_branch_inventory_database_failure_does_not_expose_sql_details(): void
    {
        $user = User::where('username', 'chunhanh')->firstOrFail();
        $token = $user->createToken('database_failure_test')->plainTextToken;
        $service = \Mockery::mock(InventoryService::class);
        $service->shouldReceive('getBranchInventory')
            ->once()
            ->andThrow(new \PDOException('SQLSTATE[HY000]: database unavailable'));
        $this->app->instance(InventoryService::class, $service);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/inventory/branch')
            ->assertStatus(503)
            ->assertJson([
                'code' => 'DATABASE_UNAVAILABLE',
                'message' => 'Không thể tải dữ liệu, vui lòng thử lại sau',
                'details' => null,
            ])
            ->assertDontSee('SQLSTATE');
    }

    public function test_user_cannot_login_with_invalid_password(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => 'quanly',
            'password' => 'wrongpassword',
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'code' => 'INVALID_CREDENTIALS',
                'message' => 'Tên đăng nhập hoặc mật khẩu không đúng.',
            ]);
    }

    public function test_user_cannot_login_with_short_wrong_password_or_unknown_username(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => 'khongtontai',
            'password' => '123',
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'code' => 'INVALID_CREDENTIALS',
                'message' => 'Tên đăng nhập hoặc mật khẩu không đúng.',
            ]);
    }

    public function test_locked_user_cannot_login(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => 'chinhanh4_khoa', // Account has status = 'LOCKED' in seeder
            'password' => '123456',
        ]);

        $response->assertStatus(403)
            ->assertJson([
                'code' => 'ACCOUNT_LOCKED',
            ]);
    }

    public function test_authenticated_user_can_fetch_profile(): void
    {
        $user = User::where('username', 'quanly')->first();
        $token = $user->createToken('test_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/auth/me');

        $response->assertStatus(200)
            ->assertJsonPath('data.user.username', 'quanly');
    }

    public function test_branch_owner_cannot_access_chain_user_management(): void
    {
        $branchUser = User::where('username', 'chunhanh')->first();
        $token = $branchUser->createToken('branch_token')->plainTextToken;

        // Branch owner attempts to access /api/users
        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/users');

        $response->assertStatus(403)
            ->assertJson([
                'code' => 'FORBIDDEN',
            ]);
    }

    public function test_chain_manager_can_access_user_management(): void
    {
        $admin = User::where('username', 'quanly')->first();
        $token = $admin->createToken('admin_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/users');

        $response->assertStatus(200)
            ->assertJsonPath('code', 'SUCCESS');
    }

    public function test_user_can_logout(): void
    {
        $user = User::where('username', 'quanly')->first();
        $token = $user->createToken('logout_test')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/auth/logout');

        $response->assertStatus(200)
            ->assertJson([
                'code' => 'SUCCESS',
            ]);
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Branch extends Model
{
    use HasFactory;

    protected $table = 'branches';
    public $timestamps = false;

    protected $fillable = [
        'name',
        'address',
        'status',
    ];

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'branch_id');
    }

    public function branchProducts(): HasMany
    {
        return $this->hasMany(BranchProduct::class, 'branch_id');
    }

    public function storages(): HasMany
    {
        return $this->hasMany(Storage::class, 'branch_id');
    }

    public function salesRecords(): HasMany
    {
        return $this->hasMany(SalesRecord::class, 'branch_id');
    }
}

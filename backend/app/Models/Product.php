<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    use HasFactory;

    protected $table = 'products';
    public $timestamps = false;

    protected $fillable = [
        'category_id',
        'code',
        'name',
        'unit',
        'cost_price',
        'sale_price',
        'default_expiry_warning_days',
        'status',
    ];

    protected $casts = [
        'cost_price' => 'decimal:2',
        'sale_price' => 'decimal:2',
        'default_expiry_warning_days' => 'integer',
    ];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function branchProducts(): HasMany
    {
        return $this->hasMany(BranchProduct::class, 'product_id');
    }

    public function storages(): HasMany
    {
        return $this->hasMany(Storage::class, 'product_id');
    }

    public function salesRecords(): HasMany
    {
        return $this->hasMany(SalesRecord::class, 'product_id');
    }
}

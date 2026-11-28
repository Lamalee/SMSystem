<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BranchProduct extends Model
{
    use HasFactory;

    protected $table = 'branch_products';
    public $timestamps = false;

    protected $fillable = [
        'branch_id',
        'product_id',
        'min_stock',
        'expiry_warning_days',
        'is_active',
    ];

    protected $casts = [
        'min_stock' => 'integer',
        'expiry_warning_days' => 'integer',
        'is_active' => 'boolean',
    ];

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}

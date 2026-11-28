<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SalePerformance extends Model
{
    use HasFactory;

    protected $table = 'sale_performance';
    public $timestamps = false;

    protected $fillable = [
        'branch_id',
        'product_id',
        'analysis_date',
        'period_from',
        'period_to',
        'total_sold',
        'avg_daily_sales',
        'days_of_stock',
        'days_since_last_sale',
        'sell_through_rate',
        'class_sell',
    ];

    protected $casts = [
        'analysis_date' => 'date',
        'period_from' => 'date',
        'period_to' => 'date',
        'total_sold' => 'integer',
        'avg_daily_sales' => 'decimal:2',
        'days_of_stock' => 'integer',
        'days_since_last_sale' => 'integer',
        'sell_through_rate' => 'decimal:2',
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

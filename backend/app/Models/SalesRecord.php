<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SalesRecord extends Model
{
    use HasFactory;

    protected $table = 'sales_records';

    public $timestamps = false;

    protected $fillable = [
        'import_id',
        'branch_id',
        'product_id',
        'transaction_id',
        'sale_date',
        'quantity',
        'unit_price',
        'unit_cost',
    ];

    protected $casts = [
        'sale_date' => 'date',
        'quantity' => 'integer',
        'unit_price' => 'decimal:2',
        'unit_cost' => 'decimal:2',
    ];

    public function import(): BelongsTo
    {
        return $this->belongsTo(DataImport::class, 'import_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}

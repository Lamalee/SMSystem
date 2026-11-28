<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Storage extends Model
{
    use HasFactory;

    protected $table = 'storages';
    public $timestamps = false;

    protected $fillable = [
        'import_id',
        'branch_id',
        'product_id',
        'code',
        'import_date',
        'expiry_date',
        'qty_received',
        'qty_remaining',
    ];

    protected $casts = [
        'import_date' => 'date',
        'expiry_date' => 'date',
        'qty_received' => 'integer',
        'qty_remaining' => 'integer',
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

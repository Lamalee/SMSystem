<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReplenishmentItem extends Model
{
    use HasFactory;

    protected $table = 'replenishment_items';
    public $timestamps = false;

    protected $fillable = [
        'proposal_id',
        'product_id',
        'forecast_qty',
        'stock_qty',
        'proposed_qty',
    ];

    protected $casts = [
        'forecast_qty' => 'integer',
        'stock_qty' => 'integer',
        'proposed_qty' => 'integer',
    ];

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(ReplenishmentProposal::class, 'proposal_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}

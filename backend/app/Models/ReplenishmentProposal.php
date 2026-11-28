<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReplenishmentProposal extends Model
{
    use HasFactory;

    protected $table = 'replenishment_proposals';
    public $timestamps = false;

    protected $fillable = [
        'branch_id',
        'forecast_id',
        'created_by',
        'period_from',
        'period_to',
        'explanation',
        'created_at',
    ];

    protected $casts = [
        'period_from' => 'date',
        'period_to' => 'date',
        'created_at' => 'datetime',
    ];

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function forecast(): BelongsTo
    {
        return $this->belongsTo(Forecast::class, 'forecast_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ReplenishmentItem::class, 'proposal_id');
    }
}

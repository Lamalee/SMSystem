<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Forecast extends Model
{
    use HasFactory;

    protected $table = 'forecasts';
    public $timestamps = false;

    protected $fillable = [
        'model_version_id',
        'created_by',
        'branch_id',
        'granularity',
        'forecast_from',
        'forecast_to',
        'status',
        'created_at',
    ];

    protected $casts = [
        'forecast_from' => 'date',
        'forecast_to' => 'date',
        'created_at' => 'datetime',
    ];

    public function modelVersion(): BelongsTo
    {
        return $this->belongsTo(ModelVersion::class, 'model_version_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function details(): HasMany
    {
        return $this->hasMany(ForecastDetail::class, 'forecast_id');
    }

    public function evaluations(): HasMany
    {
        return $this->hasMany(ForecastEvaluation::class, 'forecast_id');
    }

    public function replenishmentProposals(): HasMany
    {
        return $this->hasMany(ReplenishmentProposal::class, 'forecast_id');
    }
}

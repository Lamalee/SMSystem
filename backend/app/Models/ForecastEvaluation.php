<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ForecastEvaluation extends Model
{
    use HasFactory;

    protected $table = 'forecast_evaluations';
    public $timestamps = false;

    protected $fillable = [
        'forecast_id',
        'evaluated_at',
        'mae',
        'rmse',
        'r2',
        'n_samples',
    ];

    protected $casts = [
        'evaluated_at' => 'datetime',
        'mae' => 'decimal:4',
        'rmse' => 'decimal:4',
        'r2' => 'decimal:4',
        'n_samples' => 'integer',
    ];

    public function forecast(): BelongsTo
    {
        return $this->belongsTo(Forecast::class, 'forecast_id');
    }
}

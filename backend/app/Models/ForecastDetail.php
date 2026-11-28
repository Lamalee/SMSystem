<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ForecastDetail extends Model
{
    use HasFactory;

    protected $table = 'forecast_details';
    public $timestamps = false;

    protected $fillable = [
        'forecast_id',
        'product_id',
        'period_date',
        'predicted_qty',
    ];

    protected $casts = [
        'period_date' => 'date',
        'predicted_qty' => 'integer',
    ];

    public function forecast(): BelongsTo
    {
        return $this->belongsTo(Forecast::class, 'forecast_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}

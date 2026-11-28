<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ModelVersion extends Model
{
    use HasFactory;

    protected $table = 'model_versions';
    public $timestamps = false;

    protected $fillable = [
        'version',
        'trained_at',
        'metrics',
        'is_active',
    ];

    protected $casts = [
        'trained_at' => 'datetime',
        'metrics' => 'array',
        'is_active' => 'boolean',
    ];

    public function forecasts(): HasMany
    {
        return $this->hasMany(Forecast::class, 'model_version_id');
    }
}

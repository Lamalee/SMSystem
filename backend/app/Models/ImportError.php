<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ImportError extends Model
{
    use HasFactory;

    protected $table = 'import_errors';
    public $timestamps = false;

    protected $fillable = [
        'import_id',
        'row_no',
        'field_name',
        'error_code',
        'reason',
        'row_data',
    ];

    protected $casts = [
        'row_no' => 'integer',
        'row_data' => 'array',
    ];

    public function import(): BelongsTo
    {
        return $this->belongsTo(DataImport::class, 'import_id');
    }
}

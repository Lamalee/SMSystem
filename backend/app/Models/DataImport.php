<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DataImport extends Model
{
    use HasFactory;

    protected $table = 'data_imports';
    public $timestamps = false;

    protected $fillable = [
        'branch_id',
        'user_id',
        'import_type',
        'file_name',
        'file_path',
        'file_hash',
        'as_of_date',
        'imported_at',
        'total_rows',
        'valid_rows',
        'error_rows',
        'duplicate_rows',
        'status',
        'error_message',
    ];

    protected $casts = [
        'imported_at' => 'datetime',
        'as_of_date' => 'date',
        'total_rows' => 'integer',
        'valid_rows' => 'integer',
        'error_rows' => 'integer',
        'duplicate_rows' => 'integer',
    ];

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function errors(): HasMany
    {
        return $this->hasMany(ImportError::class, 'import_id');
    }

    public function salesRecords(): HasMany
    {
        return $this->hasMany(SalesRecord::class, 'import_id');
    }

    public function storages(): HasMany
    {
        return $this->hasMany(Storage::class, 'import_id');
    }
}

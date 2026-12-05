<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\BranchProduct;
use App\Models\Forecast;
use App\Models\ForecastDetail;
use App\Models\ModelVersion;
use App\Models\Product;
use App\Models\ReplenishmentItem;
use App\Models\ReplenishmentProposal;
use App\Models\Storage;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class ReplenishmentService
{
    protected ForecastService $forecastService;

    public function __construct(ForecastService $forecastService)
    {
        $this->forecastService = $forecastService;
    }

    /**
     * UC-23 — Bước 6a: LayTonKho() — Lấy tồn kho từ bảng storages của chi nhánh,
     * tách rõ tồn khả dụng (hạn dùng > hôm nay + 7 ngày) và tồn cận hạn/quá hạn bị loại trừ (<= 7 ngày).
     */
    public function LayTonKho(int $branchId): array
    {
        $today = Carbon::today();
        $cutoffDate = $today->copy()->addDays(7);

        $lots = Storage::where('branch_id', $branchId)
            ->where('qty_remaining', '>', 0)
            ->orderBy('expiry_date', 'asc')
            ->get(['id', 'product_id', 'code', 'import_date', 'expiry_date', 'qty_remaining']);

        $minStocks = BranchProduct::where('branch_id', $branchId)
            ->pluck('min_stock', 'product_id')
            ->map(fn ($v) => (int) $v)
            ->all();

        $byProduct = [];
        foreach ($lots as $lot) {
            $pId = (int) $lot->product_id;
            $expDate = $lot->expiry_date ? Carbon::parse($lot->expiry_date) : null;
            $daysLeft = $expDate ? (int) $today->diffInDays($expDate, false) : 999;
            $isUsable = $expDate === null || $expDate->gt($cutoffDate);
            $qty = (float) $lot->qty_remaining;

            if (! isset($byProduct[$pId])) {
                $byProduct[$pId] = [
                    'usable_qty' => 0.0,
                    'excluded_qty' => 0.0,
                    'excluded_lots_count' => 0,
                    'lots' => [],
                ];
            }

            if ($isUsable) {
                $byProduct[$pId]['usable_qty'] += $qty;
            } else {
                $byProduct[$pId]['excluded_qty'] += $qty;
                $byProduct[$pId]['excluded_lots_count']++;
            }

            $byProduct[$pId]['lots'][] = [
                'id' => (int) $lot->id,
                'code' => (string) $lot->code,
                'import_date' => $lot->import_date ? Carbon::parse($lot->import_date)->format('Y-m-d') : null,
                'expiry_date' => $expDate ? $expDate->format('Y-m-d') : null,
                'qty_remaining' => round($qty, 2),
                'days_left' => $daysLeft,
                'included' => $isUsable,
            ];
        }

        return [
            'by_product' => $byProduct,
            'min_stocks' => $minStocks,
        ];
    }

    /**
     * UC-23 — Bước 6c: LayDuBao() — Tìm bản dự báo mới nhất khớp chi nhánh và kỳ áp dụng.
     */
    public function LayDuBao(int $branchId, string $dateStart, string $dateEnd): ?Forecast
    {
        return Forecast::where('branch_id', $branchId)
            ->whereDate('forecast_from', $dateStart)
            ->whereDate('forecast_to', $dateEnd)
            ->where('status', 'COMPLETED')
            ->orderByDesc('id')
            ->first();
    }

    /**
     * UC-23 — Bước 6e: LayCTDuBao() — Gom tổng nhu cầu dự báo theo từng product_id từ forecast_details.
     */
    public function LayCTDuBao(int $forecastId): Collection
    {
        return ForecastDetail::where('forecast_id', $forecastId)
            ->select('product_id', DB::raw('SUM(predicted_qty) as total_predicted'))
            ->groupBy('product_id')
            ->pluck('total_predicted', 'product_id')
            ->map(fn ($v) => (float) $v);
    }

    /**
     * UC-23 — Bước 6g: GoiModel() — Lấy phiên bản mô hình AI đang kích hoạt.
     */
    public function GoiModel(): ?ModelVersion
    {
        return $this->forecastService->GoiModel();
    }

    /**
     * UC-23 — Bước 6i: TinhToanDeXuat() — Kết hợp tồn kho khả dụng, nhu cầu dự báo AI,
     * đệm an toàn (40% min_stock) để tính số lượng đề xuất nhập và gọi Gemini AI giải thích.
     */
    public function TinhToanDeXuat(
        int $branchId,
        int $userId,
        string $dateStart,
        string $dateEnd,
        bool $simulateGeminiError = false
    ): array {
        $branch = Branch::where('id', $branchId)->where('status', 'ACTIVE')->first();
        if (! $branch) {
            return [
                'success' => false,
                'status' => 422,
                'message' => 'Chi nhánh không tồn tại hoặc đã ngừng hoạt động.',
            ];
        }

        // 6g. GoiModel(): Kiểm tra mô hình đang kích hoạt
        $activeModel = $this->GoiModel();
        if (! $activeModel) {
            return [
                'success' => false,
                'status' => 422,
                'message' => 'Chưa có mô hình AI nào đang kích hoạt. Vui lòng huấn luyện và kích hoạt mô hình ở UC-26 trước.',
            ];
        }

        // 6a. LayTonKho()
        $stockData = $this->LayTonKho($branchId);

        // 6c. LayDuBao(): Ưu tiên dùng bản dự báo đã có cho cùng chi nhánh & kỳ
        $forecast = $this->LayDuBao($branchId, $dateStart, $dateEnd);
        $forecastTotals = $forecast ? $this->LayCTDuBao($forecast->id) : collect();

        $activeProducts = Product::where('status', 'ACTIVE')
            ->with('category:id,name')
            ->orderBy('code')
            ->get(['id', 'category_id', 'code', 'name', 'unit', 'cost_price', 'sale_price']);

        if ($activeProducts->isEmpty()) {
            return [
                'success' => false,
                'status' => 422,
                'message' => 'Không có sản phẩm đang kinh doanh nào để lập đề xuất nhập hàng.',
            ];
        }

        // Nếu chưa có bản dự báo cho kỳ này (hoặc bản cũ chỉ dự báo 1 phần SP) -> tự chạy AI dự báo thật cho chi nhánh
        if (! $forecast || $forecastTotals->count() < $activeProducts->count()) {
            $salesRows = $this->forecastService->LayDoanhThu(null, null, ['branch_id' => $branchId]);
            if ($salesRows->isEmpty()) {
                return [
                    'success' => false,
                    'status' => 422,
                    'message' => "Chi nhánh {$branch->name} chưa có dữ liệu bán hàng lịch sử nên không thể chạy dự báo để đề xuất nhập hàng.",
                ];
            }

            $analysis = $this->forecastService->AIPhanTich(
                $activeModel,
                $salesRows,
                ['branch_id' => $branchId],
                $dateStart,
                $dateEnd,
                'DAILY'
            );

            if (empty($analysis['success'])) {
                return [
                    'success' => false,
                    'status' => $analysis['status'] ?? 422,
                    'message' => $analysis['message'] ?? 'Không thể chạy dự báo AI để lập đề xuất nhập hàng.',
                ];
            }

            $forecast = DB::transaction(function () use ($activeModel, $userId, $branchId, $dateStart, $dateEnd, $analysis) {
                $fc = $this->forecastService->LuuDuBao(
                    $activeModel->id,
                    $userId,
                    $branchId,
                    'DAILY',
                    $dateStart,
                    $dateEnd
                );
                $this->forecastService->LuuDuBaoCT($fc->id, $analysis['details']);
                return $fc;
            });

            // 6e. LayCTDuBao()
            $forecastTotals = $this->LayCTDuBao($forecast->id);
        }

        $items = [];
        foreach ($activeProducts as $p) {
            $pId = (int) $p->id;
            $fcQty = round((float) ($forecastTotals->get($pId, 0.0)), 2);
            $pStock = $stockData['by_product'][$pId] ?? [
                'usable_qty' => 0.0,
                'excluded_qty' => 0.0,
                'excluded_lots_count' => 0,
                'lots' => [],
            ];
            $usableQty = round((float) $pStock['usable_qty'], 2);
            $excludedQty = round((float) $pStock['excluded_qty'], 2);
            $minStock = (int) ($stockData['min_stocks'][$pId] ?? 15);
            $safetyBuffer = (int) round($minStock * 0.4);

            // Công thức xác định: proposed_qty = max(0, round(forecast_qty + safety_buffer - usable_stock))
            $proposedQty = (int) max(0, round($fcQty + $safetyBuffer - $usableQty));

            $items[] = [
                'product_id' => $pId,
                'product_code' => (string) $p->code,
                'product_name' => (string) $p->name,
                'category_name' => (string) ($p->category?->name ?? ''),
                'unit' => (string) $p->unit,
                'cost_price' => (float) $p->cost_price,
                'estimated_cost' => round($proposedQty * (float) $p->cost_price, 0),
                'min_stock' => $minStock,
                'safety_buffer' => $safetyBuffer,
                'forecast_qty' => $fcQty,
                'stock_qty' => $usableQty,
                'near_exp_excluded' => $excludedQty,
                'excluded_lots_count' => (int) $pStock['excluded_lots_count'],
                'proposed_qty' => $proposedQty,
                'lots' => $pStock['lots'],
            ];
        }

        // Sắp xếp ưu tiên sản phẩm cần nhập nhiều nhất lên đầu
        usort($items, fn ($a, $b) => $b['proposed_qty'] <=> $a['proposed_qty'] ?: strcmp($a['product_code'], $b['product_code']));

        // Gọi Gemini AI để tạo giải thích tự nhiên (có fallback an toàn nếu lỗi hoặc chưa có key)
        $aiExplain = $this->generateGeminiExplanation($branch->name, $dateStart, $dateEnd, $items, $simulateGeminiError);

        return [
            'success' => true,
            'status' => 200,
            'branch' => $branch,
            'forecast' => $forecast,
            'model_version' => $activeModel->version,
            'items' => $items,
            'explanation' => $aiExplain['text'],
            'gemini_used' => $aiExplain['gemini_used'],
            'gemini_warning' => $aiExplain['warning'],
        ];
    }

    /**
     * UC-23 — Bước 6j: LuuDeXuat() — Lưu bản ghi tổng hợp vào bảng replenishment_proposals.
     */
    public function LuuDeXuat(
        int $branchId,
        int $forecastId,
        int $createdBy,
        string $periodFrom,
        string $periodTo,
        string $explanation
    ): ReplenishmentProposal {
        return ReplenishmentProposal::create([
            'branch_id' => $branchId,
            'forecast_id' => $forecastId,
            'created_by' => $createdBy,
            'period_from' => $periodFrom,
            'period_to' => $periodTo,
            'explanation' => $explanation,
            'created_at' => now(),
        ]);
    }

    /**
     * UC-23 — Bước 6l: LuuDeXuatCT() — Lưu chi tiết từng sản phẩm vào bảng replenishment_items.
     */
    public function LuuDeXuatCT(int $proposalId, array $items): void
    {
        $rows = array_map(fn ($it) => [
            'proposal_id' => $proposalId,
            'product_id' => (int) $it['product_id'],
            'forecast_qty' => (float) $it['forecast_qty'],
            'stock_qty' => (float) $it['stock_qty'],
            'proposed_qty' => (float) $it['proposed_qty'],
        ], $items);

        foreach (array_chunk($rows, 200) as $chunk) {
            ReplenishmentItem::insert($chunk);
        }
    }

    /**
     * UC-23 — Bước 11: GuiDeXuatChoChiNhanh() — Xác nhận phát hành đề xuất xuống chi nhánh.
     */
    public function GuiDeXuatChoChiNhanh(int $proposalId): ?ReplenishmentProposal
    {
        $proposal = ReplenishmentProposal::with('branch:id,name')->find($proposalId);
        if (! $proposal) {
            return null;
        }

        // Cập nhật dấu thời gian phát hành mới nhất để chủ chi nhánh thấy ngay ở đầu danh sách (UC-10)
        $proposal->created_at = now();
        $proposal->save();

        return $proposal;
    }

    /**
     * UC-10 — Bước 4: truyVanDeXuatMoiNhat() — Lấy danh sách đề xuất của đúng chi nhánh đăng nhập (mới nhất trước).
     */
    public function truyVanDeXuatMoiNhat(int $branchId): array
    {
        $proposals = ReplenishmentProposal::with([
            'branch:id,name',
            'creator:id,full_name',
            'forecast.modelVersion:id,version',
            'items.product:id,code,name,unit,category_id,cost_price',
        ])
            ->where('branch_id', $branchId)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        if ($proposals->isEmpty()) {
            return [];
        }

        $stockData = $this->LayTonKho($branchId);

        return $proposals->map(function (ReplenishmentProposal $p) use ($stockData) {
            $items = $p->items->map(function (ReplenishmentItem $it) use ($stockData) {
                $pId = (int) $it->product_id;
                $pStock = $stockData['by_product'][$pId] ?? [
                    'usable_qty' => 0.0,
                    'excluded_qty' => 0.0,
                    'excluded_lots_count' => 0,
                    'lots' => [],
                ];
                $minStock = (int) ($stockData['min_stocks'][$pId] ?? 15);
                $costPrice = (float) ($it->product?->cost_price ?? 0);
                $propQty = (int) round((float) $it->proposed_qty);
                return [
                    'product_id' => $pId,
                    'product_code' => (string) ($it->product?->code ?? ''),
                    'product_name' => (string) ($it->product?->name ?? ('SP #' . $pId)),
                    'unit' => (string) ($it->product?->unit ?? ''),
                    'cost_price' => $costPrice,
                    'estimated_cost' => round($propQty * $costPrice, 0),
                    'min_stock' => $minStock,
                    'safety_buffer' => (int) round($minStock * 0.4),
                    'forecast_qty' => round((float) $it->forecast_qty, 2),
                    'stock_qty' => round((float) $it->stock_qty, 2),
                    'current_usable_stock' => round((float) $pStock['usable_qty'], 2),
                    'near_exp_excluded' => round((float) $pStock['excluded_qty'], 2),
                    'excluded_lots_count' => (int) $pStock['excluded_lots_count'],
                    'proposed_qty' => $propQty,
                ];
            })->sortByDesc('proposed_qty')->values()->all();

            return [
                'id' => $p->id,
                'branch_id' => $p->branch_id,
                'branch_name' => $p->branch?->name ?? ('Chi nhánh #' . $p->branch_id),
                'forecast_id' => $p->forecast_id,
                'model_version' => $p->forecast?->modelVersion?->version ?? '—',
                'created_by_name' => $p->creator?->full_name ?? 'Quản lý chuỗi',
                'period_from' => $p->period_from?->format('Y-m-d'),
                'period_to' => $p->period_to?->format('Y-m-d'),
                'explanation' => (string) ($p->explanation ?? ''),
                'created_at' => $p->created_at?->format('Y-m-d H:i:s'),
                'items' => $items,
            ];
        })->all();
    }

    /**
     * UC-10 — Bước 12: truyVanKetQuaDuBao() — Lấy căn cứ dự báo chi tiết (forecast_details)
     * và các lô tồn kho hiện tại cho 1 sản phẩm thuộc đề xuất của đúng chi nhánh.
     */
    public function truyVanKetQuaDuBao(int $branchId, int $proposalId, int $productId): ?array
    {
        $proposal = ReplenishmentProposal::with(['branch:id,name', 'forecast.modelVersion:id,version'])
            ->where('id', $proposalId)
            ->where('branch_id', $branchId)
            ->first();

        if (! $proposal) {
            return null;
        }

        $item = ReplenishmentItem::with('product:id,code,name,unit')
            ->where('proposal_id', $proposal->id)
            ->where('product_id', $productId)
            ->first();

        if (! $item) {
            return null;
        }

        $forecastRows = ForecastDetail::where('forecast_id', $proposal->forecast_id)
            ->where('product_id', $productId)
            ->orderBy('period_date', 'asc')
            ->get(['period_date', 'predicted_qty'])
            ->map(fn ($r) => [
                'period_date' => is_object($r->period_date) ? $r->period_date->format('Y-m-d') : substr((string) $r->period_date, 0, 10),
                'predicted_qty' => round((float) $r->predicted_qty, 2),
            ])
            ->values()
            ->all();

        $stockData = $this->LayTonKho($branchId);
        $pStock = $stockData['by_product'][$productId] ?? [
            'usable_qty' => 0.0,
            'excluded_qty' => 0.0,
            'excluded_lots_count' => 0,
            'lots' => [],
        ];
        $minStock = (int) ($stockData['min_stocks'][$productId] ?? 15);

        return [
            'proposal_id' => $proposal->id,
            'branch_name' => $proposal->branch?->name ?? ('Chi nhánh #' . $branchId),
            'period_from' => $proposal->period_from?->format('Y-m-d'),
            'period_to' => $proposal->period_to?->format('Y-m-d'),
            'forecast_id' => $proposal->forecast_id,
            'model_version' => $proposal->forecast?->modelVersion?->version ?? '—',
            'granularity' => $proposal->forecast?->granularity ?? 'DAILY',
            'explanation' => (string) ($proposal->explanation ?? ''),
            'product' => [
                'id' => $productId,
                'code' => (string) ($item->product?->code ?? ''),
                'name' => (string) ($item->product?->name ?? ('SP #' . $productId)),
                'unit' => (string) ($item->product?->unit ?? ''),
                'min_stock' => $minStock,
                'safety_buffer' => (int) round($minStock * 0.4),
            ],
            'item' => [
                'forecast_qty' => round((float) $item->forecast_qty, 2),
                'stock_qty' => round((float) $item->stock_qty, 2),
                'near_exp_excluded' => round((float) $pStock['excluded_qty'], 2),
                'proposed_qty' => (int) round((float) $item->proposed_qty),
            ],
            'forecast_details' => $forecastRows,
            'lots' => $pStock['lots'],
        ];
    }

    /**
     * Gọi Google Gemini API (gemini-flash-lite-latest) để viết diễn giải tiếng Việt từ số liệu đã tính.
     * Tuyệt đối không để LLM thay đổi số liệu; tự động fallback nếu chưa có key hoặc API lỗi.
     */
    protected function generateGeminiExplanation(
        string $branchName,
        string $dateStart,
        string $dateEnd,
        array $items,
        bool $simulateError = false
    ): array {
        $needItems = array_values(array_filter($items, fn ($x) => $x['proposed_qty'] > 0));
        $safeItems = array_values(array_filter($items, fn ($x) => $x['proposed_qty'] === 0));
        $nearExpItems = array_values(array_filter($items, fn ($x) => ($x['near_exp_excluded'] ?? 0) > 0));
        $totalProposed = array_sum(array_column($items, 'proposed_qty'));
        $totalExcluded = array_sum(array_column($items, 'near_exp_excluded'));
        $totalEstCost = array_sum(array_column($items, 'estimated_cost'));
        $estCostFormatted = number_format($totalEstCost, 0, ',', '.') . ' VNĐ';

        $topNeedSummary = count($needItems) > 0
            ? implode('; ', array_map(
                fn ($x) => "{$x['product_name']} (+{$x['proposed_qty']} {$x['unit']}, tồn khả dụng {$x['stock_qty']}, dự báo {$x['forecast_qty']})",
                array_slice($needItems, 0, 3)
            ))
            : 'Không có sản phẩm nào cần nhập bổ sung.';

        $nearExpSummary = count($nearExpItems) > 0
            ? 'Phát hiện ' . count($nearExpItems) . " mặt hàng có lô cận hạn/quá hạn (<= 7 ngày, tổng {$totalExcluded} đơn vị bị loại trừ khỏi tồn khả dụng): "
                . implode(', ', array_map(fn ($x) => "{$x['product_name']} ({$x['near_exp_excluded']} {$x['unit']})", array_slice($nearExpItems, 0, 4)))
                . '. Nên ưu tiên khuyến mãi xả hàng sớm để giảm thất thoát.'
            : 'Không có lô hàng cận hạn <= 7 ngày ảnh hưởng đến tồn kho khả dụng trong kỳ này.';

        $actionSummary = count($safeItems) > 0
            ? 'Tập trung đặt hàng trước cho nhóm sản phẩm thiếu hụt cao; giữ nguyên không nhập thêm ' . count($safeItems) . ' mặt hàng đang tồn an toàn để tối ưu dòng vốn.'
            : 'Đặt hàng sớm cho nhóm bán nhanh và nhóm hàng tươi sống/sữa để tránh thiếu kệ vào cuối tuần.';

        $fallbackText = "TONG_QUAN: Kỳ {$dateStart} đến {$dateEnd} tại {$branchName} có " . count($needItems) . '/' . count($items)
            . " sản phẩm cần nhập bổ sung với tổng {$totalProposed} đơn vị (dự kiến vốn nhập khoảng {$estCostFormatted}).\n"
            . "UU_TIEN_GAP: Nhóm ưu tiên nhập lớn nhất gồm {$topNeedSummary}.\n"
            . "CANH_BAO_HAN_DUNG: {$nearExpSummary}\n"
            . "HANH_DONG_GOI_Y: {$actionSummary}";

        $apiKey = trim((string) env('GEMINI_API_KEY', ''));
        $model = trim((string) env('GEMINI_MODEL', 'gemini-flash-lite-latest'));

        if ($simulateError || $apiKey === '' || strtoupper($apiKey) === 'NOT_SET' || app()->runningUnitTests()) {
            return [
                'text' => $fallbackText,
                'gemini_used' => false,
                'warning' => $simulateError
                    ? 'Đang bật chế độ mô phỏng lỗi Gemini API. Bảng số lượng đề xuất vẫn được tính toán đầy đủ và hợp lệ.'
                    : ($apiKey === '' || strtoupper($apiKey) === 'NOT_SET'
                        ? 'Chưa cấu hình GEMINI_API_KEY trong backend/.env — đang dùng tóm tắt tự động từ số liệu thật.'
                        : null),
            ];
        }

        try {
            $topLines = array_map(
                fn ($x) => "- {$x['product_code']} ({$x['product_name']}): dự báo {$x['forecast_qty']}, tồn khả dụng {$x['stock_qty']}, loại trừ cận hạn {$x['near_exp_excluded']}, đề xuất nhập {$x['proposed_qty']} {$x['unit']} (vốn ước tính " . number_format($x['estimated_cost'] ?? 0, 0, ',', '.') . ' VNĐ)',
                array_slice($items, 0, 10)
            );

            $prompt = "Bạn là chuyên gia quản trị tồn kho & chuỗi cung ứng siêu thị S_Market.\n"
                . "Hãy phân tích đề xuất nhập hàng cho {$branchName} kỳ {$dateStart} đến {$dateEnd} theo ĐÚNG 4 dòng có nhãn mở đầu sau (tiếng Việt rõ ràng, thực tế, dễ hành động, KHÔNG dùng dấu ** hay # markdown, KHÔNG tự bịa hay thay đổi bất kỳ con số nào):\n"
                . "TONG_QUAN: (1-2 câu đánh giá tổng thể nhu cầu kỳ này và quy mô vốn nhập {$estCostFormatted})\n"
                . "UU_TIEN_GAP: (nêu 2-3 mặt hàng cần đặt gấp nhất, lý do cụ thể từ tồn kho/dự báo và số lượng cần nhập)\n"
                . "CANH_BAO_HAN_DUNG: (nêu rõ các mặt hàng có lô cận hạn <= 7 ngày bị loại trừ nếu có và gợi ý xử lý/xả hàng; nếu bằng 0 thì xác nhận an toàn hạn dùng)\n"
                . "HANH_DONG_GOI_Y: (2 hành động cụ thể cho Quản lý chuỗi / Chủ chi nhánh trong tuần này để tối ưu vốn và tránh hết kệ)\n\n"
                . "DỮ LIỆU THẬT ĐÃ TÍNH:\n"
                . '- Số SP cần nhập: ' . count($needItems) . '/' . count($items) . " SP; Tổng SL đề xuất: {$totalProposed} đơn vị; Dự kiến vốn nhập: {$estCostFormatted}.\n"
                . "- Tổng SL lô cận hạn/quá hạn (<= 7 ngày) bị loại trừ: {$totalExcluded} đơn vị.\n"
                . '- Số SP tồn an toàn (không cần nhập): ' . count($safeItems) . " SP.\n"
                . "- Danh sách chi tiết:\n" . implode("\n", $topLines);

            $url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key=" . urlencode($apiKey);
            $resp = Http::timeout(15)->post($url, [
                'contents' => [
                    ['parts' => [['text' => $prompt]]],
                ],
            ]);

            $reply = trim((string) data_get($resp->json(), 'candidates.0.content.parts.0.text', ''));
            if ($resp->successful() && $reply !== '') {
                // Dọn sạch ký tự markdown thừa nếu model có lỡ sinh ra
                $cleanReply = str_replace(['**', '__', '###', '##'], '', $reply);
                return [
                    'text' => trim($cleanReply),
                    'gemini_used' => true,
                    'warning' => null,
                ];
            }

            return [
                'text' => $fallbackText,
                'gemini_used' => false,
                'warning' => 'Dịch vụ giải thích Gemini tạm thời không phản hồi (HTTP ' . $resp->status() . '). Hệ thống đã dùng tóm tắt tự động; bảng số lượng đề xuất vẫn hợp lệ.',
            ];
        } catch (\Throwable $e) {
            return [
                'text' => $fallbackText,
                'gemini_used' => false,
                'warning' => 'Không thể kết nối dịch vụ giải thích Gemini lúc này. Hệ thống đã dùng tóm tắt tự động; bảng số lượng đề xuất vẫn hợp lệ.',
            ];
        }
    }
}

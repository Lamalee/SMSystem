/**
 * S_Market - Dữ liệu mẫu giả (Mock Data Store) theo chuẩn ERD
 * Toàn bộ dữ liệu được sinh cố định (seeded) để kết quả nhất quán giữa các lần tải trang.
 * Sau này khi ghép backend PHP + MySQL, thay thế các mảng và hàm truy xuất trong file này bằng lời gọi API (fetch).
 */
(function (window) {
  'use strict';

  var AS_OF_DATE = '2026-11-25';

  // Bộ sinh số giả cố định (Mulberry32)
  function createRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function addDays(dateStr, days) {
    var parts = dateStr.split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function diffDays(fromStr, toStr) {
    var a = new Date(fromStr + 'T00:00:00Z').getTime();
    var b = new Date(toStr + 'T00:00:00Z').getTime();
    return Math.round((b - a) / 86400000);
  }

  // [API] GET /api/branches.php
  var branches = [
    { id: 1, name: 'Chi nhánh Quận 1', address: '128 Nguyễn Huệ, P. Bến Nghé, Q.1, TP.HCM', status: 'ACTIVE' },
    { id: 2, name: 'Chi nhánh Quận 3', address: '45 Võ Văn Tần, P. 6, Q.3, TP.HCM', status: 'ACTIVE' },
    { id: 3, name: 'Chi nhánh Thủ Đức', address: '210 Võ Văn Ngân, P. Bình Thọ, TP. Thủ Đức', status: 'ACTIVE' },
    { id: 4, name: 'Chi nhánh Bình Thạnh', address: '88 Điện Biên Phủ, P. 17, Q. Bình Thạnh, TP.HCM', status: 'ACTIVE' }
  ];

  // [API] GET /api/users.php
  var baseUsers = [
    {
      id: 1,
      branch_id: 1,
      username: 'chunhanh',
      password_hash: '123456',
      full_name: 'Nguyễn Minh Tuấn',
      contact: '0901 234 567',
      role: 'BRANCH_OWNER',
      status: 'ACTIVE',
      created_at: '2026-01-10 08:30:00'
    },
    {
      id: 2,
      branch_id: null,
      username: 'quanly',
      password_hash: '123456',
      full_name: 'Trần Thị Lan Anh',
      contact: '0909 888 999',
      role: 'CHAIN_MANAGER',
      status: 'ACTIVE',
      created_at: '2026-01-05 08:00:00'
    },
    {
      id: 3,
      branch_id: 2,
      username: 'chinhanh2',
      password_hash: '123456',
      full_name: 'Lê Hoàng Nam',
      contact: '0903 456 789',
      role: 'BRANCH_OWNER',
      status: 'ACTIVE',
      created_at: '2026-02-14 09:15:00'
    },
    {
      id: 4,
      branch_id: 3,
      username: 'chinhanh3',
      password_hash: '123456',
      full_name: 'Phạm Thu Thảo',
      contact: '0912 678 901',
      role: 'BRANCH_OWNER',
      status: 'ACTIVE',
      created_at: '2026-03-01 10:00:00'
    },
    {
      id: 5,
      branch_id: 4,
      username: 'chinhanh4_khoa',
      password_hash: '123456',
      full_name: 'Võ Đức Huy',
      contact: '0988 112 233',
      role: 'BRANCH_OWNER',
      status: 'LOCKED',
      created_at: '2026-10-20 14:20:00'
    }
  ];

  // [API] GET /api/categories.php
  var categories = [
    { id: 1, name: 'Đồ uống & Giải khát' },
    { id: 2, name: 'Thực phẩm tươi sống' },
    { id: 3, name: 'Sữa & Chế phẩm sữa' },
    { id: 4, name: 'Bánh kẹo & Đồ ăn vặt' },
    { id: 5, name: 'Hóa mỹ phẩm & Gia dụng' }
  ];

  // [API] GET /api/products.php
  var products = [
    { id: 1, category_id: 1, code: 'SP001', name: 'Nước suối Lavie 500ml (Thùng 24)', unit: 'Thùng', min_stock: 28, cost_price: 68000, sale_price: 95000, status: 'ACTIVE' },
    { id: 2, category_id: 1, code: 'SP002', name: 'Trà xanh Không Độ 455ml', unit: 'Thùng', min_stock: 22, cost_price: 145000, sale_price: 192000, status: 'ACTIVE' },
    { id: 3, category_id: 1, code: 'SP003', name: 'Cà phê sữa Highlands lon', unit: 'Lốc 6', min_stock: 30, cost_price: 52000, sale_price: 72000, status: 'ACTIVE' },
    { id: 4, category_id: 2, code: 'SP004', name: 'Thịt ba rọi heo CP 500g', unit: 'Khay', min_stock: 20, cost_price: 58000, sale_price: 79000, status: 'ACTIVE' },
    { id: 5, category_id: 2, code: 'SP005', name: 'Rau cải ngọt hữu cơ 300g', unit: 'Gói', min_stock: 24, cost_price: 14000, sale_price: 22000, status: 'ACTIVE' },
    { id: 6, category_id: 3, code: 'SP006', name: 'Sữa tươi Vinamilk 100% ít đường', unit: 'Lốc 4', min_stock: 36, cost_price: 26000, sale_price: 35000, status: 'ACTIVE' },
    { id: 7, category_id: 3, code: 'SP007', name: 'Sữa chua uống Yakult', unit: 'Lốc 5', min_stock: 28, cost_price: 19500, sale_price: 27000, status: 'ACTIVE' },
    { id: 8, category_id: 3, code: 'SP008', name: 'Phô mai Con Bò Cười 8 miếng', unit: 'Hộp', min_stock: 16, cost_price: 28000, sale_price: 39000, status: 'ACTIVE' },
    { id: 9, category_id: 4, code: 'SP009', name: 'Bánh quy bơ Danisa 454g', unit: 'Hộp', min_stock: 14, cost_price: 112000, sale_price: 149000, status: 'ACTIVE' },
    { id: 10, category_id: 4, code: 'SP010', name: 'Snack khoai tây Lay\'s 95g', unit: 'Gói', min_stock: 40, cost_price: 15000, sale_price: 22000, status: 'ACTIVE' },
    { id: 11, category_id: 5, code: 'SP011', name: 'Nước giặt OMO Matic 3.6kg', unit: 'Túi', min_stock: 18, cost_price: 148000, sale_price: 195000, status: 'ACTIVE' },
    { id: 12, category_id: 5, code: 'SP012', name: 'Nước rửa chén Sunlight chanh 3.6kg', unit: 'Can', min_stock: 16, cost_price: 82000, sale_price: 112000, status: 'ACTIVE' }
  ];

  // [API] GET /api/data_imports.php
  var baseImports = [
    {
      id: 1, branch_id: 1, user_id: 1, import_type: 'STORAGE',
      file_name: 'nhap_kho_q1_t11_2026.xlsx', as_of_date: '2026-11-20',
      imported_at: '2026-11-20 08:45:12', total_rows: 24, valid_rows: 24, error_rows: 0, duplicate_rows: 0,
      status: 'Thành công'
    },
    {
      id: 2, branch_id: 1, user_id: 1, import_type: 'SALES',
      file_name: 'ban_hang_q1_20261124.csv', as_of_date: '2026-11-24',
      imported_at: '2026-11-24 21:15:40', total_rows: 132, valid_rows: 126, error_rows: 4, duplicate_rows: 2,
      status: 'Một phần'
    },
    {
      id: 3, branch_id: 1, user_id: 1, import_type: 'SALES',
      file_name: 'ban_hang_q1_loi_dinh_dang.csv', as_of_date: '2026-11-18',
      imported_at: '2026-11-18 19:05:00', total_rows: 45, valid_rows: 0, error_rows: 45, duplicate_rows: 0,
      status: 'Thất bại'
    },
    {
      id: 4, branch_id: 2, user_id: 3, import_type: 'STORAGE',
      file_name: 'ton_kho_q3_20261122.xlsx', as_of_date: '2026-11-22',
      imported_at: '2026-11-22 09:30:10', total_rows: 24, valid_rows: 23, error_rows: 1, duplicate_rows: 0,
      status: 'Một phần'
    },
    {
      id: 5, branch_id: 3, user_id: 4, import_type: 'SALES',
      file_name: 'ban_hang_thuduc_t11.csv', as_of_date: '2026-11-25',
      imported_at: '2026-11-25 18:10:05', total_rows: 180, valid_rows: 180, error_rows: 0, duplicate_rows: 0,
      status: 'Thành công'
    }
  ];

  // [API] GET /api/import_errors.php
  var baseImportErrors = [
    { id: 1, import_id: 2, row_no: 14, reason: 'Mã sản phẩm SP999 không tồn tại trong danh mục hệ thống' },
    { id: 2, import_id: 2, row_no: 29, reason: 'Số lượng bán (quantity) phải là số nguyên dương lớn hơn 0' },
    { id: 3, import_id: 2, row_no: 67, reason: 'Định dạng ngày bán (sale_date) không hợp lệ (yêu cầu YYYY-MM-DD)' },
    { id: 4, import_id: 2, row_no: 105, reason: 'Đơn giá bán (unit_price) bị bỏ trống' },
    { id: 5, import_id: 3, row_no: 2, reason: 'Thiếu cột bắt buộc product_code trong file CSV' },
    { id: 6, import_id: 3, row_no: 3, reason: 'Sai định dạng ngày chốt số liệu (as_of_date)' },
    { id: 7, import_id: 4, row_no: 19, reason: 'Hạn sử dụng (expiry_date) nhỏ hơn ngày nhập kho (import_date)' }
  ];

  // Sinh dữ liệu sales_records 90 ngày (2026-08-28 -> 2026-11-25) cố định bằng seeded PRNG
  // Lưu ý: Chi nhánh 4 mở mới từ 2026-11-05 (21 ngày gần đây) để dễ kiểm thử trạng thái "Chưa có dữ liệu" khi lọc kỳ trước đó
  var sales_records = [];
  (function generateSalesRecords() {
    var rng = createRng(20261125);
    var branchWeight = { 1: 1.35, 2: 1.15, 3: 1.0, 4: 0.78 };
    // Mức tiêu thụ cơ bản theo sản phẩm: một số bán chạy, một số bình thường, một số bán chậm
    var productVelocity = {
      1: 14, 2: 9, 3: 11, 4: 8, 5: 13, 6: 16,
      7: 12, 8: 2.2, 9: 1.4, 10: 15, 11: 2.0, 12: 2.4
    };
    var slowColdProducts = { 8: 12, 9: 16, 11: 9 }; // Số ngày gần nhất không có đơn để tạo chỉ số days_since_last_sale
    var startDate = addDays(AS_OF_DATE, -89);
    var recId = 1;

    for (var dayIdx = 0; dayIdx < 90; dayIdx++) {
      var dateStr = addDays(startDate, dayIdx);
      var dt = new Date(dateStr + 'T00:00:00Z');
      var dow = dt.getUTCDay();
      var weekendBoost = (dow === 0 || dow === 6) ? 1.28 : (dow === 5 ? 1.12 : 0.96);
      var trendFactor = 0.92 + (dayIdx / 90) * 0.16;

      for (var bIdx = 0; bIdx < branches.length; bIdx++) {
        var branch = branches[bIdx];
        if (branch.id === 4 && dateStr < '2026-11-05') {
          continue;
        }
        for (var pIdx = 0; pIdx < products.length; pIdx++) {
          var prod = products[pIdx];
          // Sản phẩm bán chậm ngừng bán trong những ngày cuối
          if (slowColdProducts[prod.id] && dayIdx >= 90 - slowColdProducts[prod.id]) {
            continue;
          }
          var baseVel = productVelocity[prod.id] * branchWeight[branch.id] * weekendBoost * trendFactor;
          // Với sản phẩm chậm, không phải ngày nào cũng có đơn
          if (productVelocity[prod.id] < 3 && rng() > 0.55) {
            continue;
          }
          var noise = 0.68 + rng() * 0.68;
          var qty = Math.max(1, Math.round(baseVel * noise));
          sales_records.push({
            id: recId++,
            import_id: branch.id === 1 ? 2 : (branch.id === 3 ? 5 : 1),
            branch_id: branch.id,
            product_id: prod.id,
            sale_date: dateStr,
            quantity: qty,
            unit_price: prod.sale_price,
            unit_cost: prod.cost_price
          });
        }
      }
    }
  })();

  // Sinh dữ liệu tồn kho theo lô (storage): 2 lô / sản phẩm / chi nhánh
  // Một số lô sắp hết hạn <= 30 ngày, một số sản phẩm tổng tồn < min_stock
  var storage = [];
  (function generateStorageBatches() {
    var rng = createRng(88421);
    var lotId = 1;
    // Các cặp (branch_id, product_id) cố tình đặt dưới min_stock để kiểm thử cảnh báo tồn thấp
    var lowStockMap = {
      '1-1': [6, 8],
      '1-4': [4, 5],
      '1-6': [10, 12],
      '1-10': [8, 12],
      '2-2': [5, 7],
      '2-5': [6, 6],
      '2-7': [8, 9],
      '3-3': [9, 10],
      '3-6': [11, 14],
      '4-1': [7, 8],
      '4-4': [5, 6]
    };
    // Các lô cố tình sắp hết hạn (số ngày còn lại <= 30)
    var nearExpiryDays = {
      '1-4-1': 6,
      '1-5-1': 4,
      '1-6-1': 14,
      '1-7-1': 22,
      '1-8-1': 27,
      '2-4-1': 9,
      '2-6-1': 18,
      '3-5-1': 7,
      '3-7-1': 25,
      '4-4-1': 11,
      '4-8-1': 29
    };

    for (var bIdx = 0; bIdx < branches.length; bIdx++) {
      var branch = branches[bIdx];
      for (var pIdx = 0; pIdx < products.length; pIdx++) {
        var prod = products[pIdx];
        var key = branch.id + '-' + prod.id;
        var customPair = lowStockMap[key];

        for (var lotNo = 1; lotNo <= 2; lotNo++) {
          var qty;
          if (customPair) {
            qty = customPair[lotNo - 1];
          } else {
            var factor = lotNo === 1 ? (0.6 + rng() * 0.5) : (0.9 + rng() * 0.8);
            qty = Math.max(prod.min_stock, Math.round(prod.min_stock * factor));
          }

          var importOffset = lotNo === 1 ? -Math.round(28 + rng() * 22) : -Math.round(4 + rng() * 14);
          var importDate = addDays(AS_OF_DATE, importOffset);

          var expKey = branch.id + '-' + prod.id + '-' + lotNo;
          var expOffset;
          if (nearExpiryDays[expKey] !== undefined) {
            expOffset = nearExpiryDays[expKey];
          } else {
            // Sản phẩm tươi sống & sữa hạn ngắn hơn đồ gia dụng
            var baseShelf = prod.category_id === 2 ? 42 : (prod.category_id === 3 ? 58 : 180);
            expOffset = Math.round(baseShelf + rng() * 60 + (lotNo === 2 ? 25 : 0));
          }
          var expiryDate = addDays(AS_OF_DATE, expOffset);

          storage.push({
            id: lotId++,
            import_id: branch.id === 2 ? 4 : 1,
            branch_id: branch.id,
            product_id: prod.id,
            code: 'LO-' + prod.code + '-CN' + branch.id + '-0' + lotNo,
            import_date: importDate,
            expiry_date: expiryDate,
            qty_remaining: qty
          });
        }
      }
    }
  })();

  // Tính hiệu suất bán hàng (sale_performance) từ dữ liệu thật theo phạm vi chi nhánh & khoảng ngày
  function computeSalePerformance(branchId, fromDate, toDate) {
    var daysCount = Math.max(1, diffDays(fromDate, toDate) + 1);
    var filteredSales = sales_records.filter(function (r) {
      if (branchId && r.branch_id !== branchId) return false;
      return r.sale_date >= fromDate && r.sale_date <= toDate;
    });

    if (filteredSales.length === 0) {
      return [];
    }

    var results = [];
    for (var i = 0; i < products.length; i++) {
      var prod = products[i];
      var prodSales = filteredSales.filter(function (r) { return r.product_id === prod.id; });
      var totalSold = prodSales.reduce(function (sum, r) { return sum + r.quantity; }, 0);
      var lastSaleDate = null;
      for (var j = 0; j < prodSales.length; j++) {
        if (!lastSaleDate || prodSales[j].sale_date > lastSaleDate) {
          lastSaleDate = prodSales[j].sale_date;
        }
      }

      var currentStock = storage
        .filter(function (s) {
          if (branchId && s.branch_id !== branchId) return false;
          return s.product_id === prod.id;
        })
        .reduce(function (sum, s) { return sum + s.qty_remaining; }, 0);

      var avgDaily = totalSold / daysCount;
      var daysOfStock = avgDaily > 0 ? Math.round((currentStock / avgDaily) * 10) / 10 : 999;
      var daysSinceLast = lastSaleDate ? Math.max(0, diffDays(lastSaleDate, toDate)) : daysCount;
      var sellThrough = (totalSold + currentStock) > 0
        ? Math.round((totalSold / (totalSold + currentStock)) * 1000) / 10
        : 0;

      var classSell = 'Bình thường';
      if (sellThrough >= 65 && daysSinceLast <= 2) {
        classSell = 'Bán chạy';
      } else if (sellThrough < 30 || daysSinceLast >= 5) {
        classSell = 'Bán chậm';
      }

      results.push({
        branch_id: branchId || 0,
        product_id: prod.id,
        analysys_date: AS_OF_DATE,
        period_from: fromDate,
        period_to: toDate,
        total_sold: totalSold,
        avg_daily_sales: Math.round(avgDaily * 100) / 100,
        days_of_stock: daysOfStock,
        days_since_last_sale: daysSinceLast,
        sell_through_rate: sellThrough,
        class_sell: classSell,
        stock_qty: currentStock
      });
    }
    return results;
  }

  // Bảng sale_performance mẫu (lưu snapshot 30 ngày gần nhất cho từng chi nhánh)
  var sale_performance = [];
  (function buildInitialPerformance() {
    var pFrom = addDays(AS_OF_DATE, -29);
    for (var b = 0; b < branches.length; b++) {
      var list = computeSalePerformance(branches[b].id, pFrom, AS_OF_DATE);
      for (var k = 0; k < list.length; k++) {
        sale_performance.push(list[k]);
      }
    }
  })();

  // [API] GET /api/model_versions.php
  var model_versions = [
    {
      id: 1,
      version: 'v1.0.0-prophet-baseline',
      trained_at: '2026-09-15 02:10:00',
      metrics: { mae: 14.8, rmse: 19.4, r2: 0.78, mape: 13.6 },
      is_active: false
    },
    {
      id: 2,
      version: 'v1.1.0-lgbm-seasonality',
      trained_at: '2026-10-18 02:25:00',
      metrics: { mae: 10.9, rmse: 14.2, r2: 0.85, mape: 9.8 },
      is_active: false
    },
    {
      id: 3,
      version: 'v1.2.0-hybrid-xgb',
      trained_at: '2026-11-12 03:05:00',
      metrics: { mae: 8.4, rmse: 11.1, r2: 0.91, mape: 7.4 },
      is_active: true
    }
  ];

  // [API] GET /api/forecasts.php
  var forecasts = [
    {
      id: 1,
      model_version_id: 2,
      created_by: 2,
      branch_id: 1,
      product_id: 1,
      category_id: 1,
      granularity: 'DAILY',
      forecast_from: '2026-11-01',
      forecast_to: '2026-11-14',
      created_at: '2026-10-30 09:15:00'
    },
    {
      id: 2,
      model_version_id: 3,
      created_by: 2,
      branch_id: 1,
      product_id: 6,
      category_id: 3,
      granularity: 'DAILY',
      forecast_from: '2026-11-10',
      forecast_to: '2026-11-23',
      created_at: '2026-11-12 10:20:00'
    },
    {
      id: 3,
      model_version_id: 3,
      created_by: 2,
      branch_id: 2,
      product_id: 4,
      category_id: 2,
      granularity: 'DAILY',
      forecast_from: '2026-11-11',
      forecast_to: '2026-11-24',
      created_at: '2026-11-12 14:40:00'
    },
    {
      id: 4,
      model_version_id: 3,
      created_by: 2,
      branch_id: null,
      product_id: null,
      category_id: 1,
      granularity: 'DAILY',
      forecast_from: '2026-11-26',
      forecast_to: '2026-12-09',
      created_at: '2026-11-25 08:30:00'
    }
  ];

  var forecast_details = [];
  var forecast_evaluations = [];

  (function buildForecastDetailsAndEvaluations() {
    var rng = createRng(912026);
    for (var i = 0; i < forecasts.length; i++) {
      var fc = forecasts[i];
      var totalDays = diffDays(fc.forecast_from, fc.forecast_to) + 1;
      var absErrSum = 0;
      var sqErrSum = 0;
      var actualVals = [];
      var nSamples = 0;

      for (var d = 0; d < totalDays; d++) {
        var pDate = addDays(fc.forecast_from, d);
        var actualRows = sales_records.filter(function (s) {
          if (s.sale_date !== pDate) return false;
          if (fc.branch_id && s.branch_id !== fc.branch_id) return false;
          if (fc.product_id && s.product_id !== fc.product_id) return false;
          if (fc.category_id) {
            var prod = products.find(function (p) { return p.id === s.product_id; });
            if (!prod || prod.category_id !== fc.category_id) return false;
          }
          return true;
        });

        var predictedQty;
        if (actualRows.length > 0) {
          var actualSum = actualRows.reduce(function (acc, r) { return acc + r.quantity; }, 0);
          var jitter = fc.model_version_id === 2 ? (0.85 + rng() * 0.32) : (0.91 + rng() * 0.19);
          predictedQty = Math.max(1, Math.round(actualSum * jitter));
          var err = Math.abs(actualSum - predictedQty);
          absErrSum += err;
          sqErrSum += err * err;
          actualVals.push({ actual: actualSum, pred: predictedQty });
          nSamples++;
        } else {
          // Dự báo tương lai dựa trên TB 14 ngày gần nhất
          var recentFrom = addDays(AS_OF_DATE, -13);
          var recentRows = sales_records.filter(function (s) {
            if (s.sale_date < recentFrom || s.sale_date > AS_OF_DATE) return false;
            if (fc.branch_id && s.branch_id !== fc.branch_id) return false;
            if (fc.product_id && s.product_id !== fc.product_id) return false;
            if (fc.category_id) {
              var prod = products.find(function (p) { return p.id === s.product_id; });
              if (!prod || prod.category_id !== fc.category_id) return false;
            }
            return true;
          });
          var avgRecent = recentRows.reduce(function (a, b) { return a + b.quantity; }, 0) / 14;
          var dt = new Date(pDate + 'T00:00:00Z');
          var boost = (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) ? 1.2 : 0.98;
          predictedQty = Math.max(2, Math.round(avgRecent * boost * (0.94 + rng() * 0.14)));
        }

        forecast_details.push({
          forecast_id: fc.id,
          branch_id: fc.branch_id,
          product_id: fc.product_id,
          period_date: pDate,
          predicted_qty: predictedQty
        });
      }

      if (nSamples > 0) {
        var mae = Math.round((absErrSum / nSamples) * 100) / 100;
        var rmse = Math.round(Math.sqrt(sqErrSum / nSamples) * 100) / 100;
        var meanAct = actualVals.reduce(function (s, x) { return s + x.actual; }, 0) / nSamples;
        var ssTot = actualVals.reduce(function (s, x) { return s + Math.pow(x.actual - meanAct, 2); }, 0);
        var r2 = ssTot > 0 ? Math.max(0.55, Math.min(0.96, Math.round((1 - sqErrSum / ssTot) * 1000) / 1000)) : 0.86;
        forecast_evaluations.push({
          forecast_id: fc.id,
          evaluated_at: addDays(fc.forecast_to, 1) + ' 07:00:00',
          mae: mae,
          rmse: rmse,
          r2: r2,
          n_samples: nSamples
        });
      }
    }
  })();

  // [API] GET /api/replenishment_proposals.php
  var baseProposals = [
    {
      id: 1,
      branch_id: 1,
      forecast_id: 2,
      created_by: 2,
      period_from: '2026-11-26',
      period_to: '2026-12-09',
      explanation:
        'Phân tích từ mô hình dự báo v1.2.0 kết hợp kiểm tra hạn sử dụng tồn kho tại Chi nhánh Quận 1 cho thấy:\n' +
        '1. Nhóm hàng thiết yếu (Nước suối Lavie 500ml, Sữa tươi Vinamilk, Snack Lay\'s) đang dưới mức tồn tối thiểu và có nhu cầu tăng vào hai dịp cuối tuần sắp tới.\n' +
        '2. Một số lô Thịt ba rọi heo CP (6 ngày) và Rau cải ngọt hữu cơ (4 ngày) sắp hết hạn nên phần tồn quá cận hạn đã được trừ khỏi tồn kho khả dụng khi tính lượng nhập bù.\n' +
        '3. Các mặt hàng Bánh quy bơ Danisa, Nước giặt OMO Matic và Nước rửa chén Sunlight hiện có lượng tồn an toàn cao hơn nhu cầu 14 ngày tới nên chưa cần nhập thêm.',
      created_at: '2026-11-25 09:10:00'
    },
    {
      id: 2,
      branch_id: 2,
      forecast_id: 3,
      created_by: 2,
      period_from: '2026-11-26',
      period_to: '2026-12-09',
      explanation:
        'Đề xuất nhập hàng 14 ngày cho Chi nhánh Quận 3 ưu tiên bổ sung Trà xanh Không Độ, Rau cải ngọt hữu cơ và Sữa chua uống Yakult do tồn kho khả dụng đã xuống thấp hơn ngưỡng an toàn.',
      created_at: '2026-11-24 16:40:00'
    }
  ];

  var baseProposalItems = [];
  (function buildProposalItems() {
    for (var pIdx = 0; pIdx < baseProposals.length; pIdx++) {
      var prop = baseProposals[pIdx];
      var daysHorizon = diffDays(prop.period_from, prop.period_to) + 1;
      var perf = computeSalePerformance(prop.branch_id, addDays(AS_OF_DATE, -29), AS_OF_DATE);
      for (var i = 0; i < products.length; i++) {
        var prod = products[i];
        var itemPerf = perf.find(function (x) { return x.product_id === prod.id; });
        var avg = itemPerf ? itemPerf.avg_daily_sales : 3;
        var forecastQty = Math.max(4, Math.round(avg * daysHorizon * 1.05));

        // Tồn kho khả dụng: loại trừ lô sắp hết hạn <= 7 ngày vì không đáp ứng hết chu kỳ bán
        var usableStock = storage
          .filter(function (s) {
            return s.branch_id === prop.branch_id && s.product_id === prod.id && diffDays(AS_OF_DATE, s.expiry_date) > 7;
          })
          .reduce(function (sum, s) { return sum + s.qty_remaining; }, 0);

        var proposedQty = Math.max(0, forecastQty + Math.round(prod.min_stock * 0.4) - usableStock);
        baseProposalItems.push({
          proposal_id: prop.id,
          product_id: prod.id,
          forecast_qty: forecastQty,
          stock_qty: usableStock,
          proposed_qty: proposedQty
        });
      }
    }
  })();

  // Các khóa lưu trữ tạm hợp lệ (localStorage chỉ cho session, theme, tài khoản đã tạo/sửa, lịch sử import mới)
  var LS_USERS_PATCH = 's_market_users_patch';
  var LS_IMPORTS_ADDED = 's_market_imports_added';
  var SS_PROPOSALS_ADDED = 's_market_proposals_added';
  var SS_PROPOSAL_ITEMS_ADDED = 's_market_proposal_items_added';
  var SS_FORECASTS_ADDED = 's_market_forecasts_added';
  var SS_FORECAST_DETAILS_ADDED = 's_market_forecast_details_added';
  var SS_MODELS_PATCH = 's_market_models_patch';

  function readJson(storageObj, key, fallback) {
    try {
      var raw = storageObj.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(storageObj, key, value) {
    try {
      storageObj.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Bỏ qua nếu trình duyệt chặn storage
    }
  }

  // API truy xuất hợp nhất (ghép dữ liệu nền + thay đổi hợp lệ từ storage)
  function getUsers() {
    var patch = readJson(window.localStorage, LS_USERS_PATCH, { added: [], updated: {} });
    var merged = baseUsers.map(function (u) {
      return patch.updated[u.id] ? Object.assign({}, u, patch.updated[u.id]) : Object.assign({}, u);
    });
    if (Array.isArray(patch.added)) {
      patch.added.forEach(function (u) {
        var item = patch.updated[u.id] ? Object.assign({}, u, patch.updated[u.id]) : Object.assign({}, u);
        merged.push(item);
      });
    }
    return merged;
  }

  function saveUserCreate(userObj) {
    // [API] POST /api/users.php
    var patch = readJson(window.localStorage, LS_USERS_PATCH, { added: [], updated: {} });
    var all = getUsers();
    var maxId = all.reduce(function (m, u) { return Math.max(m, u.id); }, 0);
    var newUser = Object.assign({}, userObj, {
      id: maxId + 1,
      role: 'BRANCH_OWNER',
      status: 'ACTIVE',
      created_at: AS_OF_DATE + ' ' + new Date().toTimeString().slice(0, 8)
    });
    patch.added.push(newUser);
    writeJson(window.localStorage, LS_USERS_PATCH, patch);
    return newUser;
  }

  function saveUserUpdate(userId, fields) {
    // [API] PATCH /api/users.php?id=...
    var patch = readJson(window.localStorage, LS_USERS_PATCH, { added: [], updated: {} });
    patch.updated[userId] = Object.assign({}, patch.updated[userId] || {}, fields);
    writeJson(window.localStorage, LS_USERS_PATCH, patch);
  }

  function getImports() {
    var added = readJson(window.localStorage, LS_IMPORTS_ADDED, { imports: [], errors: [] });
    return added.imports.concat(baseImports);
  }

  function getImportErrors(importId) {
    var added = readJson(window.localStorage, LS_IMPORTS_ADDED, { imports: [], errors: [] });
    var all = baseImportErrors.concat(added.errors || []);
    return all.filter(function (e) { return e.import_id === importId; });
  }

  function addImportRecord(record, errorsList) {
    // [API] POST /api/data_imports.php
    var added = readJson(window.localStorage, LS_IMPORTS_ADDED, { imports: [], errors: [] });
    var allImports = getImports();
    var maxId = allImports.reduce(function (m, x) { return Math.max(m, x.id); }, 0);
    var newId = maxId + 1;
    var newRec = Object.assign({}, record, { id: newId });
    added.imports.unshift(newRec);

    var errMax = (baseImportErrors.concat(added.errors || [])).reduce(function (m, e) { return Math.max(m, e.id); }, 0);
    (errorsList || []).forEach(function (err, idx) {
      added.errors.push({
        id: errMax + idx + 1,
        import_id: newId,
        row_no: err.row_no,
        reason: err.reason
      });
    });

    writeJson(window.localStorage, LS_IMPORTS_ADDED, added);
    return newRec;
  }

  function getModels() {
    var patch = readJson(window.sessionStorage, SS_MODELS_PATCH, { added: [], activeId: null });
    var list = model_versions.concat(patch.added || []).map(function (m) {
      return Object.assign({}, m);
    });
    if (patch.activeId) {
      list.forEach(function (m) {
        m.is_active = (m.id === patch.activeId);
      });
    }
    return list;
  }

  function addModelVersion(modelObj, activate) {
    // [API] POST /api/model_versions.php
    var patch = readJson(window.sessionStorage, SS_MODELS_PATCH, { added: [], activeId: null });
    var all = getModels();
    var maxId = all.reduce(function (m, x) { return Math.max(m, x.id); }, 0);
    var newModel = Object.assign({}, modelObj, {
      id: maxId + 1,
      is_active: !!activate
    });
    patch.added.push(newModel);
    if (activate) {
      patch.activeId = newModel.id;
    }
    writeJson(window.sessionStorage, SS_MODELS_PATCH, patch);
    return newModel;
  }

  function activateModelVersion(modelId) {
    // [API] PATCH /api/model_versions.php?activate=...
    var patch = readJson(window.sessionStorage, SS_MODELS_PATCH, { added: [], activeId: null });
    patch.activeId = modelId;
    writeJson(window.sessionStorage, SS_MODELS_PATCH, patch);
  }

  function getForecasts() {
    var added = readJson(window.sessionStorage, SS_FORECASTS_ADDED, []);
    return added.concat(forecasts);
  }

  function getForecastDetails(forecastId) {
    var added = readJson(window.sessionStorage, SS_FORECAST_DETAILS_ADDED, []);
    return forecast_details.concat(added).filter(function (d) { return d.forecast_id === forecastId; });
  }

  function addForecast(forecastObj, detailsArr) {
    // [API] POST /api/forecasts.php
    var addedFc = readJson(window.sessionStorage, SS_FORECASTS_ADDED, []);
    var addedDetails = readJson(window.sessionStorage, SS_FORECAST_DETAILS_ADDED, []);
    var all = getForecasts();
    var maxId = all.reduce(function (m, f) { return Math.max(m, f.id); }, 0);
    var newId = maxId + 1;
    var created = Object.assign({}, forecastObj, { id: newId });
    addedFc.unshift(created);
    detailsArr.forEach(function (d) {
      addedDetails.push(Object.assign({}, d, { forecast_id: newId }));
    });
    writeJson(window.sessionStorage, SS_FORECASTS_ADDED, addedFc);
    writeJson(window.sessionStorage, SS_FORECAST_DETAILS_ADDED, addedDetails);
    return created;
  }

  function getProposals() {
    var added = readJson(window.sessionStorage, SS_PROPOSALS_ADDED, []);
    return added.concat(baseProposals);
  }

  function getProposalItems(proposalId) {
    var added = readJson(window.sessionStorage, SS_PROPOSAL_ITEMS_ADDED, []);
    return baseProposalItems.concat(added).filter(function (item) { return item.proposal_id === proposalId; });
  }

  function addProposal(proposalObj, itemsArr) {
    // [API] POST /api/replenishment_proposals.php
    var addedProps = readJson(window.sessionStorage, SS_PROPOSALS_ADDED, []);
    var addedItems = readJson(window.sessionStorage, SS_PROPOSAL_ITEMS_ADDED, []);
    var all = getProposals();
    var maxId = all.reduce(function (m, p) { return Math.max(m, p.id); }, 0);
    var newId = maxId + 1;
    var created = Object.assign({}, proposalObj, { id: newId });
    addedProps.unshift(created);
    itemsArr.forEach(function (it) {
      addedItems.push(Object.assign({}, it, { proposal_id: newId }));
    });
    writeJson(window.sessionStorage, SS_PROPOSALS_ADDED, addedProps);
    writeJson(window.sessionStorage, SS_PROPOSAL_ITEMS_ADDED, addedItems);
    return created;
  }

  // Xuất đối tượng toàn cục SMarketData
  window.SMarketData = {
    AS_OF_DATE: AS_OF_DATE,
    addDays: addDays,
    diffDays: diffDays,
    branches: branches,
    categories: categories,
    products: products,
    sales_records: sales_records,
    storage: storage,
    sale_performance: sale_performance,
    forecast_evaluations: forecast_evaluations,
    computeSalePerformance: computeSalePerformance,
    getUsers: getUsers,
    saveUserCreate: saveUserCreate,
    saveUserUpdate: saveUserUpdate,
    getImports: getImports,
    getImportErrors: getImportErrors,
    addImportRecord: addImportRecord,
    getModels: getModels,
    addModelVersion: addModelVersion,
    activateModelVersion: activateModelVersion,
    getForecasts: getForecasts,
    getForecastDetails: getForecastDetails,
    addForecast: addForecast,
    getProposals: getProposals,
    getProposalItems: getProposalItems,
    addProposal: addProposal
  };
})(window);

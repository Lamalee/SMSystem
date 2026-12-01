/**
 * S_Market - Định nghĩa nội dung và tương tác của từng màn hình
 * Tối ưu phân cấp thông tin (List -> Detail Drawer, Tabs, Stepper, Pagination, AI Sections).
 * Giữ nguyên toàn bộ nghiệp vụ, phân quyền và công thức tính toán trên dữ liệu ERD.
 */
(function (window, document) {
  'use strict';

  var D = window.SMarketData;
  var App = window.SMarketApp;

  // =========================================================================
  // Shared Helpers for Drawers & Structured Views
  // =========================================================================
  function openProductStockDrawer(productId, branchIdOrNull, isChain) {
    var prod = App.getProductById(productId);
    if (!prod) return;

    var lots = D.storage
      .filter(function (s) {
        if (branchIdOrNull && s.branch_id !== Number(branchIdOrNull)) return false;
        return s.product_id === prod.id;
      })
      .sort(function (a, b) { return a.expiry_date.localeCompare(b.expiry_date); });

    var totalStock = lots.reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);
    var usableStock = lots
      .filter(function (l) { return D.diffDays(D.AS_OF_DATE, l.expiry_date) > 7; })
      .reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);
    var warningThreshold = prod.expiry_warning_days || prod.default_expiry_warning_days || 15;
    var nearExpCount = lots.filter(function (l) { return D.diffDays(D.AS_OF_DATE, l.expiry_date) <= warningThreshold; }).length;
    var scopeTitle = branchIdOrNull ? App.getBranchName(branchIdOrNull) : 'Toàn chuỗi (4 chi nhánh)';

    var isLow = branchIdOrNull ? totalStock < prod.min_stock : totalStock < prod.min_stock * D.branches.length;
    var statusTag = isLow
      ? '<span class="status-tag status-danger">Dưới định mức</span>'
      : '<span class="status-tag status-success">Đủ hàng</span>';

    var lotsHtml = lots.length === 0
      ? App.renderEmptyState('Chưa có lô hàng nào trong kho')
      : '<div class="table-responsive"><table class="data-table" style="min-width:540px;"><thead><tr>' +
          (!branchIdOrNull && isChain ? '<th>Chi nhánh</th>' : '') +
          '<th>Mã lô</th><th>Ngày nhập</th><th>Hạn sử dụng</th><th class="text-right">SL còn</th><th class="text-right">Còn lại</th><th>Tình trạng</th>' +
        '</tr></thead><tbody>' +
        lots.map(function (l) {
          var daysLeft = D.diffDays(D.AS_OF_DATE, l.expiry_date);
          var cls = daysLeft <= 0 ? 'status-danger' : (daysLeft <= warningThreshold ? 'status-warning' : 'status-success');
          var txt = daysLeft <= 0 ? 'Hết hạn' : (daysLeft <= warningThreshold ? 'Cận hạn (' + daysLeft + 'd)' : 'An toàn');
          return '<tr>' +
            (!branchIdOrNull && isChain ? '<td>' + App.escapeHtml(App.getBranchName(l.branch_id)) + '</td>' : '') +
            '<td class="num">' + App.escapeHtml(l.code) + '</td>' +
            '<td class="num">' + App.formatDate(l.import_date) + '</td>' +
            '<td class="num">' + App.formatDate(l.expiry_date) + '</td>' +
            '<td class="text-right num fw-600">' + App.formatNumber(l.qty_remaining) + '</td>' +
            '<td class="text-right num">' + daysLeft + ' ngày</td>' +
            '<td><span class="status-tag ' + cls + '">' + txt + '</span></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>';

    var settingsBox =
      '<div style="background:var(--bg-subtle);padding:14px;border-radius:var(--radius-md);margin-bottom:16px;border:1px solid var(--border-color);border-left:4px solid #62A7EA;">' +
        '<div style="font-weight:600;margin-bottom:8px;font-size:13px;display:flex;align-items:center;justify-content:space-between;">' +
          '<span>⚙️ Cài đặt ngưỡng cảnh báo tùy chỉnh</span>' +
          '<span style="font-size:11px;color:var(--text-muted);">(Mặc định: Tồn &ge; 10, Cận date &le; ' + warningThreshold + ' ngày)</span>' +
        '</div>' +
        '<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">' +
          '<div style="flex:1;min-width:140px;">' +
            '<label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px;">Tồn tối thiểu (' + App.escapeHtml(prod.unit) + ')</label>' +
            '<input type="number" id="drawer-min-stock" class="form-control" value="' + (prod.min_stock || 10) + '" min="0" style="height:36px;font-size:13px;">' +
          '</div>' +
          '<div style="flex:1;min-width:140px;">' +
            '<label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px;">Báo trước hết hạn (Ngày)</label>' +
            '<input type="number" id="drawer-exp-days" class="form-control" value="' + warningThreshold + '" min="1" max="365" style="height:36px;font-size:13px;">' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="drawer-save-setting-btn" style="height:36px;white-space:nowrap;">Lưu cài đặt</button>' +
        '</div>' +
      '</div>';

    App.openDrawer({
      title: prod.name,
      subtitle: prod.code + ' · ' + App.getCategoryName(prod.category_id) + ' · ' + scopeTitle,
      bodyHtml:
        settingsBox +
        '<div class="kv-grid">' +
          '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(prod.code) + '</div></div>' +
          '<div><div class="kv-item-label">Đơn vị tính</div><div class="kv-item-value">' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Tổng tồn kho</div><div class="kv-item-value num">' + App.formatNumber(totalStock) + ' ' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Tồn khả dụng (&gt; 7 ngày)</div><div class="kv-item-value num">' + App.formatNumber(usableStock) + ' ' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Định mức tối thiểu</div><div class="kv-item-value num">' + App.formatNumber(prod.min_stock) + '</div></div>' +
          '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value">' + statusTag + '</div></div>' +
          '<div><div class="kv-item-label">Giá vốn / Giá bán</div><div class="kv-item-value num">' + App.formatVND(prod.cost_price) + ' / ' + App.formatVND(prod.sale_price) + '</div></div>' +
          '<div><div class="kv-item-label">Lô sắp hết hạn (&le; ' + warningThreshold + 'd)</div><div class="kv-item-value num">' + nearExpCount + ' / ' + lots.length + ' lô</div></div>' +
        '</div>' +
        '<h4 style="margin:0 0 10px 0;font-size:14px;">Danh sách lô hàng hiện có (' + lots.length + ' lô)</h4>' +
        lotsHtml
    });

    var saveBtn = document.getElementById('drawer-save-setting-btn');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var msVal = Number(document.getElementById('drawer-min-stock').value);
        var expVal = Number(document.getElementById('drawer-exp-days').value);
        if (msVal < 0 || expVal <= 0) {
          App.showToast('Vui lòng nhập chỉ số dương hợp lệ.', 'error');
          return;
        }

        prod.min_stock = msVal;
        prod.expiry_warning_days = expVal;

        // Lưu qua API backend nếu có đăng nhập
        var token = App.getAuthToken ? App.getAuthToken() : null;
        if (token) {
          fetch('/api/inventory/settings/' + prod.id, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify({
              min_stock: msVal,
              expiry_warning_days: expVal,
              branch_id: branchIdOrNull ? Number(branchIdOrNull) : undefined
            })
          }).catch(function () {});
        }

        App.showToast('Đã lưu cấu hình cảnh báo cho ' + prod.name + '!', 'success');
        openProductStockDrawer(productId, branchIdOrNull, isChain);
      });
    }
  }

  function renderStructuredAiBox(title, sections) {
    return (
      '<div class="ai-box">' +
        '<div class="ai-box-header">' +
          '<span class="ai-box-title">' + App.escapeHtml(title) + '</span>' +
          '<span class="status-tag status-info">Phân tích tổng hợp</span>' +
        '</div>' +
        '<div class="ai-sections-grid">' +
          sections.map(function (sec) {
            return (
              '<div class="ai-section-block">' +
                '<div class="ai-section-label">' + App.escapeHtml(sec.label) + '</div>' +
                '<div class="ai-section-text">' + App.escapeHtml(sec.text) + '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
      '</div>'
    );
  }

  // =========================================================================
  // 1. DASHBOARD DÙNG CHUNG (Chủ chi nhánh & Quản lý chuỗi)
  // =========================================================================
  function renderDashboardPage(ctx, mode) {
    var isChain = mode === 'chain';
    var defaultFrom = D.addDays(D.AS_OF_DATE, -29);
    var defaultTo = D.AS_OF_DATE;

    var branchOptions = '<option value="">Toàn chuỗi (4 chi nhánh)</option>' +
      D.branches.map(function (b) {
        return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>';
      }).join('');

    var catOptions = '<option value="">Tất cả nhóm hàng</option>' +
      D.categories.map(function (c) {
        return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>';
      }).join('');

    var prodOptions = '<option value="">Tất cả sản phẩm</option>' +
      D.products.map(function (p) {
        return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>';
      }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div>' +
          '<h2>' + (isChain ? 'Tổng quan vận hành toàn chuỗi' : 'Tổng quan ' + App.escapeHtml(App.getBranchName(ctx.user.branch_id))) + '</h2>' +
          '<p>Số liệu tổng hợp trực tiếp từ dữ liệu bán hàng và tồn kho theo lô (chốt đến ' + App.formatDate(D.AS_OF_DATE) + ').</p>' +
        '</div>' +
        '<div class="segmented" id="dash-quick-range">' +
          '<button type="button" data-days="7">7 ngày</button>' +
          '<button type="button" data-days="30" class="active">30 ngày</button>' +
          '<button type="button" data-days="90">90 ngày</button>' +
        '</div>' +
      '</div>' +
      '<div class="filter-bar">' +
        (isChain
          ? '<div class="form-group"><label class="form-label" for="dash-branch">Phạm vi chi nhánh</label><select class="form-control" id="dash-branch">' + branchOptions + '</select></div>'
          : '') +
        '<div class="form-group"><label class="form-label" for="dash-from">Từ ngày</label><input type="date" class="form-control" id="dash-from" value="' + defaultFrom + '"></div>' +
        '<div class="form-group"><label class="form-label" for="dash-to">Đến ngày</label><input type="date" class="form-control" id="dash-to" value="' + defaultTo + '"></div>' +
        '<div class="form-group"><label class="form-label" for="dash-cat">Nhóm hàng</label><select class="form-control" id="dash-cat">' + catOptions + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="dash-prod">Sản phẩm</label><select class="form-control" id="dash-prod">' + prodOptions + '</select></div>' +
        '<button type="button" class="btn btn-primary" id="dash-apply-btn">Áp dụng bộ lọc</button>' +
      '</div>' +
      '<div id="dash-error-slot"></div>' +
      '<div id="dash-body-slot"></div>';

    var fromEl = document.getElementById('dash-from');
    var toEl = document.getElementById('dash-to');
    var catEl = document.getElementById('dash-cat');
    var prodEl = document.getElementById('dash-prod');
    var branchEl = document.getElementById('dash-branch');

    catEl.addEventListener('change', function () {
      var cid = Number(catEl.value || 0);
      var filtered = cid ? D.products.filter(function (p) { return p.category_id === cid; }) : D.products;
      prodEl.innerHTML = '<option value="">Tất cả sản phẩm</option>' +
        filtered.map(function (p) {
          return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>';
        }).join('');
    });

    document.querySelectorAll('#dash-quick-range button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('#dash-quick-range button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var days = Number(btn.getAttribute('data-days'));
        toEl.value = D.AS_OF_DATE;
        fromEl.value = D.addDays(D.AS_OF_DATE, -(days - 1));
        updateDashboard();
      });
    });

    document.getElementById('dash-apply-btn').addEventListener('click', updateDashboard);

    function formatDeltaHtml(curr, prev) {
      if (prev <= 0) {
        return '<div class="kpi-delta neutral">Chưa có dữ liệu kỳ trước để so sánh</div>';
      }
      var pct = ((curr - prev) / prev) * 100;
      var cls = pct >= 0 ? 'up' : 'down';
      var arrow = pct >= 0 ? '▲' : '▼';
      return '<div class="kpi-delta ' + cls + '">' + arrow + ' ' + App.formatDecimal(Math.abs(pct), 1) + '% so với kỳ trước</div>';
    }

    function updateDashboard() {
      var errSlot = document.getElementById('dash-error-slot');
      var bodySlot = document.getElementById('dash-body-slot');
      var fromDate = fromEl.value;
      var toDate = toEl.value;

      if (!fromDate || !toDate || fromDate > toDate) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var branchId = isChain ? (branchEl.value ? Number(branchEl.value) : null) : ctx.user.branch_id;
      var categoryId = catEl.value ? Number(catEl.value) : null;
      var productId = prodEl.value ? Number(prodEl.value) : null;

      var spanDays = D.diffDays(fromDate, toDate) + 1;
      var prevTo = D.addDays(fromDate, -1);
      var prevFrom = D.addDays(prevTo, -(spanDays - 1));

      var currSales = App.filterSales({
        branchId: branchId, fromDate: fromDate, toDate: toDate, categoryId: categoryId, productId: productId
      });
      var prevSales = App.filterSales({
        branchId: branchId, fromDate: prevFrom, toDate: prevTo, categoryId: categoryId, productId: productId
      });

      var currSum = App.summarizeSales(currSales);
      var prevSum = App.summarizeSales(prevSales);

      var totalStock = D.storage
        .filter(function (s) {
          if (branchId && s.branch_id !== branchId) return false;
          if (productId && s.product_id !== productId) return false;
          if (categoryId) {
            var p = App.getProductById(s.product_id);
            if (!p || p.category_id !== categoryId) return false;
          }
          return true;
        })
        .reduce(function (acc, s) { return acc + s.qty_remaining; }, 0);

      var alerts = App.getInventoryAlerts(branchId);

      if (currSales.length === 0) {
        App.destroyChart('dash-daily-chart');
        App.destroyChart('dash-cat-chart');
        App.destroyChart('dash-branch-chart');
        bodySlot.innerHTML = App.renderEmptyState(
          'Không có dữ liệu bán hàng trong khoảng thời gian đã chọn',
          'Vui lòng mở rộng khoảng thời gian hoặc kiểm tra lại bộ lọc chi nhánh / sản phẩm.'
        );
        return;
      }

      var prodAggMap = {};
      D.products.forEach(function (p) {
        if (categoryId && p.category_id !== categoryId) return;
        if (productId && p.id !== productId) return;
        prodAggMap[p.id] = { product: p, qty: 0, revenue: 0 };
      });
      currSales.forEach(function (r) {
        if (prodAggMap[r.product_id]) {
          prodAggMap[r.product_id].qty += r.quantity;
          prodAggMap[r.product_id].revenue += r.quantity * r.unit_price;
        }
      });
      var prodList = Object.keys(prodAggMap).map(function (k) { return prodAggMap[k]; });
      var topFast = prodList.slice().sort(function (a, b) { return b.qty - a.qty; }).slice(0, 5);
      var topSlow = prodList.slice().sort(function (a, b) { return a.qty - b.qty; }).slice(0, 5);

      var branchAlertCardHtml = '';
      if (isChain) {
        var branchCards = D.branches.map(function (b) {
          var bAlert = App.getInventoryAlerts(b.id);
          return (
            '<div style="padding:10px 14px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
              '<div><div class="fw-600">' + App.escapeHtml(b.name) + '</div><div class="text-muted" style="font-size:12px;">Tồn thấp: ' + bAlert.lowStock.length + ' · Sắp hết hạn: ' + bAlert.nearExpiry.length + '</div></div>' +
              '<span class="status-tag ' + (bAlert.totalCount > 5 ? 'status-danger' : 'status-warning') + '">' + bAlert.totalCount + ' cảnh báo</span>' +
            '</div>'
          );
        }).join('');

        branchAlertCardHtml =
          '<div class="grid-2 mt-16">' +
            '<div class="card">' +
              '<div class="card-header"><h3 class="card-title">Doanh thu theo chi nhánh</h3><span class="card-subtitle">Đơn vị: VNĐ</span></div>' +
              '<div class="chart-box-sm"><canvas id="dash-branch-chart"></canvas></div>' +
            '</div>' +
            '<div class="card">' +
              '<div class="card-header">' +
                '<h3 class="card-title">Cảnh báo toàn chuỗi theo chi nhánh</h3>' +
                '<a href="alerts.html" style="font-size:13px;font-weight:600;">Xem tất cả</a>' +
              '</div>' +
              '<div style="display:grid;gap:8px;">' + branchCards + '</div>' +
            '</div>' +
          '</div>';
      } else {
        var urgentCount = alerts.nearExpiry.filter(function (x) { return x.days_left <= 7; }).length;
        branchAlertCardHtml =
          '<div class="card mt-16">' +
            '<div class="card-header">' +
              '<div><h3 class="card-title">Tóm tắt cảnh báo tồn kho tại chi nhánh</h3><div class="card-subtitle">Chốt đến ' + App.formatDate(D.AS_OF_DATE) + '</div></div>' +
              '<a href="alerts.html" class="btn btn-secondary btn-sm">Mở trang cảnh báo</a>' +
            '</div>' +
            '<div class="kv-grid" style="margin-bottom:0;">' +
              '<div><div class="kv-item-label">Sản phẩm tồn thấp</div><div class="kv-item-value num">' + alerts.lowStock.length + ' sản phẩm</div></div>' +
              '<div><div class="kv-item-label">Lô sắp hết hạn (&le; 30 ngày)</div><div class="kv-item-value num">' + alerts.nearExpiry.length + ' lô (' + urgentCount + ' khẩn cấp)</div></div>' +
            '</div>' +
          '</div>';
      }

      bodySlot.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card" style="border-top:3px solid #0C1B48;"><div class="kpi-label">Doanh thu trong kỳ</div><div class="kpi-value text-accent">' + App.formatVND(currSum.revenue) + '</div>' + formatDeltaHtml(currSum.revenue, prevSum.revenue) + '</div>' +
          '<div class="kpi-card" style="border-top:3px solid #62A7EA;"><div class="kpi-label">Sản lượng bán</div><div class="kpi-value">' + App.formatNumber(currSum.quantity) + '</div>' + formatDeltaHtml(currSum.quantity, prevSum.quantity) + '</div>' +
          '<div class="kpi-card" style="border-top:3px solid var(--success);"><div class="kpi-label">Lợi nhuận gộp</div><div class="kpi-value text-success">' + App.formatVND(currSum.profit) + '</div>' + formatDeltaHtml(currSum.profit, prevSum.profit) + '</div>' +
          '<div class="kpi-card" style="border-top:3px solid #F2EA1E;"><div class="kpi-label">Tổng tồn kho hiện tại</div><div class="kpi-value">' + App.formatNumber(totalStock) + '</div><div class="kpi-delta neutral">Đơn vị lưu kho theo lô</div></div>' +
          '<div class="kpi-card" style="border-top:3px solid ' + (alerts.totalCount > 0 ? 'var(--danger)' : '#62A7EA') + ';"><div class="kpi-label">Cảnh báo tồn kho</div><div class="kpi-value ' + (alerts.totalCount > 0 ? 'text-danger' : '') + '">' + alerts.totalCount + '</div><div class="kpi-delta ' + (alerts.totalCount > 0 ? 'down' : 'up') + '">Tồn thấp: ' + alerts.lowStock.length + ' · Cận hạn: ' + alerts.nearExpiry.length + '</div></div>' +
        '</div>' +
        '<div class="grid-chart-main">' +
          '<div class="card">' +
            '<div class="card-header"><h3 class="card-title">Doanh thu theo ngày</h3><span class="card-subtitle">' + App.formatDate(fromDate) + ' – ' + App.formatDate(toDate) + '</span></div>' +
            '<div class="chart-box"><canvas id="dash-daily-chart"></canvas></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-header"><h3 class="card-title">Cơ cấu doanh thu theo nhóm hàng</h3></div>' +
            '<div class="chart-box"><canvas id="dash-cat-chart"></canvas></div>' +
          '</div>' +
        '</div>' +
        branchAlertCardHtml +
        '<div class="grid-2 mt-16">' +
          '<div class="card">' +
            '<div class="card-header"><h3 class="card-title">Top 5 sản phẩm bán chạy</h3><span class="card-subtitle">Bấm dòng để xem lô tồn kho</span></div>' +
            '<div class="table-responsive"><table class="data-table" style="min-width:420px;"><thead><tr><th>Sản phẩm</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th></tr></thead><tbody>' +
            topFast.map(function (it) {
              return '<tr class="row-clickable dash-prod-row" data-pid="' + it.product.id + '"><td><div class="fw-600">' + App.escapeHtml(it.product.name) + '</div><div class="text-muted num" style="font-size:12px;">' + App.escapeHtml(it.product.code) + '</div></td><td class="text-right num">' + App.formatNumber(it.qty) + '</td><td class="text-right num">' + App.formatVND(it.revenue) + '</td></tr>';
            }).join('') +
            '</tbody></table></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-header"><h3 class="card-title">Top 5 sản phẩm bán chậm</h3><span class="card-subtitle">Bấm dòng để xem lô tồn kho</span></div>' +
            '<div class="table-responsive"><table class="data-table" style="min-width:420px;"><thead><tr><th>Sản phẩm</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th></tr></thead><tbody>' +
            topSlow.map(function (it) {
              return '<tr class="row-clickable dash-prod-row" data-pid="' + it.product.id + '"><td><div class="fw-600">' + App.escapeHtml(it.product.name) + '</div><div class="text-muted num" style="font-size:12px;">' + App.escapeHtml(it.product.code) + '</div></td><td class="text-right num">' + App.formatNumber(it.qty) + '</td><td class="text-right num">' + App.formatVND(it.revenue) + '</td></tr>';
            }).join('') +
            '</tbody></table></div>' +
          '</div>' +
        '</div>';

      document.querySelectorAll('.dash-prod-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openProductStockDrawer(Number(tr.getAttribute('data-pid')), branchId, isChain);
        });
      });

      var dailyMap = {};
      currSales.forEach(function (r) {
        dailyMap[r.sale_date] = (dailyMap[r.sale_date] || 0) + (r.quantity * r.unit_price);
      });
      var dailyDates = Object.keys(dailyMap).sort();
      App.renderChart('dash-daily-chart', function (colors) {
        return {
          type: 'line',
          data: {
            labels: dailyDates.map(function (d) { return d.slice(5); }),
            datasets: [{
              label: 'Doanh thu (₫)',
              data: dailyDates.map(function (d) { return dailyMap[d]; }),
              borderColor: colors.isDark ? '#62A7EA' : '#0C1B48',
              backgroundColor: colors.isDark ? 'rgba(98, 167, 234, 0.2)' : 'rgba(98, 167, 234, 0.22)',
              pointBackgroundColor: '#F2EA1E',
              pointBorderColor: '#0C1B48',
              borderWidth: 2.2,
              fill: true,
              tension: 0.25,
              pointRadius: dailyDates.length > 35 ? 1 : 2.5
            }]
          },
          options: {
            plugins: {
              legend: { labels: { color: colors.text } },
              tooltip: {
                callbacks: {
                  label: function (context) {
                    return 'Doanh thu: ' + App.formatVND(context.parsed.y);
                  }
                }
              }
            },
            scales: {
              x: { ticks: { color: colors.text, maxTicksLimit: 10 }, grid: { color: colors.grid } },
              y: {
                ticks: {
                  color: colors.text,
                  callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; }
                },
                grid: { color: colors.grid }
              }
            }
          }
        };
      });

      var catMap = {};
      D.categories.forEach(function (c) { catMap[c.id] = 0; });
      currSales.forEach(function (r) {
        var p = App.getProductById(r.product_id);
        if (p) catMap[p.category_id] += r.quantity * r.unit_price;
      });
      App.renderChart('dash-cat-chart', function (colors) {
        return {
          type: 'doughnut',
          data: {
            labels: D.categories.map(function (c) { return c.name; }),
            datasets: [{
              data: D.categories.map(function (c) { return catMap[c.id]; }),
              backgroundColor: colors.palette,
              borderWidth: 1.5,
              borderColor: colors.isDark ? '#0C1B48' : '#ffffff'
            }]
          },
          options: {
            plugins: {
              legend: { position: 'bottom', labels: { color: colors.text, boxWidth: 12, padding: 12 } },
              tooltip: {
                callbacks: {
                  label: function (context) {
                    return context.label + ': ' + App.formatVND(context.parsed);
                  }
                }
              }
            }
          }
        };
      });

      if (isChain) {
        var branchRev = D.branches.map(function (b) {
          var rows = App.filterSales({ branchId: b.id, fromDate: fromDate, toDate: toDate, categoryId: categoryId, productId: productId });
          return App.summarizeSales(rows).revenue;
        });
        App.renderChart('dash-branch-chart', function (colors) {
          return {
            type: 'bar',
            data: {
              labels: D.branches.map(function (b) { return b.name.replace('Chi nhánh ', 'CN '); }),
              datasets: [{
                label: 'Doanh thu (₫)',
                data: branchRev,
                backgroundColor: colors.palette[0],
                borderRadius: 5,
                maxBarThickness: 44
              }]
            },
            options: {
              plugins: {
                legend: { display: false },
                tooltip: {
                  callbacks: {
                    label: function (context) { return 'Doanh thu: ' + App.formatVND(context.parsed.y); }
                  }
                }
              },
              scales: {
                x: { ticks: { color: colors.text }, grid: { display: false } },
                y: {
                  ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } },
                  grid: { color: colors.grid }
                }
              }
            }
          };
        });
      }
    }

    updateDashboard();
  }

  // =========================================================================
  // 2. CẢNH BÁO TỒN KHO DÙNG CHUNG (Tabs + Search + Pagination + Detail Drawer)
  // =========================================================================
  function renderAlertsPage(ctx, mode) {
    var isChain = mode === 'chain';
    var state = { activeTab: 'LOW_STOCK', pageLow: 1, pageExp: 1 };

    var branchOpts = '<option value="">Tất cả chi nhánh</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div>' +
          '<h2>' + (isChain ? 'Cảnh báo tồn kho toàn chuỗi' : 'Cảnh báo tồn kho chi nhánh') + '</h2>' +
          '<p>Theo dõi sản phẩm dưới định mức tối thiểu và các lô hàng sắp hết hạn trong vòng 30 ngày (tính đến ' + App.formatDate(D.AS_OF_DATE) + ').</p>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-grid" id="alerts-kpi-grid"></div>' +
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="alert-search">Tìm kiếm</label><input type="text" class="form-control" id="alert-search" placeholder="Mã SP, tên sản phẩm hoặc mã lô..."></div>' +
        (isChain
          ? '<div class="form-group"><label class="form-label" for="alert-branch-filter">Chi nhánh</label><select class="form-control" id="alert-branch-filter">' + branchOpts + '</select></div>'
          : '') +
        '<div class="form-group"><label class="form-label" for="alert-severity-filter">Mức độ ưu tiên</label>' +
          '<select class="form-control" id="alert-severity-filter">' +
            '<option value="ALL">Tất cả mức độ</option>' +
            '<option value="CRITICAL">Chỉ khẩn cấp</option>' +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div class="card" id="alerts-card-slot"></div>';

    var searchEl = document.getElementById('alert-search');
    var sevEl = document.getElementById('alert-severity-filter');
    var branchEl = document.getElementById('alert-branch-filter');

    searchEl.addEventListener('input', function () {
      state.pageLow = 1;
      state.pageExp = 1;
      drawAlerts();
    });
    sevEl.addEventListener('change', function () {
      state.pageLow = 1;
      state.pageExp = 1;
      drawAlerts();
    });
    if (branchEl) {
      branchEl.addEventListener('change', function () {
        state.pageLow = 1;
        state.pageExp = 1;
        drawAlerts();
      });
    }

    function openLowStockDrawer(item) {
      var prod = App.getProductById(item.product_id);
      var pct = item.min_stock > 0 ? Math.round((item.qty_remaining / item.min_stock) * 100) : 0;
      var critical = item.qty_remaining <= item.min_stock * 0.5;
      App.openDrawer({
        title: item.product_name,
        subtitle: 'Cảnh báo tồn kho thấp · ' + item.branch_name,
        bodyHtml:
          '<div class="kv-grid">' +
            '<div><div class="kv-item-label">Chi nhánh</div><div class="kv-item-value">' + App.escapeHtml(item.branch_name) + '</div></div>' +
            '<div><div class="kv-item-label">Địa chỉ</div><div class="kv-item-value">' + App.escapeHtml(App.getBranchAddress(item.branch_id)) + '</div></div>' +
            '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(item.product_code) + '</div></div>' +
            '<div><div class="kv-item-label">Nhóm hàng</div><div class="kv-item-value">' + App.escapeHtml(App.getCategoryName(item.category_id)) + '</div></div>' +
            '<div><div class="kv-item-label">Tồn kho hiện tại</div><div class="kv-item-value num">' + App.formatNumber(item.qty_remaining) + ' ' + App.escapeHtml(item.unit) + ' (' + pct + '% định mức)</div></div>' +
            '<div><div class="kv-item-label">Định mức tối thiểu</div><div class="kv-item-value num">' + App.formatNumber(item.min_stock) + ' ' + App.escapeHtml(item.unit) + '</div></div>' +
            '<div><div class="kv-item-label">Số lượng thiếu hụt</div><div class="kv-item-value num text-danger">-' + App.formatNumber(item.shortage) + ' ' + App.escapeHtml(item.unit) + '</div></div>' +
            '<div><div class="kv-item-label">Mức độ cảnh báo</div><div class="kv-item-value"><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + (critical ? 'Khẩn cấp' : 'Cần bổ sung') + '</span></div></div>' +
          '</div>' +
          '<div class="alert-banner ' + (critical ? 'error' : 'warning') + '" style="margin-bottom:0;">' +
            '<div><strong>Khuyến nghị xử lý:</strong> Cần nhập bổ sung tối thiểu <strong>' + App.formatNumber(item.shortage) + ' ' + App.escapeHtml(item.unit) + '</strong>' +
            (prod ? ' (giá vốn tham khảo ' + App.formatVND(prod.cost_price) + '/' + App.escapeHtml(item.unit) + ')' : '') +
            ' hoặc kiểm tra đề xuất nhập hàng AI mới nhất.</div>' +
          '</div>'
      });
    }

    function openNearExpiryDrawer(lot) {
      var critical = lot.days_left <= 7;
      App.openDrawer({
        title: lot.product_name,
        subtitle: 'Cảnh báo lô hàng sắp hết hạn · Lô ' + lot.lot_code,
        bodyHtml:
          '<div class="kv-grid">' +
            '<div><div class="kv-item-label">Chi nhánh</div><div class="kv-item-value">' + App.escapeHtml(lot.branch_name) + '</div></div>' +
            '<div><div class="kv-item-label">Địa chỉ</div><div class="kv-item-value">' + App.escapeHtml(App.getBranchAddress(lot.branch_id)) + '</div></div>' +
            '<div><div class="kv-item-label">Mã lô hàng</div><div class="kv-item-value num">' + App.escapeHtml(lot.lot_code) + '</div></div>' +
            '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(lot.product_code) + '</div></div>' +
            '<div><div class="kv-item-label">Ngày nhập kho</div><div class="kv-item-value num">' + App.formatDate(lot.import_date) + '</div></div>' +
            '<div><div class="kv-item-label">Hạn sử dụng</div><div class="kv-item-value num">' + App.formatDate(lot.expiry_date) + '</div></div>' +
            '<div><div class="kv-item-label">Số lượng còn trong lô</div><div class="kv-item-value num">' + App.formatNumber(lot.qty_remaining) + '</div></div>' +
            '<div><div class="kv-item-label">Thời gian còn lại</div><div class="kv-item-value"><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + lot.days_left + ' ngày (' + (critical ? 'Khẩn cấp' : 'Sắp hết hạn') + ')</span></div></div>' +
          '</div>' +
          '<div class="alert-banner ' + (critical ? 'error' : 'warning') + '" style="margin-bottom:0;">' +
            '<div><strong>Khuyến nghị xử lý:</strong> ' +
            (critical
              ? 'Lô hàng còn dưới 7 ngày sử dụng. Hệ thống tự động loại trừ khỏi tồn khả dụng khi tính đề xuất nhập hàng; cần ưu tiên đẩy bán nhanh hoặc xử lý tiêu hủy theo quy định.'
              : 'Lô hàng còn từ 8–30 ngày sử dụng. Ưu tiên xuất bán theo nguyên tắc FEFO (hết hạn trước xuất trước).') +
            '</div>' +
          '</div>'
      });
    }

    function drawAlerts() {
      var bId = isChain && branchEl && branchEl.value ? Number(branchEl.value) : (isChain ? null : ctx.user.branch_id);
      var q = searchEl.value.trim().toLowerCase();
      var sev = sevEl.value;

      var raw = App.getInventoryAlerts(bId);
      var urgentExpiryCount = raw.nearExpiry.filter(function (x) { return x.days_left <= 7; }).length;

      document.getElementById('alerts-kpi-grid').innerHTML =
        '<div class="kpi-card"><div class="kpi-label">Tổng cảnh báo phạm vi</div><div class="kpi-value">' + raw.totalCount + '</div><div class="kpi-delta neutral">' + (isChain ? (bId ? App.getBranchName(bId) : 'Toàn chuỗi') : App.getBranchName(bId)) + '</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Sản phẩm tồn kho thấp</div><div class="kpi-value">' + raw.lowStock.length + '</div><div class="kpi-delta neutral">Dưới ngưỡng tối thiểu</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Lô sắp hết hạn (&le; 30 ngày)</div><div class="kpi-value">' + raw.nearExpiry.length + '</div><div class="kpi-delta neutral">Theo dõi xuất kho FEFO</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Cận hạn khẩn cấp (&le; 7 ngày)</div><div class="kpi-value text-danger">' + urgentExpiryCount + '</div><div class="kpi-delta ' + (urgentExpiryCount > 0 ? 'down' : 'up') + '">Ưu tiên xử lý ngay</div></div>';

      var lowList = raw.lowStock.filter(function (item) {
        if (sev === 'CRITICAL' && item.qty_remaining > item.min_stock * 0.5) return false;
        if (q) {
          var hay = (item.product_code + ' ' + item.product_name + ' ' + item.branch_name).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var expList = raw.nearExpiry.filter(function (lot) {
        if (sev === 'CRITICAL' && lot.days_left > 7) return false;
        if (q) {
          var hay = (lot.product_code + ' ' + lot.product_name + ' ' + lot.lot_code + ' ' + lot.branch_name).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var tabBarHtml =
        '<div class="tabs-bar">' +
          '<button type="button" class="tab-btn' + (state.activeTab === 'LOW_STOCK' ? ' active' : '') + '" data-alert-tab="LOW_STOCK">Tồn kho thấp (' + lowList.length + ')</button>' +
          '<button type="button" class="tab-btn' + (state.activeTab === 'NEAR_EXPIRY' ? ' active' : '') + '" data-alert-tab="NEAR_EXPIRY">Lô sắp hết hạn &le; 30 ngày (' + expList.length + ')</button>' +
        '</div>';

      var contentHtml = '';
      if (state.activeTab === 'LOW_STOCK') {
        if (lowList.length === 0) {
          contentHtml = App.renderEmptyState('Không có cảnh báo tồn kho thấp phù hợp', 'Các sản phẩm khớp bộ lọc hiện đều đạt mức tồn kho tối thiểu.');
        } else {
          var pagedLow = App.paginateList(lowList, state.pageLow, 8);
          state.pageLow = pagedLow.page;
          contentHtml =
            '<div class="table-responsive"><table class="data-table"><thead><tr>' +
              (isChain ? '<th>Chi nhánh</th>' : '') +
              '<th>Mã SP</th><th>Tên sản phẩm</th><th>ĐVT</th><th class="text-right">Còn lại</th><th class="text-right">Tối thiểu</th><th class="text-right">Thiếu hụt</th><th>Mức độ</th><th class="text-right">Chi tiết</th>' +
            '</tr></thead><tbody>' +
            pagedLow.rows.map(function (item, idx) {
              var critical = item.qty_remaining <= item.min_stock * 0.5;
              return '<tr class="row-clickable alert-low-row" data-idx="' + idx + '">' +
                (isChain ? '<td>' + App.escapeHtml(item.branch_name) + '</td>' : '') +
                '<td class="num">' + App.escapeHtml(item.product_code) + '</td>' +
                '<td class="fw-600">' + App.escapeHtml(item.product_name) + '</td>' +
                '<td>' + App.escapeHtml(item.unit) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(item.qty_remaining) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(item.min_stock) + '</td>' +
                '<td class="text-right num fw-600 text-danger">-' + App.formatNumber(item.shortage) + '</td>' +
                '<td><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + (critical ? 'Khẩn cấp' : 'Tồn thấp') + '</span></td>' +
                '<td class="text-right"><button type="button" class="btn btn-secondary btn-sm">Xem</button></td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>' +
            App.renderPagination(pagedLow, 'alerts-low');
        }
      } else {
        if (expList.length === 0) {
          contentHtml = App.renderEmptyState('Không có lô hàng sắp hết hạn phù hợp', 'Không ghi nhận lô hàng cận hạn nào khớp điều kiện lọc.');
        } else {
          var pagedExp = App.paginateList(expList, state.pageExp, 8);
          state.pageExp = pagedExp.page;
          contentHtml =
            '<div class="table-responsive"><table class="data-table"><thead><tr>' +
              (isChain ? '<th>Chi nhánh</th>' : '') +
              '<th>Sản phẩm</th><th>Mã lô</th><th>Hạn sử dụng</th><th class="text-right">SL còn</th><th class="text-right">Số ngày còn</th><th>Mức độ</th><th class="text-right">Chi tiết</th>' +
            '</tr></thead><tbody>' +
            pagedExp.rows.map(function (lot, idx) {
              var critical = lot.days_left <= 7;
              return '<tr class="row-clickable alert-exp-row" data-idx="' + idx + '">' +
                (isChain ? '<td>' + App.escapeHtml(lot.branch_name) + '</td>' : '') +
                '<td class="fw-600">' + App.escapeHtml(lot.product_name) + '</td>' +
                '<td class="num">' + App.escapeHtml(lot.lot_code) + '</td>' +
                '<td class="num">' + App.formatDate(lot.expiry_date) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(lot.qty_remaining) + '</td>' +
                '<td class="text-right num fw-600">' + lot.days_left + ' ngày</td>' +
                '<td><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + (critical ? 'Khẩn cấp' : 'Sắp hết hạn') + '</span></td>' +
                '<td class="text-right"><button type="button" class="btn btn-secondary btn-sm">Xem</button></td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>' +
            App.renderPagination(pagedExp, 'alerts-exp');
        }
      }

      document.getElementById('alerts-card-slot').innerHTML = tabBarHtml + contentHtml;

      document.querySelectorAll('[data-alert-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.activeTab = btn.getAttribute('data-alert-tab');
          drawAlerts();
        });
      });

      if (state.activeTab === 'LOW_STOCK' && lowList.length > 0) {
        var curLowRows = App.paginateList(lowList, state.pageLow, 8).rows;
        document.querySelectorAll('.alert-low-row').forEach(function (tr) {
          tr.addEventListener('click', function () {
            openLowStockDrawer(curLowRows[Number(tr.getAttribute('data-idx'))]);
          });
        });
        App.bindPagination('alerts-low', function (next) {
          state.pageLow = next;
          drawAlerts();
        });
      }

      if (state.activeTab === 'NEAR_EXPIRY' && expList.length > 0) {
        var curExpRows = App.paginateList(expList, state.pageExp, 8).rows;
        document.querySelectorAll('.alert-exp-row').forEach(function (tr) {
          tr.addEventListener('click', function () {
            openNearExpiryDrawer(curExpRows[Number(tr.getAttribute('data-idx'))]);
          });
        });
        App.bindPagination('alerts-exp', function (next) {
          state.pageExp = next;
          drawAlerts();
        });
      }
    }

    drawAlerts();
  }

  // =========================================================================
  // 3. THEO DÕI TỒN KHO (2 Cấp: Danh sách sản phẩm -> Drawer chi tiết lô)
  // =========================================================================
  function renderInventoryPage(ctx, mode) {
    var isChain = mode === 'chain';
    var state = { viewMode: isChain ? 'AGGREGATE' : 'SINGLE', page: 1 };

    var catOpts = '<option value="">Tất cả nhóm hàng</option>' +
      D.categories.map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');
    var branchOpts = D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div>' +
          '<h2>' + (isChain ? 'Tồn kho toàn chuỗi (Chỉ xem)' : 'Theo dõi tồn kho chi nhánh') + '</h2>' +
          '<p>Danh sách tồn kho theo sản phẩm. Chọn một dòng để mở chi tiết từng lô nhập và hạn sử dụng.</p>' +
        '</div>' +
        (isChain
          ? '<div class="segmented" id="inv-mode-toggle">' +
              '<button type="button" data-mode="AGGREGATE" class="active">Tổng hợp toàn chuỗi</button>' +
              '<button type="button" data-mode="SINGLE">Theo từng chi nhánh</button>' +
            '</div>'
          : '') +
      '</div>' +
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="inv-search">Tìm kiếm sản phẩm</label><input type="text" class="form-control" id="inv-search" placeholder="Nhập mã SP hoặc tên sản phẩm..."></div>' +
        (isChain
          ? '<div class="form-group hidden" id="inv-branch-group"><label class="form-label" for="inv-branch">Chọn chi nhánh</label><select class="form-control" id="inv-branch">' + branchOpts + '</select></div>'
          : '') +
        '<div class="form-group"><label class="form-label" for="inv-cat">Nhóm hàng</label><select class="form-control" id="inv-cat">' + catOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="inv-status">Trạng thái tồn</label>' +
          '<select class="form-control" id="inv-status">' +
            '<option value="">Tất cả</option>' +
            '<option value="LOW">Dưới định mức (Tồn thấp)</option>' +
            '<option value="OK">Đủ hàng</option>' +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div id="inv-body"></div>';

    var searchEl = document.getElementById('inv-search');
    var catEl = document.getElementById('inv-cat');
    var statusEl = document.getElementById('inv-status');
    var branchEl = document.getElementById('inv-branch');

    if (isChain) {
      document.querySelectorAll('#inv-mode-toggle button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          document.querySelectorAll('#inv-mode-toggle button').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          state.viewMode = btn.getAttribute('data-mode');
          state.page = 1;
          document.getElementById('inv-branch-group').classList.toggle('hidden', state.viewMode === 'AGGREGATE');
          drawInventory();
        });
      });
      branchEl.addEventListener('change', function () { state.page = 1; drawInventory(); });
    }

    searchEl.addEventListener('input', function () { state.page = 1; drawInventory(); });
    catEl.addEventListener('change', function () { state.page = 1; drawInventory(); });
    statusEl.addEventListener('change', function () { state.page = 1; drawInventory(); });

    function drawInventory() {
      var q = searchEl.value.trim().toLowerCase();
      var cid = catEl.value ? Number(catEl.value) : null;
      var statusFilter = statusEl.value;
      var targetBranchId = isChain
        ? (state.viewMode === 'SINGLE' ? Number(branchEl.value) : null)
        : ctx.user.branch_id;

      var items = D.products.map(function (p) {
        var prodLots = D.storage.filter(function (s) {
          if (targetBranchId && s.branch_id !== targetBranchId) return false;
          return s.product_id === p.id;
        });
        var totalQty = prodLots.reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);
        var perBranch = D.branches.map(function (b) {
          var qty = D.storage
            .filter(function (s) { return s.branch_id === b.id && s.product_id === p.id; })
            .reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);
          return { branch_id: b.id, qty: qty, isLow: qty < p.min_stock };
        });

        var isLow = (isChain && state.viewMode === 'AGGREGATE')
          ? perBranch.some(function (x) { return x.isLow; })
          : totalQty < p.min_stock;

        return {
          product: p,
          totalQty: totalQty,
          lotCount: prodLots.length,
          perBranch: perBranch,
          isLow: isLow
        };
      }).filter(function (row) {
        if (cid && row.product.category_id !== cid) return false;
        if (statusFilter === 'LOW' && !row.isLow) return false;
        if (statusFilter === 'OK' && row.isLow) return false;
        if (q) {
          var hay = (row.product.code + ' ' + row.product.name).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var bodyEl = document.getElementById('inv-body');
      if (items.length === 0) {
        bodyEl.innerHTML = App.renderEmptyState('Không có dữ liệu tồn kho phù hợp bộ lọc', 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.');
        return;
      }

      var sumUnits = items.reduce(function (s, x) { return s + x.totalQty; }, 0);
      var lowCount = items.filter(function (x) { return x.isLow; }).length;
      var paged = App.paginateList(items, state.page, 8);
      state.page = paged.page;

      var headHtml = '<tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Nhóm hàng</th><th>ĐVT</th>';
      if (isChain && state.viewMode === 'AGGREGATE') {
        D.branches.forEach(function (b) {
          headHtml += '<th class="text-right">' + App.escapeHtml(b.name.replace('Chi nhánh ', 'CN ')) + '</th>';
        });
        headHtml += '<th class="text-right">Tổng tồn</th>';
      } else {
        headHtml += '<th class="text-right">Tổng tồn</th><th class="text-right">Tồn tối thiểu</th><th>Trạng thái</th>';
      }
      headHtml += '<th class="text-right">Chi tiết lô</th></tr>';

      var rowsHtml = paged.rows.map(function (it) {
        var p = it.product;
        var row = '<tr class="row-clickable inv-prod-row" data-pid="' + p.id + '">' +
          '<td class="num">' + App.escapeHtml(p.code) + '</td>' +
          '<td class="fw-600">' + App.escapeHtml(p.name) + '</td>' +
          '<td>' + App.escapeHtml(App.getCategoryName(p.category_id)) + '</td>' +
          '<td>' + App.escapeHtml(p.unit) + '</td>';

        if (isChain && state.viewMode === 'AGGREGATE') {
          it.perBranch.forEach(function (b) {
            row += '<td class="text-right num' + (b.isLow ? ' text-danger fw-600' : '') + '">' + App.formatNumber(b.qty) + '</td>';
          });
          row += '<td class="text-right num fw-700">' + App.formatNumber(it.totalQty) + '</td>';
        } else {
          row += '<td class="text-right num fw-600">' + App.formatNumber(it.totalQty) + '</td>' +
            '<td class="text-right num">' + App.formatNumber(p.min_stock) + '</td>' +
            '<td><span class="status-tag ' + (it.isLow ? 'status-danger' : 'status-success') + '">' + (it.isLow ? 'Tồn thấp' : 'Đủ hàng') + '</span></td>';
        }

        row += '<td class="text-right"><button type="button" class="btn btn-secondary btn-sm">Xem lô (' + it.lotCount + ')</button></td></tr>';
        return row;
      }).join('');

      bodyEl.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm khớp bộ lọc</div><div class="kpi-value">' + items.length + '</div><div class="kpi-delta neutral">Trong tổng ' + D.products.length + ' sản phẩm</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng số lượng tồn kho</div><div class="kpi-value">' + App.formatNumber(sumUnits) + '</div><div class="kpi-delta neutral">' + (targetBranchId ? App.getBranchName(targetBranchId) : 'Toàn chuỗi') + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm có cảnh báo tồn thấp</div><div class="kpi-value">' + lowCount + '</div><div class="kpi-delta ' + (lowCount > 0 ? 'down' : 'up') + '">Bấm từng dòng để xem chi tiết lô</div></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Danh sách tồn kho theo sản phẩm</h3><span class="card-subtitle">Bấm dòng bất kỳ để mở Drawer chi tiết từng lô</span></div>' +
          '<div class="table-responsive"><table class="data-table"><thead>' + headHtml + '</thead><tbody>' + rowsHtml + '</tbody></table></div>' +
          App.renderPagination(paged, 'inv-list') +
        '</div>';

      document.querySelectorAll('.inv-prod-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openProductStockDrawer(Number(tr.getAttribute('data-pid')), targetBranchId, isChain);
        });
      });

      App.bindPagination('inv-list', function (next) {
        state.page = next;
        drawInventory();
      });
    }

    drawInventory();
  }

  // =========================================================================
  // 4. IMPORT DỮ LIỆU (5-Step Stepper + Tabs Hợp lệ / Lỗi + Pagination)
  // =========================================================================
  function renderImportPage(ctx, importType) {
    var isStorage = importType === 'STORAGE';
    var requiredCols = isStorage
      ? ['product_code', 'lot_code', 'import_date (YYYY-MM-DD)', 'expiry_date (YYYY-MM-DD)', 'qty_remaining']
      : ['product_code', 'sale_date (YYYY-MM-DD)', 'quantity', 'unit_price', 'unit_cost'];

    var state = {
      step: 1,
      asOfDate: D.AS_OF_DATE,
      selectedFile: null,
      validationResult: null,
      previewTab: 'VALID',
      pageValid: 1,
      pageErr: 1,
      confirmedRecord: null
    };

    function renderStepperHtml(currentStep) {
      var steps = [
        '1. Chọn file',
        '2. Kiểm tra dữ liệu',
        '3. Kết quả',
        '4. Xem trước & Lỗi',
        '5. Xác nhận'
      ];
      return (
        '<div class="stepper-bar">' +
          steps.map(function (label, idx) {
            var num = idx + 1;
            var cls = num < currentStep ? 'done' : (num === currentStep ? 'active' : '');
            return '<div class="step-node ' + cls + '"><span class="step-num">' + (num < currentStep ? '✓' : num) + '</span><span>' + label + '</span></div>';
          }).join('') +
        '</div>'
      );
    }

    function runMockValidation(fileName, rawText) {
      var errors = [];
      var validRows = [];
      var duplicateRows = 0;

      if (rawText && fileName.toLowerCase().endsWith('.csv')) {
        var lines = rawText.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
        if (lines.length <= 1) {
          errors.push({ row_no: 1, reason: 'Tệp CSV không có dòng dữ liệu nào ngoài tiêu đề' });
        } else {
          var seenKeys = {};
          for (var i = 1; i < lines.length; i++) {
            var cols = lines[i].split(',').map(function (c) { return c.trim(); });
            var code = cols[0] || '';
            var prod = D.products.find(function (p) { return p.code === code; });
            if (!prod) {
              errors.push({ row_no: i + 1, reason: 'Mã sản phẩm "' + code + '" không tồn tại' });
              continue;
            }
            if (isStorage) {
              var lotCode = cols[1] || '';
              var impDate = cols[2] || '';
              var expDate = cols[3] || '';
              var qty = Number(cols[4]);
              if (!lotCode || !impDate || !expDate || isNaN(qty) || qty <= 0) {
                errors.push({ row_no: i + 1, reason: 'Thiếu thông tin lô hoặc số lượng nhập không hợp lệ' });
                continue;
              }
              if (expDate < impDate) {
                errors.push({ row_no: i + 1, reason: 'Hạn sử dụng nhỏ hơn ngày nhập kho' });
                continue;
              }
              var k = code + '|' + lotCode;
              if (seenKeys[k]) { duplicateRows++; continue; }
              seenKeys[k] = true;
              validRows.push({ code: code, name: prod.name, col2: lotCode, col3: impDate, col4: expDate, col5: qty });
            } else {
              var saleDate = cols[1] || '';
              var sqty = Number(cols[2]);
              var uprice = Number(cols[3]);
              var ucost = Number(cols[4]);
              if (!saleDate || isNaN(sqty) || sqty <= 0 || isNaN(uprice) || uprice <= 0) {
                errors.push({ row_no: i + 1, reason: 'Ngày bán, số lượng hoặc đơn giá không hợp lệ' });
                continue;
              }
              var sk = code + '|' + saleDate;
              if (seenKeys[sk]) { duplicateRows++; continue; }
              seenKeys[sk] = true;
              validRows.push({ code: code, name: prod.name, col2: saleDate, col3: sqty, col4: uprice, col5: isNaN(ucost) ? prod.cost_price : ucost });
            }
          }
        }
        return {
          file_name: fileName,
          total_rows: Math.max(0, lines.length - 1),
          valid_rows: validRows,
          error_rows: errors,
          duplicate_rows: duplicateRows
        };
      }

      if (isStorage) {
        validRows = [
          { code: 'SP001', name: 'Nước suối Lavie 500ml (Thùng 24)', col2: 'LO-SP001-NEW01', col3: '2026-11-25', col4: '2027-06-30', col5: 40 },
          { code: 'SP004', name: 'Thịt ba rọi heo CP 500g', col2: 'LO-SP004-NEW02', col3: '2026-11-25', col4: '2026-12-20', col5: 25 },
          { code: 'SP006', name: 'Sữa tươi Vinamilk 100% ít đường', col2: 'LO-SP006-NEW03', col3: '2026-11-25', col4: '2027-01-28', col5: 36 }
        ];
        errors = [
          { row_no: 4, reason: 'Hạn sử dụng (2026-11-10) nhỏ hơn ngày nhập kho (2026-11-25)' },
          { row_no: 6, reason: 'Mã sản phẩm SP888 không tồn tại trong danh mục' }
        ];
        duplicateRows = 1;
      } else {
        validRows = [
          { code: 'SP001', name: 'Nước suối Lavie 500ml (Thùng 24)', col2: '2026-11-25', col3: 18, col4: 95000, col5: 68000 },
          { code: 'SP003', name: 'Cà phê sữa Highlands lon', col2: '2026-11-25', col3: 14, col4: 72000, col5: 52000 },
          { code: 'SP006', name: 'Sữa tươi Vinamilk 100% ít đường', col2: '2026-11-25', col3: 22, col4: 35000, col5: 26000 }
        ];
        errors = [
          { row_no: 5, reason: 'Số lượng bán (-3) phải là số nguyên dương' }
        ];
        duplicateRows = 1;
      }

      return {
        file_name: fileName,
        total_rows: validRows.length + errors.length + duplicateRows,
        valid_rows: validRows,
        error_rows: errors,
        duplicate_rows: duplicateRows
      };
    }

    function render() {
      var stageHtml = '';

      if (state.step === 1) {
        stageHtml =
          '<div class="card">' +
            '<div class="card-header"><h3 class="card-title">Bước 1: Chọn tệp dữ liệu và ngày chốt</h3></div>' +
            '<div class="alert-banner info mb-16">' +
              '<div><strong>Các cột bắt buộc trong file ' + importType + ':</strong> <span class="num">' + requiredCols.join(', ') + '</span></div>' +
            '</div>' +
            '<div class="filter-bar" style="padding:0;border:none;margin-bottom:12px;">' +
              '<div class="form-group"><label class="form-label" for="imp-as-of">Ngày chốt dữ liệu (as_of_date)</label><input type="date" id="imp-as-of" class="form-control" value="' + App.escapeHtml(state.asOfDate) + '"></div>' +
              '<div class="form-group grow"><label class="form-label" for="imp-file-input">Chọn file CSV hoặc Excel (.csv, .xlsx, .xls)</label><input type="file" id="imp-file-input" class="form-control" style="padding-top:6px;"></div>' +
              '<button type="button" class="btn btn-primary" id="imp-check-btn">Tải lên và kiểm tra</button>' +
              '<button type="button" class="btn btn-secondary" id="imp-sample-btn">Dùng file mẫu kiểm thử</button>' +
            '</div>' +
            '<div id="imp-error-slot"></div>' +
          '</div>';
      } else if (state.step === 2) {
        stageHtml =
          '<div class="card">' +
            '<div class="skeleton-block">Đang phân tích cấu trúc và kiểm tra tính hợp lệ của tệp dữ liệu...</div>' +
          '</div>';
      } else if (state.step === 4 && state.validationResult) {
        var res = state.validationResult;
        var status = res.valid_rows.length === 0 ? 'Thất bại' : (res.error_rows.length > 0 ? 'Một phần' : 'Thành công');

        var tabBar =
          '<div class="tabs-bar">' +
            '<button type="button" class="tab-btn' + (state.previewTab === 'VALID' ? ' active' : '') + '" data-imp-tab="VALID">Dữ liệu hợp lệ (' + res.valid_rows.length + ')</button>' +
            '<button type="button" class="tab-btn' + (state.previewTab === 'ERRORS' ? ' active' : '') + '" data-imp-tab="ERRORS">Danh sách lỗi (' + res.error_rows.length + ')</button>' +
          '</div>';

        var tabBody = '';
        if (state.previewTab === 'VALID') {
          if (res.valid_rows.length === 0) {
            tabBody = App.renderEmptyState('Không có dòng dữ liệu hợp lệ để import');
          } else {
            var pagedValid = App.paginateList(res.valid_rows, state.pageValid, 6);
            state.pageValid = pagedValid.page;
            var previewHead = isStorage
              ? '<tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Mã lô</th><th>Ngày nhập</th><th>Hạn sử dụng</th><th class="text-right">SL còn lại</th></tr>'
              : '<tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Ngày bán</th><th class="text-right">Số lượng</th><th class="text-right">Đơn giá bán</th><th class="text-right">Giá vốn</th></tr>';

            tabBody =
              '<div class="table-responsive"><table class="data-table"><thead>' + previewHead + '</thead><tbody>' +
              pagedValid.rows.map(function (r) {
                if (isStorage) {
                  return '<tr><td class="num">' + App.escapeHtml(r.code) + '</td><td class="fw-600">' + App.escapeHtml(r.name) + '</td><td class="num">' + App.escapeHtml(r.col2) + '</td><td class="num">' + App.formatDate(r.col3) + '</td><td class="num">' + App.formatDate(r.col4) + '</td><td class="text-right num">' + App.formatNumber(r.col5) + '</td></tr>';
                }
                return '<tr><td class="num">' + App.escapeHtml(r.code) + '</td><td class="fw-600">' + App.escapeHtml(r.name) + '</td><td class="num">' + App.formatDate(r.col2) + '</td><td class="text-right num">' + App.formatNumber(r.col3) + '</td><td class="text-right num">' + App.formatVND(r.col4) + '</td><td class="text-right num">' + App.formatVND(r.col5) + '</td></tr>';
              }).join('') +
              '</tbody></table></div>' +
              App.renderPagination(pagedValid, 'imp-valid');
          }
        } else {
          if (res.error_rows.length === 0) {
            tabBody = App.renderEmptyState('Không phát hiện dòng lỗi', 'Tất cả dòng dữ liệu đều đạt quy chuẩn.');
          } else {
            var pagedErr = App.paginateList(res.error_rows, state.pageErr, 6);
            state.pageErr = pagedErr.page;
            tabBody =
              '<div class="table-responsive"><table class="data-table" style="min-width:420px;"><thead><tr><th style="width:120px;">Dòng số</th><th>Lý do lỗi</th></tr></thead><tbody>' +
              pagedErr.rows.map(function (e) {
                return '<tr><td class="num fw-600">Dòng ' + e.row_no + '</td><td class="text-danger">' + App.escapeHtml(e.reason) + '</td></tr>';
              }).join('') +
              '</tbody></table></div>' +
              App.renderPagination(pagedErr, 'imp-err');
          }
        }

        stageHtml =
          '<div class="kpi-grid">' +
            '<div class="kpi-card"><div class="kpi-label">Tổng số dòng</div><div class="kpi-value">' + res.total_rows + '</div></div>' +
            '<div class="kpi-card"><div class="kpi-label">Dòng hợp lệ</div><div class="kpi-value text-success">' + res.valid_rows.length + '</div></div>' +
            '<div class="kpi-card"><div class="kpi-label">Dòng lỗi</div><div class="kpi-value text-danger">' + res.error_rows.length + '</div></div>' +
            '<div class="kpi-card"><div class="kpi-label">Dòng trùng lặp</div><div class="kpi-value text-warning">' + res.duplicate_rows + '</div></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-header">' +
              '<div><h3 class="card-title">Kết quả kiểm tra tệp ' + App.escapeHtml(res.file_name) + '</h3><div class="card-subtitle">Ngày chốt: ' + App.formatDate(state.asOfDate) + ' · Trạng thái dự kiến: ' + status + '</div></div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                '<button type="button" class="btn btn-secondary" id="imp-back-btn">Chọn lại tệp</button>' +
                '<button type="button" class="btn btn-secondary" id="imp-cancel-btn">Hủy</button>' +
                '<button type="button" class="btn btn-primary" id="imp-confirm-btn"' + (res.valid_rows.length === 0 ? ' disabled' : '') + '>Xác nhận import</button>' +
              '</div>' +
            '</div>' +
            tabBar +
            tabBody +
          '</div>';
      } else if (state.step === 5 && state.confirmedRecord) {
        var rec = state.confirmedRecord;
        stageHtml =
          '<div class="card">' +
            '<div class="alert-banner success mb-16">' +
              '<div><strong>Import hoàn tất!</strong> Đã ghi nhận ' + rec.valid_rows + ' dòng hợp lệ vào lịch sử import của chi nhánh.</div>' +
            '</div>' +
            '<div class="kv-grid">' +
              '<div><div class="kv-item-label">Tên tệp</div><div class="kv-item-value">' + App.escapeHtml(rec.file_name) + '</div></div>' +
              '<div><div class="kv-item-label">Loại dữ liệu</div><div class="kv-item-value">' + App.escapeHtml(rec.import_type) + '</div></div>' +
              '<div><div class="kv-item-label">Ngày chốt</div><div class="kv-item-value num">' + App.formatDate(rec.as_of_date) + '</div></div>' +
              '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value">' + App.escapeHtml(rec.status) + '</div></div>' +
              '<div><div class="kv-item-label">Hợp lệ / Tổng dòng</div><div class="kv-item-value num">' + rec.valid_rows + ' / ' + rec.total_rows + '</div></div>' +
              '<div><div class="kv-item-label">Lỗi / Trùng</div><div class="kv-item-value num">' + rec.error_rows + ' lỗi · ' + rec.duplicate_rows + ' trùng</div></div>' +
            '</div>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
              '<a href="import-history.html" class="btn btn-primary">Xem lịch sử import</a>' +
              '<button type="button" class="btn btn-secondary" id="imp-reset-btn">Import tệp khác</button>' +
            '</div>' +
          '</div>';
      }

      ctx.container.innerHTML =
        '<div class="page-intro">' +
          '<div>' +
            '<h2>' + (isStorage ? 'Import dữ liệu nhập hàng (STORAGE)' : 'Import dữ liệu bán hàng (SALES)') + '</h2>' +
            '<p>Áp dụng cho ' + App.escapeHtml(App.getBranchName(ctx.user.branch_id)) + '. Quy trình chuẩn hóa gồm 5 bước kiểm tra trước khi ghi nhận.</p>' +
          '</div>' +
          '<a href="import-history.html" class="btn btn-secondary">Lịch sử import</a>' +
        '</div>' +
        renderStepperHtml(state.step) +
        stageHtml;

      bindStageEvents();
    }

    function bindStageEvents() {
      if (state.step === 1) {
        var asOfEl = document.getElementById('imp-as-of');
        var fileInput = document.getElementById('imp-file-input');
        var errSlot = document.getElementById('imp-error-slot');

        asOfEl.addEventListener('change', function () {
          state.asOfDate = asOfEl.value || D.AS_OF_DATE;
        });

        fileInput.addEventListener('change', function () {
          state.selectedFile = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
          errSlot.innerHTML = '';
        });

        document.getElementById('imp-check-btn').addEventListener('click', function () {
          errSlot.innerHTML = '';
          if (!state.selectedFile) {
            errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn tệp dữ liệu trước khi kiểm tra.');
            return;
          }
          var lower = state.selectedFile.name.toLowerCase();
          if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
            errSlot.innerHTML = App.renderAlertBanner('error', 'Chỉ hỗ trợ file CSV hoặc Excel');
            return;
          }
          state.asOfDate = asOfEl.value || D.AS_OF_DATE;
          var fileObj = state.selectedFile;

          if (lower.endsWith('.csv') && typeof window.FileReader !== 'undefined') {
            var reader = new window.FileReader();
            reader.onload = function (ev) {
              state.validationResult = runMockValidation(fileObj.name, ev.target.result);
              state.previewTab = 'VALID';
              state.pageValid = 1;
              state.pageErr = 1;
              state.step = 4;
              render();
            };
            reader.readAsText(fileObj, 'UTF-8');
          } else {
            state.validationResult = runMockValidation(fileObj.name, null);
            state.previewTab = 'VALID';
            state.pageValid = 1;
            state.pageErr = 1;
            state.step = 4;
            render();
          }
        });

        document.getElementById('imp-sample-btn').addEventListener('click', function () {
          state.asOfDate = asOfEl.value || D.AS_OF_DATE;
          var sampleName = isStorage ? 'mau_nhap_kho_20261125.xlsx' : 'mau_ban_hang_20261125.xlsx';
          state.validationResult = runMockValidation(sampleName, null);
          state.previewTab = 'VALID';
          state.pageValid = 1;
          state.pageErr = 1;
          state.step = 4;
          render();
        });
      } else if (state.step === 4) {
        document.querySelectorAll('[data-imp-tab]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.previewTab = btn.getAttribute('data-imp-tab');
            render();
          });
        });

        App.bindPagination('imp-valid', function (next) { state.pageValid = next; render(); });
        App.bindPagination('imp-err', function (next) { state.pageErr = next; render(); });

        document.getElementById('imp-back-btn').addEventListener('click', function () {
          state.step = 1;
          render();
        });

        document.getElementById('imp-cancel-btn').addEventListener('click', function () {
          state.validationResult = null;
          state.selectedFile = null;
          state.step = 1;
          App.showToast('Đã hủy thao tác import.');
          render();
        });

        document.getElementById('imp-confirm-btn').addEventListener('click', function () {
          var res = state.validationResult;
          var status = res.valid_rows.length === 0 ? 'Thất bại' : (res.error_rows.length > 0 ? 'Một phần' : 'Thành công');
          var nowTime = new Date().toTimeString().slice(0, 8);
          var saved = D.addImportRecord({
            branch_id: ctx.user.branch_id,
            user_id: ctx.user.id,
            import_type: importType,
            file_name: res.file_name,
            as_of_date: state.asOfDate,
            imported_at: D.AS_OF_DATE + ' ' + nowTime,
            total_rows: res.total_rows,
            valid_rows: res.valid_rows.length,
            error_rows: res.error_rows.length,
            duplicate_rows: res.duplicate_rows,
            status: status
          }, res.error_rows);

          state.confirmedRecord = saved;
          state.step = 5;
          App.showToast('Đã xác nhận import dữ liệu ' + importType + '.', 'success');
          render();
        });
      } else if (state.step === 5) {
        document.getElementById('imp-reset-btn').addEventListener('click', function () {
          state.step = 1;
          state.selectedFile = null;
          state.validationResult = null;
          state.confirmedRecord = null;
          render();
        });
      }
    }

    render();
  }

  // =========================================================================
  // 5. LỊCH SỬ IMPORT (Search + Filter + Pagination + Detail Drawer)
  // =========================================================================
  function renderImportHistoryPage(ctx) {
    var state = { page: 1 };

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div>' +
          '<h2>Lịch sử import dữ liệu</h2>' +
          '<p>Theo dõi toàn bộ lượt import nhập hàng (STORAGE) và bán hàng (SALES) của ' + App.escapeHtml(App.getBranchName(ctx.user.branch_id)) + '.</p>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<a href="import-storage.html" class="btn btn-secondary">Import nhập hàng</a>' +
          '<a href="import-sales.html" class="btn btn-primary">Import bán hàng</a>' +
        '</div>' +
      '</div>' +
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="hist-search">Tìm kiếm tên file</label><input type="text" class="form-control" id="hist-search" placeholder="Nhập tên file..."></div>' +
        '<div class="form-group"><label class="form-label" for="hist-type">Loại dữ liệu</label>' +
          '<select class="form-control" id="hist-type"><option value="">Tất cả</option><option value="STORAGE">STORAGE (Nhập hàng)</option><option value="SALES">SALES (Bán hàng)</option></select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="hist-status">Trạng thái</label>' +
          '<select class="form-control" id="hist-status"><option value="">Tất cả</option><option value="Thành công">Thành công</option><option value="Một phần">Một phần</option><option value="Thất bại">Thất bại</option></select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="hist-from">Từ ngày chốt</label><input type="date" class="form-control" id="hist-from" value="' + D.addDays(D.AS_OF_DATE, -30) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="hist-to">Đến ngày chốt</label><input type="date" class="form-control" id="hist-to" value="' + D.AS_OF_DATE + '"></div>' +
        '<button type="button" class="btn btn-primary" id="hist-apply-btn">Lọc</button>' +
      '</div>' +
      '<div id="hist-error-slot"></div>' +
      '<div class="card" id="hist-table-slot"></div>';

    document.getElementById('hist-apply-btn').addEventListener('click', function () { state.page = 1; drawHistory(); });
    document.getElementById('hist-search').addEventListener('input', function () { state.page = 1; drawHistory(); });
    document.getElementById('hist-type').addEventListener('change', function () { state.page = 1; drawHistory(); });
    document.getElementById('hist-status').addEventListener('change', function () { state.page = 1; drawHistory(); });

    function openImportDetailDrawer(imp) {
      var uploader = D.getUsers().find(function (u) { return u.id === imp.user_id; });
      var errs = D.getImportErrors(imp.id);
      var sCls = imp.status === 'Thành công' ? 'status-success' : (imp.status === 'Một phần' ? 'status-warning' : 'status-danger');

      var errSection = imp.error_rows === 0
        ? App.renderAlertBanner('success', 'Lượt import này không ghi nhận lỗi dữ liệu.')
        : (errs.length === 0
            ? '<p class="text-muted">Không có chi tiết dòng lỗi được lưu trữ.</p>'
            : '<h4 style="margin:0 0 10px 0;font-size:14px;">Chi tiết lỗi phát hiện (' + errs.length + ' bản ghi)</h4>' +
              '<div class="table-responsive"><table class="data-table" style="min-width:440px;"><thead><tr><th style="width:100px;">Dòng số</th><th>Lý do lỗi</th></tr></thead><tbody>' +
              errs.map(function (e) {
                return '<tr><td class="num fw-600">Dòng ' + e.row_no + '</td><td class="text-danger">' + App.escapeHtml(e.reason) + '</td></tr>';
              }).join('') +
              '</tbody></table></div>');

      App.openDrawer({
        title: imp.file_name,
        subtitle: 'Lượt import #' + imp.id + ' · ' + imp.import_type,
        bodyHtml:
          '<div class="kv-grid">' +
            '<div><div class="kv-item-label">Người thực hiện</div><div class="kv-item-value">' + App.escapeHtml(uploader ? uploader.full_name : 'Chủ chi nhánh') + '</div></div>' +
            '<div><div class="kv-item-label">Thời gian import</div><div class="kv-item-value num">' + App.escapeHtml(imp.imported_at) + '</div></div>' +
            '<div><div class="kv-item-label">Loại dữ liệu</div><div class="kv-item-value">' + App.escapeHtml(imp.import_type) + '</div></div>' +
            '<div><div class="kv-item-label">Ngày chốt (as_of_date)</div><div class="kv-item-value num">' + App.formatDate(imp.as_of_date) + '</div></div>' +
            '<div><div class="kv-item-label">Tổng số dòng</div><div class="kv-item-value num">' + imp.total_rows + '</div></div>' +
            '<div><div class="kv-item-label">Dòng hợp lệ</div><div class="kv-item-value num text-success">' + imp.valid_rows + '</div></div>' +
            '<div><div class="kv-item-label">Dòng lỗi / Trùng</div><div class="kv-item-value num">' + imp.error_rows + ' lỗi · ' + imp.duplicate_rows + ' trùng</div></div>' +
            '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value"><span class="status-tag ' + sCls + '">' + App.escapeHtml(imp.status) + '</span></div></div>' +
          '</div>' +
          errSection
      });
    }

    function drawHistory() {
      var from = document.getElementById('hist-from').value;
      var to = document.getElementById('hist-to').value;
      var errSlot = document.getElementById('hist-error-slot');
      if (from && to && from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var q = document.getElementById('hist-search').value.trim().toLowerCase();
      var typeVal = document.getElementById('hist-type').value;
      var statusVal = document.getElementById('hist-status').value;

      var list = D.getImports().filter(function (imp) {
        if (imp.branch_id !== ctx.user.branch_id) return false;
        if (typeVal && imp.import_type !== typeVal) return false;
        if (statusVal && imp.status !== statusVal) return false;
        if (from && imp.as_of_date < from) return false;
        if (to && imp.as_of_date > to) return false;
        if (q && imp.file_name.toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      var slot = document.getElementById('hist-table-slot');
      if (list.length === 0) {
        slot.innerHTML = App.renderEmptyState('Không có lịch sử import nào khớp bộ lọc');
        return;
      }

      var paged = App.paginateList(list, state.page, 8);
      state.page = paged.page;

      slot.innerHTML =
        '<div class="card-header"><h3 class="card-title">Danh sách các lượt import (' + list.length + ')</h3><span class="card-subtitle">Bấm dòng để xem chi tiết &amp; danh sách lỗi</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th>Thời điểm</th><th>Tên file</th><th>Loại</th><th>Ngày chốt</th>' +
          '<th class="text-right">Tổng</th><th class="text-right">Hợp lệ</th><th class="text-right">Lỗi</th><th class="text-right">Trùng</th><th>Trạng thái</th><th class="text-right">Chi tiết</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (imp, idx) {
          var sCls = imp.status === 'Thành công' ? 'status-success' : (imp.status === 'Một phần' ? 'status-warning' : 'status-danger');
          return '<tr class="row-clickable imp-hist-row" data-idx="' + idx + '">' +
            '<td class="num">' + App.escapeHtml(imp.imported_at) + '</td>' +
            '<td class="fw-600">' + App.escapeHtml(imp.file_name) + '</td>' +
            '<td><span class="status-tag status-info">' + App.escapeHtml(imp.import_type) + '</span></td>' +
            '<td class="num">' + App.formatDate(imp.as_of_date) + '</td>' +
            '<td class="text-right num">' + imp.total_rows + '</td>' +
            '<td class="text-right num text-success">' + imp.valid_rows + '</td>' +
            '<td class="text-right num ' + (imp.error_rows > 0 ? 'text-danger fw-600' : '') + '">' + imp.error_rows + '</td>' +
            '<td class="text-right num">' + imp.duplicate_rows + '</td>' +
            '<td><span class="status-tag ' + sCls + '">' + App.escapeHtml(imp.status) + '</span></td>' +
            '<td class="text-right"><button type="button" class="btn btn-secondary btn-sm">Chi tiết</button></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'imp-hist');

      document.querySelectorAll('.imp-hist-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openImportDetailDrawer(paged.rows[Number(tr.getAttribute('data-idx'))]);
        });
      });

      App.bindPagination('imp-hist', function (next) {
        state.page = next;
        drawHistory();
      });
    }

    drawHistory();
  }

  // =========================================================================
  // Shared Replenishment Calculation Drawer & AI Structured Sections
  // =========================================================================
  function openReplenishmentItemDrawer(branchId, item) {
    var prod = item.product || App.getProductById(item.product_id);
    if (!prod) return;
    var lots = D.storage
      .filter(function (s) { return s.branch_id === branchId && s.product_id === prod.id; })
      .sort(function (a, b) { return a.expiry_date.localeCompare(b.expiry_date); });

    var bufferQty = Math.round(prod.min_stock * 0.4);
    var excludedQty = lots
      .filter(function (l) { return D.diffDays(D.AS_OF_DATE, l.expiry_date) <= 7; })
      .reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);

    App.openDrawer({
      title: prod.name,
      subtitle: 'Chi tiết tính toán đề xuất · ' + App.getBranchName(branchId),
      bodyHtml:
        '<div class="kv-grid">' +
          '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(prod.code) + '</div></div>' +
          '<div><div class="kv-item-label">Đơn vị tính</div><div class="kv-item-value">' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Nhu cầu dự báo kỳ tới</div><div class="kv-item-value num">' + App.formatNumber(item.forecast_qty) + '</div></div>' +
          '<div><div class="kv-item-label">Đệm an toàn (40% tồn tối thiểu)</div><div class="kv-item-value num">' + App.formatNumber(bufferQty) + '</div></div>' +
          '<div><div class="kv-item-label">Tồn khả dụng (&gt; 7 ngày)</div><div class="kv-item-value num">' + App.formatNumber(item.stock_qty) + '</div></div>' +
          '<div><div class="kv-item-label">Loại trừ cận hạn (&le; 7 ngày)</div><div class="kv-item-value num text-warning">' + App.formatNumber(excludedQty) + '</div></div>' +
          '<div><div class="kv-item-label">SL đề xuất nhập</div><div class="kv-item-value num text-accent">' + App.formatNumber(item.proposed_qty) + ' ' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value">' +
            (item.proposed_qty > 0
              ? '<span class="status-tag status-info">Cần nhập bổ sung</span>'
              : '<span class="status-tag status-neutral">Chưa cần nhập thêm</span>') +
          '</div></div>' +
        '</div>' +
        '<h4 style="margin:0 0 10px 0;font-size:14px;">Các lô hàng đang kiểm tra (' + lots.length + ' lô)</h4>' +
        '<div class="table-responsive"><table class="data-table" style="min-width:460px;"><thead><tr><th>Mã lô</th><th>Hạn sử dụng</th><th class="text-right">SL còn</th><th class="text-right">Còn lại</th><th>Tính vào khả dụng?</th></tr></thead><tbody>' +
        lots.map(function (l) {
          var daysLeft = D.diffDays(D.AS_OF_DATE, l.expiry_date);
          var included = daysLeft > 7;
          return '<tr>' +
            '<td class="num">' + App.escapeHtml(l.code) + '</td>' +
            '<td class="num">' + App.formatDate(l.expiry_date) + '</td>' +
            '<td class="text-right num">' + App.formatNumber(l.qty_remaining) + '</td>' +
            '<td class="text-right num">' + daysLeft + ' ngày</td>' +
            '<td><span class="status-tag ' + (included ? 'status-success' : 'status-danger') + '">' + (included ? 'Có' : 'Loại trừ (≤7d)') + '</span></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>'
    });
  }

  function buildReplenishmentAiSections(branchId, items, rawExplanation) {
    var needItems = items.filter(function (x) { return x.proposed_qty > 0; }).slice().sort(function (a, b) { return b.proposed_qty - a.proposed_qty; });
    var safeItems = items.filter(function (x) { return x.proposed_qty === 0; });
    var excludedLotsCount = 0;
    D.products.forEach(function (p) {
      var ex = D.storage.filter(function (s) {
        return s.branch_id === branchId && s.product_id === p.id && D.diffDays(D.AS_OF_DATE, s.expiry_date) <= 7;
      });
      if (ex.length > 0) excludedLotsCount += ex.length;
    });

    return [
      {
        label: 'Ưu tiên nhập bổ sung',
        text: needItems.length > 0
          ? needItems.slice(0, 4).map(function (x) {
              var p = x.product || App.getProductById(x.product_id);
              return (p ? p.name : '') + ' (+' + App.formatNumber(x.proposed_qty) + ')';
            }).join('; ') + '.'
          : 'Không có mặt hàng nào cần nhập bổ sung trong kỳ này.'
      },
      {
        label: 'Lưu ý hàng cận hạn (≤ 7 ngày)',
        text: excludedLotsCount > 0
          ? 'Phát hiện ' + excludedLotsCount + ' lô hàng còn hạn ≤ 7 ngày tại ' + App.getBranchName(branchId) + '. Hệ thống đã tự động loại trừ khỏi tồn khả dụng để tránh hụt hàng đạt chuẩn bán.'
          : 'Không ghi nhận lô hàng cận hạn dưới 7 ngày ảnh hưởng đến tính toán tồn kho khả dụng.'
      },
      {
        label: 'Mặt hàng tồn kho an toàn',
        text: safeItems.length > 0
          ? safeItems.length + ' mặt hàng có tồn khả dụng đủ đáp ứng nhu cầu dự báo (' +
            safeItems.slice(0, 3).map(function (x) {
              var p = x.product || App.getProductById(x.product_id);
              return p ? p.name : '';
            }).join(', ') + (safeItems.length > 3 ? ', ...' : '') + ').'
          : 'Tất cả mặt hàng trong danh mục đều cần nhập bổ sung.'
      },
      {
        label: 'Tóm tắt nhận định AI',
        text: rawExplanation
      }
    ];
  }

  // =========================================================================
  // 6. XEM ĐỀ XUẤT NHẬP HÀNG (Chủ chi nhánh - CHỈ XEM)
  // =========================================================================
  function renderBranchReplenishmentPage(ctx) {
    var proposals = D.getProposals().filter(function (p) { return p.branch_id === ctx.user.branch_id; });
    var state = { page: 1 };

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div>' +
          '<h2>Đề xuất nhập hàng từ AI (Chỉ xem)</h2>' +
          '<p>Kế hoạch nhập bổ sung được Quản lý chuỗi khởi tạo dựa trên mô hình dự báo và tồn kho khả dụng của ' + App.escapeHtml(App.getBranchName(ctx.user.branch_id)) + '.</p>' +
        '</div>' +
      '</div>' +
      '<div id="branch-prop-body"></div>';

    var bodyEl = document.getElementById('branch-prop-body');
    if (proposals.length === 0) {
      bodyEl.innerHTML = App.renderEmptyState('Chưa có đề xuất nhập hàng nào', 'Quản lý chuỗi chưa tạo đề xuất nhập hàng cho chi nhánh này.');
      return;
    }

    var opts = proposals.map(function (p) {
      return '<option value="' + p.id + '">Đề xuất #' + p.id + ' (' + App.formatDate(p.period_from) + ' – ' + App.formatDate(p.period_to) + ')</option>';
    }).join('');

    bodyEl.innerHTML =
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="bp-select">Chọn đề xuất đã lưu</label><select class="form-control" id="bp-select">' + opts + '</select></div>' +
      '</div>' +
      '<div id="bp-detail-slot"></div>';

    var sel = document.getElementById('bp-select');
    sel.addEventListener('change', function () { state.page = 1; drawProposal(); });

    function drawProposal() {
      var pid = Number(sel.value);
      var prop = proposals.find(function (p) { return p.id === pid; });
      if (!prop) return;

      var creator = D.getUsers().find(function (u) { return u.id === prop.created_by; });
      var items = D.getProposalItems(prop.id).map(function (it) {
        return Object.assign({}, it, { product: App.getProductById(it.product_id) });
      });
      var needCount = items.filter(function (it) { return it.proposed_qty > 0; }).length;
      var totalImportQty = items.reduce(function (s, it) { return s + it.proposed_qty; }, 0);
      var paged = App.paginateList(items, state.page, 8);
      state.page = paged.page;

      document.getElementById('bp-detail-slot').innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Kỳ áp dụng</div><div class="kpi-value" style="font-size:17px;">' + App.formatDate(prop.period_from) + ' – ' + App.formatDate(prop.period_to) + '</div><div class="kpi-delta neutral">Ngày lập: ' + App.escapeHtml(prop.created_at) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm cần nhập bổ sung</div><div class="kpi-value">' + needCount + ' / ' + items.length + '</div><div class="kpi-delta neutral">Người tạo: ' + App.escapeHtml(creator ? creator.full_name : 'Quản lý chuỗi') + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng SL đề xuất nhập</div><div class="kpi-value">' + App.formatNumber(totalImportQty) + '</div><div class="kpi-delta neutral">Đã trừ hàng cận hạn &le; 7d</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Chi tiết số lượng đề xuất nhập theo sản phẩm</h3><span class="card-subtitle">Bấm một sản phẩm để xem công thức và lô tồn kho</span></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            '<th>Mã SP</th><th>Tên sản phẩm</th><th>ĐVT</th><th class="text-right">Nhu cầu dự báo</th><th class="text-right">Tồn kho khả dụng</th><th class="text-right">SL đề xuất nhập</th><th>Ghi chú</th>' +
          '</tr></thead><tbody>' +
          paged.rows.map(function (it, idx) {
            var prod = it.product;
            var needImport = it.proposed_qty > 0;
            return '<tr class="row-clickable bp-item-row" data-idx="' + idx + '">' +
              '<td class="num">' + App.escapeHtml(prod ? prod.code : '') + '</td>' +
              '<td class="fw-600">' + App.escapeHtml(prod ? prod.name : '') + '</td>' +
              '<td>' + App.escapeHtml(prod ? prod.unit : '') + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.forecast_qty) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.stock_qty) + '</td>' +
              '<td class="text-right num fw-700 ' + (needImport ? 'text-accent' : '') + '">' + App.formatNumber(it.proposed_qty) + '</td>' +
              '<td>' + (needImport ? '<span class="status-tag status-info">Cần nhập bổ sung</span>' : '<span class="status-tag status-neutral">Chưa cần nhập thêm</span>') + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(paged, 'bp-items') +
        '</div>' +
        renderStructuredAiBox('Giải thích đề xuất từ Gemini AI', buildReplenishmentAiSections(prop.branch_id, items, prop.explanation));

      document.querySelectorAll('.bp-item-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openReplenishmentItemDrawer(prop.branch_id, paged.rows[Number(tr.getAttribute('data-idx'))]);
        });
      });

      App.bindPagination('bp-items', function (next) {
        state.page = next;
        drawProposal();
      });
    }

    drawProposal();
  }

  // =========================================================================
  // 7. DOANH THU CHUỖI & TỪNG CHI NHÁNH (Quản lý chuỗi + Pagination)
  // =========================================================================
  function renderChainRevenuePage(ctx) {
    var state = { page: 1 };
    var branchOpts = '<option value="">Toàn chuỗi (4 chi nhánh)</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Báo cáo doanh thu chuỗi cửa hàng</h2><p>Theo dõi doanh thu, sản lượng và lợi nhuận gộp theo ngày, tháng, quý hoặc năm.</p></div></div>' +
      '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="rev-branch">Phạm vi</label><select class="form-control" id="rev-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="rev-gran">Chu kỳ gộp</label>' +
          '<select class="form-control" id="rev-gran"><option value="DAY">Theo ngày</option><option value="MONTH">Theo tháng</option><option value="QUARTER">Theo quý</option><option value="YEAR">Theo năm</option></select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="rev-from">Từ ngày</label><input type="date" class="form-control" id="rev-from" value="' + D.addDays(D.AS_OF_DATE, -89) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="rev-to">Đến ngày</label><input type="date" class="form-control" id="rev-to" value="' + D.AS_OF_DATE + '"></div>' +
        '<button type="button" class="btn btn-primary" id="rev-apply-btn">Xem báo cáo</button>' +
      '</div>' +
      '<div id="rev-error-slot"></div>' +
      '<div id="rev-body-slot"></div>';

    document.getElementById('rev-apply-btn').addEventListener('click', function () { state.page = 1; drawRevenue(); });

    function getBucket(dateStr, gran) {
      var y = dateStr.slice(0, 4);
      var m = Number(dateStr.slice(5, 7));
      if (gran === 'DAY') return dateStr;
      if (gran === 'MONTH') return y + '-' + String(m).padStart(2, '0');
      if (gran === 'QUARTER') return y + '-Q' + (Math.floor((m - 1) / 3) + 1);
      return y;
    }

    function drawRevenue() {
      var from = document.getElementById('rev-from').value;
      var to = document.getElementById('rev-to').value;
      var gran = document.getElementById('rev-gran').value;
      var bId = document.getElementById('rev-branch').value ? Number(document.getElementById('rev-branch').value) : null;
      var errSlot = document.getElementById('rev-error-slot');
      var bodySlot = document.getElementById('rev-body-slot');

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var rows = App.filterSales({ branchId: bId, fromDate: from, toDate: to });
      if (rows.length === 0) {
        App.destroyChart('chain-rev-chart');
        bodySlot.innerHTML = App.renderEmptyState('Không có dữ liệu doanh thu trong giai đoạn này');
        return;
      }

      var total = App.summarizeSales(rows);
      var buckets = {};
      rows.forEach(function (r) {
        var key = getBucket(r.sale_date, gran);
        if (!buckets[key]) buckets[key] = { key: key, revenue: 0, profit: 0, quantity: 0 };
        buckets[key].revenue += r.quantity * r.unit_price;
        buckets[key].profit += r.quantity * (r.unit_price - r.unit_cost);
        buckets[key].quantity += r.quantity;
      });
      var sortedKeys = Object.keys(buckets).sort();
      var pagedKeys = App.paginateList(sortedKeys, state.page, 10);
      state.page = pagedKeys.page;

      var avgMargin = total.revenue > 0 ? (total.profit / total.revenue) * 100 : 0;

      bodySlot.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Tổng doanh thu</div><div class="kpi-value">' + App.formatVND(total.revenue) + '</div><div class="kpi-delta neutral">' + sortedKeys.length + ' kỳ dữ liệu</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng sản lượng bán</div><div class="kpi-value">' + App.formatNumber(total.quantity) + '</div><div class="kpi-delta neutral">' + (bId ? App.getBranchName(bId) : 'Toàn chuỗi') + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng lợi nhuận gộp</div><div class="kpi-value">' + App.formatVND(total.profit) + '</div><div class="kpi-delta up">Biên lợi nhuận TB: ' + App.formatDecimal(avgMargin, 1) + '%</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Biểu đồ doanh thu &amp; lợi nhuận gộp</h3><span class="card-subtitle">Đơn vị: VNĐ</span></div>' +
          '<div class="chart-box"><canvas id="chain-rev-chart"></canvas></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Bảng số liệu chi tiết</h3></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Kỳ</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th><th class="text-right">Lợi nhuận gộp</th><th class="text-right">Biên lợi nhuận</th></tr></thead><tbody>' +
          pagedKeys.rows.map(function (k) {
            var b = buckets[k];
            var margin = b.revenue > 0 ? (b.profit / b.revenue) * 100 : 0;
            return '<tr><td class="num fw-600">' + (gran === 'DAY' ? App.formatDate(k) : App.escapeHtml(k)) + '</td><td class="text-right num">' + App.formatNumber(b.quantity) + '</td><td class="text-right num">' + App.formatVND(b.revenue) + '</td><td class="text-right num text-success">' + App.formatVND(b.profit) + '</td><td class="text-right num">' + App.formatDecimal(margin, 1) + '%</td></tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(pagedKeys, 'chain-rev') +
        '</div>';

      App.bindPagination('chain-rev', function (next) {
        state.page = next;
        drawRevenue();
      });

      App.renderChart('chain-rev-chart', function (colors) {
        return {
          type: gran === 'DAY' ? 'line' : 'bar',
          data: {
            labels: sortedKeys.map(function (k) { return gran === 'DAY' ? k.slice(5) : k; }),
            datasets: [
              {
                label: 'Doanh thu (₫)',
                data: sortedKeys.map(function (k) { return buckets[k].revenue; }),
                backgroundColor: colors.palette[0],
                borderColor: colors.palette[0],
                borderWidth: 2,
                tension: 0.25,
                pointRadius: sortedKeys.length > 35 ? 1 : 2.5
              },
              {
                label: 'Lợi nhuận gộp (₫)',
                data: sortedKeys.map(function (k) { return buckets[k].profit; }),
                backgroundColor: colors.palette[2],
                borderColor: colors.palette[2],
                borderWidth: 2,
                tension: 0.25,
                pointRadius: sortedKeys.length > 35 ? 1 : 2.5
              }
            ]
          },
          options: {
            plugins: {
              legend: { labels: { color: colors.text } },
              tooltip: {
                callbacks: {
                  label: function (context) { return context.dataset.label + ': ' + App.formatVND(context.parsed.y); }
                }
              }
            },
            scales: {
              x: { ticks: { color: colors.text, maxTicksLimit: 12 }, grid: { color: colors.grid } },
              y: {
                ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } },
                grid: { color: colors.grid }
              }
            }
          }
        };
      });
    }

    drawRevenue();
  }

  // =========================================================================
  // 8. DOANH THU THEO SẢN PHẨM / NHÓM HÀNG (Tabs + Pagination + Drawer)
  // =========================================================================
  function renderChainProductRevenuePage(ctx) {
    var state = { activeTab: 'PRODUCTS', pageProd: 1, pageCat: 1 };

    var branchOpts = '<option value="">Toàn chuỗi</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
    var catOpts = '<option value="">Tất cả nhóm hàng</option>' +
      D.categories.map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Doanh thu theo sản phẩm và nhóm hàng</h2><p>Phân tích đóng góp doanh thu, sản lượng và lợi nhuận gộp từng mặt hàng và nhóm hàng.</p></div></div>' +
      '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="pr-branch">Chi nhánh</label><select class="form-control" id="pr-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="pr-cat">Nhóm hàng</label><select class="form-control" id="pr-cat">' + catOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="pr-from">Từ ngày</label><input type="date" class="form-control" id="pr-from" value="' + D.addDays(D.AS_OF_DATE, -29) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="pr-to">Đến ngày</label><input type="date" class="form-control" id="pr-to" value="' + D.AS_OF_DATE + '"></div>' +
        '<button type="button" class="btn btn-primary" id="pr-apply">Lọc dữ liệu</button>' +
      '</div>' +
      '<div id="pr-error-slot"></div>' +
      '<div id="pr-body"></div>';

    document.getElementById('pr-apply').addEventListener('click', function () {
      state.pageProd = 1;
      state.pageCat = 1;
      draw();
    });

    function draw() {
      var from = document.getElementById('pr-from').value;
      var to = document.getElementById('pr-to').value;
      var errSlot = document.getElementById('pr-error-slot');
      var body = document.getElementById('pr-body');

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var bId = document.getElementById('pr-branch').value ? Number(document.getElementById('pr-branch').value) : null;
      var cId = document.getElementById('pr-cat').value ? Number(document.getElementById('pr-cat').value) : null;

      var rows = App.filterSales({ branchId: bId, categoryId: cId, fromDate: from, toDate: to });
      if (rows.length === 0) {
        App.destroyChart('pr-chart');
        body.innerHTML = App.renderEmptyState('Không có dữ liệu bán hàng phù hợp bộ lọc');
        return;
      }

      var prodMap = {};
      var catMap = {};
      var totalRev = 0;
      var totalQty = 0;
      var totalProfit = 0;

      rows.forEach(function (r) {
        var p = App.getProductById(r.product_id);
        if (!p) return;
        var rev = r.quantity * r.unit_price;
        var prof = r.quantity * (r.unit_price - r.unit_cost);
        totalRev += rev;
        totalQty += r.quantity;
        totalProfit += prof;

        if (!prodMap[p.id]) prodMap[p.id] = { product: p, qty: 0, rev: 0, profit: 0 };
        prodMap[p.id].qty += r.quantity;
        prodMap[p.id].rev += rev;
        prodMap[p.id].profit += prof;

        if (!catMap[p.category_id]) catMap[p.category_id] = { category_id: p.category_id, name: App.getCategoryName(p.category_id), qty: 0, rev: 0, profit: 0 };
        catMap[p.category_id].qty += r.quantity;
        catMap[p.category_id].rev += rev;
        catMap[p.category_id].profit += prof;
      });

      var prodList = Object.keys(prodMap).map(function (k) { return prodMap[k]; }).sort(function (a, b) { return b.rev - a.rev; });
      var catList = Object.keys(catMap).map(function (k) { return catMap[k]; }).sort(function (a, b) { return b.rev - a.rev; });

      var tabBar =
        '<div class="tabs-bar">' +
          '<button type="button" class="tab-btn' + (state.activeTab === 'PRODUCTS' ? ' active' : '') + '" data-pr-tab="PRODUCTS">Theo sản phẩm (' + prodList.length + ')</button>' +
          '<button type="button" class="tab-btn' + (state.activeTab === 'CATEGORIES' ? ' active' : '') + '" data-pr-tab="CATEGORIES">Theo nhóm hàng (' + catList.length + ')</button>' +
        '</div>';

      var activeHtml = '';
      if (state.activeTab === 'PRODUCTS') {
        var pagedProd = App.paginateList(prodList, state.pageProd, 8);
        state.pageProd = pagedProd.page;
        activeHtml =
          '<div class="chart-box mb-20"><canvas id="pr-chart"></canvas></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            '<th>Mã SP</th><th>Sản phẩm</th><th>Nhóm hàng</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th><th class="text-right">Lợi nhuận gộp</th><th class="text-right">Tỷ trọng</th>' +
          '</tr></thead><tbody>' +
          pagedProd.rows.map(function (it) {
            var share = totalRev > 0 ? (it.rev / totalRev) * 100 : 0;
            return '<tr class="row-clickable pr-prod-row" data-pid="' + it.product.id + '">' +
              '<td class="num">' + App.escapeHtml(it.product.code) + '</td>' +
              '<td class="fw-600">' + App.escapeHtml(it.product.name) + '</td>' +
              '<td>' + App.escapeHtml(App.getCategoryName(it.product.category_id)) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.qty) + '</td>' +
              '<td class="text-right num fw-600">' + App.formatVND(it.rev) + '</td>' +
              '<td class="text-right num text-success">' + App.formatVND(it.profit) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(share, 1) + '%</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(pagedProd, 'pr-prod');
      } else {
        var pagedCat = App.paginateList(catList, state.pageCat, 8);
        state.pageCat = pagedCat.page;
        activeHtml =
          '<div class="chart-box-sm mb-20"><canvas id="pr-chart"></canvas></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            '<th>Nhóm hàng</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th><th class="text-right">Lợi nhuận gộp</th><th class="text-right">Tỷ trọng</th>' +
          '</tr></thead><tbody>' +
          pagedCat.rows.map(function (it) {
            var share = totalRev > 0 ? (it.rev / totalRev) * 100 : 0;
            return '<tr>' +
              '<td class="fw-600">' + App.escapeHtml(it.name) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.qty) + '</td>' +
              '<td class="text-right num fw-600">' + App.formatVND(it.rev) + '</td>' +
              '<td class="text-right num text-success">' + App.formatVND(it.profit) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(share, 1) + '%</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(pagedCat, 'pr-cat');
      }

      body.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Tổng doanh thu</div><div class="kpi-value">' + App.formatVND(totalRev) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng sản lượng</div><div class="kpi-value">' + App.formatNumber(totalQty) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng lợi nhuận gộp</div><div class="kpi-value">' + App.formatVND(totalProfit) + '</div></div>' +
        '</div>' +
        '<div class="card">' +
          tabBar +
          activeHtml +
        '</div>';

      document.querySelectorAll('[data-pr-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.activeTab = btn.getAttribute('data-pr-tab');
          draw();
        });
      });

      if (state.activeTab === 'PRODUCTS') {
        document.querySelectorAll('.pr-prod-row').forEach(function (tr) {
          tr.addEventListener('click', function () {
            openProductStockDrawer(Number(tr.getAttribute('data-pid')), bId, true);
          });
        });
        App.bindPagination('pr-prod', function (next) { state.pageProd = next; draw(); });

        App.renderChart('pr-chart', function (colors) {
          return {
            type: 'bar',
            data: {
              labels: prodList.map(function (it) { return it.product.code + ' - ' + it.product.name.slice(0, 16); }),
              datasets: [{
                label: 'Doanh thu (₫)',
                data: prodList.map(function (it) { return it.rev; }),
                backgroundColor: colors.palette[0],
                borderRadius: 5,
                maxBarThickness: 38
              }]
            },
            options: {
              plugins: {
                legend: { display: false },
                tooltip: {
                  callbacks: { label: function (c) { return 'Doanh thu: ' + App.formatVND(c.parsed.y); } }
                }
              },
              scales: {
                x: { ticks: { color: colors.text }, grid: { display: false } },
                y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
              }
            }
          };
        });
      } else {
        App.bindPagination('pr-cat', function (next) { state.pageCat = next; draw(); });

        App.renderChart('pr-chart', function (colors) {
          return {
            type: 'bar',
            data: {
              labels: catList.map(function (c) { return c.name; }),
              datasets: [{
                label: 'Doanh thu (₫)',
                data: catList.map(function (c) { return c.rev; }),
                backgroundColor: colors.palette[1],
                borderRadius: 5,
                maxBarThickness: 44
              }]
            },
            options: {
              plugins: {
                legend: { display: false },
                tooltip: {
                  callbacks: { label: function (c) { return 'Doanh thu: ' + App.formatVND(c.parsed.y); } }
                }
              },
              scales: {
                x: { ticks: { color: colors.text }, grid: { display: false } },
                y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
              }
            }
          };
        });
      }
    }

    draw();
  }

  // =========================================================================
  // 9. BÁN CHẠY / BÁN CHẬM (sale_performance + Search + Pagination + Drawer)
  // =========================================================================
  function renderChainSalesPerformancePage(ctx) {
    var state = { page: 1 };

    var branchOpts = '<option value="">Toàn chuỗi</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
    var catOpts = '<option value="">Tất cả nhóm hàng</option>' +
      D.categories.map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Phân tích sức bán (Bán chạy / Bán chậm)</h2><p>Xếp hạng tốc độ tiêu thụ, số ngày tồn kho và phân loại class_sell theo dữ liệu lịch sử.</p></div></div>' +
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="sp-search">Tìm kiếm</label><input type="text" class="form-control" id="sp-search" placeholder="Mã SP hoặc tên sản phẩm..."></div>' +
        '<div class="form-group"><label class="form-label" for="sp-branch">Phạm vi</label><select class="form-control" id="sp-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="sp-cat">Nhóm hàng</label><select class="form-control" id="sp-cat">' + catOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="sp-class">Phân loại</label>' +
          '<select class="form-control" id="sp-class"><option value="">Tất cả</option><option value="Bán chạy">Bán chạy</option><option value="Bình thường">Bình thường</option><option value="Bán chậm">Bán chậm</option></select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="sp-from">Từ ngày</label><input type="date" class="form-control" id="sp-from" value="' + D.addDays(D.AS_OF_DATE, -29) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="sp-to">Đến ngày</label><input type="date" class="form-control" id="sp-to" value="' + D.AS_OF_DATE + '"></div>' +
        '<button type="button" class="btn btn-primary" id="sp-apply">Phân tích</button>' +
      '</div>' +
      '<div id="sp-error-slot"></div>' +
      '<div id="sp-body"></div>';

    document.getElementById('sp-apply').addEventListener('click', function () { state.page = 1; draw(); });
    document.getElementById('sp-search').addEventListener('input', function () { state.page = 1; draw(); });
    document.getElementById('sp-class').addEventListener('change', function () { state.page = 1; draw(); });

    function draw() {
      var from = document.getElementById('sp-from').value;
      var to = document.getElementById('sp-to').value;
      var errSlot = document.getElementById('sp-error-slot');
      var body = document.getElementById('sp-body');

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var bId = document.getElementById('sp-branch').value ? Number(document.getElementById('sp-branch').value) : null;
      var cId = document.getElementById('sp-cat').value ? Number(document.getElementById('sp-cat').value) : null;
      var classFilter = document.getElementById('sp-class').value;
      var q = document.getElementById('sp-search').value.trim().toLowerCase();
      var spanDays = D.diffDays(from, to) + 1;

      var allPerf = D.computeSalePerformance(bId, from, to).filter(function (row) {
        var p = App.getProductById(row.product_id);
        if (!p) return false;
        if (cId && p.category_id !== cId) return false;
        return true;
      });

      if (spanDays < 3 || allPerf.length === 0) {
        body.innerHTML = App.renderEmptyState('Chưa đủ dữ liệu để phân tích', 'Cần ít nhất 3 ngày có dữ liệu bán hàng trong phạm vi đã chọn để đánh giá chỉ số sức bán.');
        return;
      }

      var fastCnt = allPerf.filter(function (r) { return r.class_sell === 'Bán chạy'; }).length;
      var normCnt = allPerf.filter(function (r) { return r.class_sell === 'Bình thường'; }).length;
      var slowCnt = allPerf.filter(function (r) { return r.class_sell === 'Bán chậm'; }).length;

      var perf = allPerf.filter(function (row) {
        if (classFilter && row.class_sell !== classFilter) return false;
        if (q) {
          var p = App.getProductById(row.product_id);
          var hay = ((p ? p.code + ' ' + p.name : '')).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      }).sort(function (a, b) { return b.sell_through_rate - a.sell_through_rate; });

      var paged = App.paginateList(perf, state.page, 8);
      state.page = paged.page;

      body.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm bán chạy</div><div class="kpi-value text-success">' + fastCnt + '</div><div class="kpi-delta neutral">Sell-through &ge; 65%</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm bình thường</div><div class="kpi-value">' + normCnt + '</div><div class="kpi-delta neutral">Tiêu thụ ổn định</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm bán chậm</div><div class="kpi-value text-danger">' + slowCnt + '</div><div class="kpi-delta neutral">Sell-through &lt; 30% hoặc chững bán &ge; 5d</div></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Bảng xếp hạng sức bán (' + App.formatDate(from) + ' – ' + App.formatDate(to) + ')</h3><span class="card-subtitle">Bấm một sản phẩm để xem chi tiết tồn kho theo lô</span></div>' +
          (perf.length === 0
            ? App.renderEmptyState('Không có sản phẩm phù hợp điều kiện lọc')
            : '<div class="table-responsive"><table class="data-table"><thead><tr>' +
                '<th>Mã SP</th><th>Sản phẩm</th><th>Nhóm hàng</th>' +
                '<th class="text-right">Tổng bán</th><th class="text-right">TB/ngày</th><th class="text-right">Ngày tồn kho</th><th class="text-right">Từ lần bán cuối</th><th class="text-right">Sell-through %</th><th>Phân loại</th>' +
              '</tr></thead><tbody>' +
              paged.rows.map(function (row) {
                var prod = App.getProductById(row.product_id);
                var tagCls = row.class_sell === 'Bán chạy' ? 'status-success' : (row.class_sell === 'Bán chậm' ? 'status-danger' : 'status-info');
                return '<tr class="row-clickable sp-prod-row" data-pid="' + row.product_id + '">' +
                  '<td class="num">' + App.escapeHtml(prod ? prod.code : '') + '</td>' +
                  '<td class="fw-600">' + App.escapeHtml(prod ? prod.name : '') + '</td>' +
                  '<td>' + App.escapeHtml(prod ? App.getCategoryName(prod.category_id) : '') + '</td>' +
                  '<td class="text-right num">' + App.formatNumber(row.total_sold) + '</td>' +
                  '<td class="text-right num">' + App.formatDecimal(row.avg_daily_sales, 2) + '</td>' +
                  '<td class="text-right num">' + (row.days_of_stock >= 999 ? '—' : App.formatDecimal(row.days_of_stock, 1) + ' ngày') + '</td>' +
                  '<td class="text-right num">' + row.days_since_last_sale + ' ngày</td>' +
                  '<td class="text-right num fw-600">' + App.formatDecimal(row.sell_through_rate, 1) + '%</td>' +
                  '<td><span class="status-tag ' + tagCls + '">' + App.escapeHtml(row.class_sell) + '</span></td>' +
                '</tr>';
              }).join('') +
              '</tbody></table></div>' +
              App.renderPagination(paged, 'sp-list')) +
        '</div>';

      document.querySelectorAll('.sp-prod-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openProductStockDrawer(Number(tr.getAttribute('data-pid')), bId, true);
        });
      });

      App.bindPagination('sp-list', function (next) {
        state.page = next;
        draw();
      });
    }

    draw();
  }

  // =========================================================================
  // 10. SO SÁNH CHI NHÁNH (Structured AI Insights)
  // =========================================================================
  function renderChainCompareBranchesPage(ctx) {
    var branchCheckboxes = D.branches.map(function (b, idx) {
      return '<label class="checkbox-item"><input type="checkbox" name="cmp-branch" value="' + b.id + '"' + (idx < 3 ? ' checked' : '') + '> <span>' + App.escapeHtml(b.name) + '</span></label>';
    }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>So sánh hiệu quả giữa các chi nhánh</h2><p>Chọn từ hai chi nhánh trở lên để đối chiếu doanh thu, sản lượng và lợi nhuận gộp.</p></div></div>' +
      '<div class="card mb-20">' +
        '<div class="form-group"><span class="form-label">Chọn chi nhánh cần so sánh (ít nhất 2 chi nhánh)</span><div class="checkbox-list">' + branchCheckboxes + '</div></div>' +
        '<div class="filter-bar" style="padding:0;border:none;margin:10px 0 0 0;">' +
          '<div class="form-group"><label class="form-label" for="cb-from">Từ ngày</label><input type="date" class="form-control" id="cb-from" value="' + D.addDays(D.AS_OF_DATE, -29) + '"></div>' +
          '<div class="form-group"><label class="form-label" for="cb-to">Đến ngày</label><input type="date" class="form-control" id="cb-to" value="' + D.AS_OF_DATE + '"></div>' +
          '<button type="button" class="btn btn-primary" id="cb-run-btn">So sánh chi nhánh</button>' +
        '</div>' +
      '</div>' +
      '<div id="cb-error-slot"></div>' +
      '<div id="cb-body"></div>';

    document.getElementById('cb-run-btn').addEventListener('click', runCompare);

    function runCompare() {
      var selectedIds = Array.prototype.slice.call(document.querySelectorAll('input[name="cmp-branch"]:checked'))
        .map(function (el) { return Number(el.value); });
      var from = document.getElementById('cb-from').value;
      var to = document.getElementById('cb-to').value;
      var errSlot = document.getElementById('cb-error-slot');
      var body = document.getElementById('cb-body');

      if (selectedIds.length < 2) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn ít nhất hai chi nhánh');
        body.innerHTML = '';
        return;
      }
      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        body.innerHTML = '';
        return;
      }
      errSlot.innerHTML = '';

      var results = selectedIds.map(function (bId) {
        var rows = App.filterSales({ branchId: bId, fromDate: from, toDate: to });
        var sum = App.summarizeSales(rows);
        return {
          branch_id: bId,
          name: App.getBranchName(bId),
          hasData: rows.length > 0,
          revenue: sum.revenue,
          quantity: sum.quantity,
          profit: sum.profit
        };
      });

      var withData = results.filter(function (r) { return r.hasData; }).sort(function (a, b) { return b.revenue - a.revenue; });
      var noData = results.filter(function (r) { return !r.hasData; });

      var totalChainRev = withData.reduce(function (s, r) { return s + r.revenue; }, 0);
      var totalChainProf = withData.reduce(function (s, r) { return s + r.profit; }, 0);

      var aiSections = [];
      if (withData.length >= 1) {
        var leader = withData[0];
        var laggard = withData[withData.length - 1];
        var gap = (withData.length >= 2 && laggard.revenue > 0) ? ((leader.revenue - laggard.revenue) / laggard.revenue) * 100 : 0;
        var leaderShare = totalChainRev > 0 ? (leader.revenue / totalChainRev) * 100 : 0;

        aiSections = [
          {
            label: 'Điểm nổi bật',
            text: 'Tổng doanh thu nhóm chi nhánh được chọn đạt ' + App.formatVND(totalChainRev) + ' và lợi nhuận gộp ' + App.formatVND(totalChainProf) + ' trong giai đoạn ' + App.formatDate(from) + ' – ' + App.formatDate(to) + '.'
          },
          {
            label: 'Chi nhánh có kết quả tốt',
            text: leader.name + ' dẫn đầu với doanh thu ' + App.formatVND(leader.revenue) + ' (chiếm ' + App.formatDecimal(leaderShare, 1) + '% nhóm đối chiếu) và lợi nhuận gộp ' + App.formatVND(leader.profit) + '.'
          },
          {
            label: 'Chi nhánh cần cải thiện',
            text: noData.length > 0
              ? noData.map(function (x) { return x.name; }).join(', ') + ' chưa phát sinh dữ liệu bán hàng trong giai đoạn đã chọn; cần kiểm tra tiến độ import dữ liệu.'
              : (leader.branch_id !== laggard.branch_id
                  ? laggard.name + ' có doanh thu thấp nhất (' + App.formatVND(laggard.revenue) + '), cần rà soát cơ cấu mặt hàng bán chạy và tồn kho bổ sung.'
                  : 'Các chi nhánh đang vận hành tương đồng.')
          },
          {
            label: 'Nhận định dựa trên số liệu',
            text: withData.length >= 2 && leader.branch_id !== laggard.branch_id
              ? 'Chênh lệch doanh thu giữa chi nhánh dẫn đầu và thấp nhất là ' + App.formatDecimal(gap, 1) + '%. Đề xuất điều chuyển nguồn cung ưu tiên theo tốc độ tiêu thụ thực tế của từng chi nhánh.'
              : 'Cần mở rộng phạm vi ngày hoặc chọn thêm chi nhánh có dữ liệu để tăng độ tin cậy đối chiếu.'
          }
        ];
      } else {
        aiSections = [
          { label: 'Điểm nổi bật', text: 'Các chi nhánh được chọn đều chưa có dữ liệu bán hàng trong giai đoạn này.' },
          { label: 'Chi nhánh có kết quả tốt', text: 'Chưa ghi nhận chi nhánh có doanh thu.' },
          { label: 'Chi nhánh cần cải thiện', text: 'Kiểm tra lịch sử import dữ liệu SALES tại các chi nhánh.' },
          { label: 'Nhận định dựa trên số liệu', text: 'Không đủ số liệu để lập đối chiếu hiệu quả kinh doanh.' }
        ];
      }

      body.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Số chi nhánh đối chiếu</div><div class="kpi-value">' + results.length + '</div><div class="kpi-delta neutral">' + withData.length + ' chi nhánh có dữ liệu</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng doanh thu nhóm</div><div class="kpi-value">' + App.formatVND(totalChainRev) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng lợi nhuận gộp nhóm</div><div class="kpi-value">' + App.formatVND(totalChainProf) + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Biểu đồ đối chiếu doanh thu &amp; lợi nhuận gộp</h3><span class="card-subtitle">Đơn vị: VNĐ</span></div>' +
          '<div class="chart-box"><canvas id="cb-chart"></canvas></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Bảng số liệu so sánh</h3></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Chi nhánh</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th><th class="text-right">Lợi nhuận gộp</th><th>Tình trạng dữ liệu</th></tr></thead><tbody>' +
          results.map(function (r) {
            if (!r.hasData) {
              return '<tr><td class="fw-600">' + App.escapeHtml(r.name) + '</td><td class="text-right num">—</td><td class="text-right num">—</td><td class="text-right num">—</td><td><span class="status-tag status-warning">Chưa có dữ liệu</span></td></tr>';
            }
            return '<tr><td class="fw-600">' + App.escapeHtml(r.name) + '</td><td class="text-right num">' + App.formatNumber(r.quantity) + '</td><td class="text-right num fw-600">' + App.formatVND(r.revenue) + '</td><td class="text-right num text-success">' + App.formatVND(r.profit) + '</td><td><span class="status-tag status-success">Đủ dữ liệu</span></td></tr>';
          }).join('') +
          '</tbody></table></div>' +
        '</div>' +
        renderStructuredAiBox('Tóm tắt nhận xét từ AI', aiSections);

      App.renderChart('cb-chart', function (colors) {
        return {
          type: 'bar',
          data: {
            labels: results.map(function (r) { return r.name; }),
            datasets: [
              { label: 'Doanh thu (₫)', data: results.map(function (r) { return r.revenue; }), backgroundColor: colors.palette[0], borderRadius: 5 },
              { label: 'Lợi nhuận gộp (₫)', data: results.map(function (r) { return r.profit; }), backgroundColor: colors.palette[2], borderRadius: 5 }
            ]
          },
          options: {
            plugins: {
              legend: { labels: { color: colors.text } },
              tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + App.formatVND(c.parsed.y); } } }
            },
            scales: {
              x: { ticks: { color: colors.text }, grid: { display: false } },
              y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
            }
          }
        };
      });
    }

    runCompare();
  }

  // =========================================================================
  // 11. SO SÁNH GIỮA HAI GIAI ĐOẠN (Quản lý chuỗi)
  // =========================================================================
  function renderChainComparePeriodsPage(ctx) {
    var branchOpts = '<option value="">Toàn chuỗi</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>So sánh kết quả kinh doanh giữa hai giai đoạn</h2><p>Đo lường biến động tuyệt đối và phần trăm tăng trưởng giữa Giai đoạn A và Giai đoạn B.</p></div></div>' +
      '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="cp-branch">Phạm vi</label><select class="form-control" id="cp-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="cp-a-from">Giai đoạn A - Từ</label><input type="date" class="form-control" id="cp-a-from" value="' + D.addDays(D.AS_OF_DATE, -59) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="cp-a-to">Giai đoạn A - Đến</label><input type="date" class="form-control" id="cp-a-to" value="' + D.addDays(D.AS_OF_DATE, -30) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="cp-b-from">Giai đoạn B - Từ</label><input type="date" class="form-control" id="cp-b-from" value="' + D.addDays(D.AS_OF_DATE, -29) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="cp-b-to">Giai đoạn B - Đến</label><input type="date" class="form-control" id="cp-b-to" value="' + D.AS_OF_DATE + '"></div>' +
        '<button type="button" class="btn btn-primary" id="cp-run">So sánh</button>' +
      '</div>' +
      '<div id="cp-error-slot"></div>' +
      '<div id="cp-body"></div>';

    document.getElementById('cp-run').addEventListener('click', runCompare);

    function runCompare() {
      var af = document.getElementById('cp-a-from').value;
      var at = document.getElementById('cp-a-to').value;
      var bf = document.getElementById('cp-b-from').value;
      var bt = document.getElementById('cp-b-to').value;
      var bId = document.getElementById('cp-branch').value ? Number(document.getElementById('cp-branch').value) : null;
      var errSlot = document.getElementById('cp-error-slot');
      var body = document.getElementById('cp-body');

      if (!af || !at || !bf || !bt || af > at || bf > bt || (af === bf && at === bt)) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Giai đoạn so sánh không hợp lệ');
        body.innerHTML = '';
        return;
      }
      errSlot.innerHTML = '';

      var sumA = App.summarizeSales(App.filterSales({ branchId: bId, fromDate: af, toDate: at }));
      var sumB = App.summarizeSales(App.filterSales({ branchId: bId, fromDate: bf, toDate: bt }));

      if (sumA.quantity === 0 && sumB.quantity === 0) {
        App.destroyChart('cp-chart');
        body.innerHTML = App.renderEmptyState('Không có dữ liệu ở cả hai giai đoạn được chọn');
        return;
      }

      var metrics = [
        { label: 'Doanh thu', a: sumA.revenue, b: sumB.revenue, isMoney: true },
        { label: 'Sản lượng bán', a: sumA.quantity, b: sumB.quantity, isMoney: false },
        { label: 'Lợi nhuận gộp', a: sumA.profit, b: sumB.profit, isMoney: true }
      ];

      body.innerHTML =
        '<div class="kpi-grid">' +
          metrics.map(function (m) {
            var diff = m.b - m.a;
            var pct = m.a > 0 ? (diff / m.a) * 100 : null;
            var fmt = m.isMoney ? App.formatVND : App.formatNumber;
            return (
              '<div class="kpi-card">' +
                '<div class="kpi-label">' + m.label + ' (Giai đoạn B)</div>' +
                '<div class="kpi-value">' + fmt(m.b) + '</div>' +
                '<div class="kpi-delta ' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '▲ +' : '▼ ') + (pct === null ? '—' : App.formatDecimal(Math.abs(pct), 1) + '%') + ' so với Giai đoạn A</div>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Bảng đối chiếu Giai đoạn A và Giai đoạn B</h3></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            '<th>Chỉ số</th><th class="text-right">Giai đoạn A (' + App.formatDate(af) + ' – ' + App.formatDate(at) + ')</th><th class="text-right">Giai đoạn B (' + App.formatDate(bf) + ' – ' + App.formatDate(bt) + ')</th><th class="text-right">Chênh lệch (B - A)</th><th class="text-right">Thay đổi (%)</th>' +
          '</tr></thead><tbody>' +
          metrics.map(function (m) {
            var diff = m.b - m.a;
            var pct = m.a > 0 ? (diff / m.a) * 100 : null;
            var cls = diff >= 0 ? 'text-success' : 'text-danger';
            var fmt = m.isMoney ? App.formatVND : App.formatNumber;
            return '<tr>' +
              '<td class="fw-600">' + m.label + '</td>' +
              '<td class="text-right num">' + fmt(m.a) + '</td>' +
              '<td class="text-right num fw-600">' + fmt(m.b) + '</td>' +
              '<td class="text-right num fw-600 ' + cls + '">' + (diff >= 0 ? '+' : '') + fmt(diff) + '</td>' +
              '<td class="text-right num fw-600 ' + cls + '">' + (pct === null ? '—' : (diff >= 0 ? '+' : '') + App.formatDecimal(pct, 1) + '%') + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Biểu đồ so sánh Doanh thu và Lợi nhuận gộp</h3><span class="card-subtitle">Đơn vị: VNĐ</span></div>' +
          '<div class="chart-box-sm"><canvas id="cp-chart"></canvas></div>' +
        '</div>';

      App.renderChart('cp-chart', function (colors) {
        return {
          type: 'bar',
          data: {
            labels: ['Doanh thu', 'Lợi nhuận gộp'],
            datasets: [
              { label: 'Giai đoạn A', data: [sumA.revenue, sumA.profit], backgroundColor: colors.palette[1], borderRadius: 5, maxBarThickness: 50 },
              { label: 'Giai đoạn B', data: [sumB.revenue, sumB.profit], backgroundColor: colors.palette[0], borderRadius: 5, maxBarThickness: 50 }
            ]
          },
          options: {
            plugins: {
              legend: { labels: { color: colors.text } },
              tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + App.formatVND(c.parsed.y); } } }
            },
            scales: {
              x: { ticks: { color: colors.text }, grid: { display: false } },
              y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
            }
          }
        };
      });
    }

    runCompare();
  }

  // =========================================================================
  // 12. DỰ BÁO NHU CẦU TIÊU THỤ (Split Config + Result Workspace + Pagination)
  // =========================================================================
  function renderChainForecastPage(ctx) {
    var models = D.getModels();
    var activeModel = models.find(function (m) { return m.is_active; });
    var state = { page: 1, lastResult: null };

    var branchOpts = '<option value="">Toàn chuỗi</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
    var catOpts = '<option value="">Tất cả nhóm hàng</option>' +
      D.categories.map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');
    var prodOpts = '<option value="">Tất cả sản phẩm trong nhóm</option>' +
      D.products.map(function (p) { return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div><h2>Dự báo nhu cầu tiêu thụ (AI)</h2><p>Khởi chạy dự báo sản lượng theo ngày hoặc tuần dựa trên mô hình AI đang kích hoạt.</p></div>' +
        '<a href="forecast-history.html" class="btn btn-secondary">Lịch sử dự báo</a>' +
      '</div>' +
      '<div class="grid-config-main">' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Cấu hình tham số dự báo</h3></div>' +
          '<div class="alert-banner ' + (activeModel ? 'info' : 'error') + ' mb-16">' +
            (activeModel
              ? '<div><strong>Mô hình hiện hành:</strong><br><span class="num">' + App.escapeHtml(activeModel.version) + '</span> · R² = ' + activeModel.metrics.r2 + '</div>'
              : '<div>Chưa có mô hình AI nào được kích hoạt.</div>') +
          '</div>' +
          '<div style="display:grid;gap:12px;">' +
            '<div class="form-group"><label class="form-label" for="fc-branch">Phạm vi chi nhánh</label><select class="form-control" id="fc-branch">' + branchOpts + '</select></div>' +
            '<div class="form-group"><label class="form-label" for="fc-cat">Nhóm hàng</label><select class="form-control" id="fc-cat">' + catOpts + '</select></div>' +
            '<div class="form-group"><label class="form-label" for="fc-prod">Sản phẩm</label><select class="form-control" id="fc-prod">' + prodOpts + '</select></div>' +
            '<div class="form-group"><label class="form-label" for="fc-gran">Độ chi tiết</label><select class="form-control" id="fc-gran"><option value="DAILY">Theo ngày (DAILY)</option><option value="WEEKLY">Theo tuần (WEEKLY)</option></select></div>' +
            '<div class="form-group"><label class="form-label" for="fc-from">Dự báo từ</label><input type="date" class="form-control" id="fc-from" value="' + D.addDays(D.AS_OF_DATE, 1) + '"></div>' +
            '<div class="form-group"><label class="form-label" for="fc-to">Dự báo đến</label><input type="date" class="form-control" id="fc-to" value="' + D.addDays(D.AS_OF_DATE, 14) + '"></div>' +
            '<button type="button" class="btn btn-primary btn-block" id="fc-run-btn">Thực hiện dự báo</button>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div id="fc-error-slot"></div>' +
          '<div id="fc-result-slot">' +
            '<div class="card">' +
              App.renderEmptyState('Sẵn sàng chạy dự báo nhu cầu', 'Chọn ít nhất một phạm vi chi nhánh, nhóm hàng hoặc sản phẩm ở khung cấu hình bên trái rồi nhấn Thực hiện dự báo.') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var catEl = document.getElementById('fc-cat');
    var prodEl = document.getElementById('fc-prod');
    catEl.addEventListener('change', function () {
      var cid = Number(catEl.value || 0);
      var list = cid ? D.products.filter(function (p) { return p.category_id === cid; }) : D.products;
      prodEl.innerHTML = '<option value="">Tất cả sản phẩm trong nhóm</option>' +
        list.map(function (p) { return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>'; }).join('');
    });

    document.getElementById('fc-run-btn').addEventListener('click', runForecast);

    function drawForecastOutput() {
      var res = state.lastResult;
      if (!res) return;
      var resSlot = document.getElementById('fc-result-slot');
      var paged = App.paginateList(res.details, state.page, 7);
      state.page = paged.page;

      resSlot.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Tổng nhu cầu dự báo</div><div class="kpi-value">' + App.formatNumber(res.totalPred) + '</div><div class="kpi-delta neutral">Đơn vị sản lượng</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Số điểm dự báo</div><div class="kpi-value">' + res.details.length + '</div><div class="kpi-delta neutral">' + res.granularity + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Phiên bản mô hình</div><div class="kpi-value" style="font-size:15px;">' + App.escapeHtml(activeModel.version) + '</div><div class="kpi-delta neutral">Mã dự báo #' + res.saved.id + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Biểu đồ lịch sử tiêu thụ và dự báo</h3><span class="card-subtitle">14 ngày gần nhất vs Kỳ dự báo</span></div>' +
          '<div class="chart-box"><canvas id="fc-chart"></canvas></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Bảng chi tiết dự báo (forecast_details)</h3></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Ngày / Kỳ bắt đầu</th><th>Phạm vi</th><th class="text-right">Sản lượng dự báo</th></tr></thead><tbody>' +
          paged.rows.map(function (d) {
            return '<tr><td class="num fw-600">' + App.formatDate(d.period_date) + '</td><td>' + App.escapeHtml(App.getBranchName(res.branchId)) + '</td><td class="text-right num fw-600">' + App.formatNumber(d.predicted_qty) + '</td></tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(paged, 'fc-details') +
        '</div>';

      App.bindPagination('fc-details', function (next) {
        state.page = next;
        drawForecastOutput();
      });

      var recentHistDates = res.histDates.slice(-14);
      var labels = recentHistDates.map(function (d) { return d.slice(5); }).concat(res.details.map(function (d) { return d.period_date.slice(5); }));
      var histSeries = recentHistDates.map(function (d) { return res.histByDay[d]; }).concat(res.details.map(function () { return null; }));
      var predSeries = recentHistDates.map(function () { return null; }).concat(res.details.map(function (d) { return d.predicted_qty; }));

      App.renderChart('fc-chart', function (colors) {
        return {
          type: 'line',
          data: {
            labels: labels,
            datasets: [
              { label: 'Lịch sử thực tế', data: histSeries, borderColor: colors.palette[1], borderWidth: 2, tension: 0.25 },
              { label: 'Nhu cầu dự báo (AI)', data: predSeries, borderColor: colors.palette[0], borderWidth: 2, borderDash: [6, 4], tension: 0.25 }
            ]
          },
          options: {
            plugins: { legend: { labels: { color: colors.text } } },
            scales: {
              x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
              y: { ticks: { color: colors.text }, grid: { color: colors.grid } }
            }
          }
        };
      });
    }

    function runForecast() {
      var errSlot = document.getElementById('fc-error-slot');
      errSlot.innerHTML = '';

      if (!activeModel) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Chưa có mô hình kích hoạt. Không thể thực hiện dự báo.');
        return;
      }

      var bId = document.getElementById('fc-branch').value ? Number(document.getElementById('fc-branch').value) : null;
      var cId = catEl.value ? Number(catEl.value) : null;
      var pId = prodEl.value ? Number(prodEl.value) : null;
      var gran = document.getElementById('fc-gran').value;
      var from = document.getElementById('fc-from').value;
      var to = document.getElementById('fc-to').value;

      if (!cId && !pId && !bId) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn ít nhất một phạm vi chi nhánh, nhóm hàng hoặc sản phẩm để dự báo.');
        return;
      }
      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian dự báo không hợp lệ');
        return;
      }

      var histFrom = D.addDays(D.AS_OF_DATE, -29);
      var histRows = App.filterSales({ branchId: bId, categoryId: cId, productId: pId, fromDate: histFrom, toDate: D.AS_OF_DATE });
      var distinctDays = {};
      histRows.forEach(function (r) { distinctDays[r.sale_date] = true; });
      if (Object.keys(distinctDays).length < 7) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Thiếu dữ liệu lịch sử để huấn luyện/dự báo cho phạm vi này.');
        return;
      }

      var histByDay = {};
      histRows.forEach(function (r) {
        histByDay[r.sale_date] = (histByDay[r.sale_date] || 0) + r.quantity;
      });
      var histDates = Object.keys(histByDay).sort();
      var avgDaily = histRows.reduce(function (s, r) { return s + r.quantity; }, 0) / Math.max(1, histDates.length);

      var horizonDays = D.diffDays(from, to) + 1;
      var details = [];
      if (gran === 'DAILY') {
        for (var i = 0; i < horizonDays; i++) {
          var dtStr = D.addDays(from, i);
          var dow = new Date(dtStr + 'T00:00:00Z').getUTCDay();
          var factor = (dow === 0 || dow === 6) ? 1.22 : (dow === 5 ? 1.08 : 0.95);
          details.push({
            branch_id: bId,
            product_id: pId,
            period_date: dtStr,
            predicted_qty: Math.max(1, Math.round(avgDaily * factor))
          });
        }
      } else {
        for (var w = 0; w < horizonDays; w += 7) {
          var wDate = D.addDays(from, w);
          var daysInWeek = Math.min(7, horizonDays - w);
          details.push({
            branch_id: bId,
            product_id: pId,
            period_date: wDate,
            predicted_qty: Math.max(1, Math.round(avgDaily * daysInWeek * 1.04))
          });
        }
      }

      var saved = D.addForecast({
        model_version_id: activeModel.id,
        created_by: ctx.user.id,
        branch_id: bId,
        product_id: pId,
        category_id: cId,
        granularity: gran,
        forecast_from: from,
        forecast_to: to,
        created_at: D.AS_OF_DATE + ' ' + new Date().toTimeString().slice(0, 8)
      }, details);

      var totalPred = details.reduce(function (s, d) { return s + d.predicted_qty; }, 0);
      errSlot.innerHTML = App.renderAlertBanner('success', 'Dự báo thành công (Mã dự báo #' + saved.id + ').');

      state.page = 1;
      state.lastResult = {
        saved: saved,
        branchId: bId,
        granularity: gran,
        details: details,
        totalPred: totalPred,
        histByDay: histByDay,
        histDates: histDates
      };
      drawForecastOutput();
    }
  }

  // =========================================================================
  // 13. TẠO ĐỀ XUẤT NHẬP HÀNG (AI - Pagination + Detail Drawer + Structured AI)
  // =========================================================================
  function renderChainReplenishmentPage(ctx) {
    var branchOpts = D.branches.map(function (b) {
      return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>';
    }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Tạo đề xuất nhập hàng thông minh (AI)</h2><p>Tính toán lượng nhập tối ưu dựa trên nhu cầu dự báo và tồn kho khả dụng (có loại trừ hàng cận hạn &le; 7 ngày).</p></div></div>' +
      '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="cr-branch">Chi nhánh</label><select class="form-control" id="cr-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="cr-from">Kỳ áp dụng từ</label><input type="date" class="form-control" id="cr-from" value="' + D.addDays(D.AS_OF_DATE, 1) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="cr-to">Đến ngày</label><input type="date" class="form-control" id="cr-to" value="' + D.addDays(D.AS_OF_DATE, 14) + '"></div>' +
        '<label class="checkbox-item" style="margin-bottom:6px;"><input type="checkbox" id="cr-sim-err"> <span>Mô phỏng lỗi Gemini API</span></label>' +
        '<button type="button" class="btn btn-primary" id="cr-gen-btn">Tạo đề xuất AI</button>' +
      '</div>' +
      '<div id="cr-error-slot"></div>' +
      '<div id="cr-body"></div>';

    var state = { page: 1, lastGenerated: null };
    document.getElementById('cr-gen-btn').addEventListener('click', generateProposal);

    function drawProposalBody() {
      var gen = state.lastGenerated;
      if (!gen) return;
      var body = document.getElementById('cr-body');
      var paged = App.paginateList(gen.items, state.page, 8);
      state.page = paged.page;

      var needCount = gen.items.filter(function (x) { return x.proposed_qty > 0; }).length;
      var totalImport = gen.items.reduce(function (s, x) { return s + x.proposed_qty; }, 0);
      var totalExcluded = gen.items.reduce(function (s, x) { return s + x.near_exp_excluded; }, 0);

      body.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Chi nhánh áp dụng</div><div class="kpi-value" style="font-size:16px;">' + App.escapeHtml(App.getBranchName(gen.branch_id)) + '</div><div class="kpi-delta neutral">' + App.formatDate(gen.period_from) + ' – ' + App.formatDate(gen.period_to) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Sản phẩm cần nhập bổ sung</div><div class="kpi-value">' + needCount + ' / ' + gen.items.length + '</div><div class="kpi-delta neutral">Bấm dòng để xem lô tồn kho</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Tổng SL đề xuất nhập</div><div class="kpi-value">' + App.formatNumber(totalImport) + '</div><div class="kpi-delta neutral">Loại trừ cận hạn: ' + App.formatNumber(totalExcluded) + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header">' +
            '<div><h3 class="card-title">Bảng tính đề xuất nhập hàng (' + App.escapeHtml(App.getBranchName(gen.branch_id)) + ')</h3><div class="card-subtitle">Kỳ áp dụng: ' + App.formatDate(gen.period_from) + ' – ' + App.formatDate(gen.period_to) + '</div></div>' +
            '<button type="button" class="btn btn-primary" id="cr-save-btn">Lưu đề xuất</button>' +
          '</div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            '<th>Mã SP</th><th>Sản phẩm</th><th class="text-right">Nhu cầu dự báo</th><th class="text-right">Tồn khả dụng</th><th class="text-right">Loại trừ (&le;7d)</th><th class="text-right">SL đề xuất nhập</th><th>Ghi chú</th>' +
          '</tr></thead><tbody>' +
          paged.rows.map(function (it, idx) {
            var need = it.proposed_qty > 0;
            return '<tr class="row-clickable cr-item-row" data-idx="' + idx + '">' +
              '<td class="num">' + App.escapeHtml(it.product.code) + '</td>' +
              '<td class="fw-600">' + App.escapeHtml(it.product.name) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.forecast_qty) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.stock_qty) + '</td>' +
              '<td class="text-right num text-warning">' + App.formatNumber(it.near_exp_excluded) + '</td>' +
              '<td class="text-right num fw-700 ' + (need ? 'text-accent' : '') + '">' + App.formatNumber(it.proposed_qty) + '</td>' +
              '<td>' + (need ? '<span class="status-tag status-info">Cần nhập bổ sung</span>' : '<span class="status-tag status-neutral">Chưa cần nhập thêm</span>') + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(paged, 'cr-items') +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Biểu đồ Dự báo nhu cầu vs Tồn khả dụng vs Đề xuất nhập</h3></div>' +
          '<div class="chart-box"><canvas id="cr-chart"></canvas></div>' +
        '</div>' +
        (gen.simGeminiErr
          ? App.renderAlertBanner('warning', 'Dịch vụ giải thích Gemini tạm thời gặp lỗi kết nối. Bảng số lượng đề xuất phía trên vẫn hợp lệ và có thể lưu.')
          : renderStructuredAiBox('Giải thích đề xuất từ Gemini AI', buildReplenishmentAiSections(gen.branch_id, gen.items, gen.explanation)));

      document.querySelectorAll('.cr-item-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openReplenishmentItemDrawer(gen.branch_id, paged.rows[Number(tr.getAttribute('data-idx'))]);
        });
      });

      App.bindPagination('cr-items', function (next) {
        state.page = next;
        drawProposalBody();
      });

      App.renderChart('cr-chart', function (colors) {
        return {
          type: 'bar',
          data: {
            labels: gen.items.map(function (it) { return it.product.code; }),
            datasets: [
              { label: 'Nhu cầu dự báo', data: gen.items.map(function (it) { return it.forecast_qty; }), backgroundColor: colors.palette[1] },
              { label: 'Tồn khả dụng', data: gen.items.map(function (it) { return it.stock_qty; }), backgroundColor: colors.palette[3] },
              { label: 'Đề xuất nhập', data: gen.items.map(function (it) { return it.proposed_qty; }), backgroundColor: colors.palette[0] }
            ]
          },
          options: {
            plugins: { legend: { labels: { color: colors.text } } },
            scales: {
              x: { ticks: { color: colors.text }, grid: { display: false } },
              y: { ticks: { color: colors.text }, grid: { color: colors.grid } }
            }
          }
        };
      });

      document.getElementById('cr-save-btn').addEventListener('click', function () {
        D.addProposal({
          branch_id: gen.branch_id,
          forecast_id: null,
          created_by: ctx.user.id,
          period_from: gen.period_from,
          period_to: gen.period_to,
          explanation: gen.explanation,
          created_at: D.AS_OF_DATE + ' ' + new Date().toTimeString().slice(0, 8)
        }, gen.items.map(function (it) {
          return {
            product_id: it.product_id,
            forecast_qty: it.forecast_qty,
            stock_qty: it.stock_qty,
            proposed_qty: it.proposed_qty
          };
        }));
        App.showToast('Đã lưu đề xuất nhập hàng! Chủ chi nhánh đã có thể xem đề xuất này.', 'success');
      });
    }

    function generateProposal() {
      var errSlot = document.getElementById('cr-error-slot');
      var bId = Number(document.getElementById('cr-branch').value);
      var from = document.getElementById('cr-from').value;
      var to = document.getElementById('cr-to').value;
      var simGeminiErr = document.getElementById('cr-sim-err').checked;

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian kỳ áp dụng không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var horizonDays = D.diffDays(from, to) + 1;
      var perf = D.computeSalePerformance(bId, D.addDays(D.AS_OF_DATE, -29), D.AS_OF_DATE);

      var items = D.products.map(function (p) {
        var row = perf.find(function (x) { return x.product_id === p.id; });
        var avg = row ? row.avg_daily_sales : 3;
        var forecastQty = Math.max(4, Math.round(avg * horizonDays * 1.06));
        var usableStock = D.storage
          .filter(function (s) {
            return s.branch_id === bId && s.product_id === p.id && D.diffDays(D.AS_OF_DATE, s.expiry_date) > 7;
          })
          .reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);
        var nearExpQty = D.storage
          .filter(function (s) {
            return s.branch_id === bId && s.product_id === p.id && D.diffDays(D.AS_OF_DATE, s.expiry_date) <= 7;
          })
          .reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);

        var proposedQty = Math.max(0, forecastQty + Math.round(p.min_stock * 0.4) - usableStock);
        return {
          product: p,
          product_id: p.id,
          forecast_qty: forecastQty,
          stock_qty: usableStock,
          near_exp_excluded: nearExpQty,
          proposed_qty: proposedQty
        };
      });

      var needItems = items.filter(function (x) { return x.proposed_qty > 0; });
      var explanationText =
        'Đề xuất nhập hàng cho ' + App.getBranchName(bId) + ' (kỳ ' + App.formatDate(from) + ' – ' + App.formatDate(to) + '): ' +
        'Có ' + needItems.length + '/' + items.length + ' sản phẩm cần nhập bổ sung do nhu cầu dự báo vượt tồn kho khả dụng. ' +
        'Hệ thống đã tự động loại trừ các lô có hạn sử dụng <= 7 ngày khỏi tồn kho khả dụng để tránh thiếu hụt hàng đạt chuẩn bán.';

      state.page = 1;
      state.lastGenerated = {
        branch_id: bId,
        period_from: from,
        period_to: to,
        simGeminiErr: simGeminiErr,
        explanation: simGeminiErr ? 'Không thể kết nối dịch vụ giải thích Gemini tại thời điểm tạo. Số lượng đề xuất vẫn được tính toán đầy đủ từ mô hình dự báo.' : explanationText,
        items: items
      };
      drawProposalBody();
    }

    generateProposal();
  }

  // =========================================================================
  // 14. SO SÁNH DỰ BÁO VỚI THỰC TẾ (Quản lý chuỗi + Pagination)
  // =========================================================================
  function renderChainForecastComparePage(ctx) {
    var list = D.getForecasts();
    var models = D.getModels();
    var params = new URLSearchParams(window.location.search);
    var preselectedId = Number(params.get('forecast_id') || 0);
    var state = { page: 1 };

    var opts = list.map(function (f) {
      var prod = f.product_id ? App.getProductById(f.product_id) : null;
      var cat = f.category_id ? App.getCategoryName(f.category_id) : 'Tất cả nhóm';
      var label = '#' + f.id + ' · ' + App.getBranchName(f.branch_id) + ' · ' + (prod ? prod.name : cat) + ' (' + App.formatDate(f.forecast_from) + ' – ' + App.formatDate(f.forecast_to) + ')';
      return '<option value="' + f.id + '"' + (f.id === preselectedId ? ' selected' : '') + '>' + App.escapeHtml(label) + '</option>';
    }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div><h2>So sánh dự báo với thực tế</h2><p>Đánh giá độ chính xác của mô hình AI bằng các chỉ số MAE, RMSE, R² và sai lệch theo từng ngày.</p></div>' +
        '<a href="forecast-history.html" class="btn btn-secondary">Về lịch sử dự báo</a>' +
      '</div>' +
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="fcc-select">Chọn bản dự báo đã lưu</label><select class="form-control" id="fcc-select">' + opts + '</select></div>' +
      '</div>' +
      '<div id="fcc-body"></div>';

    var sel = document.getElementById('fcc-select');
    sel.addEventListener('change', function () { state.page = 1; drawCompare(); });

    function drawCompare() {
      var fcId = Number(sel.value);
      var fc = list.find(function (f) { return f.id === fcId; });
      var body = document.getElementById('fcc-body');
      if (!fc) {
        body.innerHTML = App.renderEmptyState('Không có bản dự báo nào');
        return;
      }

      var mod = models.find(function (m) { return m.id === fc.model_version_id; });
      var details = D.getForecastDetails(fc.id);
      var evalRec = D.forecast_evaluations.find(function (e) { return e.forecast_id === fc.id; });

      var rows = details.map(function (d) {
        var actualRows = D.sales_records.filter(function (s) {
          if (s.sale_date !== d.period_date) return false;
          if (fc.branch_id && s.branch_id !== fc.branch_id) return false;
          if (fc.product_id && s.product_id !== fc.product_id) return false;
          if (fc.category_id) {
            var p = App.getProductById(s.product_id);
            if (!p || p.category_id !== fc.category_id) return false;
          }
          return true;
        });
        var hasActual = actualRows.length > 0;
        var actualQty = actualRows.reduce(function (sum, r) { return sum + r.quantity; }, 0);
        var diff = hasActual ? (actualQty - d.predicted_qty) : null;
        var errPct = hasActual && actualQty > 0 ? (Math.abs(diff) / actualQty) * 100 : null;
        return {
          date: d.period_date,
          predicted: d.predicted_qty,
          hasActual: hasActual,
          actual: actualQty,
          diff: diff,
          errPct: errPct
        };
      });

      var paged = App.paginateList(rows, state.page, 10);
      state.page = paged.page;

      var evaluatedCount = rows.filter(function (r) { return r.hasActual; }).length;
      if (evaluatedCount === 0) {
        App.destroyChart('fcc-chart');
        body.innerHTML =
          App.renderAlertBanner('info', 'Dự báo #' + fc.id + ' (Mô hình ' + (mod ? mod.version : '—') + ') thuộc kỳ tương lai (' + App.formatDate(fc.forecast_from) + ' – ' + App.formatDate(fc.forecast_to) + '), hiện chưa có số liệu bán hàng thực tế để đối chiếu.') +
          '<div class="card"><div class="card-header"><h3 class="card-title">Số liệu dự báo đã lưu</h3></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Ngày</th><th class="text-right">Dự báo</th><th class="text-right">Thực tế</th></tr></thead><tbody>' +
          paged.rows.map(function (r) {
            return '<tr><td class="num">' + App.formatDate(r.date) + '</td><td class="text-right num fw-600">' + App.formatNumber(r.predicted) + '</td><td class="text-right text-muted">Chưa phát sinh</td></tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(paged, 'fcc-fut') +
          '</div>';
        App.bindPagination('fcc-fut', function (next) { state.page = next; drawCompare(); });
        return;
      }

      var mae = evalRec ? evalRec.mae : 0;
      var rmse = evalRec ? evalRec.rmse : 0;
      var r2 = evalRec ? evalRec.r2 : 0;
      var nSamples = evalRec ? evalRec.n_samples : evaluatedCount;

      body.innerHTML =
        '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">MAE (Sai số tuyệt đối TB)</div><div class="kpi-value">' + App.formatDecimal(mae, 2) + '</div><div class="kpi-delta neutral">Mô hình: ' + App.escapeHtml(mod ? mod.version : '—') + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">RMSE</div><div class="kpi-value">' + App.formatDecimal(rmse, 2) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Hệ số xác định R²</div><div class="kpi-value text-success">' + App.formatDecimal(r2, 3) + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Số mẫu đối chiếu (n_samples)</div><div class="kpi-value">' + nSamples + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Biểu đồ đối chiếu Dự báo vs Thực tế</h3></div>' +
          '<div class="chart-box"><canvas id="fcc-chart"></canvas></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Bảng đối chiếu theo ngày</h3></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Ngày</th><th class="text-right">Dự báo</th><th class="text-right">Thực tế</th><th class="text-right">Chênh lệch (Thực tế - Dự báo)</th><th class="text-right">Sai số (%)</th></tr></thead><tbody>' +
          paged.rows.map(function (r) {
            return '<tr>' +
              '<td class="num fw-600">' + App.formatDate(r.date) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(r.predicted) + '</td>' +
              '<td class="text-right num fw-600">' + (r.hasActual ? App.formatNumber(r.actual) : '—') + '</td>' +
              '<td class="text-right num ' + (r.diff >= 0 ? 'text-success' : 'text-danger') + '">' + (r.diff === null ? '—' : (r.diff >= 0 ? '+' : '') + App.formatNumber(r.diff)) + '</td>' +
              '<td class="text-right num">' + (r.errPct === null ? '—' : App.formatDecimal(r.errPct, 1) + '%') + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(paged, 'fcc-rows') +
        '</div>';

      App.bindPagination('fcc-rows', function (next) { state.page = next; drawCompare(); });

      App.renderChart('fcc-chart', function (colors) {
        return {
          type: 'line',
          data: {
            labels: rows.map(function (r) { return r.date.slice(5); }),
            datasets: [
              { label: 'Dự báo', data: rows.map(function (r) { return r.predicted; }), borderColor: colors.palette[0], borderWidth: 2, borderDash: [5, 4], tension: 0.25 },
              { label: 'Thực tế', data: rows.map(function (r) { return r.hasActual ? r.actual : null; }), borderColor: colors.palette[2], borderWidth: 2, tension: 0.25 }
            ]
          },
          options: {
            plugins: { legend: { labels: { color: colors.text } } },
            scales: {
              x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
              y: { ticks: { color: colors.text }, grid: { color: colors.grid } }
            }
          }
        };
      });
    }

    drawCompare();
  }

  // =========================================================================
  // 15. LỊCH SỬ DỰ BÁO (Pagination + Detail Drawer)
  // =========================================================================
  function renderChainForecastHistoryPage(ctx) {
    var models = D.getModels();
    var state = { page: 1 };

    var branchOpts = '<option value="">Tất cả chi nhánh</option><option value="CHAIN">Toàn chuỗi</option>' +
      D.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
    var prodOpts = '<option value="">Tất cả sản phẩm</option>' +
      D.products.map(function (p) { return '<option value="' + p.id + '">' + App.escapeHtml(p.name) + '</option>'; }).join('');
    var modelOpts = '<option value="">Tất cả phiên bản</option>' +
      models.map(function (m) { return '<option value="' + m.id + '">' + App.escapeHtml(m.version) + '</option>'; }).join('');

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div><h2>Lịch sử dự báo nhu cầu</h2><p>Danh sách các lần chạy dự báo đã lưu và liên kết đối chiếu với số liệu bán hàng thực tế.</p></div>' +
        '<a href="forecast.html" class="btn btn-primary">Tạo dự báo mới</a>' +
      '</div>' +
      '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="fh-branch">Chi nhánh</label><select class="form-control" id="fh-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fh-prod">Sản phẩm</label><select class="form-control" id="fh-prod">' + prodOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fh-model">Phiên bản mô hình</label><select class="form-control" id="fh-model">' + modelOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fh-from">Từ ngày tạo</label><input type="date" class="form-control" id="fh-from" value="2026-10-01"></div>' +
        '<div class="form-group"><label class="form-label" for="fh-to">Đến ngày tạo</label><input type="date" class="form-control" id="fh-to" value="' + D.AS_OF_DATE + '"></div>' +
        '<button type="button" class="btn btn-primary" id="fh-apply">Lọc</button>' +
      '</div>' +
      '<div id="fh-error"></div>' +
      '<div class="card" id="fh-table"></div>';

    document.getElementById('fh-apply').addEventListener('click', function () { state.page = 1; draw(); });

    function openForecastDrawer(f) {
      var mod = models.find(function (m) { return m.id === f.model_version_id; });
      var prod = f.product_id ? App.getProductById(f.product_id) : null;
      var targetLabel = prod ? prod.name : (f.category_id ? 'Nhóm: ' + App.getCategoryName(f.category_id) : 'Tất cả sản phẩm');
      var details = D.getForecastDetails(f.id);
      var totalPred = details.reduce(function (s, d) { return s + d.predicted_qty; }, 0);

      App.openDrawer({
        title: 'Bản dự báo #' + f.id,
        subtitle: App.getBranchName(f.branch_id) + ' · ' + targetLabel,
        bodyHtml:
          '<div class="kv-grid">' +
            '<div><div class="kv-item-label">Thời điểm tạo</div><div class="kv-item-value num">' + App.escapeHtml(f.created_at) + '</div></div>' +
            '<div><div class="kv-item-label">Phiên bản mô hình</div><div class="kv-item-value num">' + App.escapeHtml(mod ? mod.version : '—') + '</div></div>' +
            '<div><div class="kv-item-label">Khoảng dự báo</div><div class="kv-item-value num">' + App.formatDate(f.forecast_from) + ' – ' + App.formatDate(f.forecast_to) + '</div></div>' +
            '<div><div class="kv-item-label">Granularity</div><div class="kv-item-value">' + App.escapeHtml(f.granularity) + '</div></div>' +
            '<div><div class="kv-item-label">Tổng nhu cầu dự báo</div><div class="kv-item-value num">' + App.formatNumber(totalPred) + '</div></div>' +
            '<div><div class="kv-item-label">Số điểm dự báo</div><div class="kv-item-value num">' + details.length + '</div></div>' +
          '</div>' +
          '<h4 style="margin:0 0 10px 0;font-size:14px;">Chi tiết điểm dự báo (' + details.length + ')</h4>' +
          '<div class="table-responsive"><table class="data-table" style="min-width:400px;"><thead><tr><th>Ngày / Kỳ</th><th class="text-right">Sản lượng dự báo</th></tr></thead><tbody>' +
          details.slice(0, 14).map(function (d) {
            return '<tr><td class="num">' + App.formatDate(d.period_date) + '</td><td class="text-right num fw-600">' + App.formatNumber(d.predicted_qty) + '</td></tr>';
          }).join('') +
          '</tbody></table></div>',
        footerHtml:
          '<button type="button" class="btn btn-secondary" id="fh-drawer-close">Đóng</button>' +
          '<a href="forecast-compare.html?forecast_id=' + f.id + '" class="btn btn-primary">Mở trang so sánh với thực tế</a>',
        onMount: function () {
          document.getElementById('fh-drawer-close').addEventListener('click', App.closeDrawer);
        }
      });
    }

    function draw() {
      var from = document.getElementById('fh-from').value;
      var to = document.getElementById('fh-to').value;
      var err = document.getElementById('fh-error');
      if (from && to && from > to) {
        err.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      err.innerHTML = '';

      var bVal = document.getElementById('fh-branch').value;
      var pVal = document.getElementById('fh-prod').value ? Number(document.getElementById('fh-prod').value) : null;
      var mVal = document.getElementById('fh-model').value ? Number(document.getElementById('fh-model').value) : null;

      var list = D.getForecasts().filter(function (f) {
        if (bVal === 'CHAIN' && f.branch_id !== null) return false;
        if (bVal && bVal !== 'CHAIN' && f.branch_id !== Number(bVal)) return false;
        if (pVal && f.product_id !== pVal) return false;
        if (mVal && f.model_version_id !== mVal) return false;
        var cDate = f.created_at.slice(0, 10);
        if (from && cDate < from) return false;
        if (to && cDate > to) return false;
        return true;
      });

      var slot = document.getElementById('fh-table');
      if (list.length === 0) {
        slot.innerHTML = App.renderEmptyState('Không có bản dự báo nào phù hợp bộ lọc');
        return;
      }

      var paged = App.paginateList(list, state.page, 8);
      state.page = paged.page;

      slot.innerHTML =
        '<div class="card-header"><h3 class="card-title">Danh sách các lần dự báo (' + list.length + ')</h3><span class="card-subtitle">Bấm dòng để xem chi tiết</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th>ID</th><th>Thời điểm tạo</th><th>Phạm vi</th><th>Sản phẩm / Nhóm</th><th>Khoảng dự báo</th><th>Granularity</th><th>Phiên bản mô hình</th><th class="text-right">Thao tác</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (f, idx) {
          var mod = models.find(function (m) { return m.id === f.model_version_id; });
          var prod = f.product_id ? App.getProductById(f.product_id) : null;
          var targetLabel = prod ? prod.name : (f.category_id ? 'Nhóm: ' + App.getCategoryName(f.category_id) : 'Tất cả sản phẩm');
          return '<tr class="row-clickable fh-row" data-idx="' + idx + '">' +
            '<td class="num">#' + f.id + '</td>' +
            '<td class="num">' + App.escapeHtml(f.created_at) + '</td>' +
            '<td class="fw-600">' + App.escapeHtml(App.getBranchName(f.branch_id)) + '</td>' +
            '<td>' + App.escapeHtml(targetLabel) + '</td>' +
            '<td class="num">' + App.formatDate(f.forecast_from) + ' – ' + App.formatDate(f.forecast_to) + '</td>' +
            '<td><span class="status-tag status-neutral">' + App.escapeHtml(f.granularity) + '</span></td>' +
            '<td class="num">' + App.escapeHtml(mod ? mod.version : '—') + '</td>' +
            '<td class="text-right"><a href="forecast-compare.html?forecast_id=' + f.id + '" class="btn btn-secondary btn-sm fh-cmp-link">So sánh thực tế</a></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'fh-list');

      document.querySelectorAll('.fh-cmp-link').forEach(function (a) {
        a.addEventListener('click', function (e) { e.stopPropagation(); });
      });

      document.querySelectorAll('.fh-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openForecastDrawer(paged.rows[Number(tr.getAttribute('data-idx'))]);
        });
      });

      App.bindPagination('fh-list', function (next) {
        state.page = next;
        draw();
      });
    }

    draw();
  }

  // =========================================================================
  // 16. HUẤN LUYỆN LẠI MÔ HÌNH AI (3-Step Stepper + Comparison)
  // =========================================================================
  function renderChainModelTrainingPage(ctx) {
    function renderMain() {
      var models = D.getModels();
      var active = models.find(function (m) { return m.is_active; }) || models[models.length - 1];

      ctx.container.innerHTML =
        '<div class="page-intro">' +
          '<div><h2>Huấn luyện lại mô hình AI</h2><p>Đào tạo phiên bản mô hình mới trên tập dữ liệu 90 ngày mới nhất và kiểm định chỉ số trước khi kích hoạt.</p></div>' +
          '<button type="button" class="btn btn-primary" id="train-start-btn">Bắt đầu huấn luyện</button>' +
        '</div>' +
        '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Mô hình đang kích hoạt hiện hành</h3><span class="status-tag status-success">Đang kích hoạt</span></div>' +
          '<div class="kpi-grid" style="margin-bottom:0;">' +
            '<div class="kpi-card"><div class="kpi-label">Phiên bản</div><div class="kpi-value" style="font-size:16px;">' + App.escapeHtml(active.version) + '</div></div>' +
            '<div class="kpi-card"><div class="kpi-label">Thời điểm huấn luyện</div><div class="kpi-value" style="font-size:16px;">' + App.escapeHtml(active.trained_at) + '</div></div>' +
            '<div class="kpi-card"><div class="kpi-label">MAE / RMSE</div><div class="kpi-value" style="font-size:18px;">' + active.metrics.mae + ' / ' + active.metrics.rmse + '</div></div>' +
            '<div class="kpi-card"><div class="kpi-label">R² / MAPE</div><div class="kpi-value" style="font-size:18px;">' + active.metrics.r2 + ' / ' + active.metrics.mape + '%</div></div>' +
          '</div>' +
        '</div>' +
        '<div id="train-progress-slot"></div>' +
        '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Lịch sử các phiên bản mô hình (model_versions)</h3><span class="card-subtitle">Lưu trữ đầy đủ, không xóa lịch sử cũ</span></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            '<th>ID</th><th>Phiên bản</th><th>Thời điểm huấn luyện</th><th class="text-right">MAE</th><th class="text-right">RMSE</th><th class="text-right">R²</th><th class="text-right">MAPE</th><th>Trạng thái</th><th class="text-right">Thao tác</th>' +
          '</tr></thead><tbody>' +
          models.slice().reverse().map(function (m) {
            return '<tr>' +
              '<td class="num">#' + m.id + '</td>' +
              '<td class="num fw-600">' + App.escapeHtml(m.version) + '</td>' +
              '<td class="num">' + App.escapeHtml(m.trained_at) + '</td>' +
              '<td class="text-right num">' + m.metrics.mae + '</td>' +
              '<td class="text-right num">' + m.metrics.rmse + '</td>' +
              '<td class="text-right num fw-600">' + m.metrics.r2 + '</td>' +
              '<td class="text-right num">' + m.metrics.mape + '%</td>' +
              '<td>' + (m.is_active ? '<span class="status-tag status-success">Đang kích hoạt</span>' : '<span class="status-tag status-neutral">Lưu trữ</span>') + '</td>' +
              '<td class="text-right">' +
                (!m.is_active ? '<button type="button" class="btn btn-secondary btn-sm activate-model-btn" data-id="' + m.id + '">Kích hoạt</button>' : '<span class="text-muted">Hiện hành</span>') +
              '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
        '</div>';

      document.querySelectorAll('.activate-model-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = Number(btn.getAttribute('data-id'));
          D.activateModelVersion(id);
          App.showToast('Đã kích hoạt phiên bản mô hình #' + id + '.', 'success');
          renderMain();
        });
      });

      document.getElementById('train-start-btn').addEventListener('click', function () {
        App.showConfirm({
          title: 'Xác nhận huấn luyện mô hình AI',
          message: 'Hệ thống sẽ trích xuất dữ liệu bán hàng và tồn kho mới nhất để huấn luyện lại mô hình. Quá trình mất vài giây.',
          confirmText: 'Bắt đầu huấn luyện',
          onConfirm: startTrainingFlow
        });
      });

      function startTrainingFlow() {
        var slot = document.getElementById('train-progress-slot');
        document.getElementById('train-start-btn').disabled = true;

        slot.innerHTML =
          '<div class="card mb-20">' +
            '<div class="card-header"><h3 class="card-title">Tiến trình huấn luyện mô hình mới</h3><span id="train-pct-label" class="num fw-600">15%</span></div>' +
            '<div class="progress-track"><div class="progress-fill" id="train-bar" style="width:15%;"></div></div>' +
            '<div class="stepper-bar steps-3" style="margin-bottom:0;">' +
              '<div class="step-node active" id="step-1"><span class="step-num">1</span><span>Tiền xử lý dữ liệu</span></div>' +
              '<div class="step-node" id="step-2"><span class="step-num">2</span><span>Huấn luyện mô hình</span></div>' +
              '<div class="step-node" id="step-3"><span class="step-num">3</span><span>Đánh giá chỉ số</span></div>' +
            '</div>' +
          '</div>';

        setTimeout(function () {
          var bar = document.getElementById('train-bar');
          if (!bar) return;
          bar.style.width = '55%';
          document.getElementById('train-pct-label').textContent = '55%';
          document.getElementById('step-1').className = 'step-node done';
          document.getElementById('step-2').className = 'step-node active';
        }, 600);

        setTimeout(function () {
          var bar = document.getElementById('train-bar');
          if (!bar) return;
          bar.style.width = '88%';
          document.getElementById('train-pct-label').textContent = '88%';
          document.getElementById('step-2').className = 'step-node done';
          document.getElementById('step-3').className = 'step-node active';
        }, 1250);

        setTimeout(function () {
          var nextVerNum = models.length + 1;
          var candidate = {
            version: 'v1.' + nextVerNum + '.0-hybrid-xgb',
            trained_at: D.AS_OF_DATE + ' ' + new Date().toTimeString().slice(0, 8),
            metrics: {
              mae: Math.max(5.8, Math.round((active.metrics.mae - 0.7) * 10) / 10),
              rmse: Math.max(7.9, Math.round((active.metrics.rmse - 0.9) * 10) / 10),
              r2: Math.min(0.96, Math.round((active.metrics.r2 + 0.02) * 100) / 100),
              mape: Math.max(5.2, Math.round((active.metrics.mape - 0.6) * 10) / 10)
            }
          };

          slot.innerHTML =
            '<div class="card mb-20">' +
              '<div class="card-header">' +
                '<div><h3 class="card-title">So sánh mô hình mới (' + App.escapeHtml(candidate.version) + ') với hiện hành</h3><div class="card-subtitle">Huấn luyện hoàn tất 100%</div></div>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                  '<button type="button" class="btn btn-secondary" id="save-only-btn">Lưu nhưng không kích hoạt</button>' +
                  '<button type="button" class="btn btn-primary" id="save-act-btn">Lưu và kích hoạt</button>' +
                '</div>' +
              '</div>' +
              '<div class="table-responsive"><table class="data-table"><thead><tr><th>Chỉ số</th><th class="text-right">Hiện hành (' + App.escapeHtml(active.version) + ')</th><th class="text-right">Mô hình mới (' + App.escapeHtml(candidate.version) + ')</th><th class="text-right">Cải thiện</th></tr></thead><tbody>' +
                '<tr><td class="fw-600">MAE (thấp hơn là tốt)</td><td class="text-right num">' + active.metrics.mae + '</td><td class="text-right num fw-600 text-success">' + candidate.metrics.mae + '</td><td class="text-right num text-success">' + App.formatDecimal(candidate.metrics.mae - active.metrics.mae, 1) + '</td></tr>' +
                '<tr><td class="fw-600">RMSE (thấp hơn là tốt)</td><td class="text-right num">' + active.metrics.rmse + '</td><td class="text-right num fw-600 text-success">' + candidate.metrics.rmse + '</td><td class="text-right num text-success">' + App.formatDecimal(candidate.metrics.rmse - active.metrics.rmse, 1) + '</td></tr>' +
                '<tr><td class="fw-600">R² (cao hơn là tốt)</td><td class="text-right num">' + active.metrics.r2 + '</td><td class="text-right num fw-600 text-success">' + candidate.metrics.r2 + '</td><td class="text-right num text-success">+' + App.formatDecimal(candidate.metrics.r2 - active.metrics.r2, 2) + '</td></tr>' +
                '<tr><td class="fw-600">MAPE % (thấp hơn là tốt)</td><td class="text-right num">' + active.metrics.mape + '%</td><td class="text-right num fw-600 text-success">' + candidate.metrics.mape + '%</td><td class="text-right num text-success">' + App.formatDecimal(candidate.metrics.mape - active.metrics.mape, 1) + '%</td></tr>' +
              '</tbody></table></div>' +
            '</div>';

          document.getElementById('save-act-btn').addEventListener('click', function () {
            D.addModelVersion(candidate, true);
            App.showToast('Đã lưu và kích hoạt mô hình ' + candidate.version, 'success');
            renderMain();
          });
          document.getElementById('save-only-btn').addEventListener('click', function () {
            D.addModelVersion(candidate, false);
            App.showToast('Đã lưu mô hình ' + candidate.version + ' vào kho lưu trữ.', 'success');
            renderMain();
          });
        }, 1900);
      }
    }

    renderMain();
  }

  // =========================================================================
  // =========================================================================
  // 17. QUẢN LÝ TÀI KHOẢN CHỦ CHI NHÁNH (UC-11, UC-12, UC-13)
  // Kết nối trực tiếp Backend API Laravel & MySQL
  // =========================================================================
  function renderChainUsersPage(ctx) {
    var state = { page: 1, search: '', branchId: '', status: '' };
    var branchesList = D.branches || [];
    var ownersList = [];

    // Helper gọi API có gắn Bearer Token
    async function apiCall(endpoint, method, body) {
      var token = App.getApiToken();
      var headers = {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      };
      if (token) {
        headers['Authorization'] = 'Bearer ' + token;
      }
      var res = await fetch(App.API_BASE_URL + endpoint, {
        method: method || 'GET',
        headers: headers,
        body: body ? JSON.stringify(body) : undefined
      });
      var json = await res.json().catch(function () { return null; });
      if (!res.ok) {
        var err = new Error((json && json.message) || 'Có lỗi xảy ra khi gọi API.');
        err.details = json && json.details;
        throw err;
      }
      return json;
    }

    ctx.container.innerHTML =
      '<div class="page-intro">' +
        '<div><h2>Quản lý tài khoản & Chi nhánh</h2><p>Thêm chi nhánh mới, bổ sung phân công Chủ chi nhánh quản lý và khóa/mở khóa tài khoản trực tiếp.</p></div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-secondary" id="branch-create-btn">🏢 Thêm chi nhánh mới</button>' +
          '<button type="button" class="btn btn-primary" id="user-create-btn">+ Cấp tài khoản mới</button>' +
        '</div>' +
      '</div>' +
      '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="usr-search">Tìm kiếm</label><input type="text" class="form-control" id="usr-search" placeholder="Họ tên, tên đăng nhập hoặc số điện thoại..."></div>' +
        '<div class="form-group"><label class="form-label" for="usr-branch">Chi nhánh</label><select class="form-control" id="usr-branch"><option value="">Tất cả chi nhánh</option></select></div>' +
        '<div class="form-group"><label class="form-label" for="usr-status">Trạng thái</label>' +
          '<select class="form-control" id="usr-status"><option value="">Tất cả</option><option value="ACTIVE">Hoạt động</option><option value="LOCKED">Đã khóa</option></select>' +
        '</div>' +
      '</div>' +
      '<div class="card" id="users-table-slot"><div style="padding: 32px; text-align: center; color: var(--text-muted);">Đang tải dữ liệu từ máy chủ...</div></div>';

    document.getElementById('branch-create-btn').addEventListener('click', function () {
      openBranchFormModal();
    });
    document.getElementById('user-create-btn').addEventListener('click', function () {
      openUserFormModal(null);
    });
    document.getElementById('usr-search').addEventListener('input', function (e) {
      state.search = e.target.value;
      state.page = 1;
      drawUsers();
    });
    document.getElementById('usr-branch').addEventListener('change', function (e) {
      state.branchId = e.target.value;
      state.page = 1;
      drawUsers();
    });
    document.getElementById('usr-status').addEventListener('change', function (e) {
      state.status = e.target.value;
      state.page = 1;
      drawUsers();
    });

    // 1. Tải danh sách chi nhánh và tài khoản từ Backend API
    async function loadData() {
      try {
        var bRes = await apiCall('/branches');
        if (bRes && bRes.data) {
          branchesList = bRes.data;
          var branchSelect = document.getElementById('usr-branch');
          if (branchSelect) {
            branchSelect.innerHTML = '<option value="">Tất cả chi nhánh</option>' +
              branchesList.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
          }
        }
      } catch (e) {
        // Fallback sang mock data nếu API branches lỗi
      }

      await fetchUsers();
    }

    async function fetchUsers() {
      try {
        var uRes = await apiCall('/users?role=BRANCH_OWNER&per_page=100');
        if (uRes && uRes.data) {
          ownersList = uRes.data.data || uRes.data;
        }
      } catch (e) {
        // Fallback sang mock data nếu chưa đăng nhập hoặc lỗi API
        ownersList = D.getUsers().filter(function (u) { return u.role === 'BRANCH_OWNER'; });
      }
      drawUsers();
    }

    // 2. Vẽ bảng danh sách tài khoản
    function drawUsers() {
      var q = state.search.trim().toLowerCase();
      var filtered = ownersList.filter(function (u) {
        if (state.branchId && u.branch_id !== Number(state.branchId)) return false;
        if (state.status && u.status !== state.status) return false;
        if (q) {
          var hay = ((u.full_name || '') + ' ' + (u.username || '') + ' ' + (u.phone || u.contact || '')).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var slot = document.getElementById('users-table-slot');
      if (!slot) return;

      if (filtered.length === 0) {
        slot.innerHTML = App.renderEmptyState('Không tìm thấy tài khoản nào khớp với bộ lọc');
        return;
      }

      var paged = App.paginateList(filtered, state.page, 8);
      state.page = paged.page;

      slot.innerHTML =
        '<div class="card-header"><h3 class="card-title">Danh sách tài khoản Chủ chi nhánh (' + filtered.length + ')</h3></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th>Họ và tên</th><th>Tên đăng nhập</th><th>Số điện thoại / Email</th><th>Chi nhánh phụ trách</th><th>Trạng thái</th><th class="text-right">Thao tác</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (u) {
          var isLocked = u.status === 'LOCKED';
          var branchName = u.branch ? u.branch.name : (App.getBranchName(u.branch_id) || 'Chưa gán');
          var contactInfo = u.phone || u.email || u.contact || '—';
          return '<tr>' +
            '<td class="fw-600">' + App.escapeHtml(u.full_name) + '</td>' +
            '<td class="num">' + App.escapeHtml(u.username) + '</td>' +
            '<td>' + App.escapeHtml(contactInfo) + '</td>' +
            '<td>' + App.escapeHtml(branchName) + '</td>' +
            '<td><span class="status-tag ' + (isLocked ? 'status-danger' : 'status-success') + '">' + (isLocked ? 'Đã khóa' : 'Hoạt động') + '</span></td>' +
            '<td class="text-right" style="white-space:nowrap;">' +
              '<button type="button" class="btn btn-secondary btn-sm edit-user-btn" data-id="' + u.id + '">Sửa</button> ' +
              '<button type="button" class="btn ' + (isLocked ? 'btn-primary' : 'btn-danger') + ' btn-sm toggle-lock-btn" data-id="' + u.id + '">' + (isLocked ? 'Mở khóa' : 'Khóa') + '</button>' +
            '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'usr-list');

      App.bindPagination('usr-list', function (next) {
        state.page = next;
        drawUsers();
      });

      // Gắn sự kiện nút Sửa
      document.querySelectorAll('.edit-user-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = Number(btn.getAttribute('data-id'));
          var user = ownersList.find(function (x) { return x.id === id; });
          if (user) openUserFormModal(user);
        });
      });

      // Gắn sự kiện nút Khóa / Mở khóa (UC-13)
      document.querySelectorAll('.toggle-lock-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = Number(btn.getAttribute('data-id'));
          var user = ownersList.find(function (x) { return x.id === id; });
          if (!user) return;
          var willLock = user.status !== 'LOCKED';
          var nextStatus = willLock ? 'LOCKED' : 'ACTIVE';

          App.showConfirm({
            title: willLock ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản',
            message: (willLock ? 'Bạn có chắc muốn KHÓA tài khoản "' : 'Mở khóa tài khoản "') + user.username + '" (' + user.full_name + ')?' +
              (willLock ? ' Người dùng này sẽ bị đăng xuất và không thể truy cập hệ thống.' : ''),
            confirmText: willLock ? 'Khóa tài khoản' : 'Mở khóa',
            danger: willLock,
            onConfirm: async function () {
              try {
                await apiCall('/users/' + user.id + '/status', 'PATCH', { status: nextStatus });
                App.showToast(willLock ? 'Đã khóa tài khoản ' + user.username : 'Đã mở khóa tài khoản ' + user.username, 'success');
                fetchUsers();
              } catch (err) {
                App.showToast('Lỗi: ' + err.message, 'error');
              }
            }
          });
        });
      });
    }

    // 3. Modal Tạo mới (UC-11) hoặc Cập nhật tài khoản (UC-12)
    function openUserFormModal(existing) {
      var isEdit = !!existing;
      var branchOpts = branchesList.map(function (b) {
        var sel = existing && existing.branch_id === b.id ? ' selected' : '';
        return '<option value="' + b.id + '"' + sel + '>' + App.escapeHtml(b.name) + '</option>';
      }).join('');

      App.showModal({
        title: isEdit ? 'Cập nhật tài khoản Chủ chi nhánh' : 'Tạo tài khoản Chủ chi nhánh mới',
        bodyHtml:
          '<div id="uf-error"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="uf-name">Họ và tên *</label><input type="text" class="form-control" id="uf-name" value="' + App.escapeHtml(existing ? existing.full_name : '') + '" placeholder="Ví dụ: Nguyễn Văn An"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="uf-contact">Số điện thoại *</label><input type="text" class="form-control" id="uf-contact" value="' + App.escapeHtml(existing ? (existing.phone || existing.contact || '') : '') + '" placeholder="Ví dụ: 0901234567"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="uf-email">Email</label><input type="email" class="form-control" id="uf-email" value="' + App.escapeHtml(existing ? (existing.email || '') : '') + '" placeholder="Ví dụ: chinhanh@smarket.vn"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="uf-username">Tên đăng nhập *</label><input type="text" class="form-control" id="uf-username" value="' + App.escapeHtml(existing ? existing.username : '') + '"' + (isEdit ? ' disabled style="background:var(--bg-subtle); cursor:not-allowed;"' : '') + ' placeholder="Ví dụ: chunhanh_q1"></div>' +
          (!isEdit
            ? '<div class="form-group mb-16"><label class="form-label" for="uf-pass">Mật khẩu ban đầu *</label><input type="password" class="form-control" id="uf-pass" value="123456" placeholder="Tối thiểu 6 ký tự"></div>'
            : '<div class="form-group mb-16"><label class="form-label" for="uf-pass">Mật khẩu mới (để trống nếu không đổi)</label><input type="password" class="form-control" id="uf-pass" placeholder="Nhập mật khẩu mới nếu muốn đổi"></div>') +
          '<div class="form-group"><label class="form-label" for="uf-branch">Chi nhánh phụ trách *</label><select class="form-control" id="uf-branch">' + branchOpts + '</select></div>',
        footerHtml:
          '<button type="button" class="btn btn-secondary" id="uf-cancel">Hủy</button>' +
          '<button type="button" class="btn btn-primary" id="uf-save">' + (isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản') + '</button>',
        onMount: function () {
          document.getElementById('uf-cancel').addEventListener('click', App.closeModal);
          document.getElementById('uf-save').addEventListener('click', async function () {
            var fullName = document.getElementById('uf-name').value.trim();
            var contact = document.getElementById('uf-contact').value.trim();
            var email = document.getElementById('uf-email').value.trim();
            var username = document.getElementById('uf-username').value.trim();
            var branchId = Number(document.getElementById('uf-branch').value);
            var pass = document.getElementById('uf-pass').value.trim();
            var errSlot = document.getElementById('uf-error');
            var saveBtn = document.getElementById('uf-save');

            if (!fullName || !contact || (!isEdit && !username)) {
              errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng điền đầy đủ họ tên, số điện thoại và tên đăng nhập.');
              return;
            }
            if (!branchId) {
              errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn chi nhánh phân công cho tài khoản.');
              return;
            }

            saveBtn.disabled = true;
            saveBtn.textContent = 'Đang xử lý...';

            try {
              if (!isEdit) {
                // Tạo mới (UC-11)
                if (!pass || pass.length < 6) {
                  errSlot.innerHTML = App.renderAlertBanner('error', 'Mật khẩu ban đầu tối thiểu 6 ký tự.');
                  saveBtn.disabled = false;
                  saveBtn.textContent = 'Tạo tài khoản';
                  return;
                }

                await apiCall('/users', 'POST', {
                  username: username,
                  password: pass,
                  full_name: fullName,
                  phone: contact,
                  email: email || null,
                  role: 'BRANCH_OWNER',
                  branch_id: branchId,
                  status: 'ACTIVE'
                });

                App.closeModal();
                App.showToast('Đã tạo tài khoản "' + username + '" thành công!', 'success');
                fetchUsers();
              } else {
                // Cập nhật (UC-12)
                var patchData = {
                  full_name: fullName,
                  phone: contact,
                  email: email || null,
                  branch_id: branchId
                };
                if (pass) {
                  patchData.password = pass;
                }

                await apiCall('/users/' + existing.id, 'PATCH', patchData);

                App.closeModal();
                App.showToast('Đã cập nhật thông tin tài khoản ' + existing.username + ' thành công!', 'success');
                fetchUsers();
              }
            } catch (err) {
              errSlot.innerHTML = App.renderAlertBanner('error', err.message);
              saveBtn.disabled = false;
              saveBtn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản';
            }
          });
        }
      });
    }

    // 4. Modal Thêm chi nhánh mới & bổ sung Chủ quản lý cho chi nhánh đó
    function openBranchFormModal() {
      var existingOwnersOpts = '<option value="">-- Chọn tài khoản có sẵn --</option>' +
        ownersList.map(function (u) {
          return '<option value="' + u.id + '">' + App.escapeHtml(u.full_name + ' (@' + u.username + ')') + '</option>';
        }).join('');

      App.showModal({
        title: '🏢 Thêm Chi Nhánh Mới & Phân Công Quản Lý',
        bodyHtml:
          '<div id="bf-error"></div>' +
          '<div style="font-weight:600;font-size:13px;margin-bottom:8px;color:var(--accent);">1. Thông tin chi nhánh</div>' +
          '<div class="form-group mb-16"><label class="form-label" for="bf-name">Tên chi nhánh *</label><input type="text" class="form-control" id="bf-name" placeholder="Ví dụ: Chi nhánh Gò Vấp"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="bf-address">Địa chỉ chi nhánh *</label><input type="text" class="form-control" id="bf-address" placeholder="Ví dụ: 123 Quang Trung, P.10, Q.Gò Vấp, TP.HCM"></div>' +
          '<div style="font-weight:600;font-size:13px;margin:16px 0 8px 0;color:var(--accent);">2. Phân công Chủ chi nhánh quản lý</div>' +
          '<div class="form-group mb-16">' +
            '<label class="form-label">Tùy chọn bổ sung người quản lý</label>' +
            '<div style="display:flex;gap:14px;margin-top:4px;">' +
              '<label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;"><input type="radio" name="bf-owner-type" value="NEW" checked> Tạo tài khoản mới</label>' +
              '<label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;"><input type="radio" name="bf-owner-type" value="EXISTING"> Gán từ tài khoản có sẵn</label>' +
              '<label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;"><input type="radio" name="bf-owner-type" value="NONE"> Để sau</label>' +
            '</div>' +
          '</div>' +
          '<div id="bf-new-owner-fields">' +
            '<div class="form-group mb-16"><label class="form-label" for="bf-owner-name">Họ tên chủ chi nhánh *</label><input type="text" class="form-control" id="bf-owner-name" placeholder="Ví dụ: Trần Văn Nam"></div>' +
            '<div class="form-group mb-16"><label class="form-label" for="bf-owner-username">Tên đăng nhập *</label><input type="text" class="form-control" id="bf-owner-username" placeholder="Ví dụ: chunhanh_govap"></div>' +
            '<div class="form-group mb-16"><label class="form-label" for="bf-owner-pass">Mật khẩu *</label><input type="password" class="form-control" id="bf-owner-pass" value="123456" placeholder="Tối thiểu 6 ký tự"></div>' +
          '</div>' +
          '<div id="bf-existing-owner-fields" style="display:none;" class="form-group mb-16">' +
            '<label class="form-label" for="bf-existing-owner">Chọn tài khoản</label>' +
            '<select class="form-control" id="bf-existing-owner">' + existingOwnersOpts + '</select>' +
          '</div>',
        footerHtml:
          '<button type="button" class="btn btn-secondary" id="bf-cancel">Hủy</button>' +
          '<button type="button" class="btn btn-primary" id="bf-save">Lưu chi nhánh</button>',
        onMount: function () {
          var radios = document.querySelectorAll('input[name="bf-owner-type"]');
          var newBox = document.getElementById('bf-new-owner-fields');
          var existBox = document.getElementById('bf-existing-owner-fields');

          radios.forEach(function (r) {
            r.addEventListener('change', function () {
              newBox.style.display = r.value === 'NEW' ? 'block' : 'none';
              existBox.style.display = r.value === 'EXISTING' ? 'block' : 'none';
            });
          });

          document.getElementById('bf-cancel').addEventListener('click', App.closeModal);
          document.getElementById('bf-save').addEventListener('click', async function () {
            var bName = document.getElementById('bf-name').value.trim();
            var bAddress = document.getElementById('bf-address').value.trim();
            var ownerType = document.querySelector('input[name="bf-owner-type"]:checked').value;
            var errSlot = document.getElementById('bf-error');
            var saveBtn = document.getElementById('bf-save');

            if (!bName || !bAddress) {
              errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng nhập tên và địa chỉ chi nhánh.');
              return;
            }

            var payload = {
              name: bName,
              address: bAddress,
              status: 'ACTIVE',
              owner_mode: ownerType
            };

            if (ownerType === 'NEW') {
              payload.owner_full_name = document.getElementById('bf-owner-name').value.trim();
              payload.owner_username = document.getElementById('bf-owner-username').value.trim();
              payload.owner_password = document.getElementById('bf-owner-pass').value.trim();

              if (!payload.owner_full_name || !payload.owner_username || !payload.owner_password) {
                errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng nhập đủ họ tên, tên đăng nhập và mật khẩu cho chủ chi nhánh.');
                return;
              }
            } else if (ownerType === 'EXISTING') {
              payload.owner_user_id = document.getElementById('bf-existing-owner').value;
              if (!payload.owner_user_id) {
                errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn một tài khoản từ danh sách.');
                return;
              }
            }

            saveBtn.disabled = true;
            saveBtn.textContent = 'Đang lưu...';

            try {
              var res = await apiCall('/branches', 'POST', payload);
              App.closeModal();
              App.showToast(res.message || 'Đã thêm chi nhánh thành công!', 'success');
              loadData();
            } catch (err) {
              errSlot.innerHTML = App.renderAlertBanner('error', err.message);
              saveBtn.disabled = false;
              saveBtn.textContent = 'Lưu chi nhánh';
            }
          });
        }
      });
    }

    loadData();
  }

  // =========================================================================
  // BỘ ĐỊNH TUYẾN RENDER THEO TÊN TRANG (Page Dispatcher)
  // =========================================================================
  function initPage(config) {
    var ctx = App.renderAppShell(config);
    if (!ctx) return;

    switch (config.pageKey) {
      case 'branch_dashboard':
        renderDashboardPage(ctx, 'branch');
        break;
      case 'branch_alerts':
        renderAlertsPage(ctx, 'branch');
        break;
      case 'branch_inventory':
        renderInventoryPage(ctx, 'branch');
        break;
      case 'branch_import_storage':
        renderImportPage(ctx, 'STORAGE');
        break;
      case 'branch_import_sales':
        renderImportPage(ctx, 'SALES');
        break;
      case 'branch_import_history':
        renderImportHistoryPage(ctx);
        break;
      case 'branch_replenishment':
        renderBranchReplenishmentPage(ctx);
        break;

      case 'chain_dashboard':
        renderDashboardPage(ctx, 'chain');
        break;
      case 'chain_inventory':
        renderInventoryPage(ctx, 'chain');
        break;
      case 'chain_alerts':
        renderAlertsPage(ctx, 'chain');
        break;
      case 'chain_revenue':
        renderChainRevenuePage(ctx);
        break;
      case 'chain_product_revenue':
        renderChainProductRevenuePage(ctx);
        break;
      case 'chain_sales_performance':
        renderChainSalesPerformancePage(ctx);
        break;
      case 'chain_compare_branches':
        renderChainCompareBranchesPage(ctx);
        break;
      case 'chain_compare_periods':
        renderChainComparePeriodsPage(ctx);
        break;
      case 'chain_forecast':
        renderChainForecastPage(ctx);
        break;
      case 'chain_replenishment':
        renderChainReplenishmentPage(ctx);
        break;
      case 'chain_forecast_compare':
        renderChainForecastComparePage(ctx);
        break;
      case 'chain_forecast_history':
        renderChainForecastHistoryPage(ctx);
        break;
      case 'chain_model_training':
        renderChainModelTrainingPage(ctx);
        break;
      case 'chain_users':
        renderChainUsersPage(ctx);
        break;
      default:
        ctx.container.innerHTML = App.renderEmptyState('Trang không tồn tại');
    }
  }

  window.SMarketPages = {
    initPage: initPage
  };
})(window, document);

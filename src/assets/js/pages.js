/**
 * S_Market - Định nghĩa nội dung và tương tác của từng màn hình
 * Tối ưu phân cấp thông tin (List -> Detail Drawer, Tabs, Stepper, Pagination, AI Sections).
 * Giữ nguyên toàn bộ nghiệp vụ, phân quyền và công thức tính toán trên dữ liệu ERD.
 */
(function (window, document) {
  'use strict';

  var D = window.SMarketData;
  var App = window.SMarketApp;

  function getTodayIso() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function shiftIsoDate(isoStr, deltaDays) {
    var parts = String(isoStr).split('-');
    var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    dt.setDate(dt.getDate() + deltaDays);
    var y = dt.getFullYear();
    var m = String(dt.getMonth() + 1).padStart(2, '0');
    var d = String(dt.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function formatDateTimeDisplay(val) {
    if (!val) return '—';
    var s = String(val).trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)/);
    if (m) {
      return m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4];
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      return App.formatDate(s.slice(0, 10));
    }
    return s;
  }

  async function apiJson(path, options) {
    var opts = options || {};
    var headers = Object.assign({
      'Accept': 'application/json',
      'Authorization': 'Bearer ' + App.getApiToken()
    }, opts.headers || {});
    if (opts.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    var resp = await fetch(App.API_BASE_URL + path, Object.assign({}, opts, { headers: headers }));
    var data = await resp.json().catch(function () { return null; });
    if (!resp.ok) {
      throw new Error((data && data.message) ? data.message : ('Lỗi máy chủ (' + resp.status + ')'));
    }
    return data;
  }

  // =========================================================================
  // Shared Helpers for Drawers & Structured Views
  // =========================================================================
  async function openProductStockDrawer(productId, branchIdOrNull, isChain, onSettingsSaved) {
    App.openDrawer({
      title: 'Đang tải chi tiết lô hàng...',
      subtitle: 'Chi tiết lô hàng hiện có',
      bodyHtml: '<div class="skeleton-block">Đang tải thông tin tồn kho theo lô...</div>'
    });
    var productSearchTimer;
    document.getElementById('pr-search').addEventListener('input', function () {
    clearTimeout(productSearchTimer);
    state.pageProd = 1;
    productSearchTimer = setTimeout(fetchAndDraw, 250);
    });

    try {
      var qs = branchIdOrNull ? ('?branch_id=' + Number(branchIdOrNull)) : '';
      var resp = await fetch(App.API_BASE_URL + '/inventory/products/' + productId + '/lots' + qs, {
        headers: {
          'Accept': 'application/json',
          'Authorization': 'Bearer ' + App.getApiToken()
        }
      });
      var data = await resp.json().catch(function () { return null; });
      if (!resp.ok || !data || !data.product) {
        App.openDrawer({
          title: 'Không thể tải dữ liệu',
          bodyHtml: App.renderAlertBanner('error', (data && data.message) ? data.message : 'Lỗi khi tải chi tiết lô hàng từ máy chủ.')
        });
        return;
      }

      var prod = data.product;
      var lots = data.lots || [];
      var summary = data.summary || {};
      var scopeTitle = (data.scope && data.scope.branch_name) ? data.scope.branch_name : (branchIdOrNull ? App.getBranchName(branchIdOrNull) : 'Toàn chuỗi');
      var warningThreshold = prod.expiry_warning_days || prod.default_expiry_warning_days || 15;

      var statusTag = summary.is_low
        ? '<span class="status-tag status-danger">Dưới định mức</span>'
        : '<span class="status-tag status-success">Đủ hàng</span>';

      var lotsHtml = lots.length === 0
        ? App.renderEmptyState('Chưa có lô hàng nào trong kho', 'Hãy thực hiện Import nhập hàng để ghi nhận các lô hàng vào kho.')
        : '<div class="table-responsive"><table class="data-table" style="min-width:540px;"><thead><tr>' +
        (!branchIdOrNull && isChain ? '<th>Chi nhánh</th>' : '') +
        '<th>Mã lô</th><th>Ngày nhập</th><th>Hạn sử dụng</th><th class="text-right">SL còn</th><th class="text-right">Còn lại</th><th>Tình trạng</th>' +
        '</tr></thead><tbody>' +
        lots.map(function (l) {
          var daysLeft = l.days_until_expiry;
          var cls = 'status-success';
          var txt = 'An toàn';
          var daysDisplay = 'Không HSD';

          if (daysLeft !== null && daysLeft !== undefined) {
            daysDisplay = daysLeft < 0 ? ('Quá hạn ' + Math.abs(daysLeft) + ' ngày') : (daysLeft + ' ngày');
            if (daysLeft < 0) {
              cls = 'status-danger';
              txt = 'Hết hạn';
            } else if (daysLeft <= warningThreshold) {
              cls = daysLeft <= 7 ? 'status-danger' : 'status-warning';
              txt = daysLeft <= 7 ? 'Khẩn cấp' : ('Cận hạn (' + daysLeft + 'd)');
            }
          }

          return '<tr>' +
            (!branchIdOrNull && isChain ? '<td>' + App.escapeHtml(l.branch_name) + '</td>' : '') +
            '<td class="num">' + App.escapeHtml(l.code) + '</td>' +
            '<td class="num">' + (l.import_date ? App.formatDate(l.import_date) : '—') + '</td>' +
            '<td class="num">' + (l.expiry_date ? App.formatDate(l.expiry_date) : '—') + '</td>' +
            '<td class="text-right num fw-600">' + App.formatNumber(l.qty_remaining) + '</td>' +
            '<td class="text-right num">' + App.escapeHtml(daysDisplay) + '</td>' +
            '<td><span class="status-tag ' + cls + '">' + App.escapeHtml(txt) + '</span></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>';

      var settingsBox = isChain
        ? '<div style="background:var(--bg-subtle);padding:12px 14px;border-radius:var(--radius-md);margin-bottom:16px;border:1px solid var(--border-color);border-left:4px solid #62A7EA;">' +
            '<div style="font-size:13px;"><strong>Ngưỡng cảnh báo đang áp dụng:</strong> Tồn tối thiểu <span class="num fw-600">' + prod.min_stock + ' ' + App.escapeHtml(prod.unit) + '</span> · Báo trước hết hạn <span class="num fw-600">' + warningThreshold + ' ngày</span></div>' +
          '</div>'
        : '<div style="background:var(--bg-subtle);padding:14px;border-radius:var(--radius-md);margin-bottom:16px;border:1px solid var(--border-color);border-left:4px solid #62A7EA;">' +
          '<div style="font-weight:600;margin-bottom:8px;font-size:13px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
          '<span>Cài đặt ngưỡng cảnh báo chi nhánh</span>' +
          '<span style="font-size:11px;color:var(--text-muted);">(Hiện tại: Tồn &ge; ' + prod.min_stock + ', Cận date &le; ' + warningThreshold + ' ngày)</span>' +
          '</div>' +
          '<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">' +
          '<div style="flex:1;min-width:140px;">' +
          '<label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px;">Tồn tối thiểu (' + App.escapeHtml(prod.unit) + ')</label>' +
          '<input type="number" id="drawer-min-stock" class="form-control" value="' + prod.min_stock + '" min="0" style="height:36px;font-size:13px;">' +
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
        subtitle: prod.code + ' · ' + prod.category_name + ' · ' + scopeTitle,
        bodyHtml:
          settingsBox +
          '<div class="kv-grid">' +
          '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(prod.code) + '</div></div>' +
          '<div><div class="kv-item-label">Đơn vị tính</div><div class="kv-item-value">' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Tổng tồn kho</div><div class="kv-item-value num">' + App.formatNumber(summary.total_stock || 0) + ' ' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Tồn khả dụng (&gt; 7 ngày)</div><div class="kv-item-value num">' + App.formatNumber(summary.usable_stock || 0) + ' ' + App.escapeHtml(prod.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Định mức tối thiểu</div><div class="kv-item-value num">' + App.formatNumber(prod.min_stock) + '</div></div>' +
          '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value">' + statusTag + '</div></div>' +
          '<div><div class="kv-item-label">Giá vốn / Giá bán</div><div class="kv-item-value num">' + App.formatVND(prod.cost_price) + ' / ' + App.formatVND(prod.sale_price) + '</div></div>' +
          '<div><div class="kv-item-label">Lô sắp hết hạn (&le; ' + warningThreshold + 'd)</div><div class="kv-item-value num">' + (summary.near_expiry_lot_count || 0) + ' / ' + lots.length + ' lô</div></div>' +
          '</div>' +
          '<h4 style="margin:0 0 10px 0;font-size:14px;">Danh sách lô hàng hiện có (' + lots.length + ' lô)</h4>' +
          lotsHtml
      });

      var saveBtn = document.getElementById('drawer-save-setting-btn');
      if (saveBtn) {
        saveBtn.addEventListener('click', async function () {
          var msInput = document.getElementById('drawer-min-stock');
          var expVal = Number(document.getElementById('drawer-exp-days').value);
          var msVal = msInput ? Number(msInput.value) : null;

          if ((msVal !== null && msVal < 0) || !expVal || expVal <= 0) {
            App.showToast('Vui lòng nhập chỉ số hợp lệ.', 'error');
            return;
          }

          saveBtn.disabled = true;
          saveBtn.textContent = 'Đang lưu...';

          try {
            var payload = branchIdOrNull
              ? { min_stock: msVal, expiry_warning_days: expVal, branch_id: Number(branchIdOrNull) }
              : { default_expiry_warning_days: expVal };

            var saveResp = await fetch(App.API_BASE_URL + '/inventory/settings/' + prod.id, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': 'Bearer ' + App.getApiToken()
              },
              body: JSON.stringify(payload)
            });
            var saveJson = await saveResp.json().catch(function () { return null; });
            if (!saveResp.ok) {
              App.showToast((saveJson && saveJson.message) ? saveJson.message : 'Lưu cài đặt thất bại.', 'error');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Lưu cài đặt';
              return;
            }

            App.showToast((saveJson && saveJson.message) ? saveJson.message : 'Đã lưu cấu hình cảnh báo!', 'success');
            if (typeof onSettingsSaved === 'function') {
              onSettingsSaved();
            }
            if (typeof App.refreshBellNotifications === 'function') {
              App.refreshBellNotifications();
            }
            openProductStockDrawer(productId, branchIdOrNull, isChain, onSettingsSaved);
          } catch (e) {
            App.showToast('Lỗi kết nối máy chủ khi lưu cài đặt.', 'error');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Lưu cài đặt';
          }
        });
      }
    } catch (err) {
      App.openDrawer({
        title: 'Lỗi kết nối',
        bodyHtml: App.renderAlertBanner('error', 'Không thể kết nối hệ thống để tải chi tiết lô hàng. Vui lòng thử lại.')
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
  // 1. DASHBOARD DÙNG CHUNG — 4 TAB (Tổng quan | Bán hàng | Tồn kho | Tài chính)
  // =========================================================================
  function renderDashboardPage(ctx, mode) {
    var isChain = mode === 'chain';
    var today = getTodayIso();
    var defaultFrom = today.slice(0, 7) + '-01';
    var defaultTo = today;
    var metaState = { loaded: false, branches: [], categories: [], products: [] };
    var dashState = { activeTab: 'OVERVIEW', salesGran: 'DAY', cache: null };

    ctx.container.innerHTML =
      '<div class="page-intro">' +
      '<div>' +
      '<h2>' + (isChain ? 'Tổng quan vận hành toàn chuỗi' : 'Tổng quan ' + App.escapeHtml(ctx.user.branch_name || App.getBranchName(ctx.user.branch_id))) + '</h2>' +
      '<p>Tổng hợp số liệu bán hàng và tồn kho theo lô (tính đến ' + App.formatDate(today) + ').</p>' +
      '</div>' +
      '<div class="segmented" id="dash-quick-range">' +
      '<button type="button" data-range="MONTH" class="active">Tháng này</button>' +
      '<button type="button" data-days="7">7 ngày</button>' +
      '<button type="button" data-days="30">30 ngày</button>' +
      '<button type="button" data-days="90">90 ngày</button>' +
      '</div>' +
      '</div>' +
      '<div class="filter-bar">' +
      (isChain
        ? '<div class="form-group"><label class="form-label" for="dash-branch">Phạm vi chi nhánh</label><select class="form-control" id="dash-branch"><option value="">Toàn chuỗi</option></select></div>'
        : '') +
      '<div class="form-group"><label class="form-label" for="dash-from">Từ ngày</label><input type="date" class="form-control" id="dash-from" value="' + defaultFrom + '"></div>' +
      '<div class="form-group"><label class="form-label" for="dash-to">Đến ngày</label><input type="date" class="form-control" id="dash-to" value="' + defaultTo + '"></div>' +
      '<div class="form-group"><label class="form-label" for="dash-cat">Nhóm hàng</label><select class="form-control" id="dash-cat"><option value="">Tất cả nhóm hàng</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="dash-prod">Sản phẩm</label><select class="form-control" id="dash-prod"><option value="">Tất cả sản phẩm</option></select></div>' +
      '<button type="button" class="btn btn-primary" id="dash-apply-btn">Áp dụng bộ lọc</button>' +
      '<button type="button" class="btn btn-secondary" id="dash-reset-btn">Đặt lại</button>' +
      '</div>' +
      '<div class="tabs-bar" id="dash-tabs-bar" style="margin-bottom:16px;">' +
      '<button type="button" class="tab-btn active" data-dash-tab="OVERVIEW">Tổng quan</button>' +
      '<button type="button" class="tab-btn" data-dash-tab="FINANCE">Tài chính</button>' +
      '</div>' +
      '<div id="dash-error-slot"></div>' +
      '<div id="dash-body-slot"><div class="skeleton-block">Đang tải dữ liệu tổng quan từ hệ thống...</div></div>';

    var fromEl = document.getElementById('dash-from');
    var toEl = document.getElementById('dash-to');
    var catEl = document.getElementById('dash-cat');
    var prodEl = document.getElementById('dash-prod');
    var branchEl = document.getElementById('dash-branch');

    function destroyDashCharts() {
      App.destroyChart('dash-daily-chart');
      App.destroyChart('dash-cat-chart');
      App.destroyChart('dash-branch-chart');
      App.destroyChart('dash-sales-trend-chart');
      App.destroyChart('dash-finance-chart');
      App.destroyChart('dash-forecast-chart');
    }

    function populateProductDropdown(categoryId) {
      var prevVal = prodEl.value;
      var filtered = categoryId
        ? metaState.products.filter(function (p) { return Number(p.category_id) === Number(categoryId); })
        : metaState.products;
      prodEl.innerHTML = '<option value="">Tất cả sản phẩm</option>' +
        filtered.map(function (p) {
          return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>';
        }).join('');
      if (prevVal && filtered.some(function (p) { return String(p.id) === String(prevVal); })) {
        prodEl.value = prevVal;
      }
    }

    function syncFilterMeta(meta) {
      if (!meta || metaState.loaded) return;
      metaState.loaded = true;
      metaState.branches = meta.branches || [];
      metaState.categories = meta.categories || [];
      metaState.products = meta.products || [];

      if (branchEl) {
        var bVal = branchEl.value;
        branchEl.innerHTML = '<option value="">Toàn chuỗi (' + metaState.branches.length + ' chi nhánh)</option>' +
          metaState.branches.map(function (b) {
            return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>';
          }).join('');
        branchEl.value = bVal;
      }
      var cVal = catEl.value;
      catEl.innerHTML = '<option value="">Tất cả nhóm hàng</option>' +
        metaState.categories.map(function (c) {
          return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>';
        }).join('');
      catEl.value = cVal;
      populateProductDropdown(cVal ? Number(cVal) : null);
    }

    catEl.addEventListener('change', function () {
      populateProductDropdown(catEl.value ? Number(catEl.value) : null);
    });

    document.querySelectorAll('#dash-quick-range button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('#dash-quick-range button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var nowIso = getTodayIso();
        toEl.value = nowIso;
        var range = btn.getAttribute('data-range');
        fromEl.value = range === 'MONTH'
          ? nowIso.slice(0, 7) + '-01'
          : shiftIsoDate(nowIso, -(Number(btn.getAttribute('data-days')) - 1));
        updateDashboard();
      });
    });

    document.querySelectorAll('#dash-tabs-bar [data-dash-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('#dash-tabs-bar [data-dash-tab]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        dashState.activeTab = btn.getAttribute('data-dash-tab');
        renderActiveTab();
      });
    });

    document.getElementById('dash-apply-btn').addEventListener('click', updateDashboard);
    document.getElementById('dash-reset-btn').addEventListener('click', function () {
    if (branchEl) branchEl.value = '';
    fromEl.value = today.slice(0, 7) + '-01';
    toEl.value = today;
    catEl.value = '';
    populateProductDropdown(null);
    prodEl.value = '';
    dashState.salesGran = 'DAY';
    dashState.activeTab = 'OVERVIEW';
    document.querySelectorAll('#dash-quick-range button').forEach(function (button) {
      button.classList.toggle('active', button.getAttribute('data-range') === 'MONTH');
    });
    document.querySelectorAll('#dash-tabs-bar [data-dash-tab]').forEach(function (button) {
      button.classList.toggle('active', button.getAttribute('data-dash-tab') === 'OVERVIEW');
    });
    updateDashboard();
    });

    function formatDeltaHtml(curr, prev, invertColor) {
      if (!prev || prev <= 0) {
        return '<div class="kpi-delta neutral">Chưa có dữ liệu kỳ trước để so sánh</div>';
      }
      var pct = ((curr - prev) / prev) * 100;
      var isPositive = pct >= 0;
      var cls = invertColor ? (isPositive ? 'down' : 'up') : (isPositive ? 'up' : 'down');
      var arrow = isPositive ? '▲' : '▼';
      return '<div class="kpi-delta ' + cls + '">' + arrow + ' ' + App.formatDecimal(Math.abs(pct), 1) + '% so với kỳ trước</div>';
    }

    function formatMarginDeltaHtml(currMargin, prevMargin) {
      if (!prevMargin || prevMargin <= 0) {
        return '<div class="kpi-delta neutral">Chưa có biên kỳ trước để so sánh</div>';
      }
      var diff = currMargin - prevMargin;
      var cls = diff >= 0 ? 'up' : 'down';
      var arrow = diff >= 0 ? '▲' : '▼';
      return '<div class="kpi-delta ' + cls + '">' + arrow + ' ' + App.formatDecimal(Math.abs(diff), 1) + ' điểm % so với kỳ trước</div>';
    }

    function formatShortDate(iso) {
      var s = String(iso || '').slice(0, 10);
      return s.length === 10 ? (s.slice(8, 10) + '/' + s.slice(5, 7)) : s;
    }

    function groupDailyTrends(dailyTrends, gran) {
      if (gran === 'DAY') {
        return dailyTrends.map(function (d) {
          return {
            key: d.sale_date,
            label: formatShortDate(d.sale_date),
            revenue: Number(d.daily_revenue || 0),
            cost: Number(d.daily_cost || 0),
            profit: Number(d.daily_profit || 0),
            quantity: Number(d.daily_quantity || 0)
          };
        });
      }
      var map = {};
      dailyTrends.forEach(function (d) {
        var iso = String(d.sale_date || '').slice(0, 10);
        var key = iso;
        var label = iso;
        if (gran === 'WEEK') {
          var parts = iso.split('-');
          var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          var dayOfWeek = (dt.getDay() + 6) % 7; // Monday = 0
          dt.setDate(dt.getDate() - dayOfWeek);
          key = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
          label = 'Tuần ' + formatShortDate(key);
        } else if (gran === 'MONTH') {
          key = iso.slice(0, 7);
          label = iso.slice(5, 7) + '/' + iso.slice(0, 4);
        } else if (gran === 'QUARTER') {
          key = iso.slice(0, 4) + '-Q' + (Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1);
          label = key;
        } else if (gran === 'YEAR') {
          key = iso.slice(0, 4);
          label = key;
        }
        if (!map[key]) map[key] = { key: key, label: label, revenue: 0, cost: 0, profit: 0, quantity: 0 };
        map[key].revenue += Number(d.daily_revenue || 0);
        map[key].cost += Number(d.daily_cost || 0);
        map[key].profit += Number(d.daily_profit || 0);
        map[key].quantity += Number(d.daily_quantity || 0);
      });
      return Object.keys(map).sort().map(function (k) { return map[k]; });
    }

    function bindProductDrawerRows(branchId) {
      document.querySelectorAll('.dash-prod-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openProductStockDrawer(Number(tr.getAttribute('data-pid')), branchId, isChain, updateDashboard);
        });
      });
    }

    function renderActiveTab() {
      var c = dashState.cache;
      if (!c) return;
      var bodySlot = document.getElementById('dash-body-slot');
      destroyDashCharts();

      var tab = dashState.activeTab;
      var kpi = c.kpi;
      var prevKpi = c.prevKpi;
      var hasSales = c.hasSales;
      var branchId = c.branchId;

      // -------------------------------------------------------------------
      // TAB 1: TỔNG QUAN (Gộp KPI, Xu hướng Bán hàng, Tồn kho & Cảnh báo)
      // -------------------------------------------------------------------
      if (tab === 'OVERVIEW') {
        var grouped = c.groupedTrends.length
          ? c.groupedTrends
          : groupDailyTrends(c.dailyTrends, dashState.salesGran);
        var riskValue = c.nearExpiryList.reduce(function (s, x) { return s + Number(x.at_risk_value || 0); }, 0);
        var branchAlertCardHtml = '';
        if (isChain) {
          var branchesList = metaState.branches.length > 0 ? metaState.branches : (c.alertData.branches || []);
          var branchCards = branchesList.map(function (b) {
            var bIdVal = Number(b.id || b.branch_id);
            var bName = b.name || b.branch_name || ('CN #' + bIdVal);
            var bLow = c.allLowStock.filter(function (x) { return Number(x.branch_id) === bIdVal; }).length;
            var bExp = c.allNearExpiry.filter(function (x) { return Number(x.branch_id) === bIdVal; }).length;
            var bTotal = bLow + bExp;
            return (
              '<div style="padding:10px 14px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
              '<div><div class="fw-600">' + App.escapeHtml(bName) + '</div><div class="text-muted" style="font-size:12px;">Tồn thấp: ' + bLow + ' · Cận/hết hạn: ' + bExp + '</div></div>' +
              '<span class="status-tag ' + (bTotal > 5 ? 'status-danger' : (bTotal > 0 ? 'status-warning' : 'status-success')) + '">' + bTotal + ' cảnh báo</span>' +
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
            '<div style="display:grid;gap:8px;">' + (branchCards || '<div class="text-muted">Chưa có chi nhánh hoạt động.</div>') + '</div>' +
            '</div>' +
            '</div>';
        } else {
          branchAlertCardHtml =
            '<div class="card mt-16">' +
            '<div class="card-header">' +
            '<div><h3 class="card-title">Tình trạng tồn kho &amp; cảnh báo tại chi nhánh</h3><div class="card-subtitle">Cập nhật trực tiếp ngày ' + App.formatDate(today) + '</div></div>' +
            '<div style="display:flex;gap:8px;">' +
            '<a href="inventory.html" class="btn btn-secondary btn-sm">Theo dõi tồn kho</a>' +
            '<a href="alerts.html" class="btn btn-secondary btn-sm">Xem cảnh báo</a>' +
            '</div>' +
            '</div>' +
            '<div class="kv-grid" style="margin-bottom:0;">' +
            '<div><div class="kv-item-label">Sản phẩm đang quản lý</div><div class="kv-item-value num">' + App.formatNumber(c.managedProductsCount) + ' mặt hàng</div></div>' +
            '<div><div class="kv-item-label">Sản phẩm tồn thấp</div><div class="kv-item-value num">' + c.lowStockList.length + ' sản phẩm</div></div>' +
            '<div><div class="kv-item-label">Lô cận hạn &amp; quá hạn</div><div class="kv-item-value num">' + c.nearExpiryList.length + ' lô (' + c.urgentCount + ' khẩn cấp &le; 7 ngày)</div></div>' +
            '<div><div class="kv-item-label">Giá trị hàng cận / quá hạn</div><div class="kv-item-value num">' + App.formatVND(riskValue) + '</div></div>' +
            '</div>' +
            '</div>';
        }
        var forecastRows = c.forecastDetails || [];
        var forecastCardHtml = isChain
          ? '<div class="card mt-16">' +
            '<div class="card-header"><div><h3 class="card-title">Sản lượng thực tế và dự báo</h3><div class="card-subtitle">' +
            (c.forecast ? 'Dự báo #' + c.forecast.id + ' · ' + App.escapeHtml(c.forecast.granularity) + ' · ' + App.formatDate(c.forecast.from) + ' – ' + App.formatDate(c.forecast.to) : 'Dữ liệu lấy từ dự báo đã lưu') +
            '</div></div></div>' +
            (forecastRows.length > 0
              ? '<div class="chart-box"><canvas id="dash-forecast-chart"></canvas></div>'
              : App.renderEmptyState('Chưa có dữ liệu dự báo')) +
            '</div>'
          : '';

        bodySlot.innerHTML =
          '<div class="kpi-strip">' +
          '<div class="kpi-strip-item"><div class="kpi-label">Doanh thu trong kỳ</div><div class="kpi-value">' + App.formatVND(kpi.revenue) + '</div>' + formatDeltaHtml(kpi.revenue, prevKpi.revenue) + '</div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">Lợi nhuận gộp</div><div class="kpi-value">' + App.formatVND(kpi.profit) + '</div>' + formatDeltaHtml(kpi.profit, prevKpi.profit) + '</div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">Sản lượng bán</div><div class="kpi-value">' + App.formatNumber(kpi.total_quantity) + '</div>' + formatDeltaHtml(kpi.total_quantity, prevKpi.total_quantity) + '</div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">Giá trị tồn kho hiện tại</div><div class="kpi-value">' + App.formatVND(c.totalStockValue) + '</div><div class="kpi-delta neutral">' + App.formatNumber(c.totalStock) + ' đơn vị lưu kho</div></div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">Cảnh báo tồn kho</div><div class="kpi-value ' + (c.totalAlerts > 0 ? 'text-danger' : '') + '">' + c.totalAlerts + '</div><div class="kpi-delta ' + (c.totalAlerts > 0 ? 'down' : 'up') + '">Tồn thấp: ' + c.lowStockList.length + ' · Cận hạn: ' + c.nearExpiryList.length + '</div></div>' +
          (isChain ? '<div class="kpi-strip-item"><div class="kpi-label">Số chi nhánh hoạt động</div><div class="kpi-value">' + c.totalBranches + '</div><div class="kpi-delta neutral">Phạm vi hệ thống</div></div>' : '') +
          '</div>' +
          (hasSales
            ? '<div class="grid-chart-main">' +
            '<div class="card">' +
            '<div class="card-header">' +
            '<div><h3 class="card-title">Xu hướng doanh thu</h3><div class="card-subtitle">' + App.formatDate(c.fromDate) + ' – ' + App.formatDate(c.toDate) + '</div></div>' +
            '<div class="segmented" id="dash-sales-gran">' +
            '<button type="button" data-gran="DAY"' + (dashState.salesGran === 'DAY' ? ' class="active"' : '') + '>Ngày</button>' +
            '<button type="button" data-gran="WEEK"' + (dashState.salesGran === 'WEEK' ? ' class="active"' : '') + '>Tuần</button>' +
            '<button type="button" data-gran="MONTH"' + (dashState.salesGran === 'MONTH' ? ' class="active"' : '') + '>Tháng</button>' +
            '<button type="button" data-gran="QUARTER"' + (dashState.salesGran === 'QUARTER' ? ' class="active"' : '') + '>Quý</button>' +
            '<button type="button" data-gran="YEAR"' + (dashState.salesGran === 'YEAR' ? ' class="active"' : '') + '>Năm</button>' +
            '</div>' +
            '</div>' +
            '<div class="chart-box"><canvas id="dash-daily-chart"></canvas></div>' +
            '</div>' +
            '<div class="card">' +
            '<div class="card-header"><h3 class="card-title">Cơ cấu doanh thu theo nhóm hàng</h3></div>' +
            '<div class="chart-box"><canvas id="dash-cat-chart"></canvas></div>' +
            '</div>' +
            '</div>'
            : '<div class="card mb-20">' + App.renderEmptyState('Chưa có dữ liệu bán hàng trong khoảng thời gian đã chọn', 'Hãy nhập dữ liệu bán hàng hoặc mở rộng khoảng thời gian lọc để xem biểu đồ doanh thu.') + '</div>') +
          branchAlertCardHtml +
          forecastCardHtml +
          '<div class="grid-2 mt-16">' +
          '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Top 5 sản phẩm bán chạy</h3><span class="card-subtitle">Bấm dòng để xem lô tồn kho</span></div>' +
          ((!hasSales || c.topFast.length === 0)
            ? App.renderEmptyState('Chưa có dữ liệu', 'Chưa có dữ liệu bán hàng trong khoảng thời gian đã chọn.')
            : '<div class="table-responsive"><table class="data-table" style="min-width:420px;"><thead><tr><th>Sản phẩm</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th></tr></thead><tbody>' +
            c.topFast.map(function (it) {
              return '<tr class="row-clickable dash-prod-row" data-pid="' + it.product_id + '"><td><div class="fw-600">' + App.escapeHtml(it.product_name || '') + '</div><div class="text-muted num" style="font-size:12px;">' + App.escapeHtml(it.product_code || '') + '</div></td><td class="text-right num">' + App.formatNumber(it.total_sold) + '</td><td class="text-right num fw-600">' + App.formatVND(it.revenue) + '</td></tr>';
            }).join('') +
            '</tbody></table></div>') +
          '</div>' +
          '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Top 5 sản phẩm bán chậm</h3><span class="card-subtitle">Bấm dòng để xem lô tồn kho</span></div>' +
          ((!hasSales || c.topSlow.length === 0)
            ? App.renderEmptyState('Chưa có dữ liệu', 'Chưa có dữ liệu bán hàng trong khoảng thời gian đã chọn.')
            : '<div class="table-responsive"><table class="data-table" style="min-width:420px;"><thead><tr><th>Sản phẩm</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th></tr></thead><tbody>' +
            c.topSlow.map(function (it) {
              return '<tr class="row-clickable dash-prod-row" data-pid="' + it.product_id + '"><td><div class="fw-600">' + App.escapeHtml(it.product_name || '') + '</div><div class="text-muted num" style="font-size:12px;">' + App.escapeHtml(it.product_code || '') + '</div></td><td class="text-right num">' + App.formatNumber(it.total_sold) + '</td><td class="text-right num">' + App.formatVND(it.revenue) + '</td></tr>';
            }).join('') +
            '</tbody></table></div>') +
          '</div>' +
          '</div>' +
          '<div class="card mt-16">' +
          '<div class="card-header"><div><h3 class="card-title">Sản phẩm tồn kho lâu / Nguy cơ dư thừa</h3><div class="card-subtitle">Xếp hạng theo số ngày tồn kho ước tính dựa trên tốc độ bán trong kỳ</div></div><a href="inventory.html" class="btn btn-secondary btn-sm">Mở theo dõi tồn kho</a></div>' +
          (c.overstockProducts.length === 0
            ? App.renderEmptyState('Chưa có sản phẩm tồn kho trong phạm vi đã chọn')
            : '<div class="table-responsive"><table class="data-table"><thead><tr><th>Sản phẩm</th><th>Nhóm hàng</th><th class="text-right">SL tồn</th><th class="text-right">Giá trị tồn</th><th class="text-right">Đã bán trong kỳ</th><th class="text-right">Ngày tồn ước tính</th></tr></thead><tbody>' +
            c.overstockProducts.map(function (it) {
              var daysLbl = Number(it.days_of_stock) >= 999 ? 'Chưa phát sinh bán' : (App.formatDecimal(it.days_of_stock, 1) + ' ngày');
              return '<tr class="row-clickable dash-prod-row" data-pid="' + it.product_id + '">' +
                '<td><div class="fw-600">' + App.escapeHtml(it.product_name || '') + '</div><div class="text-muted num" style="font-size:12px;">' + App.escapeHtml(it.product_code || '') + '</div></td>' +
                '<td>' + App.escapeHtml(it.category_name || '') + '</td>' +
                '<td class="text-right num">' + App.formatNumber(it.current_stock) + '</td>' +
                '<td class="text-right num fw-600">' + App.formatVND(it.stock_value) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(it.total_sold) + '</td>' +
                '<td class="text-right num"><span class="status-tag ' + (Number(it.days_of_stock) >= 45 ? 'status-warning' : 'status-neutral') + '">' + App.escapeHtml(daysLbl) + '</span></td>' +
                '</tr>';
            }).join('') +
            '</tbody></table></div>') +
          '</div>';

        document.querySelectorAll('#dash-sales-gran button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            dashState.salesGran = btn.getAttribute('data-gran');
            updateDashboard();
          });
        });
        bindProductDrawerRows(branchId);

        if (hasSales) {
          App.renderChart('dash-daily-chart', function (colors) {
            return {
              type: dashState.salesGran === 'DAY' ? 'line' : 'bar',
              data: {
                labels: grouped.map(function (g) { return g.label; }),
                datasets: [{
                  label: 'Doanh thu (₫)',
                  data: grouped.map(function (g) { return g.revenue; }),
                  borderColor: colors.isDark ? '#62A7EA' : '#0C1B48',
                  backgroundColor: dashState.salesGran === 'DAY'
                    ? (colors.isDark ? 'rgba(98, 167, 234, 0.2)' : 'rgba(98, 167, 234, 0.22)')
                    : colors.palette[0],
                  pointBackgroundColor: '#F2EA1E',
                  pointBorderColor: '#0C1B48',
                  borderWidth: 2.2,
                  fill: dashState.salesGran === 'DAY',
                  tension: 0.25,
                  borderRadius: 4,
                  maxBarThickness: 42,
                  pointRadius: grouped.length > 35 ? 1 : 2.5
                }]
              },
              options: {
                plugins: {
                  legend: { labels: { color: colors.text } },
                  tooltip: { callbacks: { label: function (context) { return 'Doanh thu: ' + App.formatVND(context.parsed.y); } } }
                },
                scales: {
                  x: { ticks: { color: colors.text, maxTicksLimit: 10 }, grid: { color: colors.grid } },
                  y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
                }
              }
            };
          });

          App.renderChart('dash-cat-chart', function (colors) {
            return {
              type: 'doughnut',
              data: {
                labels: c.catBreakdown.map(function (cat) { return cat.category_name; }),
                datasets: [{
                  data: c.catBreakdown.map(function (cat) { return Number(cat.revenue || 0); }),
                  backgroundColor: colors.palette,
                  borderWidth: 1.5,
                  borderColor: colors.isDark ? '#0C1B48' : '#ffffff'
                }]
              },
              options: {
                plugins: {
                  legend: { position: 'bottom', labels: { color: colors.text, boxWidth: 12, padding: 12 } },
                  tooltip: { callbacks: { label: function (context) { return context.label + ': ' + App.formatVND(context.parsed); } } }
                }
              }
            };
          });
        }

        if (isChain) {
          var allBranches = metaState.branches.length > 0 ? metaState.branches : [];
          var contribMap = {};
          c.branchContribs.forEach(function (bc) { contribMap[bc.branch_id] = Number(bc.revenue || 0); });
          var chartBranches = allBranches.length > 0
            ? allBranches.map(function (b) { return { name: b.name, revenue: contribMap[b.id] || 0 }; })
            : c.branchContribs.map(function (bc) { return { name: bc.branch_name || ('CN #' + bc.branch_id), revenue: Number(bc.revenue || 0) }; });

          App.renderChart('dash-branch-chart', function (colors) {
            return {
              type: 'bar',
              data: {
                labels: chartBranches.map(function (b) { return String(b.name).replace('Chi nhánh ', 'CN '); }),
                datasets: [{
                  label: 'Doanh thu (₫)',
                  data: chartBranches.map(function (b) { return b.revenue; }),
                  backgroundColor: colors.palette[0],
                  borderRadius: 5,
                  maxBarThickness: 44
                }]
              },
              options: {
                plugins: {
                  legend: { display: false },
                  tooltip: { callbacks: { label: function (context) { return 'Doanh thu: ' + App.formatVND(context.parsed.y); } } }
                },
                scales: {
                  x: { ticks: { color: colors.text }, grid: { display: false } },
                  y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
                }
              }
            };
          });

          if (forecastRows.length > 0) {
            App.renderChart('dash-forecast-chart', function (colors) {
              return {
                type: 'line',
                data: {
                  labels: forecastRows.map(function (row) { return row.label || row.period_date; }),
                  datasets: [
                    {
                      label: 'Sản lượng thực tế',
                      data: forecastRows.map(function (row) { return row.actual_qty; }),
                      borderColor: colors.palette[0],
                      backgroundColor: colors.palette[0],
                      spanGaps: false,
                      tension: 0.2
                    },
                    {
                      label: 'Sản lượng dự báo',
                      data: forecastRows.map(function (row) { return Number(row.predicted_qty || 0); }),
                      borderColor: colors.palette[2],
                      backgroundColor: colors.palette[2],
                      borderDash: [5, 4],
                      tension: 0.2
                    }
                  ]
                },
                options: {
                  plugins: { legend: { labels: { color: colors.text } } },
                  scales: {
                    x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
                    y: { beginAtZero: true, ticks: { color: colors.text }, grid: { color: colors.grid } }
                  }
                }
              };
            });
          }
        }
        return;
      }

      // -------------------------------------------------------------------
      // TAB 2: TÀI CHÍNH (Financial Analytics — Doanh thu, Giá vốn, Lợi nhuận gộp)
      // -------------------------------------------------------------------
      var totalProfitCat = c.catBreakdown.reduce(function (s, x) { return s + Number(x.profit || 0); }, 0);
      bodySlot.innerHTML =
        '<div class="kpi-strip">' +
        '<div class="kpi-strip-item"><div class="kpi-label">Tổng doanh thu</div><div class="kpi-value">' + App.formatVND(kpi.revenue) + '</div>' + formatDeltaHtml(kpi.revenue, prevKpi.revenue) + '</div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Giá vốn hàng bán (COGS)</div><div class="kpi-value">' + App.formatVND(kpi.cost) + '</div>' + formatDeltaHtml(kpi.cost, prevKpi.cost, true) + '</div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Lợi nhuận gộp</div><div class="kpi-value">' + App.formatVND(kpi.profit) + '</div>' + formatDeltaHtml(kpi.profit, prevKpi.profit) + '</div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Biên lợi nhuận gộp</div><div class="kpi-value">' + App.formatDecimal(kpi.profit_margin || 0, 1) + '%</div>' + formatMarginDeltaHtml(Number(kpi.profit_margin || 0), Number(prevKpi.profit_margin || 0)) + '</div>' +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Doanh thu, Giá vốn và Lợi nhuận gộp theo ngày</h3><span class="card-subtitle">Đơn vị: VNĐ</span></div>' +
        (hasSales
          ? '<div class="chart-box"><canvas id="dash-finance-chart"></canvas></div>'
          : App.renderEmptyState('Chưa có dữ liệu tài chính trong kỳ', 'Hãy nhập dữ liệu bán hàng hoặc mở rộng khoảng thời gian để xem phân tích doanh thu và giá vốn.')) +
        '</div>' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Hiệu quả biên lợi nhuận theo nhóm hàng</h3><span class="card-subtitle">Xếp hạng theo doanh thu trong kỳ</span></div>' +
        ((!hasSales || c.catBreakdown.length === 0)
          ? App.renderEmptyState('Chưa có dữ liệu nhóm hàng')
          : '<div class="table-responsive"><table class="data-table"><thead><tr><th>Nhóm hàng</th><th class="text-right">Doanh thu</th><th class="text-right">Giá vốn (COGS)</th><th class="text-right">Lợi nhuận gộp</th><th class="text-right">Biên LN gộp</th><th class="text-right">Tỷ trọng LN</th></tr></thead><tbody>' +
          c.catBreakdown.map(function (cat) {
            var profShare = totalProfitCat > 0 ? (Number(cat.profit || 0) / totalProfitCat) * 100 : 0;
            return '<tr>' +
              '<td class="fw-600">' + App.escapeHtml(cat.category_name) + '</td>' +
              '<td class="text-right num">' + App.formatVND(cat.revenue) + '</td>' +
              '<td class="text-right num">' + App.formatVND(cat.cost || (Number(cat.revenue || 0) - Number(cat.profit || 0))) + '</td>' +
              '<td class="text-right num fw-600 text-success">' + App.formatVND(cat.profit) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(cat.profit_margin || 0, 1) + '%</td>' +
              '<td class="text-right num">' + App.formatDecimal(profShare, 1) + '%</td>' +
              '</tr>';
          }).join('') +
          '</tbody></table></div>') +
        '</div>';

      if (hasSales) {
        App.renderChart('dash-finance-chart', function (colors) {
          return {
            type: 'bar',
            data: {
              labels: c.dailyTrends.map(function (d) { return formatShortDate(d.sale_date); }),
              datasets: [
                { label: 'Doanh thu (₫)', data: c.dailyTrends.map(function (d) { return Number(d.daily_revenue || 0); }), backgroundColor: colors.isDark ? '#62A7EA' : '#0C1B48', borderRadius: 4 },
                { label: 'Giá vốn (₫)', data: c.dailyTrends.map(function (d) { return Number(d.daily_cost || 0); }), backgroundColor: 'rgba(148, 163, 184, 0.7)', borderRadius: 4 },
                { label: 'Lợi nhuận gộp (₫)', data: c.dailyTrends.map(function (d) { return Number(d.daily_profit || 0); }), backgroundColor: colors.palette[2], borderRadius: 4 }
              ]
            },
            options: {
              plugins: {
                legend: { labels: { color: colors.text } },
                tooltip: { callbacks: { label: function (context) { return context.dataset.label + ': ' + App.formatVND(context.parsed.y); } } }
              },
              scales: {
                x: { ticks: { color: colors.text, maxTicksLimit: 12 }, grid: { color: colors.grid } },
                y: { ticks: { color: colors.text, callback: function (v) { return App.formatNumber(v / 1000000) + ' tr'; } }, grid: { color: colors.grid } }
              }
            }
          };
        });
      }
    }

    async function updateDashboard() {
      var errSlot = document.getElementById('dash-error-slot');
      var bodySlot = document.getElementById('dash-body-slot');
      var fromDate = fromEl.value;
      var toDate = toEl.value;

      if (!fromDate || !toDate || fromDate > toDate) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';

      var branchId = isChain ? (branchEl && branchEl.value ? Number(branchEl.value) : null) : ctx.user.branch_id;
      var categoryId = catEl.value ? Number(catEl.value) : null;
      var productId = prodEl.value ? Number(prodEl.value) : null;

      bodySlot.innerHTML = '<div class="skeleton-block">Đang tổng hợp số liệu...</div>';

      try {
        var params = new URLSearchParams({ from: fromDate, to: toDate });
        params.set('granularity', dashState.salesGran);
        if (branchId && isChain) params.set('branch_id', String(branchId));
        if (categoryId) params.set('category_id', String(categoryId));
        if (productId) params.set('product_id', String(productId));

        var revEndpoint = isChain ? ('/analytics/chain/revenue?' + params.toString()) : ('/analytics/branch/revenue?' + params.toString());
        var alertEndpoint = isChain ? '/inventory/chain/alerts' : '/inventory/branch/alerts';

        var requests = [apiJson(revEndpoint), apiJson(alertEndpoint)];
        if (isChain) {
          requests.push(apiJson('/analytics/chain/dashboard?' + params.toString()));
        }
        var results = await Promise.all(requests);
        var revData = results[0] || {};
        var alertData = results[1] || {};
        var executiveData = isChain ? (results[2] || {}) : {};

        syncFilterMeta(revData.meta);

        var allLowStock = alertData.low_stock_products || alertData.low_stock || [];
        var allNearExpiry = (alertData.expired_batches || []).concat(alertData.expiring_batches || []);
        if (allNearExpiry.length === 0 && alertData.near_expiry) {
          allNearExpiry = alertData.near_expiry;
        }

        // Nếu Quản lý chuỗi đang lọc 1 chi nhánh cụ thể, lọc danh sách cảnh báo theo đúng chi nhánh đó
        var scopedLow = (isChain && branchId)
          ? allLowStock.filter(function (x) { return Number(x.branch_id) === Number(branchId); })
          : allLowStock;
        var scopedExp = (isChain && branchId)
          ? allNearExpiry.filter(function (x) { return Number(x.branch_id) === Number(branchId); })
          : allNearExpiry;

        var urgentCount = scopedExp.filter(function (x) {
          var d = x.days_until_expiry !== undefined ? Number(x.days_until_expiry) : Number(x.days_left);
          return d <= 7;
        }).length;

        var kpi = revData.kpi || { revenue: 0, cost: 0, profit: 0, profit_margin: 0, total_quantity: 0 };
        var dailyTrends = revData.daily_trends || [];

        dashState.cache = {
          fromDate: fromDate,
          toDate: toDate,
          branchId: branchId,
          kpi: kpi,
          prevKpi: revData.prev_kpi || { revenue: 0, cost: 0, profit: 0, profit_margin: 0, total_quantity: 0 },
          totalStock: Number(revData.total_stock || 0),
          totalStockValue: Number(revData.total_stock_value || 0),
          managedProductsCount: Number(revData.managed_products_count || 0),
          dailyTrends: dailyTrends,
          groupedTrends: revData.grouped_trends || [],
          catBreakdown: revData.category_breakdown || [],
          topFast: (revData.top_products || []).slice(0, 5),
          topSlow: (revData.slow_products || []).slice(0, 5),
          overstockProducts: revData.overstock_products || [],
          branchContribs: revData.branch_contributions || [],
          alertData: alertData,
          forecast: executiveData.forecast || null,
          forecastDetails: executiveData.forecast_details || [],
          totalBranches: Number((executiveData.executive_kpi || {}).total_branches || metaState.branches.length),
          allLowStock: allLowStock,
          allNearExpiry: allNearExpiry,
          lowStockList: scopedLow,
          nearExpiryList: scopedExp,
          totalAlerts: scopedLow.length + scopedExp.length,
          urgentCount: urgentCount,
          hasSales: dailyTrends.length > 0 || Number(kpi.total_quantity || 0) > 0
        };

        renderActiveTab();
      } catch (err) {
        destroyDashCharts();
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải dữ liệu tổng quan từ máy chủ.');
        bodySlot.innerHTML = '';
      }
    }

    updateDashboard();
  }

  // =========================================================================
  // 2. CẢNH BÁO TỒN KHO (Kết nối API Laravel thật: UC-06 & UC-15)
  // =========================================================================
  function renderAlertsPage(ctx, mode) {
    var isChain = mode === 'chain';
    var state = {
      activeTab: 'LOW_STOCK',
      pageLow: 1,
      pageExp: 1,
      lowStock: [],
      nearExpiry: [],
      branches: [],
      totalAtRiskValue: 0
    };

    ctx.container.innerHTML =
      '<div class="page-intro">' +
      '<div>' +
      '<h2>' + (isChain ? 'Cảnh báo tồn kho toàn chuỗi' : 'Cảnh báo tồn kho chi nhánh') + '</h2>' +
      '<p>Theo dõi các mặt hàng dưới ngưỡng tồn tối thiểu và lô hàng sắp hết hạn đã thiết lập cho từng sản phẩm.</p>' +
      '</div>' +
      '</div>' +
      '<div class="kpi-grid" id="alerts-kpi-grid"></div>' +
      (isChain ? '<div id="alerts-branch-summary"></div>' : '') +
      '<div class="filter-bar">' +
      '<div class="form-group grow"><label class="form-label" for="alert-search">Tìm kiếm</label><input type="text" class="form-control" id="alert-search" placeholder="Mã SP, tên sản phẩm hoặc mã lô..."></div>' +
      (isChain
        ? '<div class="form-group"><label class="form-label" for="alert-branch-filter">Chi nhánh</label><select class="form-control" id="alert-branch-filter"><option value="">Tất cả chi nhánh</option></select></div>'
        : '') +
      '<div class="form-group"><label class="form-label" for="alert-severity-filter">Mức độ ưu tiên</label>' +
      '<select class="form-control" id="alert-severity-filter">' +
      '<option value="ALL">Tất cả mức độ</option>' +
      '<option value="CRITICAL">Chỉ khẩn cấp</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div class="card" id="alerts-card-slot"><div style="padding:32px;text-align:center;color:var(--text-muted);">Đang tải danh sách cảnh báo...</div></div>';

    var searchEl = document.getElementById('alert-search');
    var sevEl = document.getElementById('alert-severity-filter');
    var branchEl = document.getElementById('alert-branch-filter');

    searchEl.addEventListener('input', function () { state.pageLow = 1; state.pageExp = 1; drawAlerts(); });
    sevEl.addEventListener('change', function () { state.pageLow = 1; state.pageExp = 1; drawAlerts(); });
    if (branchEl) {
      branchEl.addEventListener('change', function () { state.pageLow = 1; state.pageExp = 1; drawAlerts(); });
    }

    function openLowStockDrawer(item) {
      var pct = item.min_stock > 0 ? Math.round((item.current_stock / item.min_stock) * 100) : 0;
      var critical = item.current_stock <= item.min_stock * 0.5;
      App.openDrawer({
        title: item.product_name,
        subtitle: 'Cảnh báo tồn kho thấp · ' + item.branch_name,
        bodyHtml:
          '<div class="kv-grid">' +
          '<div><div class="kv-item-label">Chi nhánh</div><div class="kv-item-value">' + App.escapeHtml(item.branch_name) + '</div></div>' +
          '<div><div class="kv-item-label">Địa chỉ</div><div class="kv-item-value">' + App.escapeHtml(item.branch_address || '—') + '</div></div>' +
          '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(item.product_code) + '</div></div>' +
          '<div><div class="kv-item-label">Nhóm hàng</div><div class="kv-item-value">' + App.escapeHtml(item.category_name || '—') + '</div></div>' +
          '<div><div class="kv-item-label">Tồn kho hiện tại</div><div class="kv-item-value num">' + App.formatNumber(item.current_stock) + ' ' + App.escapeHtml(item.unit) + ' (' + pct + '% định mức)</div></div>' +
          '<div><div class="kv-item-label">Định mức tối thiểu</div><div class="kv-item-value num">' + App.formatNumber(item.min_stock) + ' ' + App.escapeHtml(item.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Số lượng thiếu hụt</div><div class="kv-item-value num text-danger">-' + App.formatNumber(item.deficit_quantity) + ' ' + App.escapeHtml(item.unit) + '</div></div>' +
          '<div><div class="kv-item-label">Mức độ cảnh báo</div><div class="kv-item-value"><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + (critical ? 'Khẩn cấp' : 'Cần bổ sung') + '</span></div></div>' +
          '</div>' +
          '<div class="alert-banner ' + (critical ? 'error' : 'warning') + '" style="margin-bottom:16px;">' +
          '<div><strong>Khuyến nghị xử lý:</strong> Cần nhập bổ sung tối thiểu <strong>' + App.formatNumber(item.deficit_quantity) + ' ' + App.escapeHtml(item.unit) + '</strong> (giá vốn ' + App.formatVND(item.cost_price) + '/' + App.escapeHtml(item.unit) + ').</div>' +
          '</div>' +
          (!isChain ? '<button type="button" class="btn btn-primary btn-sm" id="alert-open-setting-btn">⚙️ Chỉnh ngưỡng cảnh báo sản phẩm này</button>' : '')
      });
      var btn = document.getElementById('alert-open-setting-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          openProductStockDrawer(item.product_id, item.branch_id, isChain, loadAlerts);
        });
      }
    }

    function openNearExpiryDrawer(lot) {
      var days = lot.days_until_expiry;
      var critical = days <= 7;
      var statusLabel = days < 0 ? ('Đã quá hạn ' + Math.abs(days) + ' ngày') : (days + ' ngày (' + (critical ? 'Khẩn cấp' : 'Sắp hết hạn') + ')');
      App.openDrawer({
        title: lot.product_name,
        subtitle: 'Cảnh báo hạn sử dụng · Lô ' + lot.batch_code,
        bodyHtml:
          '<div class="kv-grid">' +
          '<div><div class="kv-item-label">Chi nhánh</div><div class="kv-item-value">' + App.escapeHtml(lot.branch_name) + '</div></div>' +
          '<div><div class="kv-item-label">Địa chỉ</div><div class="kv-item-value">' + App.escapeHtml(lot.branch_address || '—') + '</div></div>' +
          '<div><div class="kv-item-label">Mã lô hàng</div><div class="kv-item-value num">' + App.escapeHtml(lot.batch_code) + '</div></div>' +
          '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(lot.product_code) + '</div></div>' +
          '<div><div class="kv-item-label">Ngày nhập kho</div><div class="kv-item-value num">' + (lot.import_date ? App.formatDate(lot.import_date) : '—') + '</div></div>' +
          '<div><div class="kv-item-label">Hạn sử dụng</div><div class="kv-item-value num">' + App.formatDate(lot.expiry_date) + '</div></div>' +
          '<div><div class="kv-item-label">Số lượng còn trong lô</div><div class="kv-item-value num">' + App.formatNumber(lot.qty_remaining) + '</div></div>' +
          '<div><div class="kv-item-label">Giá trị rủi ro</div><div class="kv-item-value num text-danger">' + App.formatVND(lot.at_risk_value) + '</div></div>' +
          '<div><div class="kv-item-label">Thời gian còn lại</div><div class="kv-item-value"><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + App.escapeHtml(statusLabel) + '</span></div></div>' +
          '<div><div class="kv-item-label">Ngưỡng cảnh báo SP</div><div class="kv-item-value num">&le; ' + lot.warning_threshold_days + ' ngày</div></div>' +
          '</div>' +
          '<div class="alert-banner ' + (critical ? 'error' : 'warning') + '" style="margin-bottom:16px;">' +
          '<div><strong>Khuyến nghị xử lý:</strong> ' +
          (days < 0
            ? 'Lô hàng đã hết hạn sử dụng. Cần rút khỏi kệ ngay và lập biên bản xử lý.'
            : (critical
              ? 'Lô hàng còn dưới 7 ngày sử dụng. Cần ưu tiên đẩy bán nhanh hoặc khuyến mãi giảm giá ngay.'
              : 'Ưu tiên xuất bán theo nguyên tắc FEFO (hết hạn trước xuất trước).')) +
          '</div>' +
          '</div>' +
          (!isChain ? '<button type="button" class="btn btn-primary btn-sm" id="alert-exp-setting-btn">⚙️ Chỉnh ngưỡng cảnh báo sản phẩm này</button>' : '')
      });
      var btn = document.getElementById('alert-exp-setting-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          openProductStockDrawer(lot.product_id, lot.branch_id, isChain, loadAlerts);
        });
      }
    }

    function drawAlerts() {
      var bId = isChain && branchEl && branchEl.value ? Number(branchEl.value) : null;
      var q = searchEl.value.trim().toLowerCase();
      var sev = sevEl.value;

      var scopedLow = bId ? state.lowStock.filter(function (x) { return Number(x.branch_id) === bId; }) : state.lowStock;
      var scopedExp = bId ? state.nearExpiry.filter(function (x) { return Number(x.branch_id) === bId; }) : state.nearExpiry;

      var urgentExpiryCount = scopedExp.filter(function (x) { return x.days_until_expiry <= 7; }).length;
      var totalCount = scopedLow.length + scopedExp.length;
      var riskVal = scopedExp.reduce(function (s, x) { return s + Number(x.at_risk_value || 0); }, 0);

      var scopeName = isChain
        ? (bId ? ((state.branches.find(function (b) { return b.branch_id === bId; }) || {}).branch_name || 'Chi nhánh') : 'Toàn chuỗi')
        : ((ctx.user.branch && ctx.user.branch.name) ? ctx.user.branch.name : App.getBranchName(ctx.user.branch_id));

      document.getElementById('alerts-kpi-grid').innerHTML =
        '<div class="kpi-strip" style="margin-bottom:0;grid-column:1/-1;">' +
        '<div class="kpi-strip-item"><div class="kpi-label">Tổng cảnh báo phạm vi</div><div class="kpi-value">' + totalCount + '</div><div class="kpi-delta neutral">' + App.escapeHtml(scopeName) + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Sản phẩm tồn kho thấp</div><div class="kpi-value">' + scopedLow.length + '</div><div class="kpi-delta neutral">Dưới ngưỡng tối thiểu</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Lô cận hạn &amp; hết hạn</div><div class="kpi-value">' + scopedExp.length + '</div><div class="kpi-delta neutral">Giá trị rủi ro: ' + App.formatVND(riskVal) + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Khẩn cấp / Quá hạn (&le; 7d)</div><div class="kpi-value ' + (urgentExpiryCount > 0 ? 'text-danger' : '') + '">' + urgentExpiryCount + '</div><div class="kpi-delta ' + (urgentExpiryCount > 0 ? 'down' : 'up') + '">Ưu tiên xử lý ngay</div></div>' +
        '</div>';

      if (isChain) {
        var branchRows = bId
          ? state.branches.filter(function (branch) { return Number(branch.branch_id) === bId; })
          : state.branches;
        document.getElementById('alerts-branch-summary').innerHTML =
          '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Cảnh báo theo chi nhánh</h3><span class="card-subtitle">Cùng ngưỡng tính với cảnh báo tồn kho chi nhánh</span></div>' +
          (branchRows.length > 0
            ? '<div class="table-responsive"><table class="data-table"><thead><tr><th>Chi nhánh</th><th class="text-right">Tồn thấp</th><th class="text-right">Sắp hết hạn</th></tr></thead><tbody>' +
              branchRows.map(function (branch) {
                return '<tr><td class="fw-600">' + App.escapeHtml(branch.branch_name) + '</td>' +
                  '<td class="text-right num">' + Number(branch.low_stock_count || 0) + '</td>' +
                  '<td class="text-right num">' + Number(branch.expiring_count || 0) + '</td></tr>';
              }).join('') +
              '</tbody></table></div>'
            : App.renderEmptyState('Chưa có chi nhánh hoạt động')) +
          '</div>';
      }

      var lowList = scopedLow.filter(function (item) {
        if (sev === 'CRITICAL' && item.current_stock > item.min_stock * 0.5) return false;
        if (q) {
          var hay = (item.product_code + ' ' + item.product_name + ' ' + (item.branch_name || '')).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var expList = scopedExp.filter(function (lot) {
        if (sev === 'CRITICAL' && lot.days_until_expiry > 7) return false;
        if (q) {
          var hay = (lot.product_code + ' ' + lot.product_name + ' ' + lot.batch_code + ' ' + (lot.branch_name || '')).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var tabBarHtml =
        '<div class="tabs-bar">' +
        '<button type="button" class="tab-btn' + (state.activeTab === 'LOW_STOCK' ? ' active' : '') + '" data-alert-tab="LOW_STOCK">Tồn kho thấp (' + lowList.length + ')</button>' +
        '<button type="button" class="tab-btn' + (state.activeTab === 'NEAR_EXPIRY' ? ' active' : '') + '" data-alert-tab="NEAR_EXPIRY">Lô cận hạn / Hết hạn (' + expList.length + ')</button>' +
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
              var critical = item.current_stock <= item.min_stock * 0.5;
              return '<tr class="row-clickable alert-low-row" data-idx="' + idx + '">' +
                (isChain ? '<td>' + App.escapeHtml(item.branch_name) + '</td>' : '') +
                '<td class="num">' + App.escapeHtml(item.product_code) + '</td>' +
                '<td class="fw-600">' + App.escapeHtml(item.product_name) + '</td>' +
                '<td>' + App.escapeHtml(item.unit) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(item.current_stock) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(item.min_stock) + '</td>' +
                '<td class="text-right num fw-600 text-danger">-' + App.formatNumber(item.deficit_quantity) + '</td>' +
                '<td><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + (critical ? 'Khẩn cấp' : 'Tồn thấp') + '</span></td>' +
                '<td class="text-right"><button type="button" class="btn btn-secondary btn-sm">Xem</button></td>' +
                '</tr>';
            }).join('') +
            '</tbody></table></div>' +
            App.renderPagination(pagedLow, 'alerts-low');
        }
      } else {
        if (expList.length === 0) {
          contentHtml = App.renderEmptyState('Không có lô hàng cận hạn hoặc hết hạn phù hợp', 'Các lô hàng khớp bộ lọc hiện đều trong ngưỡng an toàn.');
        } else {
          var pagedExp = App.paginateList(expList, state.pageExp, 8);
          state.pageExp = pagedExp.page;
          contentHtml =
            '<div class="table-responsive"><table class="data-table"><thead><tr>' +
            (isChain ? '<th>Chi nhánh</th>' : '') +
            '<th>Sản phẩm</th><th>Mã lô</th><th>Hạn sử dụng</th><th class="text-right">SL còn</th><th class="text-right">Còn lại</th><th>Mức độ</th><th class="text-right">Thao tác</th>' +
            '</tr></thead><tbody>' +
            pagedExp.rows.map(function (lot, idx) {
              var days = lot.days_until_expiry;
              var critical = days <= 7;
              var daysText = days < 0 ? ('Quá hạn ' + Math.abs(days) + 'd') : (days + ' ngày');
              var tagText = days < 0 ? 'Đã hết hạn' : (critical ? 'Khẩn cấp' : 'Sắp hết hạn');
              return '<tr class="row-clickable alert-exp-row" data-idx="' + idx + '">' +
                (isChain ? '<td>' + App.escapeHtml(lot.branch_name) + '</td>' : '') +
                '<td class="fw-600">' + App.escapeHtml(lot.product_name) + '</td>' +
                '<td class="num">' + App.escapeHtml(lot.batch_code) + '</td>' +
                '<td class="num">' + App.formatDate(lot.expiry_date) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(lot.qty_remaining) + '</td>' +
                '<td class="text-right num fw-600">' + App.escapeHtml(daysText) + '</td>' +
                '<td><span class="status-tag ' + (critical ? 'status-danger' : 'status-warning') + '">' + App.escapeHtml(tagText) + '</span></td>' +
                '<td class="text-right" style="white-space:nowrap;">' +
                (isChain && days < 0
                  ? '<button type="button" class="btn btn-danger btn-sm alert-resolve-btn" data-idx="' + idx + '">Xử lý &amp; Xóa lô</button> '
                  : '') +
                '<button type="button" class="btn btn-secondary btn-sm">Xem</button>' +
                '</td>' +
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
        App.bindPagination('alerts-low', function (next) { state.pageLow = next; drawAlerts(); });
      }

      if (state.activeTab === 'NEAR_EXPIRY' && expList.length > 0) {
        var curExpRows = App.paginateList(expList, state.pageExp, 8).rows;
        document.querySelectorAll('.alert-exp-row').forEach(function (tr) {
          tr.addEventListener('click', function () {
            openNearExpiryDrawer(curExpRows[Number(tr.getAttribute('data-idx'))]);
          });
        });
        document.querySelectorAll('.alert-resolve-btn').forEach(function (btn) {
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var lot = curExpRows[Number(btn.getAttribute('data-idx'))];
            if (!lot) return;
            App.showConfirm({
              title: 'Xác nhận đã xử lý lô hàng',
              message: 'Đánh dấu đã xử lý và xóa lô ' + lot.batch_code + ' (' + lot.product_name + ', tồn ' + App.formatNumber(lot.qty_remaining) + ') khỏi kho?',
              confirmText: 'Đã xử lý & Xóa lô',
              cancelText: 'Hủy',
              danger: true,
              onConfirm: async function () {
                try {
                  var res = await apiJson('/inventory/lots/' + lot.id, { method: 'DELETE' });
                  App.showToast((res && res.message) ? res.message : 'Đã xử lý và xóa lô hàng khỏi kho.', 'success');
                  await loadAlerts();
                  if (typeof App.refreshBellNotifications === 'function') {
                    App.refreshBellNotifications();
                  }
                } catch (err) {
                  App.showToast(err.message || 'Không thể xóa lô hàng.', 'error');
                }
              }
            });
          });
        });
        App.bindPagination('alerts-exp', function (next) { state.pageExp = next; drawAlerts(); });
      }
    }

    async function loadAlerts() {
      try {
        var endpoint = isChain ? '/inventory/chain/alerts' : '/inventory/branch/alerts';
        var resp = await fetch(App.API_BASE_URL + endpoint, {
          headers: {
            'Accept': 'application/json',
            'Authorization': 'Bearer ' + App.getApiToken()
          }
        });
        var json = await resp.json().catch(function () { return null; });
        if (!resp.ok || !json) {
          document.getElementById('alerts-card-slot').innerHTML = App.renderAlertBanner('error', (json && json.message) ? json.message : 'Không thể tải dữ liệu cảnh báo.');
          return;
        }

        state.lowStock = json.low_stock_products || [];
        state.nearExpiry = (json.expired_batches || []).concat(json.expiring_batches || []);
        state.branches = json.branches || [];
        state.totalAtRiskValue = (json.summary && json.summary.total_at_risk_value) ? json.summary.total_at_risk_value : 0;

        if (isChain && branchEl && state.branches.length > 0) {
          var prevVal = branchEl.value;
          branchEl.innerHTML = '<option value="">Tất cả chi nhánh</option>' +
            state.branches.map(function (b) {
              return '<option value="' + b.branch_id + '">' + App.escapeHtml(b.branch_name) + '</option>';
            }).join('');
          branchEl.value = prevVal;
        }

        drawAlerts();
      } catch (e) {
        document.getElementById('alerts-card-slot').innerHTML = App.renderAlertBanner('error', 'Không thể tải danh sách cảnh báo tồn kho. Vui lòng thử lại.');
      }
    }

    loadAlerts();
  }

  // =========================================================================
  // 3. THEO DÕI TỒN KHO (Kết nối API Laravel thật: UC-05 & UC-14)
  // =========================================================================
  function renderInventoryPage(ctx, mode) {
    var isChain = mode === 'chain';
    var state = {
      viewMode: isChain ? 'AGGREGATE' : 'SINGLE',
      page: 1,
      items: [],
      hasInventory: true,
      branches: [],
      categories: [],
      selectedBranchId: isChain ? null : ctx.user.branch_id
    };

    ctx.container.innerHTML =
      '<div class="page-intro">' +
      '<div>' +
      '<h2>' + (isChain ? 'Tồn kho toàn chuỗi' : 'Theo dõi tồn kho chi nhánh') + '</h2>' +
      '<p>' + (isChain ? 'Theo dõi số lượng tồn kho toàn chuỗi. Chọn một sản phẩm để xem chi tiết từng lô và ngưỡng cảnh báo hiện hành.' : 'Theo dõi số lượng tồn kho hiện tại. Chọn một sản phẩm để xem chi tiết từng lô và tùy chỉnh ngưỡng cảnh báo.') + '</p>' +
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
        ? '<div class="form-group hidden" id="inv-branch-group"><label class="form-label" for="inv-branch">Chọn chi nhánh</label><select class="form-control" id="inv-branch"></select></div>'
        : '') +
      '<div class="form-group"><label class="form-label" for="inv-cat">Nhóm hàng</label><select class="form-control" id="inv-cat"><option value="">Tất cả nhóm hàng</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="inv-status">Trạng thái tồn</label>' +
      '<select class="form-control" id="inv-status">' +
      '<option value="">Tất cả</option>' +
      '<option value="LOW">Dưới định mức (Tồn thấp)</option>' +
      '<option value="OK">Đủ hàng</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div id="inv-body"><div class="card"><div style="padding:32px;text-align:center;color:var(--text-muted);">Đang tải dữ liệu tồn kho...</div></div></div>';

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
          if (state.viewMode === 'SINGLE' && branchEl && branchEl.value) {
            state.selectedBranchId = Number(branchEl.value);
          } else {
            state.selectedBranchId = null;
          }
          loadInventory();
        });
      });
      if (branchEl) {
        branchEl.addEventListener('change', function () {
          state.selectedBranchId = Number(branchEl.value);
          state.page = 1;
          loadInventory();
        });
      }
    }

    searchEl.addEventListener('input', function () { state.page = 1; drawInventory(); });
    catEl.addEventListener('change', function () { state.page = 1; drawInventory(); });
    statusEl.addEventListener('change', function () { state.page = 1; drawInventory(); });

    function drawInventory() {
      var q = searchEl.value.trim().toLowerCase();
      var cid = catEl.value ? Number(catEl.value) : null;
      var statusFilter = statusEl.value;
      var targetBranchId = isChain
        ? (state.viewMode === 'SINGLE' ? state.selectedBranchId : null)
        : ctx.user.branch_id;

      var items = state.items.filter(function (row) {
        if (cid && Number(row.category_id) !== cid) return false;
        if (statusFilter === 'LOW' && !row.is_low) return false;
        if (statusFilter === 'OK' && row.is_low) return false;
        if (q) {
          var hay = ((row.product_code || '') + ' ' + (row.product_name || '')).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var bodyEl = document.getElementById('inv-body');
      if (!state.hasInventory) {
        bodyEl.innerHTML = App.renderEmptyState('Chưa có dữ liệu tồn kho');
        return;
      }
      if (items.length === 0) {
        bodyEl.innerHTML = App.renderEmptyState('Không có dữ liệu tồn kho phù hợp bộ lọc', 'Thử thay đổi từ khóa tìm kiếm hoặc thực hiện Import nhập hàng.');
        return;
      }

      var isAggregate = isChain && state.viewMode === 'AGGREGATE';
      var sumUnits = items.reduce(function (s, x) { return s + Number(isAggregate ? x.total_chain_stock : x.total_qty); }, 0);
      var lowCount = items.filter(function (x) { return x.is_low; }).length;
      var paged = App.paginateList(items, state.page, 10);
      state.page = paged.page;

      var headHtml = '<tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Nhóm hàng</th><th>ĐVT</th>';
      if (isAggregate) {
        state.branches.forEach(function (b) {
          headHtml += '<th class="text-right">' + App.escapeHtml(b.name.replace('Chi nhánh ', 'CN ')) + '</th>';
        });
        headHtml += '<th class="text-right">Tổng tồn</th>';
      } else {
        headHtml += '<th class="text-right">Tổng tồn</th><th class="text-right">Tồn tối thiểu</th><th>Trạng thái</th>';
      }
      headHtml += '<th class="text-right">Chi tiết lô</th></tr>';

      var rowsHtml = paged.rows.map(function (it) {
        var row = '<tr class="row-clickable inv-prod-row" data-pid="' + it.product_id + '">' +
          '<td class="num">' + App.escapeHtml(it.product_code) + '</td>' +
          '<td class="fw-600">' + App.escapeHtml(it.product_name) + '</td>' +
          '<td>' + App.escapeHtml(it.category_name || '—') + '</td>' +
          '<td>' + App.escapeHtml(it.unit) + '</td>';

        if (isAggregate) {
          (it.branch_distribution || []).forEach(function (b) {
            row += '<td class="text-right num' + (b.is_low ? ' text-danger fw-600' : '') + '">' + App.formatNumber(b.quantity) + '</td>';
          });
          row += '<td class="text-right num fw-700">' + App.formatNumber(it.total_chain_stock) + '</td>';
        } else {
          row += '<td class="text-right num fw-600">' + App.formatNumber(it.total_qty) + '</td>' +
            '<td class="text-right num">' + App.formatNumber(it.min_stock) + '</td>' +
            '<td><span class="status-tag ' + (it.is_low ? 'status-danger' : 'status-success') + '">' + (it.is_low ? 'Tồn thấp' : 'Đủ hàng') + '</span></td>';
        }

        var lotCnt = isAggregate ? (it.total_lot_count || 0) : (it.lot_count || 0);
        row += '<td class="text-right"><button type="button" class="btn btn-secondary btn-sm">Xem lô (' + lotCnt + ')</button></td></tr>';
        return row;
      }).join('');

      var scopeLabel = targetBranchId
        ? (((state.branches.find(function (b) { return b.id === targetBranchId; }) || {}).name) || ((ctx.user.branch && ctx.user.branch.name) ? ctx.user.branch.name : App.getBranchName(targetBranchId)))
        : 'Toàn chuỗi';

      bodyEl.innerHTML =
        '<div class="kpi-grid">' +
        '<div class="kpi-card" style="border-top:3px solid #0C1B48;"><div class="kpi-label">Sản phẩm khớp bộ lọc</div><div class="kpi-value">' + items.length + '</div><div class="kpi-delta neutral">Trong tổng ' + state.items.length + ' sản phẩm</div></div>' +
        '<div class="kpi-card" style="border-top:3px solid #62A7EA;"><div class="kpi-label">Tổng số lượng tồn kho</div><div class="kpi-value">' + App.formatNumber(sumUnits) + '</div><div class="kpi-delta neutral">' + App.escapeHtml(scopeLabel) + '</div></div>' +
        '<div class="kpi-card" style="border-top:3px solid ' + (lowCount > 0 ? 'var(--danger)' : 'var(--success)') + ';"><div class="kpi-label">Sản phẩm dưới định mức</div><div class="kpi-value ' + (lowCount > 0 ? 'text-danger' : '') + '">' + lowCount + '</div><div class="kpi-delta ' + (lowCount > 0 ? 'down' : 'up') + '">Bấm từng dòng để xem lô &amp; cài ngưỡng</div></div>' +
        '</div>' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Danh sách tồn kho theo sản phẩm</h3><span class="card-subtitle">Bấm dòng bất kỳ để xem chi tiết từng lô</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead>' + headHtml + '</thead><tbody>' + rowsHtml + '</tbody></table></div>' +
        App.renderPagination(paged, 'inv-list') +
        '</div>';

      document.querySelectorAll('.inv-prod-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openProductStockDrawer(Number(tr.getAttribute('data-pid')), targetBranchId, isChain, loadInventory);
        });
      });

      App.bindPagination('inv-list', function (next) { state.page = next; drawInventory(); });
    }

    async function loadInventory() {
      try {
        var isAggregate = isChain && state.viewMode === 'AGGREGATE';
        var endpoint = isAggregate
          ? '/inventory/chain?per_page=200'
          : ('/inventory/branch?per_page=200' + (isChain && state.selectedBranchId ? ('&branch_id=' + state.selectedBranchId) : ''));

        var resp = await fetch(App.API_BASE_URL + endpoint, {
          headers: {
            'Accept': 'application/json',
            'Authorization': 'Bearer ' + App.getApiToken()
          }
        });
        var json = await resp.json().catch(function () { return null; });
        if (!resp.ok || !json) {
          document.getElementById('inv-body').innerHTML = App.renderAlertBanner('error', (json && json.message) ? json.message : 'Không thể tải dữ liệu tồn kho.');
          return;
        }

        if (isAggregate) {
          state.items = json.data || [];
          state.hasInventory = json.has_inventory !== false;
          state.branches = json.branches || [];
          if (branchEl && state.branches.length > 0 && branchEl.options.length === 0) {
            branchEl.innerHTML = state.branches.map(function (b) {
              return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>';
            }).join('');
            state.selectedBranchId = state.branches[0].id;
          }
        } else {
          state.items = json.products || [];
          state.hasInventory = json.has_inventory !== false;
        }

        if (json.categories && json.categories.length > 0 && catEl.options.length <= 1) {
          catEl.innerHTML = '<option value="">Tất cả nhóm hàng</option>' +
            json.categories.map(function (c) {
              return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>';
            }).join('');
        }

        drawInventory();
      } catch (e) {
        document.getElementById('inv-body').innerHTML = App.renderAlertBanner('error', 'Không thể tải dữ liệu tồn kho. Vui lòng thử lại.');
      }
    }

    loadInventory();
  }

  // =========================================================================
  // 4. IMPORT DỮ LIỆU (5-Step Stepper + row validation + Kết nối API Laravel thật)
  // =========================================================================
  function renderImportPage(ctx, importType) {
    var isStorage = importType === 'STORAGE';
    var requiredCols = isStorage
      ? ['product_code', 'batch_code', 'import_date (YYYY-MM-DD)', 'expiry_date (YYYY-MM-DD)', 'qty_remaining']
      : ['product_code', 'sale_date (YYYY-MM-DD)', 'quantity', 'unit_price', 'unit_cost'];

    var todayStr = new Date().toISOString().slice(0, 10);
    var state = {
      step: 1,
      asOfDate: todayStr,
      selectedFile: null,
      validationResult: null,
      previewTab: 'VALID',
      pageValid: 1,
      pageErr: 1,
      confirmedRecord: null,
      step1Error: ''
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

    function downloadSampleCsv() {
      var csvContent = isStorage
        ? 'product_code,batch_code,import_date,expiry_date,qty_remaining\nSP001,LOT_MAU_01,' + todayStr + ',2027-06-30,50\nSP002,LOT_MAU_02,' + todayStr + ',2027-03-15,30\n'
        : 'product_code,sale_date,quantity,unit_price,unit_cost,transaction_id\nSP001,' + todayStr + ',10,15000,11000,ORDER-001\nSP002,' + todayStr + ',5,22000,17000,ORDER-001\n';
      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = isStorage ? 'mau_nhap_hang_smarket.csv' : 'mau_ban_hang_smarket.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    function render() {
      var stageHtml = '';

      if (state.step === 1) {
        stageHtml =
          '<div class="card">' +
          '<div class="card-header"><h3 class="card-title">Bước 1: Chọn tệp CSV hoặc Excel dữ liệu và ngày chốt</h3></div>' +
          '<div class="alert-banner info mb-16">' +
          '<div><strong>Các cột bắt buộc trong file ' + importType + ':</strong> <span class="num">' + requiredCols.join(', ') + '</span>' +
          (!isStorage ? '<br><span>Có thể thêm cột <code>transaction_id</code> ở cuối để đếm số đơn; các dòng cùng đơn dùng chung mã. File 5 cột cũ vẫn được hỗ trợ.</span>' : '') +
          '</div></div>' +
          '<div class="filter-bar" style="padding:0;border:none;margin-bottom:12px;">' +
          '<div class="form-group"><label class="form-label" for="imp-as-of">Ngày chốt dữ liệu</label><input type="date" id="imp-as-of" class="form-control" value="' + App.escapeHtml(state.asOfDate) + '"></div>' +
          '<div class="form-group grow"><label class="form-label" for="imp-file-input">Chọn file CSV hoặc Excel</label><input type="file" id="imp-file-input" accept=".csv,.txt,.xlsx,.xls" class="form-control" style="padding-top:6px;"></div>' +
          '<button type="button" class="btn btn-primary" id="imp-check-btn">Tải lên và kiểm tra</button>' +
          '<button type="button" class="btn btn-secondary" id="imp-sample-btn">Tải file mẫu CSV</button>' +
          '</div>' +
          '<div id="imp-error-slot">' + (state.step1Error ? App.renderAlertBanner('error', state.step1Error) : '') + '</div>' +
          '</div>';
      } else if (state.step === 2) {
        stageHtml =
          '<div class="card">' +
          '<div class="skeleton-block">Đang kiểm tra cấu trúc và tính hợp lệ của tệp dữ liệu...</div>' +
          '</div>';
      } else if (state.step === 4 && state.validationResult) {
        var res = state.validationResult;
        var canConfirm = res.can_confirm;
        var hasInvalidRows = res.invalid_rows_count > 0;
        var hasNoNewRows = res.valid_rows_count === 0;
        var partialImport = canConfirm && hasInvalidRows;
        var hasDuplicates = isStorage && res.duplicate_rows > 0;
        var status = !canConfirm
          ? (hasInvalidRows
            ? (isStorage ? 'Không có dòng hợp lệ — Không thể import' : 'Có lỗi — chưa thể xác nhận')
            : 'Không có dòng mới để import')
          : (partialImport
            ? (hasDuplicates ? '1 phần — đã loại dòng lỗi và dòng trùng' : '1 phần — các dòng lỗi sẽ bị bỏ qua')
            : (hasDuplicates ? 'Đã loại dòng trùng — sẵn sàng xác nhận' : 'Hợp lệ 100% (Sẵn sàng lưu)'));
        var duplicateNotice = hasDuplicates
          ? (hasNoNewRows
            ? 'Đã loại bỏ ' + res.duplicate_rows + ' dòng trùng khỏi lô import.'
            : (res.valid_rows_count > 0
              ? 'Đã bỏ qua ' + res.duplicate_rows + ' dòng trùng; chỉ các lô mới sẽ được lưu khi xác nhận.'
              : 'Không có lô mới để lưu; đã bỏ qua ' + res.duplicate_rows + ' dòng trùng.'))
          : '';

        var bannerHtml = !canConfirm
          ? App.renderAlertBanner(hasInvalidRows ? 'error' : 'warning', hasInvalidRows
            ? (isStorage
              ? 'Tệp không có dòng hợp lệ để import. Hãy sửa dữ liệu rồi chọn lại tệp.'
              : 'Tệp có lỗi. Hãy sửa các dòng được liệt kê rồi tải lên lại; chưa có dòng bán hàng nào được lưu.')
            : (duplicateNotice || 'Không có dòng dữ liệu mới để import.'))
          : (partialImport
            ? App.renderAlertBanner('warning', 'Có ' + res.invalid_rows_count + ' dòng lỗi sẽ bị bỏ qua. Có thể xác nhận để chỉ lưu ' + res.valid_rows_count + ' dòng hợp lệ.' + (duplicateNotice ? ' ' + duplicateNotice : ''))
            : App.renderAlertBanner('success', duplicateNotice || ('Tất cả ' + res.valid_rows_count + ' dòng đều hợp lệ! Bấm "Xác nhận import" để lưu vào hệ thống.')));

        var tabBar =
          '<div class="tabs-bar">' +
          '<button type="button" class="tab-btn' + (state.previewTab === 'VALID' ? ' active' : '') + '" data-imp-tab="VALID">Dữ liệu hợp lệ (' + res.valid_rows_count + ')</button>' +
          '<button type="button" class="tab-btn' + (state.previewTab === 'ERRORS' ? ' active' : '') + '" data-imp-tab="ERRORS">Danh sách lỗi (' + res.error_rows.length + ')</button>' +
          '</div>';

        var tabBody = '';
        if (state.previewTab === 'VALID') {
          if (res.valid_rows.length === 0) {
            tabBody = App.renderEmptyState('Không có dòng dữ liệu hợp lệ để import');
          } else {
            var pagedValid = App.paginateList(res.valid_rows, state.pageValid, 8);
            state.pageValid = pagedValid.page;
            var previewHead = isStorage
              ? '<tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Mã lô</th><th>Ngày nhập</th><th>Hạn sử dụng</th><th class="text-right">SL tồn kho</th></tr>'
              : '<tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Ngày bán</th><th class="text-right">Số lượng</th><th class="text-right">Đơn giá bán</th><th class="text-right">Giá vốn</th>' + (res.has_transaction_id ? '<th>Mã đơn</th>' : '') + '</tr>';

            tabBody =
              '<div class="table-responsive"><table class="data-table"><thead>' + previewHead + '</thead><tbody>' +
              pagedValid.rows.map(function (r) {
                if (isStorage) {
                  return '<tr><td class="num">' + App.escapeHtml(r.product_code) + '</td><td class="fw-600">' + App.escapeHtml(r.product_name) + '</td><td class="num">' + App.escapeHtml(r.batch_code) + '</td><td class="num">' + App.formatDate(r.import_date) + '</td><td class="num">' + (r.expiry_date ? App.formatDate(r.expiry_date) : '—') + '</td><td class="text-right num fw-600">' + App.formatNumber(r.qty_remaining) + '</td></tr>';
                }
                return '<tr><td class="num">' + App.escapeHtml(r.product_code) + '</td><td class="fw-600">' + App.escapeHtml(r.product_name) + '</td><td class="num">' + App.formatDate(r.sale_date) + '</td><td class="text-right num">' + App.formatNumber(r.quantity) + '</td><td class="text-right num">' + App.formatVND(r.unit_price) + '</td><td class="text-right num">' + App.formatVND(r.unit_cost) + '</td>' + (res.has_transaction_id ? '<td class="num">' + App.escapeHtml(r.transaction_id || '—') + '</td>' : '') + '</tr>';
              }).join('') +
              '</tbody></table></div>' +
              App.renderPagination(pagedValid, 'imp-valid');
          }
        } else {
          if (res.error_rows.length === 0) {
            tabBody = App.renderEmptyState('Không phát hiện dòng lỗi', 'Tất cả dòng dữ liệu đều đạt quy chuẩn.');
          } else {
            var pagedErr = App.paginateList(res.error_rows, state.pageErr, 8);
            state.pageErr = pagedErr.page;
            tabBody =
              '<div class="table-responsive"><table class="data-table" style="min-width:760px;"><thead><tr><th>Dòng</th><th>Cột</th><th>Giá trị</th><th>Mã lỗi</th><th>Lý do / cách sửa</th></tr></thead><tbody>' +
              pagedErr.rows.map(function (e) {
                var errorValue = e.value !== null && e.value !== undefined
                  ? e.value
                  : (e.row_data && e.field_name ? e.row_data[e.field_name] : '');
                return '<tr><td class="num fw-600">' + e.row_no + '</td><td class="num">' + App.escapeHtml(e.field_name || '—') + '</td><td class="num">' + App.escapeHtml(errorValue === null || errorValue === undefined || errorValue === '' ? '—' : String(errorValue)) + '</td><td class="num">' + App.escapeHtml(e.error_code || '—') + '</td><td class="text-danger">' + App.escapeHtml(e.suggestion || e.reason || 'Dữ liệu không hợp lệ') + (e.suggestion && e.reason ? '<br><span>' + App.escapeHtml(e.reason) + '</span>' : '') + '</td></tr>';
              }).join('') +
              '</tbody></table></div>' +
              App.renderPagination(pagedErr, 'imp-err');
          }
        }

        stageHtml =
          bannerHtml +
          '<div class="kpi-grid">' +
          '<div class="kpi-card"><div class="kpi-label">Tổng số dòng</div><div class="kpi-value">' + res.total_rows + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Dòng hợp lệ</div><div class="kpi-value text-success">' + res.valid_rows_count + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Dòng lỗi</div><div class="kpi-value text-danger">' + res.invalid_rows_count + '</div></div>' +
          '<div class="kpi-card"><div class="kpi-label">Dòng trùng lặp</div><div class="kpi-value text-warning">' + res.duplicate_rows + '</div></div>' +
          '</div>' +
          '<div class="card">' +
          '<div class="card-header">' +
          '<div><h3 class="card-title">Kết quả kiểm tra tệp ' + App.escapeHtml(res.file_name) + '</h3><div class="card-subtitle">Ngày chốt: ' + App.formatDate(state.asOfDate) + ' · ' + status + '</div></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn ' + (!canConfirm ? 'btn-primary' : 'btn-secondary') + '" id="imp-back-btn">Chọn lại tệp</button>' +
          '<button type="button" class="btn btn-secondary" id="imp-cancel-btn">Hủy</button>' +
          '<button type="button" class="btn btn-primary" id="imp-confirm-btn"' + (!canConfirm ? ' disabled title="Không có dòng hợp lệ mới để xác nhận"' : '') + '>Xác nhận import</button>' +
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
          '<div><strong>Import hoàn tất!</strong> ' + App.escapeHtml(rec.message || ('Đã ghi nhận ' + rec.valid_rows + ' dòng hợp lệ vào hệ thống.')) + '</div>' +
          '</div>' +
          '<div class="kv-grid">' +
          '<div><div class="kv-item-label">Mã đợt import</div><div class="kv-item-value num">#' + App.escapeHtml(rec.import_id) + '</div></div>' +
          '<div><div class="kv-item-label">Tên tệp</div><div class="kv-item-value">' + App.escapeHtml(rec.file_name) + '</div></div>' +
          '<div><div class="kv-item-label">Loại dữ liệu</div><div class="kv-item-value">' + App.escapeHtml(rec.import_type) + '</div></div>' +
          '<div><div class="kv-item-label">Ngày chốt</div><div class="kv-item-value num">' + App.formatDate(rec.as_of_date) + '</div></div>' +
          '<div><div class="kv-item-label">Số dòng đã lưu</div><div class="kv-item-value num text-success">' + rec.valid_rows + ' / ' + rec.total_rows + '</div></div>' +
          '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value"><span class="status-tag ' + (rec.status === 'PARTIAL_SUCCESS' ? 'status-warning' : 'status-success') + '">' + App.escapeHtml(mapStatusLabel(rec.status)) + '</span></div></div>' +
          '</div>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
          '<a href="import-history.html?type=' + (isStorage ? 'STORAGE' : 'SALES') + '" class="btn btn-primary">Xem lịch sử import</a>' +
          '<button type="button" class="btn btn-secondary" id="imp-reset-btn">Import tệp khác</button>' +
          '</div>' +
          '</div>';
      }

      var branchDisplay = (ctx.user.branch && ctx.user.branch.name) ? ctx.user.branch.name : App.getBranchName(ctx.user.branch_id);
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div>' +
        '<h2>' + (isStorage ? 'Import dữ liệu nhập hàng (STORAGE)' : 'Import dữ liệu bán hàng (SALES)') + '</h2>' +
        '<p>Áp dụng cho ' + App.escapeHtml(branchDisplay) + '. Các dòng lỗi sẽ được bỏ qua; cần ít nhất một dòng hợp lệ để xác nhận.</p>' +
        '</div>' +
        '<a href="import-history.html?type=' + (isStorage ? 'STORAGE' : 'SALES') + '" class="btn btn-secondary">Lịch sử import</a>' +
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
          state.asOfDate = asOfEl.value || todayStr;
        });

        fileInput.addEventListener('change', function () {
          state.selectedFile = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
          state.step1Error = '';
          errSlot.innerHTML = '';
        });

        document.getElementById('imp-sample-btn').addEventListener('click', downloadSampleCsv);

        document.getElementById('imp-check-btn').addEventListener('click', async function () {
          state.step1Error = '';
          errSlot.innerHTML = '';

          if (!state.selectedFile) {
            errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn tệp CSV hoặc Excel trước khi kiểm tra.');
            return;
          }
          var lower = state.selectedFile.name.toLowerCase();
          if (!lower.endsWith('.csv') && !lower.endsWith('.txt') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
            errSlot.innerHTML = App.renderAlertBanner('error', 'Hệ thống hỗ trợ định dạng CSV (.csv), Excel (.xlsx, .xls).');
            return;
          }

          var token = App.getApiToken();
          if (!token) {
            errSlot.innerHTML = App.renderAlertBanner('error', 'Phiên đăng nhập chưa có token hợp lệ. Vui lòng đăng nhập lại.');
            return;
          }

          state.asOfDate = asOfEl.value || todayStr;
          state.step = 2;
          render();

          try {
            var fd = new FormData();
            fd.append('file', state.selectedFile);
            if (isStorage) {
              fd.append('as_of_date', state.asOfDate);
            }

            var endpoint = isStorage ? '/imports/storage/preview' : '/imports/sales/preview';
            var resp = await fetch(App.API_BASE_URL + endpoint, {
              method: 'POST',
              headers: {
                'Accept': 'application/json',
                'Authorization': 'Bearer ' + token
              },
              body: fd
            });
            var json = await resp.json().catch(function () { return null; });

            if (!resp.ok || !json || !json.success) {
              state.step1Error = (json && json.message) ? json.message : 'Không thể kiểm tra tệp CSV. Vui lòng kiểm tra lại cấu trúc file.';
              state.step = 1;
              render();
              return;
            }

            state.validationResult = {
              file_name: json.file_name,
              temp_path: json.temp_path,
              file_hash: json.file_hash,
              has_transaction_id: !!json.has_transaction_id,
              as_of_date: json.as_of_date || state.asOfDate,
              can_confirm: !!json.can_confirm,
              message: json.message,
              total_rows: json.summary ? json.summary.total : 0,
              valid_rows_count: json.summary ? json.summary.valid : 0,
              invalid_rows_count: json.summary ? json.summary.invalid : 0,
              duplicate_rows: json.summary ? json.summary.duplicates : 0,
              valid_rows: json.valid_rows || [],
              error_rows: json.errors || []
            };
            state.previewTab = json.can_confirm ? 'VALID' : 'ERRORS';
            state.pageValid = 1;
            state.pageErr = 1;
            state.step = 4;
            render();
          } catch (err) {
            state.step1Error = 'Không thể kết nối đến hệ thống để kiểm tra tệp. Vui lòng thử lại sau.';
            state.step = 1;
            render();
          }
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
          state.selectedFile = null;
          state.validationResult = null;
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

        var confirmBtn = document.getElementById('imp-confirm-btn');
        if (confirmBtn && !confirmBtn.disabled) {
          confirmBtn.addEventListener('click', async function () {
            var res = state.validationResult;
            if (!res || !res.can_confirm || !res.temp_path) {
              App.showToast('Tệp không hợp lệ để xác nhận.', 'error');
              return;
            }

            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Đang lưu...';

            try {
              var endpoint = isStorage ? '/imports/storage/confirm' : '/imports/sales/confirm';
              var resp = await fetch(App.API_BASE_URL + endpoint, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Accept': 'application/json',
                  'Authorization': 'Bearer ' + App.getApiToken()
                },
                body: JSON.stringify({
                  temp_path: res.temp_path,
                  file_name: res.file_name,
                  file_hash: res.file_hash,
                  as_of_date: res.as_of_date || state.asOfDate
                })
              });

              var json = await resp.json().catch(function () { return null; });
              if (!resp.ok || !json || !json.success) {
                App.showToast((json && json.message) ? json.message : 'Xác nhận import thất bại.', 'error');
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Xác nhận import';
                return;
              }

              state.confirmedRecord = json;
              state.step = 5;
              App.showToast(json.message || 'Đã xác nhận import dữ liệu thành công!', 'success');
              if (typeof App.refreshBellNotifications === 'function') {
                App.refreshBellNotifications();
              }
              render();
            } catch (err) {
              App.showToast('Lỗi kết nối máy chủ khi xác nhận import.', 'error');
              confirmBtn.disabled = false;
              confirmBtn.textContent = 'Xác nhận import';
            }
          });
        }
      } else if (state.step === 5) {
        document.getElementById('imp-reset-btn').addEventListener('click', function () {
          state.step = 1;
          state.selectedFile = null;
          state.validationResult = null;
          state.confirmedRecord = null;
          state.step1Error = '';
          render();
        });
      }
    }

    render();
  }

  // =========================================================================
  // 5. LỊCH SỬ IMPORT (Kết nối API Laravel GET /api/imports/history)
  // =========================================================================
  function renderImportHistoryPage(ctx) {
    var state = { page: 1, items: [], loading: true };

    function mapStatusLabel(st) {
      if (st === 'SUCCESS' || st === 'Thành công') return 'Thành công';
      if (st === 'PARTIAL_SUCCESS' || st === 'Một phần' || st === '1 phần') return '1 phần';
      return 'Thất bại';
    }

    var branchDisplay = (ctx.user.branch && ctx.user.branch.name) ? ctx.user.branch.name : App.getBranchName(ctx.user.branch_id);
    ctx.container.innerHTML =
      '<div class="page-intro">' +
      '<div>' +
      '<h2>Lịch sử import dữ liệu</h2>' +
      '<p>Theo dõi toàn bộ lượt import nhập hàng (STORAGE) và bán hàng (SALES) của ' + App.escapeHtml(branchDisplay) + '.</p>' +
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
      '<select class="form-control" id="hist-status"><option value="">Tất cả</option><option value="SUCCESS">Thành công</option><option value="PARTIAL_SUCCESS">1 phần</option><option value="FAILED">Thất bại</option></select>' +
      '</div>' +
      '<div class="form-group"><label class="form-label" for="hist-from">Từ ngày chốt</label><input type="date" class="form-control" id="hist-from" value=""></div>' +
      '<div class="form-group"><label class="form-label" for="hist-to">Đến ngày chốt</label><input type="date" class="form-control" id="hist-to" value=""></div>' +
      '<button type="button" class="btn btn-primary" id="hist-apply-btn">Lọc</button>' +
      '</div>' +
      '<div id="hist-error-slot"></div>' +
      '<div class="card" id="hist-table-slot"><div style="padding:32px;text-align:center;color:var(--text-muted);">Đang tải lịch sử import...</div></div>';

    document.getElementById('hist-apply-btn').addEventListener('click', function () { state.page = 1; drawHistory(); });
    document.getElementById('hist-search').addEventListener('input', function () { state.page = 1; drawHistory(); });
    var initialType = new URLSearchParams(window.location.search).get('type');
    if (initialType === 'STORAGE' || initialType === 'SALES') {
      document.getElementById('hist-type').value = initialType;
    }

    document.getElementById('hist-type').addEventListener('change', function () { state.page = 1; loadHistory(); });
    document.getElementById('hist-status').addEventListener('change', function () { state.page = 1; loadHistory(); });

    function openImportDetailDrawer(imp) {
      var uploaderName = (imp.user && imp.user.full_name) ? imp.user.full_name : 'Chủ chi nhánh';
      var errs = imp.errors || [];
      var stLabel = mapStatusLabel(imp.status);
      var sCls = stLabel === 'Thành công' ? 'status-success' : (stLabel === '1 phần' ? 'status-warning' : 'status-danger');

      var errSection = Number(imp.error_rows || 0) === 0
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
          '<div><div class="kv-item-label">Người thực hiện</div><div class="kv-item-value">' + App.escapeHtml(uploaderName) + '</div></div>' +
          '<div><div class="kv-item-label">Thời gian import</div><div class="kv-item-value num">' + App.escapeHtml(formatDateTimeDisplay(imp.imported_at)) + '</div></div>' +
          '<div><div class="kv-item-label">Loại dữ liệu</div><div class="kv-item-value">' + App.escapeHtml(imp.import_type) + '</div></div>' +
          '<div><div class="kv-item-label">Ngày chốt</div><div class="kv-item-value num">' + (imp.as_of_date ? App.formatDate(String(imp.as_of_date).slice(0, 10)) : '—') + '</div></div>' +
          '<div><div class="kv-item-label">Tổng số dòng</div><div class="kv-item-value num">' + imp.total_rows + '</div></div>' +
          '<div><div class="kv-item-label">Dòng hợp lệ</div><div class="kv-item-value num text-success">' + imp.valid_rows + '</div></div>' +
          '<div><div class="kv-item-label">Dòng lỗi / Trùng</div><div class="kv-item-value num">' + imp.error_rows + ' lỗi · ' + imp.duplicate_rows + ' trùng</div></div>' +
          '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value"><span class="status-tag ' + sCls + '">' + App.escapeHtml(stLabel) + '</span></div></div>' +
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

      var list = state.items.filter(function (imp) {
        var asOf = imp.as_of_date ? String(imp.as_of_date).slice(0, 10) : '';
        if (typeVal && imp.import_type !== typeVal) return false;
        if (statusVal && imp.status !== statusVal) return false;
        if (from && asOf && asOf < from) return false;
        if (to && asOf && asOf > to) return false;
        if (q && String(imp.file_name || '').toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      var slot = document.getElementById('hist-table-slot');
      if (list.length === 0) {
        slot.innerHTML = App.renderEmptyState('Chưa có lịch sử import nào khớp bộ lọc', 'Hãy thực hiện import nhập hàng hoặc bán hàng để ghi nhận dữ liệu.');
        return;
      }

      var paged = App.paginateList(list, state.page, 8);
      state.page = paged.page;

      slot.innerHTML =
        '<div class="card-header"><h3 class="card-title">Danh sách các lượt import (' + list.length + ')</h3><span class="card-subtitle">Bấm dòng để xem chi tiết</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
        '<th>Thời điểm</th><th>Tên file</th><th>Loại</th><th>Ngày chốt</th>' +
        '<th class="text-right">Tổng</th><th class="text-right">Hợp lệ</th><th class="text-right">Lỗi</th><th class="text-right">Trùng</th><th>Trạng thái</th><th class="text-right">Chi tiết</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (imp, idx) {
          var stLabel = mapStatusLabel(imp.status);
          var sCls = stLabel === 'Thành công' ? 'status-success' : (stLabel === '1 phần' ? 'status-warning' : 'status-danger');
          var asOf = imp.as_of_date ? App.formatDate(String(imp.as_of_date).slice(0, 10)) : '—';
          return '<tr class="row-clickable imp-hist-row" data-idx="' + idx + '">' +
            '<td class="num">' + App.escapeHtml(formatDateTimeDisplay(imp.imported_at)) + '</td>' +
            '<td class="fw-600">' + App.escapeHtml(imp.file_name) + '</td>' +
            '<td><span class="status-tag status-info">' + App.escapeHtml(imp.import_type) + '</span></td>' +
            '<td class="num">' + asOf + '</td>' +
            '<td class="text-right num">' + imp.total_rows + '</td>' +
            '<td class="text-right num text-success">' + imp.valid_rows + '</td>' +
            '<td class="text-right num ' + (imp.error_rows > 0 ? 'text-danger fw-600' : '') + '">' + imp.error_rows + '</td>' +
            '<td class="text-right num">' + imp.duplicate_rows + '</td>' +
            '<td><span class="status-tag ' + sCls + '">' + App.escapeHtml(stLabel) + '</span></td>' +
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

    async function loadHistory() {
      try {
        var params = new URLSearchParams({ per_page: '100' });
        var type = document.getElementById('hist-type').value;
        var status = document.getElementById('hist-status').value;
        if (type) params.set('type', type);
        if (status) params.set('status', status);
        var resp = await fetch(App.API_BASE_URL + '/imports/history?' + params.toString(), {
          headers: {
            'Accept': 'application/json',
            'Authorization': 'Bearer ' + App.getApiToken()
          }
        });
        var json = await resp.json().catch(function () { return null; });
        if (resp.ok && json) {
          state.items = Array.isArray(json.data) ? json.data : [];
        } else {
          state.items = [];
        }
      } catch (e) {
        document.getElementById('hist-error-slot').innerHTML = App.renderAlertBanner('error', 'Không thể tải lịch sử import. Vui lòng thử lại.');
        state.items = [];
      }
      state.loading = false;
      drawHistory();
    }

    loadHistory();
  }

  // =========================================================================
  // Shared Replenishment Calculation Drawer & AI Structured Sections
  // =========================================================================
  function openReplenishmentItemDrawerReal(branchName, item) {
    var lots = Array.isArray(item.lots) ? item.lots : [];
    var bufferQty = Number(item.safety_buffer || 0);
    var excludedQty = Number(item.near_exp_excluded || 0);

    App.openDrawer({
      title: (item.product_code ? item.product_code + ' - ' : '') + (item.product_name || ''),
      subtitle: 'Chi tiết tính toán đề xuất · ' + (branchName || ''),
      bodyHtml:
        '<div class="kv-grid">' +
        '<div><div class="kv-item-label">Mã sản phẩm</div><div class="kv-item-value num">' + App.escapeHtml(item.product_code || '') + '</div></div>' +
        '<div><div class="kv-item-label">Đơn vị tính</div><div class="kv-item-value">' + App.escapeHtml(item.unit || '') + '</div></div>' +
        '<div><div class="kv-item-label">Nhu cầu dự báo kỳ tới</div><div class="kv-item-value num">' + App.formatDecimal(item.forecast_qty || 0, 1) + '</div></div>' +
        '<div><div class="kv-item-label">Đệm an toàn (40% tồn tối thiểu ' + (item.min_stock || 0) + ')</div><div class="kv-item-value num">' + App.formatNumber(bufferQty) + '</div></div>' +
        '<div><div class="kv-item-label">Tồn khả dụng (&gt; 7 ngày)</div><div class="kv-item-value num">' + App.formatDecimal(item.stock_qty || 0, 1) + '</div></div>' +
        '<div><div class="kv-item-label">Loại trừ cận hạn (&le; 7 ngày)</div><div class="kv-item-value num text-warning">' + App.formatDecimal(excludedQty, 1) + '</div></div>' +
        '<div><div class="kv-item-label">SL đề xuất nhập</div><div class="kv-item-value num text-accent">' + App.formatNumber(item.proposed_qty || 0) + ' ' + App.escapeHtml(item.unit || '') + '</div></div>' +
        '<div><div class="kv-item-label">Trạng thái</div><div class="kv-item-value">' +
        ((item.proposed_qty || 0) > 0
          ? '<span class="status-tag status-info">Cần nhập bổ sung</span>'
          : '<span class="status-tag status-neutral">Chưa cần nhập thêm</span>') +
        '</div></div>' +
        '</div>' +
        '<h4 style="margin:0 0 10px 0;font-size:14px;">Các lô hàng đang kiểm tra (' + lots.length + ' lô)</h4>' +
        (lots.length === 0
          ? App.renderEmptyState('Chưa có lô hàng tồn kho nào tại chi nhánh này')
          : '<div class="table-responsive"><table class="data-table" style="min-width:460px;"><thead><tr><th>Mã lô</th><th>Hạn sử dụng</th><th class="text-right">SL còn</th><th class="text-right">Còn lại</th><th>Tính vào khả dụng?</th></tr></thead><tbody>' +
          lots.map(function (l) {
            return '<tr>' +
              '<td class="num">' + App.escapeHtml(l.code || '') + '</td>' +
              '<td class="num">' + (l.expiry_date ? App.formatDate(l.expiry_date) : '—') + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(l.qty_remaining || 0, 1) + '</td>' +
              '<td class="text-right num">' + l.days_left + ' ngày</td>' +
              '<td><span class="status-tag ' + (l.included ? 'status-success' : 'status-danger') + '">' + (l.included ? 'Có' : 'Loại trừ (≤7d)') + '</span></td>' +
              '</tr>';
          }).join('') +
          '</tbody></table></div>'),
      footerHtml: '<button type="button" class="btn btn-secondary" id="rp-drawer-close">Đóng</button>',
      onMount: function () {
        document.getElementById('rp-drawer-close').addEventListener('click', App.closeDrawer);
      }
    });
  }

  function parseGeminiStructuredExplanation(rawText) {
    var result = { tongQuan: '', uuTien: '', canhBao: '', hanhDong: '', isStructured: false };
    var text = String(rawText || '').trim();
    if (!text) return result;

    var lines = text.split(/\r?\n/);
    var currentKey = null;
    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) return;
      if (/^TONG_QUAN\s*:/i.test(line)) {
        currentKey = 'tongQuan';
        result.isStructured = true;
        result.tongQuan = line.replace(/^TONG_QUAN\s*:\s*/i, '').trim();
      } else if (/^UU_TIEN_GAP\s*:/i.test(line)) {
        currentKey = 'uuTien';
        result.isStructured = true;
        result.uuTien = line.replace(/^UU_TIEN_GAP\s*:\s*/i, '').trim();
      } else if (/^CANH_BAO_HAN_DUNG\s*:/i.test(line)) {
        currentKey = 'canhBao';
        result.isStructured = true;
        result.canhBao = line.replace(/^CANH_BAO_HAN_DUNG\s*:\s*/i, '').trim();
      } else if (/^HANH_DONG_GOI_Y\s*:/i.test(line)) {
        currentKey = 'hanhDong';
        result.isStructured = true;
        result.hanhDong = line.replace(/^HANH_DONG_GOI_Y\s*:\s*/i, '').trim();
      } else if (currentKey) {
        result[currentKey] += (result[currentKey] ? ' ' : '') + line;
      }
    });

    if (!result.isStructured) {
      result.tongQuan = text;
    }
    return result;
  }

  function renderReplenishmentGeminiCard(branchName, items, rawExplanation, isGeminiLive) {
    var parsed = parseGeminiStructuredExplanation(rawExplanation);
    var needItems = items.filter(function (x) { return Number(x.proposed_qty || 0) > 0; })
      .slice()
      .sort(function (a, b) { return Number(b.proposed_qty) - Number(a.proposed_qty); });
    var nearExpItems = items.filter(function (x) { return Number(x.near_exp_excluded || 0) > 0; });
    var safeItems = items.filter(function (x) { return Number(x.proposed_qty || 0) === 0; });
    var totalEstCost = items.reduce(function (s, x) { return s + Number(x.estimated_cost || 0); }, 0);
    var totalExcludedQty = items.reduce(function (s, x) { return s + Number(x.near_exp_excluded || 0); }, 0);

    var topChipsHtml = needItems.slice(0, 4).map(function (x) {
      return '<span class="status-tag status-info" style="margin:2px 4px 2px 0;">' +
        App.escapeHtml(x.product_code || '') + ' · +' + App.formatNumber(x.proposed_qty) + ' ' + App.escapeHtml(x.unit || '') +
        '</span>';
    }).join('');

    var expChipsHtml = nearExpItems.slice(0, 4).map(function (x) {
      return '<span class="status-tag status-warning" style="margin:2px 4px 2px 0;">' +
        App.escapeHtml(x.product_code || '') + ' · loại trừ ' + App.formatDecimal(x.near_exp_excluded, 1) +
        '</span>';
    }).join('');

    var fallbackUuTien = needItems.length > 0
      ? 'Ưu tiên đặt sớm ' + needItems.slice(0, 3).map(function (x) { return (x.product_name || x.product_code) + ' (+' + App.formatNumber(x.proposed_qty) + ' ' + (x.unit || '') + ')'; }).join(', ') + '.'
      : 'Không có sản phẩm nào cần nhập bổ sung trong kỳ này.';

    var fallbackCanhBao = nearExpItems.length > 0
      ? 'Có ' + nearExpItems.length + ' sản phẩm (' + App.formatDecimal(totalExcludedQty, 1) + ' đơn vị) còn hạn ≤ 7 ngày đã bị loại trừ khỏi tồn khả dụng. Nên ưu tiên xả hàng sớm.'
      : 'Toàn bộ tồn kho tại ' + branchName + ' đều còn hạn trên 7 ngày, không có rủi ro cận hạn.';

    var fallbackHanhDong = safeItems.length > 0
      ? 'Không cần nhập thêm ' + safeItems.length + ' mặt hàng đang tồn an toàn; tập trung nguồn vốn cho nhóm hàng thiếu hụt cao.'
      : 'Ưu tiên đặt hàng sớm cho nhóm bán nhanh để tránh hụt kệ vào cuối tuần.';

    var cardStyle = 'padding:14px 16px;border:1px solid var(--border);border-radius:8px;background:var(--bg-subtle, var(--surface));';
    var labelStyle = 'font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--text-muted);margin-bottom:6px;';
    var textStyle = 'font-size:13.5px;line-height:1.55;color:var(--text-primary);margin:0;';

    return '<div class="card">' +
      '<div class="card-header">' +
      '<div>' +
      '<h3 class="card-title">Phân tích &amp; Khuyến nghị từ Gemini AI</h3>' +
      '<div class="card-subtitle">Tổng hợp trực tiếp từ số liệu tồn kho khả dụng và nhu cầu dự báo của ' + App.escapeHtml(branchName) + '</div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
      (totalEstCost > 0 ? '<span class="status-tag status-neutral num">Dự kiến vốn nhập: ' + App.formatVND(totalEstCost) + '</span>' : '') +
      '<span class="status-tag ' + (isGeminiLive ? 'status-success' : 'status-neutral') + '">' + (isGeminiLive ? 'Gemini AI trực tiếp' : 'Tóm tắt tự động') + '</span>' +
      '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;">' +
      '<div style="' + cardStyle + '">' +
      '<div style="' + labelStyle + '">1. Tổng quan kỳ nhập hàng</div>' +
      '<p style="' + textStyle + '">' + App.escapeHtml(parsed.tongQuan || 'Đề xuất nhập hàng dựa trên nhu cầu dự báo AI cộng đệm an toàn 40% tồn tối thiểu trừ tồn khả dụng.') + '</p>' +
      '</div>' +
      '<div style="' + cardStyle + '">' +
      '<div style="' + labelStyle + '">2. Ưu tiên đặt hàng gấp</div>' +
      '<p style="' + textStyle + '">' + App.escapeHtml(parsed.uuTien || fallbackUuTien) + '</p>' +
      (topChipsHtml ? '<div style="margin-top:8px;">' + topChipsHtml + '</div>' : '') +
      '</div>' +
      '<div style="' + cardStyle + '">' +
      '<div style="' + labelStyle + '">3. Cảnh báo hàng cận hạn (&le; 7 ngày)</div>' +
      '<p style="' + textStyle + '">' + App.escapeHtml(parsed.canhBao || fallbackCanhBao) + '</p>' +
      (expChipsHtml ? '<div style="margin-top:8px;">' + expChipsHtml + '</div>' : '') +
      '</div>' +
      '<div style="' + cardStyle + '">' +
      '<div style="' + labelStyle + '">4. Khuyến nghị điều phối</div>' +
      '<p style="' + textStyle + '">' + App.escapeHtml(parsed.hanhDong || fallbackHanhDong) + '</p>' +
      '</div>' +
      '</div>' +
      '</div>';
  }

  // =========================================================================
  // 6. XEM ĐỀ XUẤT NHẬP HÀNG (UC-10 — Chủ chi nhánh CHỈ XEM, khớp ChienLuocChiNhanhController)
  // =========================================================================
  function renderBranchReplenishmentPage(ctx) {
    var state = { proposals: [], selectedId: 0, page: 1 };
    var branchDisplay = (ctx.user && ctx.user.branch && ctx.user.branch.name) ? ctx.user.branch.name : App.getBranchName(ctx.user.branch_id);

    // 8. huyXem() -> 9. Trở về trang chủ
    function huyXem() {
      window.location.href = 'dashboard.html';
    }

    // 1. chonDeXuatNhapHang() -> 2. moDeXuatNhapHangUI() -> 3. layDeXuatNhapHang()
    async function chonDeXuatNhapHang() {
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div>' +
        '<h2>Đề xuất nhập hàng từ AI (Chỉ xem)</h2>' +
        '<p>Kế hoạch nhập bổ sung được Quản lý chuỗi khởi tạo dựa trên mô hình dự báo và tồn kho khả dụng của ' + App.escapeHtml(branchDisplay) + '.</p>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary" id="bp-cancel-btn">Huỷ</button>' +
        '</div>' +
        '<div id="branch-prop-body"><div class="skeleton-block">Đang tải đề xuất nhập hàng mới nhất cho chi nhánh...</div></div>';

      document.getElementById('bp-cancel-btn').addEventListener('click', huyXem);

      try {
        var res = await apiJson('/branch/replenishments');
        state.proposals = (res && Array.isArray(res.proposals)) ? res.proposals : [];
        moDeXuatNhapHangUI();
      } catch (err) {
        document.getElementById('branch-prop-body').innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải đề xuất nhập hàng.');
      }
    }

    // 2. moDeXuatNhapHangUI()
    function moDeXuatNhapHangUI() {
      var bodyEl = document.getElementById('branch-prop-body');
      if (!state.proposals.length) {
        bodyEl.innerHTML = '<div class="card">' + App.renderEmptyState('Chưa có đề xuất nhập hàng', 'Quản lý chuỗi chưa tạo hoặc gửi đề xuất nhập hàng nào cho chi nhánh này.') + '</div>';
        return;
      }

      state.selectedId = Number(state.proposals[0].id);
      var opts = state.proposals.map(function (p) {
        return '<option value="' + p.id + '">Đề xuất #' + p.id + ' (' + App.formatDate(p.period_from) + ' – ' + App.formatDate(p.period_to) + ') · Tạo lúc ' + App.escapeHtml(p.created_at || '') + '</option>';
      }).join('');

      bodyEl.innerHTML =
        '<div class="filter-bar">' +
        '<div class="form-group grow"><label class="form-label" for="bp-select">Chọn đề xuất nhập hàng của chi nhánh</label><select class="form-control" id="bp-select">' + opts + '</select></div>' +
        '</div>' +
        '<div id="bp-detail-slot"></div>';

      var sel = document.getElementById('bp-select');
      sel.addEventListener('change', function () {
        state.selectedId = Number(sel.value || 0);
        state.page = 1;
        drawProposal();
      });

      drawProposal();
    }

    // 10. ChonXemChiTiet(maSanPham) -> 11. xemCanCuDeXuat(maSanPham) (GET /api/branch/replenishments/{proposalId}/products/{productId})
    async function ChonXemChiTiet(proposalId, productId) {
      App.openDrawer({
        title: 'Căn cứ đề xuất nhập hàng',
        subtitle: 'Đang tải kết quả dự báo & lô tồn kho...',
        bodyHtml: '<div class="skeleton-block">Đang tải căn cứ dự báo...</div>',
        footerHtml: '<button type="button" class="btn btn-secondary" id="bp-drawer-close">Đóng</button>',
        onMount: function () {
          document.getElementById('bp-drawer-close').addEventListener('click', App.closeDrawer);
        }
      });

      try {
        var res = await apiJson('/branch/replenishments/' + proposalId + '/products/' + productId);
        var b = res.basis;
        var p = b.product || {};
        var it = b.item || {};
        var fcRows = b.forecast_details || [];
        var lots = b.lots || [];

        App.openDrawer({
          title: (p.code ? p.code + ' - ' : '') + (p.name || ''),
          subtitle: 'Căn cứ đề xuất #' + b.proposal_id + ' · ' + (b.branch_name || '') + ' · Mô hình ' + (b.model_version || '—'),
          bodyHtml:
            '<div class="kv-grid">' +
            '<div><div class="kv-item-label">Kỳ áp dụng</div><div class="kv-item-value num">' + App.formatDate(b.period_from) + ' – ' + App.formatDate(b.period_to) + '</div></div>' +
            '<div><div class="kv-item-label">Đơn vị tính</div><div class="kv-item-value">' + App.escapeHtml(p.unit || '') + '</div></div>' +
            '<div><div class="kv-item-label">Tổng nhu cầu dự báo AI</div><div class="kv-item-value num">' + App.formatDecimal(it.forecast_qty || 0, 1) + '</div></div>' +
            '<div><div class="kv-item-label">Đệm an toàn (40% min ' + (p.min_stock || 0) + ')</div><div class="kv-item-value num">' + App.formatNumber(p.safety_buffer || 0) + '</div></div>' +
            '<div><div class="kv-item-label">Tồn khả dụng (&gt; 7 ngày)</div><div class="kv-item-value num">' + App.formatDecimal(it.stock_qty || 0, 1) + '</div></div>' +
            '<div><div class="kv-item-label">Loại trừ cận hạn (&le; 7 ngày)</div><div class="kv-item-value num text-warning">' + App.formatDecimal(it.near_exp_excluded || 0, 1) + '</div></div>' +
            '<div><div class="kv-item-label">SL đề xuất nhập</div><div class="kv-item-value num text-accent">' + App.formatNumber(it.proposed_qty || 0) + ' ' + App.escapeHtml(p.unit || '') + '</div></div>' +
            '<div><div class="kv-item-label">Mã dự báo gốc</div><div class="kv-item-value num">#' + (b.forecast_id || '—') + '</div></div>' +
            '</div>' +
            '<h4 style="margin:0 0 8px 0;font-size:14px;">Căn cứ dự báo chi tiết (' + fcRows.length + ' kỳ)</h4>' +
            (fcRows.length === 0
              ? App.renderEmptyState('Chưa có căn cứ dự báo chi tiết cho sản phẩm này')
              : '<div class="table-responsive mb-16" style="max-height:200px;overflow-y:auto;"><table class="data-table" style="min-width:360px;"><thead><tr><th>Ngày / Kỳ</th><th class="text-right">Nhu cầu dự báo</th></tr></thead><tbody>' +
              fcRows.map(function (r) {
                return '<tr><td class="num">' + App.formatDate(r.period_date) + '</td><td class="text-right num fw-600">' + App.formatDecimal(r.predicted_qty || 0, 1) + '</td></tr>';
              }).join('') +
              '</tbody></table></div>') +
            '<h4 style="margin:0 0 8px 0;font-size:14px;">Lô tồn kho hiện tại (' + lots.length + ' lô)</h4>' +
            (lots.length === 0
              ? App.renderEmptyState('Hiện không có lô hàng nào trong kho')
              : '<div class="table-responsive"><table class="data-table" style="min-width:440px;"><thead><tr><th>Mã lô</th><th>Hạn dùng</th><th class="text-right">SL còn</th><th class="text-right">Còn lại</th><th>Khả dụng?</th></tr></thead><tbody>' +
              lots.map(function (l) {
                return '<tr><td class="num">' + App.escapeHtml(l.code || '') + '</td><td class="num">' + (l.expiry_date ? App.formatDate(l.expiry_date) : '—') + '</td><td class="text-right num">' + App.formatDecimal(l.qty_remaining || 0, 1) + '</td><td class="text-right num">' + l.days_left + ' ngày</td><td><span class="status-tag ' + (l.included ? 'status-success' : 'status-danger') + '">' + (l.included ? 'Có' : 'Loại trừ (≤7d)') + '</span></td></tr>';
              }).join('') +
              '</tbody></table></div>'),
          footerHtml: '<button type="button" class="btn btn-secondary" id="bp-drawer-close">Đóng</button>',
          onMount: function () {
            document.getElementById('bp-drawer-close').addEventListener('click', App.closeDrawer);
          }
        });
      } catch (err) {
        App.openDrawer({
          title: 'Căn cứ đề xuất nhập hàng',
          subtitle: 'Không có căn cứ',
          bodyHtml: App.renderAlertBanner('warning', err.message || 'Chưa có căn cứ đề xuất cho sản phẩm này.'),
          footerHtml: '<button type="button" class="btn btn-secondary" id="bp-drawer-close">Đóng</button>',
          onMount: function () {
            document.getElementById('bp-drawer-close').addEventListener('click', App.closeDrawer);
          }
        });
      }
    }

    function drawProposal() {
      var prop = state.proposals.find(function (p) { return Number(p.id) === Number(state.selectedId); });
      if (!prop) return;

      var items = prop.items || [];
      var needCount = items.filter(function (it) { return Number(it.proposed_qty || 0) > 0; }).length;
      var totalImportQty = items.reduce(function (s, it) { return s + Number(it.proposed_qty || 0); }, 0);
      var paged = App.paginateList(items, state.page, 8);
      state.page = paged.page;

      document.getElementById('bp-detail-slot').innerHTML =
        '<div class="kpi-strip">' +
        '<div class="kpi-strip-item"><div class="kpi-label">Kỳ áp dụng</div><div class="kpi-value" style="font-size:17px;">' + App.formatDate(prop.period_from) + ' – ' + App.formatDate(prop.period_to) + '</div><div class="kpi-delta neutral">Ngày gửi: ' + App.escapeHtml(prop.created_at || '—') + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Sản phẩm cần nhập bổ sung</div><div class="kpi-value">' + needCount + ' / ' + items.length + '</div><div class="kpi-delta neutral">Người lập: ' + App.escapeHtml(prop.created_by_name || 'Quản lý chuỗi') + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Tổng SL đề xuất nhập</div><div class="kpi-value">' + App.formatNumber(totalImportQty) + '</div><div class="kpi-delta neutral">Mô hình: ' + App.escapeHtml(prop.model_version || '—') + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Chi tiết số lượng đề xuất nhập theo sản phẩm</h3><span class="card-subtitle">Bấm một sản phẩm để xem căn cứ dự báo và lô tồn kho</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
        '<th>Mã SP</th><th>Tên sản phẩm</th><th>ĐVT</th><th class="text-right">Nhu cầu dự báo</th><th class="text-right">Tồn kho khả dụng</th><th class="text-right">SL đề xuất nhập</th><th>Ghi chú</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (it) {
          var needImport = Number(it.proposed_qty || 0) > 0;
          return '<tr class="row-clickable bp-item-row" data-pid="' + it.product_id + '">' +
            '<td class="num">' + App.escapeHtml(it.product_code || '') + '</td>' +
            '<td class="fw-600">' + App.escapeHtml(it.product_name || '') + '</td>' +
            '<td>' + App.escapeHtml(it.unit || '') + '</td>' +
            '<td class="text-right num">' + App.formatDecimal(it.forecast_qty || 0, 1) + '</td>' +
            '<td class="text-right num">' + App.formatDecimal(it.stock_qty || 0, 1) + '</td>' +
            '<td class="text-right num fw-700 ' + (needImport ? 'text-accent' : '') + '">' + App.formatNumber(it.proposed_qty || 0) + '</td>' +
            '<td>' + (needImport ? '<span class="status-tag status-info">Cần nhập bổ sung</span>' : '<span class="status-tag status-neutral">Chưa cần nhập thêm</span>') + '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'bp-items') +
        '</div>' +
        renderReplenishmentGeminiCard(prop.branch_name || branchDisplay, items, prop.explanation, true);

      document.querySelectorAll('.bp-item-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          ChonXemChiTiet(prop.id, Number(tr.getAttribute('data-pid')));
        });
      });

      App.bindPagination('bp-items', function (next) {
        state.page = next;
        drawProposal();
      });
    }

    chonDeXuatNhapHang();
  }

  // =========================================================================
  // 7. DOANH THU CHUỖI & TỪNG CHI NHÁNH (Kết nối API Laravel thật: UC-16)
  // =========================================================================
  function renderChainRevenuePage(ctx) {
    var today = getTodayIso();
    var monthStart = today.slice(0, 7) + '-01';
    var state = { page: 1, cachedData: null, cachedGran: 'DAY', cachedBranchId: null, branches: [], metaLoaded: false };

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Báo cáo doanh thu chuỗi cửa hàng</h2><p>Theo dõi doanh thu, sản lượng và lợi nhuận gộp theo ngày, tháng, quý hoặc năm.</p></div></div>' +
      '<div class="filter-bar">' +
      '<div class="form-group"><label class="form-label" for="rev-branch">Phạm vi</label><select class="form-control" id="rev-branch"><option value="">Toàn chuỗi</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="rev-gran">Chu kỳ gộp</label>' +
      '<select class="form-control" id="rev-gran"><option value="DAY">Theo ngày</option><option value="MONTH">Theo tháng</option><option value="QUARTER">Theo quý</option><option value="YEAR">Theo năm</option></select>' +
      '</div>' +
      '<div class="form-group"><label class="form-label" for="rev-from">Từ ngày</label><input type="date" class="form-control" id="rev-from" value="' + monthStart + '"></div>' +
      '<div class="form-group"><label class="form-label" for="rev-to">Đến ngày</label><input type="date" class="form-control" id="rev-to" value="' + today + '"></div>' +
      '<button type="button" class="btn btn-primary" id="rev-apply-btn">Xem báo cáo</button>' +
      '</div>' +
      '<div id="rev-error-slot"></div>' +
      '<div id="rev-body-slot"><div class="skeleton-block">Đang tải báo cáo doanh thu...</div></div>';

    document.getElementById('rev-apply-btn').addEventListener('click', function () { state.page = 1; fetchAndDraw(); });
    document.getElementById('rev-branch').addEventListener('change', function () { state.page = 1; fetchAndDraw(); });

    function getBucket(dateStr, gran) {
      var s = String(dateStr);
      var y = s.slice(0, 4);
      var m = Number(s.slice(5, 7));
      if (gran === 'DAY') return s.slice(0, 10);
      if (gran === 'MONTH') return y + '-' + String(m).padStart(2, '0');
      if (gran === 'QUARTER') return y + '-Q' + (Math.floor((m - 1) / 3) + 1);
      return y;
    }

    function renderFromState() {
      var data = state.cachedData;
      var gran = state.cachedGran;
      var bId = state.cachedBranchId;
      var bodySlot = document.getElementById('rev-body-slot');
      var dailyTrends = (data && data.daily_trends) ? data.daily_trends : [];
      var branchRows = (data && data.branch_contributions) ? data.branch_contributions : [];

      var kpi = data.kpi || { revenue: 0, profit: 0, total_quantity: 0 };
      var buckets = {};
      dailyTrends.forEach(function (r) {
        var key = getBucket(r.sale_date, gran);
        if (!buckets[key]) buckets[key] = { key: key, revenue: 0, profit: 0, quantity: 0 };
        buckets[key].revenue += Number(r.daily_revenue || 0);
        buckets[key].profit += Number(r.daily_profit || 0);
        buckets[key].quantity += Number(r.daily_quantity || 0);
      });
      var sortedKeys = Object.keys(buckets).sort();
      var pagedKeys = App.paginateList(sortedKeys, state.page, 10);
      state.page = pagedKeys.page;

      var avgMargin = kpi.revenue > 0 ? (kpi.profit / kpi.revenue) * 100 : 0;
      var scopeName = 'Toàn chuỗi';
      if (bId) {
        var matchedBranch = state.branches.find(function (x) { return Number(x.id) === Number(bId); });
        scopeName = matchedBranch ? matchedBranch.name : ('Chi nhánh #' + bId);
      }

      bodySlot.innerHTML =
        '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Tổng doanh thu</div><div class="kpi-value">' + App.formatVND(kpi.revenue) + '</div><div class="kpi-delta neutral">' + sortedKeys.length + ' kỳ dữ liệu</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Tổng sản lượng bán</div><div class="kpi-value">' + App.formatNumber(kpi.total_quantity) + '</div><div class="kpi-delta neutral">' + App.escapeHtml(scopeName) + '</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Tổng lợi nhuận gộp</div><div class="kpi-value">' + App.formatVND(kpi.profit) + '</div><div class="kpi-delta up">Biên lợi nhuận TB: ' + App.formatDecimal(avgMargin, 1) + '%</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Biểu đồ doanh thu &amp; lợi nhuận gộp</h3><span class="card-subtitle">Đơn vị: VNĐ</span></div>' +
        (dailyTrends.length > 0
          ? '<div class="chart-box"><canvas id="chain-rev-chart"></canvas></div>'
          : App.renderEmptyState('Chưa có dữ liệu doanh thu trong giai đoạn này')) +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Doanh thu theo chi nhánh</h3><span class="card-subtitle">Tổng doanh thu các chi nhánh khớp KPI toàn chuỗi</span></div>' +
        (branchRows.length > 0
          ? '<div class="table-responsive"><table class="data-table"><thead><tr><th>Mã chi nhánh</th><th>Tên chi nhánh</th><th class="text-right">Doanh thu</th><th class="text-right">Sản lượng bán</th><th class="text-right">Lợi nhuận gộp</th><th class="text-right">Tỷ trọng</th></tr></thead><tbody>' +
            branchRows.map(function (row) {
              return '<tr class="row-clickable rev-branch-row" data-branch-id="' + row.branch_id + '">' +
                '<td class="num">' + App.escapeHtml(row.branch_code || '') + '</td>' +
                '<td class="fw-600">' + App.escapeHtml(row.branch_name || '') + '</td>' +
                '<td class="text-right num fw-600">' + App.formatVND(row.revenue) + '</td>' +
                '<td class="text-right num">' + App.formatNumber(row.quantity) + '</td>' +
                '<td class="text-right num">' + App.formatVND(row.profit) + '</td>' +
                '<td class="text-right num">' + App.formatDecimal(row.contribution_pct || 0, 1) + '%</td></tr>';
            }).join('') +
            '</tbody></table></div>'
          : App.renderEmptyState('Chưa có chi nhánh hoạt động')) +
        '</div>' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Bảng số liệu chi tiết</h3></div>' +
        (sortedKeys.length > 0 ? '<div class="table-responsive"><table class="data-table"><thead><tr><th>Kỳ</th><th class="text-right">Sản lượng</th><th class="text-right">Doanh thu</th><th class="text-right">Lợi nhuận gộp</th><th class="text-right">Biên lợi nhuận</th></tr></thead><tbody>' +
        pagedKeys.rows.map(function (k) {
          var b = buckets[k];
          var margin = b.revenue > 0 ? (b.profit / b.revenue) * 100 : 0;
          return '<tr><td class="num fw-600">' + (gran === 'DAY' ? App.formatDate(k) : App.escapeHtml(k)) + '</td><td class="text-right num">' + App.formatNumber(b.quantity) + '</td><td class="text-right num">' + App.formatVND(b.revenue) + '</td><td class="text-right num text-success">' + App.formatVND(b.profit) + '</td><td class="text-right num">' + App.formatDecimal(margin, 1) + '%</td></tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(pagedKeys, 'chain-rev') : App.renderEmptyState('Chưa có dữ liệu doanh thu trong giai đoạn này')) +
        '</div>';

      document.querySelectorAll('.rev-branch-row').forEach(function (row) {
        row.addEventListener('click', function () {
          document.getElementById('rev-branch').value = row.getAttribute('data-branch-id');
          state.page = 1;
          fetchAndDraw();
        });
      });

      App.bindPagination('chain-rev', function (next) {
        state.page = next;
        renderFromState();
      });

      if (dailyTrends.length === 0) {
        App.destroyChart('chain-rev-chart');
      } else App.renderChart('chain-rev-chart', function (colors) {
        return {
          type: gran === 'DAY' ? 'line' : 'bar',
          data: {
            labels: sortedKeys.map(function (k) {
              if (gran === 'DAY') {
                var iso = String(k || '').slice(0, 10);
                return iso.length === 10 ? (iso.slice(8, 10) + '/' + iso.slice(5, 7)) : iso;
              }
              return k;
            }),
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

    async function fetchAndDraw() {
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
      bodySlot.innerHTML = '<div class="skeleton-block">Đang tải báo cáo doanh thu...</div>';

      try {
        var params = new URLSearchParams({ from: from, to: to });
        if (bId) params.set('branch_id', String(bId));
        var data = await apiJson('/analytics/chain/revenue?' + params.toString());
        if (!state.metaLoaded && data.meta && data.meta.branches) {
          state.metaLoaded = true;
          state.branches = data.meta.branches;
          var brSelect = document.getElementById('rev-branch');
          var curVal = brSelect.value;
          brSelect.innerHTML = '<option value="">Toàn chuỗi (' + state.branches.length + ' chi nhánh)</option>' +
            state.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
          brSelect.value = curVal;
        }
        state.cachedData = data;
        state.cachedGran = gran;
        state.cachedBranchId = bId;
        renderFromState();
      } catch (err) {
        App.destroyChart('chain-rev-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải báo cáo doanh thu.');
        bodySlot.innerHTML = '';
      }
    }

    fetchAndDraw();
  }

  // =========================================================================
  // 8. DOANH THU THEO SẢN PHẨM / NHÓM HÀNG (Kết nối API Laravel thật: UC-17)
  // =========================================================================
  function renderChainProductRevenuePage(ctx) {
    var today = getTodayIso();
    var state = {
      activeTab: 'PRODUCTS',
      pageProd: 1,
      pageCat: 1,
      metaLoaded: false,
      cached: null,
      cachedBranchId: null,
      sortBy: 'revenue',
      sortDirection: 'desc'
    };

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Doanh thu theo sản phẩm và nhóm hàng</h2><p>Phân tích đóng góp doanh thu, sản lượng và lợi nhuận gộp từng mặt hàng và nhóm hàng từ dữ liệu thực tế.</p></div></div>' +
      '<div class="filter-bar">' +
      '<div class="form-group grow"><label class="form-label" for="pr-search">Tìm theo tên hoặc mã sản phẩm</label><input type="search" class="form-control" id="pr-search" placeholder="Nhập tên hoặc mã sản phẩm..."></div>' +
      '<div class="form-group"><label class="form-label" for="pr-branch">Chi nhánh</label><select class="form-control" id="pr-branch"><option value="">Toàn chuỗi</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="pr-cat">Nhóm hàng</label><select class="form-control" id="pr-cat"><option value="">Tất cả nhóm hàng</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="pr-from">Từ ngày</label><input type="date" class="form-control" id="pr-from" value="' + shiftIsoDate(today, -29) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="pr-to">Đến ngày</label><input type="date" class="form-control" id="pr-to" value="' + today + '"></div>' +
      '<button type="button" class="btn btn-primary" id="pr-apply">Lọc dữ liệu</button>' +
      '</div>' +
      '<div id="pr-error-slot"></div>' +
      '<div id="pr-body"><div class="skeleton-block">Đang tải dữ liệu doanh thu sản phẩm...</div></div>';

    document.getElementById('pr-apply').addEventListener('click', function () {
      state.pageProd = 1;
      state.pageCat = 1;
      fetchAndDraw();
    });

    function renderFromState() {
      var data = state.cached || {};
      var bId = state.cachedBranchId;
      var body = document.getElementById('pr-body');
      var prodList = data.data || [];
      var catList = data.categories_breakdown || [];
      var summary = data.summary || { total_revenue: 0, total_quantity: 0, total_profit: 0 };
      var emptyMessage = prodList.length === 0
        ? (data.has_sales_data
          ? 'Không tìm thấy dữ liệu phù hợp với điều kiện lọc'
          : 'Chưa có dữ liệu doanh thu sản phẩm')
        : '';

      var totalRev = Number(summary.total_revenue || 0);
      var totalQty = Number(summary.total_quantity || 0);
      var totalProfit = Number(summary.total_profit || 0);

      var tabBar =
        '<div class="tabs-bar">' +
        '<button type="button" class="tab-btn' + (state.activeTab === 'PRODUCTS' ? ' active' : '') + '" data-pr-tab="PRODUCTS">Theo sản phẩm (' + prodList.length + ')</button>' +
        '<button type="button" class="tab-btn' + (state.activeTab === 'CATEGORIES' ? ' active' : '') + '" data-pr-tab="CATEGORIES">Theo nhóm hàng (' + catList.length + ')</button>' +
        '</div>';

      var activeHtml = '';
      if (emptyMessage) {
        activeHtml = App.renderEmptyState(emptyMessage);
      } else if (state.activeTab === 'PRODUCTS') {
        var pagedProd = App.paginateList(prodList, state.pageProd, 8);
        state.pageProd = pagedProd.page;
        activeHtml =
          '<div class="chart-box mb-20"><canvas id="pr-chart"></canvas></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th>Mã SP</th><th>Sản phẩm</th><th>Nhóm hàng</th>' +
          '<th class="text-right"><button type="button" class="table-sort-button" data-pr-sort="quantity">Số lượng bán ' + (state.sortBy === 'quantity' ? (state.sortDirection === 'asc' ? '▲' : '▼') : '') + '</button></th>' +
          '<th class="text-right"><button type="button" class="table-sort-button" data-pr-sort="revenue">Tổng doanh thu ' + (state.sortBy === 'revenue' ? (state.sortDirection === 'asc' ? '▲' : '▼') : '') + '</button></th>' +
          '<th class="text-right">Lợi nhuận gộp</th><th class="text-right">Tỷ trọng</th>' +
          '</tr></thead><tbody>' +
          pagedProd.rows.map(function (it) {
            var share = totalRev > 0 ? (Number(it.revenue || 0) / totalRev) * 100 : 0;
            return '<tr class="row-clickable pr-prod-row" data-pid="' + it.product_id + '">' +
              '<td class="num">' + App.escapeHtml(it.product_code || '') + '</td>' +
              '<td class="fw-600">' + App.escapeHtml(it.product_name || '') + '</td>' +
              '<td>' + App.escapeHtml(it.category_name || '') + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.total_sold) + '</td>' +
              '<td class="text-right num fw-600">' + App.formatVND(it.revenue) + '</td>' +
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
            var share = totalRev > 0 ? (Number(it.revenue || 0) / totalRev) * 100 : 0;
            return '<tr>' +
              '<td class="fw-600">' + App.escapeHtml(it.category_name || '') + '</td>' +
              '<td class="text-right num">' + App.formatNumber(it.total_sold) + '</td>' +
              '<td class="text-right num fw-600">' + App.formatVND(it.revenue) + '</td>' +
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
          renderFromState();
        });
      });

      if (emptyMessage) {
        App.destroyChart('pr-chart');
      } else if (state.activeTab === 'PRODUCTS') {
        document.querySelectorAll('.pr-prod-row').forEach(function (tr) {
          tr.addEventListener('click', function () {
            openProductStockDrawer(Number(tr.getAttribute('data-pid')), bId, true);
          });
        });
        App.bindPagination('pr-prod', function (next) { state.pageProd = next; renderFromState(); });
        document.querySelectorAll('[data-pr-sort]').forEach(function (button) {
          button.addEventListener('click', function () {
            var column = button.getAttribute('data-pr-sort');
            state.sortDirection = state.sortBy === column && state.sortDirection === 'desc' ? 'asc' : 'desc';
            state.sortBy = column;
            state.pageProd = 1;
            fetchAndDraw();
          });
        });

        var topChartItems = prodList.slice(0, 12);
        App.renderChart('pr-chart', function (colors) {
          return {
            type: 'bar',
            data: {
              labels: topChartItems.map(function (it) { return (it.product_code || '') + ' - ' + String(it.product_name || '').slice(0, 16); }),
              datasets: [{
                label: 'Doanh thu (₫)',
                data: topChartItems.map(function (it) { return Number(it.revenue || 0); }),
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
        App.bindPagination('pr-cat', function (next) { state.pageCat = next; renderFromState(); });

        App.renderChart('pr-chart', function (colors) {
          return {
            type: 'bar',
            data: {
              labels: catList.map(function (c) { return c.category_name; }),
              datasets: [{
                label: 'Doanh thu (₫)',
                data: catList.map(function (c) { return Number(c.revenue || 0); }),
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

    async function fetchAndDraw() {
      var from = document.getElementById('pr-from').value;
      var to = document.getElementById('pr-to').value;
      var errSlot = document.getElementById('pr-error-slot');
      var body = document.getElementById('pr-body');

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';
      body.innerHTML = '<div class="skeleton-block">Đang tải dữ liệu doanh thu sản phẩm...</div>';

      var bId = document.getElementById('pr-branch').value ? Number(document.getElementById('pr-branch').value) : null;
      var cId = document.getElementById('pr-cat').value ? Number(document.getElementById('pr-cat').value) : null;

      try {
        var params = new URLSearchParams({
          from: from,
          to: to,
          per_page: '200',
          search: document.getElementById('pr-search').value.trim(),
          sort_by: state.sortBy,
          sort_direction: state.sortDirection
        });
        if (bId) params.set('branch_id', String(bId));
        if (cId) params.set('category_id', String(cId));

        var data = await apiJson('/analytics/chain/products?' + params.toString());
        if (!state.metaLoaded && data.meta) {
          state.metaLoaded = true;
          var brSel = document.getElementById('pr-branch');
          var catSel = document.getElementById('pr-cat');
          brSel.innerHTML = '<option value="">Toàn chuỗi</option>' +
            (data.meta.branches || []).map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
          catSel.innerHTML = '<option value="">Tất cả nhóm hàng</option>' +
            (data.meta.categories || []).map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');
          if (bId) brSel.value = String(bId);
          if (cId) catSel.value = String(cId);
        }
        state.cached = data;
        state.cachedBranchId = bId;
        renderFromState();
      } catch (err) {
        App.destroyChart('pr-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải dữ liệu sản phẩm.');
        body.innerHTML = '';
      }
    }

    fetchAndDraw();
  }

  // =========================================================================
  // 9. BÁN CHẠY / BÁN CHẬM (Kết nối API Laravel thật: UC-18)
  // =========================================================================
  function renderChainSalesPerformancePage(ctx) {
    var today = getTodayIso();
    var state = { metaLoaded: false, cached: null, cachedFrom: '', cachedTo: '', cachedBranchId: null };

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>Phân tích sức bán (Bán chạy / Bán chậm)</h2><p>Xếp hạng tốc độ tiêu thụ, số ngày tồn kho và phân loại nhóm bán hàng theo dữ liệu lịch sử thực tế.</p></div></div>' +
      '<div class="filter-bar">' +
      '<div class="form-group grow"><label class="form-label" for="sp-search">Tìm kiếm</label><input type="text" class="form-control" id="sp-search" placeholder="Mã SP hoặc tên sản phẩm..."></div>' +
      '<div class="form-group"><label class="form-label" for="sp-branch">Phạm vi</label><select class="form-control" id="sp-branch"><option value="">Toàn chuỗi</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="sp-cat">Nhóm hàng</label><select class="form-control" id="sp-cat"><option value="">Tất cả nhóm hàng</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="sp-class">Phân loại</label>' +
      '<select class="form-control" id="sp-class"><option value="">Tất cả</option><option value="FAST">Bán chạy</option><option value="MEDIUM">Bình thường</option><option value="SLOW">Bán chậm</option></select>' +
      '</div>' +
      '<div class="form-group"><label class="form-label" for="sp-top-n">Số sản phẩm mỗi nhóm</label><select class="form-control" id="sp-top-n"><option value="5">Top 5</option><option value="10" selected>Top 10</option><option value="20">Top 20</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="sp-from">Từ ngày</label><input type="date" class="form-control" id="sp-from" value="' + shiftIsoDate(today, -29) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="sp-to">Đến ngày</label><input type="date" class="form-control" id="sp-to" value="' + today + '"></div>' +
      '<button type="button" class="btn btn-primary" id="sp-apply">Phân tích</button>' +
      '</div>' +
      '<div id="sp-error-slot"></div>' +
      '<div id="sp-body"><div class="skeleton-block">Đang phân tích sức bán...</div></div>';

    document.getElementById('sp-apply').addEventListener('click', fetchAndDraw);
    document.getElementById('sp-search').addEventListener('input', renderFromState);
    document.getElementById('sp-class').addEventListener('change', renderFromState);
    document.getElementById('sp-top-n').addEventListener('change', renderFromState);
    document.getElementById('sp-branch').addEventListener('change', fetchAndDraw);
    document.getElementById('sp-cat').addEventListener('change', fetchAndDraw);

    function classLabel(code) {
      if (code === 'FAST') return 'Bán chạy';
      if (code === 'MEDIUM') return 'Bình thường';
      return 'Bán chậm';
    }

    function renderFromState() {
      var data = state.cached || {};
      var body = document.getElementById('sp-body');
      var allPerf = data.products || [];
      var summary = data.summary || { fast_moving: 0, medium_moving: 0, slow_moving: 0 };

      if (allPerf.length === 0) {
        body.innerHTML = App.renderEmptyState(data.has_sales_data === false
          ? 'Chưa có dữ liệu để phân tích hiệu suất sản phẩm'
          : 'Chưa có dữ liệu sản phẩm để phân tích');
        return;
      }

      var classFilter = document.getElementById('sp-class').value;
      var q = document.getElementById('sp-search').value.trim().toLowerCase();

      var perf = allPerf.filter(function (row) {
        if (classFilter && row.class_sell !== classFilter) return false;
        if (q) {
          var hay = ((row.product_code || '') + ' ' + (row.product_name || '')).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var topN = Number(document.getElementById('sp-top-n').value || 10);
      var fastRows = perf.filter(function (row) { return row.class_sell !== 'SLOW'; })
        .sort(function (a, b) { return Number(b.total_sold) - Number(a.total_sold); })
        .slice(0, topN);
      var slowRows = perf.filter(function (row) { return row.class_sell === 'SLOW'; })
        .sort(function (a, b) { return Number(a.total_sold) - Number(b.total_sold); })
        .slice(0, topN);
      var tableRows = function (rows) {
        if (rows.length === 0) return App.renderEmptyState('Không có sản phẩm phù hợp điều kiện lọc');
        return '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th>Mã SP</th><th>Tên sản phẩm</th><th>Danh mục</th><th class="text-right">Số lượng bán</th>' +
          '<th class="text-right">Doanh thu</th><th>Mức độ tiêu thụ</th>' +
          '</tr></thead><tbody>' +
          rows.map(function (row) {
            var label = classLabel(row.class_sell);
            var tagClass = row.class_sell === 'FAST' ? 'status-success' : (row.class_sell === 'SLOW' ? 'status-danger' : 'status-info');
            return '<tr class="row-clickable sp-prod-row" data-pid="' + row.product_id + '">' +
              '<td class="num">' + App.escapeHtml(row.product_code || '') + '</td>' +
              '<td class="fw-600">' + App.escapeHtml(row.product_name || '') + '</td>' +
              '<td>' + App.escapeHtml(row.category_name || '') + '</td>' +
              '<td class="text-right num">' + App.formatNumber(row.total_sold) + '</td>' +
              '<td class="text-right num fw-600">' + App.formatVND(row.revenue || 0) + '</td>' +
              '<td><span class="status-tag ' + tagClass + '">' + App.escapeHtml(label) + '</span></td></tr>';
          }).join('') +
          '</tbody></table></div>';
      };

      body.innerHTML =
        '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Sản phẩm bán chạy</div><div class="kpi-value text-success">' + Number(summary.fast_moving || 0) + '</div><div class="kpi-delta neutral">Tổng bán &ge; 50 trong kỳ</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Sản phẩm bình thường</div><div class="kpi-value">' + Number(summary.medium_moving || 0) + '</div><div class="kpi-delta neutral">Tổng bán từ 15 – 49 trong kỳ</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Sản phẩm bán chậm</div><div class="kpi-value text-danger">' + Number(summary.slow_moving || 0) + '</div><div class="kpi-delta neutral">Tổng bán &lt; 15 trong kỳ</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">So sánh sản lượng Top ' + topN + '</h3><span class="card-subtitle">' + App.formatDate(state.cachedFrom) + ' – ' + App.formatDate(state.cachedTo) + '</span></div>' +
        '<div class="chart-box"><canvas id="sp-performance-chart"></canvas></div>' +
        '</div>' +
        '<div class="grid-2">' +
        '<div class="card"><div class="card-header"><h3 class="card-title">Bán chạy (' + fastRows.length + ')</h3><span class="card-subtitle">Xếp theo số lượng giảm dần</span></div>' + tableRows(fastRows) + '</div>' +
        '<div class="card"><div class="card-header"><h3 class="card-title">Bán chậm (' + slowRows.length + ')</h3><span class="card-subtitle">Sản lượng thấp nhất trước</span></div>' + tableRows(slowRows) + '</div>' +
        '</div>';

      document.querySelectorAll('.sp-prod-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openProductStockDrawer(Number(tr.getAttribute('data-pid')), state.cachedBranchId, true);
        });
      });

      var chartRows = fastRows.map(function (row) {
        return { row: row, group: 'Bán chạy' };
      }).concat(slowRows.map(function (row) { return { row: row, group: 'Bán chậm' }; }));
      App.renderChart('sp-performance-chart', function (colors) {
        return {
          type: 'bar',
          data: {
            labels: chartRows.map(function (item) { return item.row.product_code + ' · ' + item.row.product_name; }),
            datasets: [{
              label: 'Số lượng bán',
              data: chartRows.map(function (item) { return Number(item.row.total_sold || 0); }),
              backgroundColor: chartRows.map(function (item) { return item.group === 'Bán chạy' ? colors.palette[0] : colors.palette[2]; }),
              borderRadius: 4
            }]
          },
          options: {
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: colors.text }, grid: { display: false } },
              y: { beginAtZero: true, ticks: { color: colors.text }, grid: { color: colors.grid } }
            }
          }
        };
      });
    }

    async function fetchAndDraw() {
      var from = document.getElementById('sp-from').value;
      var to = document.getElementById('sp-to').value;
      var errSlot = document.getElementById('sp-error-slot');
      var body = document.getElementById('sp-body');

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian không hợp lệ');
        return;
      }
      errSlot.innerHTML = '';
      body.innerHTML = '<div class="skeleton-block">Đang phân tích sức bán...</div>';

      var bId = document.getElementById('sp-branch').value ? Number(document.getElementById('sp-branch').value) : null;
      var cId = document.getElementById('sp-cat').value ? Number(document.getElementById('sp-cat').value) : null;

      try {
        var params = new URLSearchParams({ from: from, to: to });
        if (bId) params.set('branch_id', String(bId));
        if (cId) params.set('category_id', String(cId));

        var data = await apiJson('/analytics/performance?' + params.toString());
        if (!state.metaLoaded && data.meta) {
          state.metaLoaded = true;
          var brSel = document.getElementById('sp-branch');
          var catSel = document.getElementById('sp-cat');
          brSel.innerHTML = '<option value="">Toàn chuỗi</option>' +
            (data.meta.branches || []).map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
          catSel.innerHTML = '<option value="">Tất cả nhóm hàng</option>' +
            (data.meta.categories || []).map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');
          if (bId) brSel.value = String(bId);
          if (cId) catSel.value = String(cId);
        }
        state.cached = data;
        state.cachedFrom = from;
        state.cachedTo = to;
        state.cachedBranchId = bId;
        renderFromState();
      } catch (err) {
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải dữ liệu phân tích sức bán.');
        body.innerHTML = '';
      }
    }

    fetchAndDraw();
  }

  // =========================================================================
  // 10. SO SÁNH CHI NHÁNH (Kết nối API Laravel thật: UC-19)
  // =========================================================================
  function renderChainCompareBranchesPage(ctx) {
    var today = getTodayIso();
    var sortBy = 'revenue';
    var sortDirection = 'desc';

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>So sánh hiệu quả giữa các chi nhánh</h2><p>Chọn ít nhất một chi nhánh để đối chiếu doanh thu, đơn hàng, sản lượng và tỷ trọng.</p></div></div>' +
      '<div class="card mb-20">' +
      '<div class="form-group"><span class="form-label">Chọn chi nhánh cần so sánh</span><div class="checkbox-list" id="cb-branch-list"><span class="text-muted">Đang tải danh sách chi nhánh...</span></div></div>' +
      '<div class="filter-bar" style="padding:0;border:none;margin:10px 0 0 0;">' +
      '<div class="form-group"><label class="form-label" for="cb-from">Từ ngày</label><input type="date" class="form-control" id="cb-from" value="' + shiftIsoDate(today, -29) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="cb-to">Đến ngày</label><input type="date" class="form-control" id="cb-to" value="' + today + '"></div>' +
      '<button type="button" class="btn btn-primary" id="cb-run-btn">So sánh chi nhánh</button>' +
      '</div>' +
      '</div>' +
      '<div id="cb-error-slot"></div>' +
      '<div id="cb-body"></div>';

    document.getElementById('cb-run-btn').addEventListener('click', runCompare);

    async function loadBranchesAndRun() {
      var listEl = document.getElementById('cb-branch-list');
      try {
        var res = await apiJson('/branches');
        var branches = Array.isArray(res) ? res : (res.data || res.branches || []);
        if (branches.length === 0) {
          listEl.innerHTML = '<span class="text-muted">Chưa có chi nhánh nào trong hệ thống.</span>';
          return;
        }
        listEl.innerHTML = branches.map(function (b, idx) {
          return '<label class="checkbox-item"><input type="checkbox" name="cmp-branch" value="' + b.id + '" checked> <span>' + App.escapeHtml(b.name) + '</span></label>';
        }).join('');
        if (branches.length > 0) {
          runCompare();
        }
      } catch (err) {
        listEl.innerHTML = '<span class="text-danger">' + App.escapeHtml(err.message || 'Lỗi tải danh sách chi nhánh') + '</span>';
      }
    }

    async function runCompare() {
      var selectedIds = Array.prototype.slice.call(document.querySelectorAll('input[name="cmp-branch"]:checked'))
        .map(function (el) { return Number(el.value); });
      var from = document.getElementById('cb-from').value;
      var to = document.getElementById('cb-to').value;
      var errSlot = document.getElementById('cb-error-slot');
      var body = document.getElementById('cb-body');

      if (selectedIds.length === 0) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn ít nhất một chi nhánh để so sánh');
        return;
      }
      if (!from || !to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn đầy đủ khoảng thời gian');
        return;
      }
      if (from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
        return;
      }
      errSlot.innerHTML = '';
      body.innerHTML = '<div class="skeleton-block">Đang đối chiếu dữ liệu giữa các chi nhánh...</div>';

      try {
        var data = await apiJson('/analytics/chain/compare-branches', {
          method: 'POST',
          body: JSON.stringify({ branch_ids: selectedIds, from: from, to: to })
        });
        var results = (data.comparison || []).map(function (r) {
          return {
            branch_id: r.branch_id,
            code: r.branch_code || '',
            name: r.branch_name || ('Chi nhánh #' + r.branch_id),
            hasData: Number(r.transactions || 0) > 0 || Number(r.quantity || 0) > 0,
            revenue: Number(r.revenue || 0),
            quantity: Number(r.quantity || 0),
            profit: Number(r.profit || 0),
            transactions: r.transactions,
            averageOrderValue: r.transactions === null || Number(r.transactions || 0) === 0
              ? null
              : Number(r.revenue || 0) / Number(r.transactions),
            share: Number(r.revenue || 0)
          };
        });

        var totalChainRev = results.reduce(function (s, r) { return s + r.revenue; }, 0);
        var totalChainProf = results.reduce(function (s, r) { return s + r.profit; }, 0);
        results.forEach(function (r) {
          r.share = totalChainRev > 0 ? (r.revenue / totalChainRev) * 100 : 0;
        });
        var withData = results.filter(function (r) { return r.hasData; }).sort(function (a, b) { return b.revenue - a.revenue; });
        var noData = results.filter(function (r) { return !r.hasData; });
        var sortValues = {
          revenue: function (r) { return r.revenue; },
          quantity: function (r) { return r.quantity; },
          share: function (r) { return r.share; }
        };
        var sortedResults = results.slice().sort(function (a, b) {
          var diff = sortValues[sortBy](a) - sortValues[sortBy](b);
          return (sortDirection === 'asc' ? diff : -diff) || a.name.localeCompare(b.name);
        });
        var revenueRank = {};
        results.slice().sort(function (a, b) {
          return b.revenue - a.revenue || a.name.localeCompare(b.name);
        }).forEach(function (row, index) {
          revenueRank[row.branch_id] = index + 1;
        });

        var insightSections = [];
        if (withData.length >= 1) {
          var leader = withData[0];
          var laggard = withData[withData.length - 1];
          var gap = (withData.length >= 2 && laggard.revenue > 0) ? ((leader.revenue - laggard.revenue) / laggard.revenue) * 100 : 0;
          var leaderShare = totalChainRev > 0 ? (leader.revenue / totalChainRev) * 100 : 0;

          insightSections = [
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
                ? noData.map(function (x) { return x.name; }).join(', ') + ' chưa phát sinh dữ liệu bán hàng trong giai đoạn đã chọn; cần kiểm tra tiến độ nhập dữ liệu.'
                : (leader.branch_id !== laggard.branch_id
                  ? laggard.name + ' có doanh thu thấp nhất (' + App.formatVND(laggard.revenue) + '), cần rà soát cơ cấu mặt hàng bán chạy và tồn kho bổ sung.'
                  : 'Các chi nhánh đang vận hành tương đồng.')
            },
            {
              label: 'Nhận định dựa trên số liệu',
              text: withData.length >= 2 && leader.branch_id !== laggard.branch_id
                ? 'Chênh lệch doanh thu giữa chi nhánh dẫn đầu và thấp nhất là ' + App.formatDecimal(gap, 1) + '%.'
                : 'Cần mở rộng phạm vi ngày hoặc chọn thêm chi nhánh có dữ liệu để tăng độ tin cậy đối chiếu.'
            }
          ];
        } else {
          insightSections = [
            { label: 'Điểm nổi bật', text: 'Các chi nhánh được chọn đều chưa có dữ liệu bán hàng trong giai đoạn này.' },
            { label: 'Chi nhánh có kết quả tốt', text: 'Chưa ghi nhận chi nhánh có doanh thu.' },
            { label: 'Chi nhánh cần cải thiện', text: 'Kiểm tra lịch sử nhập dữ liệu bán hàng tại các chi nhánh.' },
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
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Chi nhánh</th>' +
          '<th class="text-right"><button type="button" class="table-sort-button" data-cb-sort="revenue">Tổng doanh thu ' + (sortBy === 'revenue' ? (sortDirection === 'asc' ? '▲' : '▼') : '') + '</button></th>' +
          '<th class="text-right"><button type="button" class="table-sort-button" data-cb-sort="quantity">Số lượng bán ' + (sortBy === 'quantity' ? (sortDirection === 'asc' ? '▲' : '▼') : '') + '</button></th>' +
          '<th class="text-right">Số đơn hàng</th><th class="text-right">Giá trị đơn TB</th>' +
          '<th class="text-right"><button type="button" class="table-sort-button" data-cb-sort="share">Tỷ trọng (%) ' + (sortBy === 'share' ? (sortDirection === 'asc' ? '▲' : '▼') : '') + '</button></th>' +
          '<th class="text-right">Xếp hạng</th></tr></thead><tbody>' +
          sortedResults.map(function (r) {
            return '<tr><td><span class="num text-muted">' + App.escapeHtml(r.code) + '</span> <strong>' + App.escapeHtml(r.name) + '</strong></td>' +
              '<td class="text-right num fw-600">' + App.formatVND(r.revenue) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(r.quantity) + '</td>' +
              '<td class="text-right num">' + (r.transactions === null ? '—' : App.formatNumber(r.transactions)) + '</td>' +
              '<td class="text-right num">' + (r.averageOrderValue === null ? '—' : App.formatVND(r.averageOrderValue)) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(r.share, 1) + '%</td>' +
              '<td class="text-right num">' + revenueRank[r.branch_id] + '</td></tr>';
          }).join('') +
          '</tbody></table></div>' +
          '</div>' +
          renderStructuredAiBox('Tóm tắt phân tích từ số liệu', insightSections);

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

        document.querySelectorAll('[data-cb-sort]').forEach(function (button) {
          button.addEventListener('click', function () {
            var column = button.getAttribute('data-cb-sort');
            sortDirection = sortBy === column && sortDirection === 'desc' ? 'asc' : 'desc';
            sortBy = column;
            runCompare();
          });
        });
      } catch (err) {
        App.destroyChart('cb-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể so sánh chi nhánh.');
        body.innerHTML = '';
      }
    }

    loadBranchesAndRun();
  }

  // =========================================================================
  // 11. SO SÁNH GIỮA HAI GIAI ĐOẠN (Kết nối API Laravel thật: UC-21)
  // =========================================================================
  function renderChainComparePeriodsPage(ctx) {
    var today = getTodayIso();

    ctx.container.innerHTML =
      '<div class="page-intro"><div><h2>So sánh kết quả kinh doanh giữa hai giai đoạn</h2><p>Đo lường biến động tuyệt đối và phần trăm tăng trưởng giữa Giai đoạn A và Giai đoạn B.</p></div></div>' +
      '<div class="filter-bar">' +
      '<div class="form-group"><label class="form-label" for="cp-branch">Phạm vi</label><select class="form-control" id="cp-branch"><option value="">Toàn chuỗi</option></select></div>' +
      '<div class="form-group"><label class="form-label" for="cp-a-from">Giai đoạn A - Từ</label><input type="date" class="form-control" id="cp-a-from" value="' + shiftIsoDate(today, -59) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="cp-a-to">Giai đoạn A - Đến</label><input type="date" class="form-control" id="cp-a-to" value="' + shiftIsoDate(today, -30) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="cp-b-from">Giai đoạn B - Từ</label><input type="date" class="form-control" id="cp-b-from" value="' + shiftIsoDate(today, -29) + '"></div>' +
      '<div class="form-group"><label class="form-label" for="cp-b-to">Giai đoạn B - Đến</label><input type="date" class="form-control" id="cp-b-to" value="' + today + '"></div>' +
      '<button type="button" class="btn btn-primary" id="cp-run">So sánh</button>' +
      '<button type="button" class="btn btn-secondary" id="cp-reset">Đặt lại</button>' +
      '</div>' +
      '<div id="cp-error-slot"></div>' +
      '<div id="cp-body"><div class="skeleton-block">Đang tải dữ liệu so sánh hai giai đoạn...</div></div>';

    document.getElementById('cp-run').addEventListener('click', runCompare);
    document.getElementById('cp-reset').addEventListener('click', function () {
      document.getElementById('cp-branch').value = '';
      document.getElementById('cp-a-from').value = shiftIsoDate(today, -59);
      document.getElementById('cp-a-to').value = shiftIsoDate(today, -30);
      document.getElementById('cp-b-from').value = shiftIsoDate(today, -29);
      document.getElementById('cp-b-to').value = today;
      document.getElementById('cp-error-slot').innerHTML = '';
      runCompare();
    });

    async function loadBranches() {
      try {
        var res = await apiJson('/branches');
        var branches = Array.isArray(res) ? res : (res.data || res.branches || []);
        var sel = document.getElementById('cp-branch');
        sel.innerHTML = '<option value="">Toàn chuỗi</option>' +
          branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
      } catch (_e) {
        // Giữ tùy chọn Toàn chuỗi nếu không tải được danh sách chi nhánh
      }
    }

    async function runCompare() {
      var af = document.getElementById('cp-a-from').value;
      var at = document.getElementById('cp-a-to').value;
      var bf = document.getElementById('cp-b-from').value;
      var bt = document.getElementById('cp-b-to').value;
      var bId = document.getElementById('cp-branch').value ? Number(document.getElementById('cp-branch').value) : null;
      var errSlot = document.getElementById('cp-error-slot');
      var body = document.getElementById('cp-body');

      if (!af || !at || !bf || !bt || af > at || bf > bt) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Giai đoạn so sánh không hợp lệ');
        body.innerHTML = '';
        return;
      }
      errSlot.innerHTML = '';
      body.innerHTML = '<div class="skeleton-block">Đang tính toán đối chiếu giữa hai giai đoạn...</div>';

      try {
        var payload = {
          period_1: { from: af, to: at },
          period_2: { from: bf, to: bt }
        };
        if (bId) payload.branch_id = bId;

        var data = await apiJson('/analytics/compare-periods', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        var sumA = data.period_1 || { revenue: 0, quantity: 0, profit: 0 };
        var sumB = data.period_2 || { revenue: 0, quantity: 0, profit: 0 };

        var noPeriodData = Number(sumA.quantity || 0) === 0 && Number(sumB.quantity || 0) === 0;

        var metrics = [
          { label: 'Doanh thu', a: Number(sumA.revenue || 0), b: Number(sumB.revenue || 0), isMoney: true },
          { label: 'Sản lượng bán', a: Number(sumA.quantity || 0), b: Number(sumB.quantity || 0), isMoney: false },
          { label: 'Lợi nhuận gộp', a: Number(sumA.profit || 0), b: Number(sumB.profit || 0), isMoney: true }
        ];

        body.innerHTML =
          (noPeriodData ? App.renderAlertBanner('info', 'Không có dữ liệu trong các giai đoạn đã chọn') : '') +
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
                { label: 'Giai đoạn A', data: [Number(sumA.revenue || 0), Number(sumA.profit || 0)], backgroundColor: colors.palette[1], borderRadius: 5, maxBarThickness: 50 },
                { label: 'Giai đoạn B', data: [Number(sumB.revenue || 0), Number(sumB.profit || 0)], backgroundColor: colors.palette[0], borderRadius: 5, maxBarThickness: 50 }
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
      } catch (err) {
        App.destroyChart('cp-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể so sánh hai giai đoạn.');
        body.innerHTML = '';
      }
    }

    loadBranches().then(runCompare);
  }

  // =========================================================================
  // 12. DỰ BÁO NHU CẦU TIÊU THỤ (UC-22 — Khớp sơ đồ tuần tự DuBaoAIController)
  // =========================================================================
  function renderChainForecastPage(ctx) {
    var today = getTodayIso();
    var metaState = { branches: [], categories: [], products: [], activeModel: null };
    var state = { page: 1, lastResult: null };

    // 1. DuBaoTieuThu() -> tải metadata thật từ MySQL rồi gọi 2. HienThiUIDuBaoTieuThu()
    async function DuBaoTieuThu() {
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div><h2>Dự báo nhu cầu tiêu thụ (AI)</h2><p>Khởi chạy dự báo sản lượng theo ngày, tuần hoặc tháng dựa trên dữ liệu bán hàng lịch sử và mô hình AI đang kích hoạt.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-secondary" id="fc-cancel-btn">Huỷ</button>' +
        '<a href="forecast-history.html" class="btn btn-secondary">Lịch sử dự báo</a>' +
        '</div>' +
        '</div>' +
        '<div id="fc-main-slot"><div class="skeleton-block">Đang tải cấu hình dự báo...</div></div>';

      document.getElementById('fc-cancel-btn').addEventListener('click', HuyXemDuBao);

      try {
        var meta = await apiJson('/forecasts/meta');
        metaState.branches = (meta && meta.branches) ? meta.branches : [];
        metaState.categories = (meta && meta.categories) ? meta.categories : [];
        metaState.products = (meta && meta.products) ? meta.products : [];
        metaState.activeModel = (meta && meta.active_model) ? meta.active_model : null;
        HienThiUIDuBaoTieuThu();
      } catch (err) {
        document.getElementById('fc-main-slot').innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải cấu hình dự báo.');
      }
    }

    // 9. HuyXemDuBao() -> 10. Về lại trang chủ
    function HuyXemDuBao() {
      window.location.href = 'dashboard.html';
    }

    // 2. HienThiUIDuBaoTieuThu() -> 3. Hiển thị giao diện + form chọn giai đoạn
    function HienThiUIDuBaoTieuThu() {
      var activeModel = metaState.activeModel;
      var branchOpts = '<option value="">Toàn chuỗi (' + metaState.branches.length + ' chi nhánh)</option>' +
        metaState.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
      var catOpts = '<option value="">Tất cả nhóm hàng</option>' +
        metaState.categories.map(function (c) { return '<option value="' + c.id + '">' + App.escapeHtml(c.name) + '</option>'; }).join('');
      var prodOpts = '<option value="">Tất cả sản phẩm trong nhóm</option>' +
        metaState.products.map(function (p) { return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>'; }).join('');

      var modelBannerHtml = activeModel && activeModel.has_artifact
        ? '<div class="alert-banner info mb-16"><div><strong>Mô hình hiện hành:</strong><br><span class="num">' + App.escapeHtml(activeModel.version) + '</span> · R² = ' + App.formatDecimal((activeModel.metrics && activeModel.metrics.r2) || 0, 3) + '</div></div>'
        : '<div class="alert-banner error mb-16"><div>Chưa có mô hình AI hợp lệ đang kích hoạt. Vui lòng vào <a href="model-training.html" style="font-weight:600;text-decoration:underline;">Huấn luyện mô hình AI</a> trước.</div></div>';

      document.getElementById('fc-main-slot').innerHTML =
        '<div class="grid-config-main">' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Cấu hình tham số dự báo</h3></div>' +
        modelBannerHtml +
        '<div style="display:grid;gap:12px;">' +
        '<div class="form-group"><label class="form-label" for="fc-branch">Phạm vi chi nhánh</label><select class="form-control" id="fc-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fc-cat">Nhóm hàng</label><select class="form-control" id="fc-cat">' + catOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fc-prod">Sản phẩm</label><select class="form-control" id="fc-prod">' + prodOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fc-gran">Độ chi tiết</label>' +
        '<select class="form-control" id="fc-gran"><option value="DAILY">Theo ngày (DAILY)</option><option value="WEEKLY">Theo tuần (WEEKLY)</option><option value="MONTHLY">Theo tháng (MONTHLY)</option></select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="fc-from">Dự báo từ</label><input type="date" class="form-control" id="fc-from" value="' + shiftIsoDate(today, 1) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="fc-to">Dự báo đến</label><input type="date" class="form-control" id="fc-to" value="' + shiftIsoDate(today, 14) + '"></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="fc-run-btn"' + ((!activeModel || !activeModel.has_artifact) ? ' disabled' : '') + '>Thực hiện dự báo</button>' +
        '</div>' +
        '</div>' +
        '<div>' +
        '<div id="fc-error-slot"></div>' +
        '<div id="fc-result-slot">' +
        '<div class="card">' +
        App.renderEmptyState('Sẵn sàng chạy dự báo nhu cầu', 'Chọn phạm vi toàn chuỗi hoặc từng chi nhánh / nhóm hàng / sản phẩm ở khung bên trái rồi nhấn Thực hiện dự báo.') +
        '</div>' +
        '</div>' +
        '</div>' +
        '</div>';

      var catEl = document.getElementById('fc-cat');
      var prodEl = document.getElementById('fc-prod');
      catEl.addEventListener('change', function () {
        var cid = Number(catEl.value || 0);
        var list = cid ? metaState.products.filter(function (p) { return Number(p.category_id) === cid; }) : metaState.products;
        prodEl.innerHTML = '<option value="">Tất cả sản phẩm trong nhóm</option>' +
          list.map(function (p) { return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>'; }).join('');
      });

      document.getElementById('fc-run-btn').addEventListener('click', XemDuBaoTieuThu);
    }

    function drawForecastOutput() {
      var res = state.lastResult;
      if (!res) return;
      var resSlot = document.getElementById('fc-result-slot');
      var paged = App.paginateList(res.details, state.page, 10);
      state.page = paged.page;

      var branchLabel = 'Toàn chuỗi';
      if (res.forecast.branch_id) {
        var bObj = metaState.branches.find(function (b) { return Number(b.id) === Number(res.forecast.branch_id); });
        branchLabel = bObj ? bObj.name : ('Chi nhánh #' + res.forecast.branch_id);
      }

      var gran = String(res.forecast.granularity || 'DAILY').toUpperCase();
      function formatPeriodCell(iso) {
        var s = String(iso || '').slice(0, 10);
        if (gran === 'MONTHLY' && s.length >= 7) {
          return 'Tháng ' + s.slice(5, 7) + '/' + s.slice(0, 4);
        }
        if (gran === 'WEEKLY') {
          return 'Tuần ' + App.formatDate(s);
        }
        return App.formatDate(s);
      }

      var histSubtitlePrefix = gran === 'MONTHLY'
        ? 'Lịch sử theo tháng gần nhất'
        : (gran === 'WEEKLY' ? 'Lịch sử theo tuần gần nhất' : '14 ngày bán gần nhất');

      resSlot.innerHTML =
        '<div class="kpi-strip">' +
        '<div class="kpi-strip-item"><div class="kpi-label">Tổng nhu cầu dự báo</div><div class="kpi-value">' + App.formatDecimal(res.total_predicted, 1) + '</div><div class="kpi-delta neutral">Đơn vị sản lượng</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Số điểm dự báo</div><div class="kpi-value">' + res.details.length + '</div><div class="kpi-delta neutral">' + App.escapeHtml(gran) + ' · ' + App.escapeHtml(branchLabel) + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Phiên bản mô hình</div><div class="kpi-value" style="font-size:15px;">' + App.escapeHtml(res.forecast.model_version) + '</div><div class="kpi-delta neutral">Mã dự báo #' + res.forecast.id + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Biểu đồ lịch sử tiêu thụ và dự báo</h3><span class="card-subtitle">' + histSubtitlePrefix + ' vs Kỳ dự báo (' + App.formatDate(res.forecast.forecast_from) + ' – ' + App.formatDate(res.forecast.forecast_to) + ')</span></div>' +
        '<div class="chart-box"><canvas id="fc-chart"></canvas></div>' +
        '</div>' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Bảng chi tiết dự báo</h3><span class="card-subtitle">Đã lưu vào lịch sử dự báo</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr><th>Ngày / Kỳ bắt đầu</th><th>Mã SP</th><th>Sản phẩm</th><th class="text-right">Sản lượng dự báo</th></tr></thead><tbody>' +
        paged.rows.map(function (d) {
          return '<tr>' +
            '<td class="num fw-600">' + formatPeriodCell(d.period_date) + '</td>' +
            '<td class="num">' + App.escapeHtml(d.product_code || '') + '</td>' +
            '<td>' + App.escapeHtml(d.product_name || '') + '</td>' +
            '<td class="text-right num fw-600">' + App.formatDecimal(d.predicted_qty, 1) + '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'fc-details') +
        '</div>';

      App.bindPagination('fc-details', function (next) {
        state.page = next;
        drawForecastOutput();
      });

      function formatChartLabel(iso) {
        var s = String(iso || '').slice(0, 10);
        if (gran === 'MONTHLY' && s.length >= 7) {
          return 'Thg ' + s.slice(5, 7) + '/' + s.slice(0, 4);
        }
        if (gran === 'WEEKLY' && s.length === 10) {
          return 'Tuần ' + s.slice(8, 10) + '/' + s.slice(5, 7);
        }
        return s.length === 10 ? (s.slice(8, 10) + '/' + s.slice(5, 7)) : s;
      }

      var hist = res.historical_trends || [];
      var periods = res.period_totals || [];
      var labels = hist.map(function (h) { return formatChartLabel(h.date); }).concat(periods.map(function (p) { return formatChartLabel(p.period_date); }));
      var histSeries = hist.map(function (h) { return Number(h.quantity || 0); }).concat(periods.map(function () { return null; }));
      var predSeries = hist.map(function () { return null; }).concat(periods.map(function (p) { return Number(p.predicted_qty || 0); }));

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

    // 4. XemDuBaoTieuThu() -> 5. layDuBaoTieuThu() (POST /api/forecasts)
    async function XemDuBaoTieuThu() {
      var errSlot = document.getElementById('fc-error-slot');
      var resSlot = document.getElementById('fc-result-slot');
      var runBtn = document.getElementById('fc-run-btn');
      errSlot.innerHTML = '';

      var bId = document.getElementById('fc-branch').value ? Number(document.getElementById('fc-branch').value) : null;
      var cId = document.getElementById('fc-cat').value ? Number(document.getElementById('fc-cat').value) : null;
      var pId = document.getElementById('fc-prod').value ? Number(document.getElementById('fc-prod').value) : null;
      var gran = document.getElementById('fc-gran').value;
      var from = document.getElementById('fc-from').value;
      var to = document.getElementById('fc-to').value;

      if (!from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian dự báo không hợp lệ.');
        return;
      }

      runBtn.disabled = true;
      runBtn.textContent = 'Đang chạy dự báo AI...';
      resSlot.innerHTML = '<div class="card"><div class="skeleton-block">Đang phân tích dữ liệu và tính toán dự báo nhu cầu...</div></div>';

      try {
        var res = await apiJson('/forecasts', {
          method: 'POST',
          body: JSON.stringify({
            branch_id: bId,
            category_id: cId,
            product_id: pId,
            granularity: gran,
            forecast_from: from,
            forecast_to: to
          })
        });

        errSlot.innerHTML = App.renderAlertBanner('success', (res.message || 'Dự báo thành công') + ' (Mã dự báo #' + res.forecast.id + ').');
        state.page = 1;
        state.lastResult = res;
        drawForecastOutput();
      } catch (err) {
        App.destroyChart('fc-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể thực hiện dự báo.');
        resSlot.innerHTML = '';
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = 'Thực hiện dự báo';
      }
    }

    DuBaoTieuThu();
  }

  // =========================================================================
  // 13. TẠO ĐỀ XUẤT NHẬP HÀNG (UC-23 — Khớp sơ đồ tuần tự DeXuatNhapHangController)
  // =========================================================================
  function renderChainReplenishmentPage(ctx) {
    var today = getTodayIso();
    var metaState = { branches: [], activeModel: null };
    var state = { page: 1, lastResult: null, sent: false };

    // 14. HuyDeXuat() -> 15. Về lại trang chủ
    function HuyDeXuat() {
      window.location.href = 'dashboard.html';
    }

    // 1. DeXuatNhapHang() -> tải metadata chi nhánh + mô hình -> 2. HienThiUIDXNH()
    async function DeXuatNhapHang() {
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div><h2>Tạo đề xuất nhập hàng thông minh (AI)</h2><p>Tính toán lượng nhập tối ưu dựa trên nhu cầu dự báo AI, đệm an toàn 40% tồn tối thiểu và tồn kho khả dụng (loại trừ hàng cận hạn &le; 7 ngày).</p></div>' +
        '<button type="button" class="btn btn-secondary" id="cr-cancel-btn">Huỷ</button>' +
        '</div>' +
        '<div id="cr-main-slot"><div class="skeleton-block">Đang tải danh sách chi nhánh và mô hình AI...</div></div>';

      document.getElementById('cr-cancel-btn').addEventListener('click', HuyDeXuat);

      try {
        var meta = await apiJson('/forecasts/meta');
        metaState.branches = (meta && meta.branches) ? meta.branches : [];
        metaState.activeModel = (meta && meta.active_model) ? meta.active_model : null;
        HienThiUIDXNH();
      } catch (err) {
        document.getElementById('cr-main-slot').innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải cấu hình đề xuất nhập hàng.');
      }
    }

    // 2. HienThiUIDXNH() -> 3. Hiển thị giao diện + form điền
    function HienThiUIDXNH() {
      var branchOpts = metaState.branches.map(function (b) {
        return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>';
      }).join('');
      var hasModel = metaState.activeModel && metaState.activeModel.has_artifact;

      document.getElementById('cr-main-slot').innerHTML =
        (!hasModel
          ? App.renderAlertBanner('error', 'Chưa có mô hình AI hợp lệ đang kích hoạt. Vui lòng vào Huấn luyện mô hình AI trước.')
          : '') +
        '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="cr-branch">Chi nhánh</label><select class="form-control" id="cr-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="cr-from">Kỳ áp dụng từ</label><input type="date" class="form-control" id="cr-from" value="' + shiftIsoDate(today, 1) + '"></div>' +
        '<div class="form-group"><label class="form-label" for="cr-to">Đến ngày</label><input type="date" class="form-control" id="cr-to" value="' + shiftIsoDate(today, 14) + '"></div>' +
        '<button type="button" class="btn btn-primary" id="cr-gen-btn"' + (!hasModel ? ' disabled' : '') + '>Tạo đề xuất AI</button>' +
        '</div>' +
        '<div id="cr-error-slot"></div>' +
        '<div id="cr-body"><div class="card">' + App.renderEmptyState('Sẵn sàng lập đề xuất nhập hàng', 'Chọn chi nhánh và kỳ áp dụng rồi nhấn Tạo đề xuất AI để hệ thống tính toán và gọi Gemini giải thích.') + '</div></div>';

      document.getElementById('cr-gen-btn').addEventListener('click', XemDeXuat);
    }

    // 4. XemDeXuat() -> 5. layDeXuat(branch_id, date_start, date_end) (POST /api/replenishments)
    async function XemDeXuat() {
      var errSlot = document.getElementById('cr-error-slot');
      var body = document.getElementById('cr-body');
      var btn = document.getElementById('cr-gen-btn');
      var bId = Number(document.getElementById('cr-branch').value || 0);
      var from = document.getElementById('cr-from').value;
      var to = document.getElementById('cr-to').value;

      if (!bId || !from || !to || from > to) {
        errSlot.innerHTML = App.renderAlertBanner('error', 'Vui lòng chọn chi nhánh và khoảng thời gian kỳ áp dụng hợp lệ.');
        return;
      }

      errSlot.innerHTML = '';
      btn.disabled = true;
      btn.textContent = 'Đang tính toán & gọi Gemini AI...';
      body.innerHTML = '<div class="card"><div class="skeleton-block">Đang kiểm tra tồn kho khả dụng, chạy dự báo nhu cầu AI và gọi Gemini AI phân tích...</div></div>';

      try {
        var res = await apiJson('/replenishments', {
          method: 'POST',
          body: JSON.stringify({
            branch_id: bId,
            period_from: from,
            period_to: to
          })
        });

        state.page = 1;
        state.lastResult = res;
        state.sent = false;
        errSlot.innerHTML = App.renderAlertBanner('success', (res.message || 'Đã tạo đề xuất nhập hàng') + ' (Mã đề xuất #' + res.proposal.id + ' · Căn cứ dự báo #' + res.proposal.forecast_id + ').');
        drawProposalBody();
      } catch (err) {
        App.destroyChart('cr-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tạo đề xuất nhập hàng.');
        body.innerHTML = '';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Tạo đề xuất AI';
      }
    }

    // 9. GuiDeXuat() -> 10. GuiDX() (POST /api/replenishments/{id}/send)
    async function GuiDeXuat() {
      if (!state.lastResult || !state.lastResult.proposal) return;
      var sendBtn = document.getElementById('cr-send-btn');
      var pid = state.lastResult.proposal.id;
      sendBtn.disabled = true;
      sendBtn.textContent = 'Đang gửi xuống chi nhánh...';

      try {
        var res = await apiJson('/replenishments/' + pid + '/send', { method: 'POST' });
        state.sent = true;
        App.showToast(res.message || 'Đã gửi đề xuất nhập hàng cho chi nhánh!', 'success');
        drawProposalBody();
      } catch (err) {
        App.showToast(err.message || 'Gửi đề xuất thất bại.', 'error');
        sendBtn.disabled = false;
        sendBtn.textContent = 'Duyệt & Gửi đề xuất cho chi nhánh';
      }
    }

    function drawProposalBody() {
      var res = state.lastResult;
      if (!res || !res.proposal) return;
      var prop = res.proposal;
      var items = res.items || [];
      var body = document.getElementById('cr-body');
      var paged = App.paginateList(items, state.page, 8);
      state.page = paged.page;

      var needCount = items.filter(function (x) { return Number(x.proposed_qty || 0) > 0; }).length;
      var totalImport = items.reduce(function (s, x) { return s + Number(x.proposed_qty || 0); }, 0);
      var totalExcluded = items.reduce(function (s, x) { return s + Number(x.near_exp_excluded || 0); }, 0);

      body.innerHTML =
        '<div class="kpi-strip">' +
        '<div class="kpi-strip-item"><div class="kpi-label">Chi nhánh áp dụng</div><div class="kpi-value" style="font-size:16px;">' + App.escapeHtml(prop.branch_name || '') + '</div><div class="kpi-delta neutral">' + App.formatDate(prop.period_from) + ' – ' + App.formatDate(prop.period_to) + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Sản phẩm cần nhập bổ sung</div><div class="kpi-value">' + needCount + ' / ' + items.length + '</div><div class="kpi-delta neutral">Bấm dòng để xem lô tồn kho</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Tổng SL đề xuất nhập</div><div class="kpi-value">' + App.formatNumber(totalImport) + '</div><div class="kpi-delta neutral">Loại trừ cận hạn: ' + App.formatDecimal(totalExcluded, 1) + '</div></div>' +
        '</div>' +
        '<div class="card mb-20">' +
        '<div class="card-header">' +
        '<div><h3 class="card-title">Bảng tính đề xuất nhập hàng #' + prop.id + ' (' + App.escapeHtml(prop.branch_name || '') + ')</h3><div class="card-subtitle">Kỳ áp dụng: ' + App.formatDate(prop.period_from) + ' – ' + App.formatDate(prop.period_to) + ' · Mô hình: ' + App.escapeHtml(prop.model_version || '—') + '</div></div>' +
        (state.sent
          ? '<span class="status-tag status-success">Đã gửi xuống chi nhánh</span>'
          : '<button type="button" class="btn btn-primary" id="cr-send-btn">Duyệt &amp; Gửi đề xuất cho chi nhánh</button>') +
        '</div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
        '<th>Mã SP</th><th>Sản phẩm</th><th class="text-right">Nhu cầu dự báo</th><th class="text-right">Tồn khả dụng</th><th class="text-right">Loại trừ (&le;7d)</th><th class="text-right">SL đề xuất nhập</th><th>Ghi chú</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (it, idx) {
          var need = Number(it.proposed_qty || 0) > 0;
          return '<tr class="row-clickable cr-item-row" data-idx="' + idx + '">' +
            '<td class="num">' + App.escapeHtml(it.product_code || '') + '</td>' +
            '<td class="fw-600">' + App.escapeHtml(it.product_name || '') + '</td>' +
            '<td class="text-right num">' + App.formatDecimal(it.forecast_qty || 0, 1) + '</td>' +
            '<td class="text-right num">' + App.formatDecimal(it.stock_qty || 0, 1) + '</td>' +
            '<td class="text-right num text-warning">' + App.formatDecimal(it.near_exp_excluded || 0, 1) + '</td>' +
            '<td class="text-right num fw-700 ' + (need ? 'text-accent' : '') + '">' + App.formatNumber(it.proposed_qty || 0) + '</td>' +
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
        (prop.gemini_warning ? App.renderAlertBanner('warning', prop.gemini_warning) : '') +
        renderReplenishmentGeminiCard(prop.branch_name || '', items, prop.explanation, Boolean(prop.gemini_used));

      document.querySelectorAll('.cr-item-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          openReplenishmentItemDrawerReal(prop.branch_name || '', paged.rows[Number(tr.getAttribute('data-idx'))]);
        });
      });

      App.bindPagination('cr-items', function (next) {
        state.page = next;
        drawProposalBody();
      });

      var sendBtnEl = document.getElementById('cr-send-btn');
      if (sendBtnEl) {
        sendBtnEl.addEventListener('click', GuiDeXuat);
      }

      App.renderChart('cr-chart', function (colors) {
        return {
          type: 'bar',
          data: {
            labels: items.map(function (it) { return it.product_code; }),
            datasets: [
              { label: 'Nhu cầu dự báo', data: items.map(function (it) { return it.forecast_qty; }), backgroundColor: colors.palette[1] },
              { label: 'Tồn khả dụng', data: items.map(function (it) { return it.stock_qty; }), backgroundColor: colors.palette[3] },
              { label: 'Đề xuất nhập', data: items.map(function (it) { return it.proposed_qty; }), backgroundColor: colors.palette[0] }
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
    }

    DeXuatNhapHang();
  }

  // =========================================================================
  // 14. SO SÁNH DỰ BÁO VỚI THỰC TẾ (UC-24 — Khớp sơ đồ tuần tự DuBaoAIController)
  // =========================================================================
  function renderChainForecastComparePage(ctx) {
    var params = new URLSearchParams(window.location.search);
    var preselectedId = Number(params.get('forecast_id') || 0);
    var metaState = { branches: [], models: [] };
    var state = { forecasts: [], selectedId: preselectedId, page: 1, lastCompare: null };

    function formatPeriodLabel(iso, granularity, compact) {
      var s = String(iso || '').slice(0, 10);
      var gran = String(granularity || 'DAILY').toUpperCase();
      if (gran === 'MONTHLY' && s.length >= 7) {
        return (compact ? 'Thg ' : 'Tháng ') + s.slice(5, 7) + '/' + s.slice(0, 4);
      }
      if (gran === 'WEEKLY' && s.length === 10) {
        return compact ? ('Tuần ' + s.slice(8, 10) + '/' + s.slice(5, 7)) : ('Tuần ' + App.formatDate(s));
      }
      return compact && s.length === 10 ? (s.slice(8, 10) + '/' + s.slice(5, 7)) : App.formatDate(s);
    }

    // 17. CancelKiemChung() -> 18. Về trang chủ
    function CancelKiemChung() {
      window.location.href = 'dashboard.html';
    }

    // 1. SoSanhDuBaoVoiThucTe() -> 2. HienThiGiaoDienKiemChungDB() -> 3. LayDuLieuDuBao()
    async function SoSanhDuBaoVoiThucTe() {
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div><h2>So sánh dự báo với thực tế</h2><p>Đánh giá độ chính xác của mô hình AI bằng các chỉ số MAE, RMSE, R², MAPE và biểu đồ sai lệch theo từng kỳ.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-secondary" id="fcc-cancel-btn">Huỷ</button>' +
        '<a href="forecast-history.html" class="btn btn-secondary">Về lịch sử dự báo</a>' +
        '</div>' +
        '</div>' +
        '<div id="fcc-main-slot"><div class="skeleton-block">Đang tải danh sách bản dự báo...</div></div>';

      document.getElementById('fcc-cancel-btn').addEventListener('click', CancelKiemChung);

      try {
        var initRes = await Promise.all([
          apiJson('/forecasts/meta'),
          apiJson('/models/versions'),
          apiJson('/forecasts?per_page=50')
        ]);
        metaState.branches = (initRes[0] && initRes[0].branches) ? initRes[0].branches : [];
        metaState.models = (initRes[1] && initRes[1].versions) ? initRes[1].versions : [];
        state.forecasts = (initRes[2] && Array.isArray(initRes[2].data)) ? initRes[2].data : [];

        HienThiGiaoDienKiemChungDB();
      } catch (err) {
        document.getElementById('fcc-main-slot').innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải dữ liệu kiểm chứng dự báo.');
      }
    }

    // 2. HienThiGiaoDienKiemChungDB(): Hiển thị khung chọn bản dự báo gọn rõ (lọc tự động ở hàng trên, chọn bản dự báo toàn chiều rộng ở hàng dưới)
    function HienThiGiaoDienKiemChungDB() {
      var branchOpts = '<option value="">Tất cả chi nhánh</option><option value="CHAIN">Toàn chuỗi</option>' +
        metaState.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
      var modelOpts = '<option value="">Tất cả phiên bản</option>' +
        metaState.models.map(function (m) { return '<option value="' + m.id + '">' + App.escapeHtml(m.version) + '</option>'; }).join('');

      document.getElementById('fcc-main-slot').innerHTML =
        '<div class="card mb-20">' +
        '<div style="display:grid;gap:12px;">' +
        '<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;">' +
        '<div class="form-group" style="min-width:200px;flex:1 1 200px;margin:0;"><label class="form-label" for="fcc-filter-branch">Thu hẹp theo phạm vi</label><select class="form-control" id="fcc-filter-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group" style="min-width:200px;flex:1 1 200px;margin:0;"><label class="form-label" for="fcc-filter-model">Thu hẹp theo mô hình AI</label><select class="form-control" id="fcc-filter-model">' + modelOpts + '</select></div>' +
        '<div style="font-size:13px;color:var(--text-muted);padding-bottom:9px;margin-left:auto;" id="fcc-count-badge"></div>' +
        '</div>' +
        '<div class="form-group" style="margin:0;">' +
        '<label class="form-label" for="fcc-select">Bản dự báo cần đối chiếu với thực tế</label>' +
        '<select class="form-control" id="fcc-select"></select>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div id="fcc-error-slot"></div>' +
        '<div id="fcc-body"></div>';

      document.getElementById('fcc-filter-branch').addEventListener('change', XemLocDuBao);
      document.getElementById('fcc-filter-model').addEventListener('change', XemLocDuBao);
      document.getElementById('fcc-select').addEventListener('change', function () {
        state.selectedId = Number(this.value || 0);
        state.page = 1;
        if (state.selectedId) {
          ChonDuBao(state.selectedId);
        }
      });

      populateForecastOptions();
    }

    function populateForecastOptions() {
      var sel = document.getElementById('fcc-select');
      var body = document.getElementById('fcc-body');
      var errSlot = document.getElementById('fcc-error-slot');
      var badge = document.getElementById('fcc-count-badge');
      errSlot.innerHTML = '';
      if (badge) {
        badge.textContent = 'Tìm thấy ' + state.forecasts.length + ' bản dự báo';
      }

      if (!state.forecasts.length) {
        App.destroyChart('fcc-chart');
        sel.innerHTML = '<option value="">— Không có bản dự báo nào —</option>';
        body.innerHTML = '<div class="card">' + App.renderEmptyState('Không có bản dự báo nào để so sánh', 'Hãy tạo một bản dự báo mới ở mục Dự báo nhu cầu hoặc nới lỏng điều kiện lọc.') + '</div>';
        return;
      }

      var hasSelected = state.forecasts.some(function (f) { return Number(f.id) === Number(state.selectedId); });
      if (!hasSelected) {
        state.selectedId = Number(state.forecasts[0].id);
      }

      sel.innerHTML = state.forecasts.map(function (f) {
        var label = '#' + f.id + ' · ' + (f.branch_name || 'Toàn chuỗi') + ' · ' + (f.target_label || 'Tất cả SP') + ' (' + App.formatDate(f.forecast_from) + ' – ' + App.formatDate(f.forecast_to) + ') [' + (f.granularity || '') + ']';
        return '<option value="' + f.id + '"' + (Number(f.id) === Number(state.selectedId) ? ' selected' : '') + '>' + App.escapeHtml(label) + '</option>';
      }).join('');

      ChonDuBao(state.selectedId);
    }

    // 7. XemLocDuBao() -> 8. LocDuBao() (GET /api/forecasts/filter)
    async function XemLocDuBao() {
      var errSlot = document.getElementById('fcc-error-slot');
      errSlot.innerHTML = '';
      var bVal = document.getElementById('fcc-filter-branch').value;
      var mVal = document.getElementById('fcc-filter-model').value;
      var qs = new URLSearchParams();
      qs.set('per_page', '50');
      if (bVal) qs.set('branch_id', bVal);
      if (mVal) qs.set('model_version_id', mVal);

      try {
        var res = await apiJson('/forecasts/filter?' + qs.toString());
        state.forecasts = (res && Array.isArray(res.data)) ? res.data : [];
        state.selectedId = 0;
        populateForecastOptions();
      } catch (err) {
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể lọc danh sách dự báo.');
      }
    }

    // 12. ChonDuBao(id) -> 13. LayDuLieuKiemChungDB() (GET /api/forecasts/{id}/compare)
    async function ChonDuBao(forecastId) {
      var body = document.getElementById('fcc-body');
      var errSlot = document.getElementById('fcc-error-slot');
      errSlot.innerHTML = '';
      body.innerHTML = '<div class="card"><div class="skeleton-block">Đang đối chiếu số liệu dự báo với bán hàng thực tế và tính chỉ số MAE, RMSE, R²...</div></div>';

      try {
        var res = await apiJson('/forecasts/' + forecastId + '/compare');
        state.lastCompare = res;
        state.page = 1;
        renderCompareOutput();
      } catch (err) {
        App.destroyChart('fcc-chart');
        errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Không thể kiểm chứng bản dự báo này.');
        body.innerHTML = '';
      }
    }

    function renderCompareOutput() {
      var res = state.lastCompare;
      if (!res) return;
      var body = document.getElementById('fcc-body');
      var fc = res.forecast || {};
      var rows = res.rows || [];
      var chartSeries = res.chart_series || [];
      var gran = String(fc.granularity || 'DAILY').toUpperCase();

      var paged = App.paginateList(rows, state.page, 10);
      state.page = paged.page;

      // 16.1 Thông báo Thiếu dữ liệu để so sánh (kỳ tương lai / chưa có sales_records)
      if (!res.has_actual) {
        App.destroyChart('fcc-chart');
        body.innerHTML =
          App.renderAlertBanner('info', 'Dự báo #' + fc.id + ' (' + App.escapeHtml(fc.branch_name || 'Toàn chuỗi') + ' · Mô hình ' + App.escapeHtml(fc.model_version || '—') + ') thuộc kỳ ' + App.formatDate(fc.forecast_from) + ' – ' + App.formatDate(fc.forecast_to) + ', hiện chưa có số liệu bán hàng thực tế để đối chiếu.') +
          '<div class="card"><div class="card-header"><h3 class="card-title">Số liệu dự báo đã lưu (' + rows.length + ' dòng)</h3><span class="card-subtitle">Gợi ý: tạo bản dự báo cho khoảng ngày trong quá khứ (đã có dữ liệu bán hàng) để kiểm chứng độ chính xác.</span></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Kỳ / Ngày</th><th>Mã SP</th><th>Sản phẩm</th><th class="text-right">Dự báo</th><th class="text-right">Thực tế</th></tr></thead><tbody>' +
          paged.rows.map(function (r) {
            return '<tr>' +
              '<td class="num">' + formatPeriodLabel(r.period_date, gran, false) + '</td>' +
              '<td class="num">' + App.escapeHtml(r.product_code || '') + '</td>' +
              '<td>' + App.escapeHtml(r.product_name || '') + '</td>' +
              '<td class="text-right num fw-600">' + App.formatDecimal(r.predicted_qty, 1) + '</td>' +
              '<td class="text-right text-muted">Chưa phát sinh</td>' +
              '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          App.renderPagination(paged, 'fcc-fut') +
          '</div>';
        App.bindPagination('fcc-fut', function (next) { state.page = next; renderCompareOutput(); });
        return;
      }

      // 16.2 Hiển thị KPI đánh giá + mô tả thực tế dễ hiểu + biểu đồ so sánh + bảng đối chiếu chi tiết
      var ev = res.evaluation || {};
      var evalRows = rows.filter(function (r) { return r.has_actual; });
      var totalPredEval = evalRows.reduce(function (s, r) { return s + Number(r.predicted_qty || 0); }, 0);
      var totalActualEval = evalRows.reduce(function (s, r) { return s + Number(r.actual_qty || 0); }, 0);
      var totalDiff = totalActualEval - totalPredEval;
      var totalDiffPct = totalPredEval > 0 ? (totalDiff / totalPredEval) * 100 : 0;

      var maeVal = Number(ev.mae || 0);
      var rmseVal = Number(ev.rmse || 0);
      var r2Val = Number(ev.r2 || 0);
      var mapeVal = (ev.mape === null || ev.mape === undefined) ? null : Number(ev.mape);

      var accuracyLevel = (r2Val >= 0.85 && (mapeVal === null || mapeVal <= 12))
        ? 'Rất chính xác — tin cậy để lập kế hoạch nhập hàng'
        : ((r2Val >= 0.65 && (mapeVal === null || mapeVal <= 22))
          ? 'Khá chính xác — có thể tham khảo nhập hàng'
          : 'Độ lệch còn cao — nên huấn luyện lại mô hình AI');

      var biasDesc = Math.abs(totalDiffPct) <= 5
        ? 'Dự báo bám rất sát tổng nhu cầu bán ra thực tế (chênh lệch chỉ ' + (totalDiff >= 0 ? '+' : '') + App.formatDecimal(totalDiffPct, 1) + '%).'
        : (totalDiff > 0
          ? 'Nhu cầu thực tế cao hơn dự báo ' + App.formatDecimal(Math.abs(totalDiff), 1) + ' đơn vị (+' + App.formatDecimal(Math.abs(totalDiffPct), 1) + '%) — AI đang dự báo hơi thận trọng.'
          : 'Nhu cầu thực tế thấp hơn dự báo ' + App.formatDecimal(Math.abs(totalDiff), 1) + ' đơn vị (-' + App.formatDecimal(Math.abs(totalDiffPct), 1) + '%) — AI đang dự báo hơi cao.');

      var worstRow = evalRows
        .filter(function (r) { return r.error_pct !== null; })
        .sort(function (a, b) { return Number(b.error_pct) - Number(a.error_pct); })[0] || null;

      var mapeDesc = mapeVal === null
        ? 'RMSE: ' + App.formatDecimal(rmseVal, 2)
        : (mapeVal <= 10
          ? 'Sai lệch rất thấp (' + App.formatDecimal(mapeVal, 1) + '%)'
          : (mapeVal <= 20 ? 'Sai lệch chấp nhận được (' + App.formatDecimal(mapeVal, 1) + '%)' : 'Sai lệch cao (' + App.formatDecimal(mapeVal, 1) + '%)'));

      var r2Desc = r2Val >= 0
        ? 'Bám sát ' + App.formatDecimal(Math.min(100, r2Val * 100), 1) + '% biến động thực tế'
        : 'Chưa giải thích tốt biến động thực tế';

      var insightHtml =
        '<div class="card mb-20" style="padding:14px 18px;">' +
        '<div style="font-weight:600;margin-bottom:8px;">Tóm tắt đánh giá thực tế (' + App.escapeHtml(fc.branch_name || 'Toàn chuỗi') + ' · Mô hình ' + App.escapeHtml(fc.model_version || '—') + ')</div>' +
        '<ul style="margin:0;padding-left:18px;display:grid;gap:6px;font-size:13.5px;color:var(--text-secondary);">' +
        '<li><strong>Độ tin cậy:</strong> ' + App.escapeHtml(accuracyLevel) + '. Trung bình mỗi dòng sản phẩm lệch khoảng <strong>' + App.formatDecimal(maeVal, 2) + ' đơn vị</strong>' + (mapeVal !== null ? ' (tương đương <strong>' + App.formatDecimal(mapeVal, 1) + '%</strong>).' : '.') + '</li>' +
        '<li><strong>So sánh tổng sản lượng:</strong> Thực tế bán <strong>' + App.formatDecimal(totalActualEval, 1) + '</strong> đơn vị so với dự báo <strong>' + App.formatDecimal(totalPredEval, 1) + '</strong> đơn vị. ' + App.escapeHtml(biasDesc) + '</li>' +
        (worstRow ? '<li><strong>Điểm cần lưu ý nhất:</strong> <strong>' + App.escapeHtml(worstRow.product_code + ' - ' + worstRow.product_name) + '</strong> ngày ' + formatPeriodLabel(worstRow.period_date, gran, false) + ' (dự báo ' + App.formatDecimal(worstRow.predicted_qty, 1) + ', thực tế ' + App.formatDecimal(worstRow.actual_qty, 1) + ', lệch ' + App.formatDecimal(worstRow.error_pct, 1) + '%).</li>' : '') +
        '</ul>' +
        '</div>';

      body.innerHTML =
        '<div class="kpi-strip">' +
        '<div class="kpi-strip-item"><div class="kpi-label">Sai số trung bình (MAE)</div><div class="kpi-value">' + App.formatDecimal(maeVal, 2) + '</div><div class="kpi-delta neutral">Lệch TB ~' + App.formatDecimal(maeVal, 1) + ' đv / sản phẩm</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Độ lệch lớn (RMSE)</div><div class="kpi-value">' + App.formatDecimal(rmseVal, 2) + '</div><div class="kpi-delta neutral">' + App.escapeHtml(mapeDesc) + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Độ khớp mô hình (R²)</div><div class="kpi-value ' + (r2Val >= 0.7 ? 'text-success' : '') + '">' + App.formatDecimal(r2Val, 3) + '</div><div class="kpi-delta neutral">' + App.escapeHtml(r2Desc) + '</div></div>' +
        '<div class="kpi-strip-item"><div class="kpi-label">Thực tế vs Dự báo (' + (ev.n_samples || 0) + ' mẫu)</div><div class="kpi-value">' + App.formatDecimal(totalActualEval, 0) + ' / ' + App.formatDecimal(totalPredEval, 0) + '</div><div class="kpi-delta ' + (Math.abs(totalDiffPct) <= 10 ? 'up' : 'neutral') + '">Chênh lệch ' + (totalDiff >= 0 ? '+' : '') + App.formatDecimal(totalDiffPct, 1) + '%</div></div>' +
        '</div>' +
        insightHtml +
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Biểu đồ đối chiếu Dự báo vs Thực tế</h3><span class="card-subtitle">Tổng sản lượng theo kỳ (' + App.formatDate(fc.forecast_from) + ' – ' + App.formatDate(fc.forecast_to) + ')</span></div>' +
        '<div class="chart-box"><canvas id="fcc-chart"></canvas></div>' +
        '</div>' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Bảng đối chiếu chi tiết (' + rows.length + ' dòng)</h3><span class="card-subtitle">So sánh từng sản phẩm theo kỳ</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr><th>Kỳ / Ngày</th><th>Mã SP</th><th>Sản phẩm</th><th class="text-right">Dự báo</th><th class="text-right">Thực tế</th><th class="text-right">Chênh lệch (Thực tế - Dự báo)</th><th class="text-right">Sai số (%)</th></tr></thead><tbody>' +
        paged.rows.map(function (r) {
          return '<tr>' +
            '<td class="num fw-600">' + formatPeriodLabel(r.period_date, gran, false) + '</td>' +
            '<td class="num">' + App.escapeHtml(r.product_code || '') + '</td>' +
            '<td>' + App.escapeHtml(r.product_name || '') + '</td>' +
            '<td class="text-right num">' + App.formatDecimal(r.predicted_qty, 1) + '</td>' +
            '<td class="text-right num fw-600">' + (r.has_actual ? App.formatDecimal(r.actual_qty, 1) : '—') + '</td>' +
            '<td class="text-right num ' + (r.diff !== null ? (r.diff >= 0 ? 'text-success' : 'text-danger') : '') + '">' + (r.diff === null ? '—' : (r.diff >= 0 ? '+' : '') + App.formatDecimal(r.diff, 1)) + '</td>' +
            '<td class="text-right num">' + (r.error_pct === null ? '—' : App.formatDecimal(r.error_pct, 1) + '%') + '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'fcc-rows') +
        '</div>';

      App.bindPagination('fcc-rows', function (next) { state.page = next; renderCompareOutput(); });

      App.renderChart('fcc-chart', function (colors) {
        return {
          type: 'line',
          data: {
            labels: chartSeries.map(function (c) { return formatPeriodLabel(c.period_date, gran, true); }),
            datasets: [
              { label: 'Dự báo (AI)', data: chartSeries.map(function (c) { return c.predicted_qty; }), borderColor: colors.palette[0], borderWidth: 2, borderDash: [5, 4], tension: 0.25 },
              { label: 'Thực tế', data: chartSeries.map(function (c) { return c.has_actual ? c.actual_qty : null; }), borderColor: colors.palette[2], borderWidth: 2, tension: 0.25 }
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

    SoSanhDuBaoVoiThucTe();
  }

  // =========================================================================
  // 15. LỊCH SỬ DỰ BÁO (UC-25 — Khớp sơ đồ tuần tự DuBaoAIController)
  // =========================================================================
  function renderChainForecastHistoryPage(ctx) {
    var metaState = { branches: [], products: [], models: [] };
    var state = { page: 1, perPage: 10, isFiltered: false, filters: {} };

    function formatPeriodByGranularity(iso, granularity) {
      var s = String(iso || '').slice(0, 10);
      var gran = String(granularity || 'DAILY').toUpperCase();
      if (gran === 'MONTHLY' && s.length >= 7) {
        return 'Tháng ' + s.slice(5, 7) + '/' + s.slice(0, 4);
      }
      if (gran === 'WEEKLY') {
        return 'Tuần ' + App.formatDate(s);
      }
      return App.formatDate(s);
    }

    // 17. HuyXemLSDuBao() -> 18. Về lại trang chủ
    function HuyXemLSDuBao() {
      window.location.href = 'dashboard.html';
    }

    // 1. LichSuDuBao() -> tải metadata bộ lọc, vẽ giao diện (2. HienThiUILichSuDuBao) và gọi 3. layDuLieuDuBao()
    async function LichSuDuBao() {
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div><h2>Lịch sử dự báo nhu cầu</h2><p>Danh sách các lần chạy dự báo AI đã lưu và liên kết đối chiếu với số liệu bán hàng thực tế.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-secondary" id="fh-cancel-btn">Huỷ</button>' +
        '<a href="forecast.html" class="btn btn-primary">Tạo dự báo mới</a>' +
        '</div>' +
        '</div>' +
        '<div id="fh-main-slot"><div class="skeleton-block">Đang tải danh sách lịch sử dự báo...</div></div>';

      document.getElementById('fh-cancel-btn').addEventListener('click', HuyXemLSDuBao);

      try {
        var metaResults = await Promise.all([
          apiJson('/forecasts/meta'),
          apiJson('/models/versions')
        ]);
        var fcMeta = metaResults[0] || {};
        var modMeta = metaResults[1] || {};
        metaState.branches = fcMeta.branches || [];
        metaState.products = fcMeta.products || [];
        metaState.models = modMeta.versions || [];

        HienThiUILichSuDuBao();
        await fetchForecastList(false);
      } catch (err) {
        document.getElementById('fh-main-slot').innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải lịch sử dự báo.');
      }
    }

    // 2. HienThiUILichSuDuBao(): Hiển thị bộ lọc và khung bảng lịch sử
    function HienThiUILichSuDuBao() {
      var branchOpts = '<option value="">Tất cả chi nhánh</option><option value="CHAIN">Toàn chuỗi</option>' +
        metaState.branches.map(function (b) { return '<option value="' + b.id + '">' + App.escapeHtml(b.name) + '</option>'; }).join('');
      var prodOpts = '<option value="">Tất cả sản phẩm</option>' +
        metaState.products.map(function (p) { return '<option value="' + p.id + '">' + App.escapeHtml(p.code + ' - ' + p.name) + '</option>'; }).join('');
      var modelOpts = '<option value="">Tất cả phiên bản</option>' +
        metaState.models.map(function (m) { return '<option value="' + m.id + '">' + App.escapeHtml(m.version) + '</option>'; }).join('');

      document.getElementById('fh-main-slot').innerHTML =
        '<div class="filter-bar">' +
        '<div class="form-group"><label class="form-label" for="fh-branch">Chi nhánh</label><select class="form-control" id="fh-branch">' + branchOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fh-prod">Sản phẩm</label><select class="form-control" id="fh-prod">' + prodOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fh-model">Phiên bản mô hình</label><select class="form-control" id="fh-model">' + modelOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="fh-from">Từ ngày tạo</label><input type="date" class="form-control" id="fh-from" value=""></div>' +
        '<div class="form-group"><label class="form-label" for="fh-to">Đến ngày tạo</label><input type="date" class="form-control" id="fh-to" value=""></div>' +
        '<button type="button" class="btn btn-primary" id="fh-apply">Lọc</button>' +
        '<button type="button" class="btn btn-secondary" id="fh-reset">Đặt lại</button>' +
        '</div>' +
        '<div id="fh-error"></div>' +
        '<div class="card" id="fh-table"><div class="skeleton-block">Đang tải danh sách bản dự báo...</div></div>';

      document.getElementById('fh-apply').addEventListener('click', XemLocDuBao);
      document.getElementById('fh-reset').addEventListener('click', function () {
        document.getElementById('fh-branch').value = '';
        document.getElementById('fh-prod').value = '';
        document.getElementById('fh-model').value = '';
        document.getElementById('fh-from').value = '';
        document.getElementById('fh-to').value = '';
        document.getElementById('fh-error').innerHTML = '';
        state.page = 1;
        state.isFiltered = false;
        state.filters = {};
        fetchForecastList(false);
      });
    }

    // 7. XemLocDuBao() -> 8. LocDuBao(branch_id, product_id, date)
    function XemLocDuBao() {
      var from = document.getElementById('fh-from').value;
      var to = document.getElementById('fh-to').value;
      var err = document.getElementById('fh-error');
      if (from && to && from > to) {
        err.innerHTML = App.renderAlertBanner('error', 'Khoảng thời gian lọc không hợp lệ (Từ ngày phải nhỏ hơn hoặc bằng Đến ngày).');
        return;
      }
      err.innerHTML = '';

      state.page = 1;
      state.isFiltered = true;
      state.filters = {
        branch_id: document.getElementById('fh-branch').value || '',
        product_id: document.getElementById('fh-prod').value || '',
        model_version_id: document.getElementById('fh-model').value || '',
        date_from: from || '',
        date_to: to || ''
      };
      fetchForecastList(true);
    }

    // Gọi 3. layDuLieuDuBao (GET /api/forecasts) hoặc 8. LocDuBao (GET /api/forecasts/filter)
    async function fetchForecastList(useFilter) {
      var slot = document.getElementById('fh-table');
      var err = document.getElementById('fh-error');
      if (!slot) return;
      slot.innerHTML = '<div class="skeleton-block">Đang tải dữ liệu lịch sử dự báo...</div>';

      try {
        var params = new URLSearchParams();
        params.set('page', String(state.page));
        params.set('per_page', String(state.perPage));
        var endpoint = '/forecasts';

        if (useFilter) {
          endpoint = '/forecasts/filter';
          if (state.filters.branch_id) params.set('branch_id', state.filters.branch_id);
          if (state.filters.product_id) params.set('product_id', state.filters.product_id);
          if (state.filters.model_version_id) params.set('model_version_id', state.filters.model_version_id);
          if (state.filters.date_from) params.set('date_from', state.filters.date_from);
          if (state.filters.date_to) params.set('date_to', state.filters.date_to);
        }

        var res = await apiJson(endpoint + '?' + params.toString());
        var rows = (res && Array.isArray(res.data)) ? res.data : [];
        var meta = (res && res.meta) ? res.meta : { current_page: 1, last_page: 1, per_page: state.perPage, total: rows.length };

        if (rows.length === 0) {
          var emptyTitle = useFilter ? 'Không có bản dự báo nào phù hợp bộ lọc' : 'Chưa có bản dự báo nào được lưu';
          var emptySub = useFilter ? 'Hãy điều chỉnh bộ lọc hoặc nhấn Đặt lại để xem toàn bộ lịch sử.' : 'Hãy vào trang Dự báo nhu cầu tiêu thụ để chạy dự báo đầu tiên.';
          slot.innerHTML = App.renderEmptyState(emptyTitle, emptySub);
          return;
        }

        var paged = {
          rows: rows,
          total: meta.total,
          page: meta.current_page,
          totalPages: meta.last_page,
          start: ((meta.current_page - 1) * meta.per_page) + 1,
          end: Math.min(meta.total, meta.current_page * meta.per_page)
        };

        slot.innerHTML =
          '<div class="card-header"><h3 class="card-title">Danh sách các lần dự báo (' + meta.total + ')</h3><span class="card-subtitle">Bấm dòng để xem chi tiết</span></div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th>ID</th><th>Thời điểm tạo</th><th>Phạm vi</th><th>Sản phẩm / Nhóm</th><th>Khoảng dự báo</th><th>Độ chi tiết</th><th>Phiên bản mô hình</th><th class="text-right">Tổng dự báo</th><th class="text-right">Thao tác</th>' +
          '</tr></thead><tbody>' +
          rows.map(function (f) {
            return '<tr class="row-clickable fh-row" data-id="' + f.id + '">' +
              '<td class="num">#' + f.id + '</td>' +
              '<td class="num">' + App.escapeHtml(f.created_at || '—') + '</td>' +
              '<td class="fw-600">' + App.escapeHtml(f.branch_name || 'Toàn chuỗi') + '</td>' +
              '<td>' + App.escapeHtml(f.target_label || '—') + '</td>' +
              '<td class="num">' + App.formatDate(f.forecast_from) + ' – ' + App.formatDate(f.forecast_to) + '</td>' +
              '<td><span class="status-tag status-neutral">' + App.escapeHtml(f.granularity || '—') + '</span></td>' +
              '<td class="num">' + App.escapeHtml(f.model_version || '—') + '</td>' +
              '<td class="text-right num fw-600">' + App.formatDecimal(f.total_predicted || 0, 1) + '</td>' +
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
            DuBaoCuthe(Number(tr.getAttribute('data-id')));
          });
        });

        App.bindPagination('fh-list', function (next) {
          state.page = next;
          fetchForecastList(state.isFiltered);
        });
      } catch (e) {
        err.innerHTML = App.renderAlertBanner('error', e.message || 'Không thể tải danh sách lịch sử dự báo.');
        slot.innerHTML = '';
      }
    }

    // 12. DuBaoCuthe(id) -> 13. ChiTietDuBao() (GET /api/forecasts/{id}) -> 16.2 Hiển thị chi tiết dự báo
    async function DuBaoCuthe(forecastId) {
      App.openDrawer({
        title: 'Bản dự báo #' + forecastId,
        subtitle: 'Đang tải thông tin chi tiết...',
        bodyHtml: '<div class="skeleton-block">Đang truy xuất chi tiết bản dự báo...</div>',
        footerHtml: '<button type="button" class="btn btn-secondary" id="fh-drawer-close">Đóng</button>',
        onMount: function () {
          document.getElementById('fh-drawer-close').addEventListener('click', App.closeDrawer);
        }
      });

      try {
        var res = await apiJson('/forecasts/' + forecastId);
        var f = res.forecast;
        var details = res.details || [];

        App.openDrawer({
          title: 'Bản dự báo #' + f.id,
          subtitle: (f.branch_name || 'Toàn chuỗi') + ' · ' + (f.target_label || ''),
          bodyHtml:
            '<div class="kv-grid">' +
            '<div><div class="kv-item-label">Thời điểm tạo</div><div class="kv-item-value num">' + App.escapeHtml(f.created_at || '—') + '</div></div>' +
            '<div><div class="kv-item-label">Người tạo</div><div class="kv-item-value">' + App.escapeHtml(f.created_by_name || '—') + '</div></div>' +
            '<div><div class="kv-item-label">Phiên bản mô hình</div><div class="kv-item-value num">' + App.escapeHtml(f.model_version || '—') + '</div></div>' +
            '<div><div class="kv-item-label">Khoảng dự báo</div><div class="kv-item-value num">' + App.formatDate(f.forecast_from) + ' – ' + App.formatDate(f.forecast_to) + '</div></div>' +
            '<div><div class="kv-item-label">Độ chi tiết</div><div class="kv-item-value">' + App.escapeHtml(f.granularity || '—') + '</div></div>' +
            '<div><div class="kv-item-label">Tổng nhu cầu dự báo</div><div class="kv-item-value num">' + App.formatDecimal(f.total_predicted || 0, 1) + '</div></div>' +
            '</div>' +
            '<h4 style="margin:0 0 10px 0;font-size:14px;">Chi tiết điểm dự báo (' + details.length + ' dòng)</h4>' +
            (details.length === 0
              ? App.renderEmptyState('Không có dòng chi tiết nào trong bản dự báo này')
              : '<div class="table-responsive" style="max-height:420px;overflow-y:auto;"><table class="data-table" style="min-width:440px;"><thead><tr><th>Kỳ / Ngày</th><th>Mã SP</th><th>Sản phẩm</th><th class="text-right">Sản lượng dự báo</th></tr></thead><tbody>' +
              details.map(function (d) {
                return '<tr>' +
                  '<td class="num">' + formatPeriodByGranularity(d.period_date, f.granularity) + '</td>' +
                  '<td class="num">' + App.escapeHtml(d.product_code || '') + '</td>' +
                  '<td>' + App.escapeHtml(d.product_name || '') + '</td>' +
                  '<td class="text-right num fw-600">' + App.formatDecimal(d.predicted_qty || 0, 1) + '</td>' +
                  '</tr>';
              }).join('') +
              '</tbody></table></div>'),
          footerHtml:
            '<button type="button" class="btn btn-secondary" id="fh-drawer-close">Đóng</button>' +
            '<a href="forecast-compare.html?forecast_id=' + f.id + '" class="btn btn-primary">Mở trang so sánh với thực tế</a>',
          onMount: function () {
            document.getElementById('fh-drawer-close').addEventListener('click', App.closeDrawer);
          }
        });
      } catch (e) {
        App.openDrawer({
          title: 'Bản dự báo #' + forecastId,
          subtitle: 'Lỗi tải chi tiết',
          bodyHtml: App.renderAlertBanner('error', e.message || 'Dự báo lỗi hoặc không thể tải chi tiết.'),
          footerHtml: '<button type="button" class="btn btn-secondary" id="fh-drawer-close">Đóng</button>',
          onMount: function () {
            document.getElementById('fh-drawer-close').addEventListener('click', App.closeDrawer);
          }
        });
      }
    }

    LichSuDuBao();
  }

  // =========================================================================
  // 16. HUẤN LUYỆN LẠI MÔ HÌNH AI (UC-26 — Khớp sơ đồ tuần tự DuBaoAIController)
  // =========================================================================
  function renderChainModelTrainingPage(ctx) {
    var modelsCache = [];
    var activeModel = null;
    var selectedBaseModelId = null;

    // 1. RetrainModel() -> 2. HienThiVersionList() -> 3. LayDuLieuVersion()
    async function RetrainModel() {
      ctx.container.innerHTML =
        '<div class="page-intro">' +
        '<div><h2>Huấn luyện lại mô hình AI</h2><p>Đào tạo phiên bản mô hình dự báo mới trên dữ liệu bán hàng thực tế và kiểm định độ chính xác trước khi kích hoạt.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-secondary" id="train-cancel-btn">Huỷ</button>' +
        '<button type="button" class="btn btn-primary" id="train-start-btn" disabled>Bắt đầu huấn luyện</button>' +
        '</div>' +
        '</div>' +
        '<div id="train-error-slot"></div>' +
        '<div id="train-content-slot"><div class="skeleton-block">Đang tải danh sách phiên bản mô hình từ hệ thống...</div></div>';

      document.getElementById('train-cancel-btn').addEventListener('click', HuyTrain);

      try {
        var res = await apiJson('/models/versions');
        modelsCache = (res && res.versions) ? res.versions : [];
        activeModel = (res && res.active_version) ? res.active_version : (modelsCache[0] || null);
        selectedBaseModelId = activeModel ? activeModel.id : null;
        HienThiVersionList();
      } catch (err) {
        document.getElementById('train-error-slot').innerHTML = App.renderAlertBanner('error', err.message || 'Không thể tải danh sách phiên bản mô hình.');
        document.getElementById('train-content-slot').innerHTML = '';
      }
    }

    // 17. HuyTrain() -> 18. Về lại trang chủ
    function HuyTrain() {
      window.location.href = 'dashboard.html';
    }

    // 2. HienThiVersionList()
    function HienThiVersionList() {
      var startBtn = document.getElementById('train-start-btn');
      if (startBtn) startBtn.disabled = false;

      var active = activeModel;
      var activeMetrics = (active && active.metrics) ? active.metrics : { mae: 0, rmse: 0, r2: 0, mape: 0, samples: 0 };

      document.getElementById('train-content-slot').innerHTML =
        (active
          ? '<div class="card mb-20">' +
          '<div class="card-header"><h3 class="card-title">Mô hình đang kích hoạt hiện hành</h3><span class="status-tag status-success">Đang kích hoạt</span></div>' +
          '<div class="kpi-strip" style="margin-bottom:0;">' +
          '<div class="kpi-strip-item"><div class="kpi-label">Phiên bản</div><div class="kpi-value" style="font-size:16px;">' + App.escapeHtml(active.version) + '</div><div class="kpi-delta neutral">' + App.escapeHtml(activeMetrics.algorithm || 'scikit-learn') + '</div></div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">Thời điểm huấn luyện</div><div class="kpi-value" style="font-size:16px;">' + App.escapeHtml(formatDateTimeDisplay(active.trained_at)) + '</div><div class="kpi-delta neutral">' + App.formatNumber(activeMetrics.samples || 0) + ' mẫu dữ liệu</div></div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">MAE / RMSE</div><div class="kpi-value" style="font-size:18px;">' + App.formatDecimal(activeMetrics.mae || 0, 2) + ' / ' + App.formatDecimal(activeMetrics.rmse || 0, 2) + '</div><div class="kpi-delta neutral">Thấp hơn là tốt</div></div>' +
          '<div class="kpi-strip-item"><div class="kpi-label">R² / MAPE</div><div class="kpi-value" style="font-size:18px;">' + App.formatDecimal(activeMetrics.r2 || 0, 3) + ' / ' + App.formatDecimal(activeMetrics.mape || 0, 1) + '%</div><div class="kpi-delta neutral">R² gần 1.0 là tốt</div></div>' +
          '</div>' +
          '</div>'
          : '<div class="card mb-20">' + App.renderEmptyState('Chưa có Model AI', 'Nhấn "Bắt đầu huấn luyện" để tạo phiên bản mô hình đầu tiên từ dữ liệu bán hàng.') + '</div>') +
        '<div id="train-progress-slot"></div>' +
        '<div class="card">' +
        '<div class="card-header"><h3 class="card-title">Lịch sử các phiên bản mô hình (model_versions)</h3><span class="card-subtitle">Tick chọn 1 phiên bản làm mốc so sánh khi huấn luyện mới · Không xóa lịch sử cũ</span></div>' +
        (modelsCache.length === 0
          ? App.renderEmptyState('Chưa có Model AI')
          : '<div class="table-responsive"><table class="data-table"><thead><tr>' +
          '<th style="width:46px;">Chọn</th><th>ID</th><th>Phiên bản</th><th>Thời điểm huấn luyện</th><th class="text-right">Số mẫu</th>' +
          '<th class="text-right" title="Sai số tuyệt đối trung bình (đơn vị SP) — càng nhỏ càng chính xác">MAE</th>' +
          '<th class="text-right" title="Sai số bình phương trung bình (nhạy với ngày lệch lớn) — càng nhỏ càng ổn định">RMSE</th>' +
          '<th class="text-right" title="Độ phù hợp mô hình (tối đa 1,0) — càng gần 1,0 càng tốt">R²</th>' +
          '<th class="text-right" title="Tỷ lệ phần trăm sai số trung bình so với thực tế — càng nhỏ càng tốt">MAPE</th>' +
          '<th>Trạng thái</th><th class="text-right">Thao tác</th>' +
          '</tr></thead><tbody>' +
          modelsCache.map(function (m) {
            var mt = m.metrics || {};
            var isChecked = Number(selectedBaseModelId) === Number(m.id);
            return '<tr>' +
              '<td><input type="radio" name="base-model-select" class="select-base-model-radio" value="' + m.id + '"' + (isChecked ? ' checked' : '') + ' aria-label="Chọn phiên bản ' + App.escapeHtml(m.version) + '"></td>' +
              '<td class="num">#' + m.id + '</td>' +
              '<td class="num fw-600">' + App.escapeHtml(m.version) + '</td>' +
              '<td class="num">' + App.escapeHtml(formatDateTimeDisplay(m.trained_at)) + '</td>' +
              '<td class="text-right num">' + App.formatNumber(mt.samples || 0) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(mt.mae || 0, 2) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(mt.rmse || 0, 2) + '</td>' +
              '<td class="text-right num fw-600">' + App.formatDecimal(mt.r2 || 0, 3) + '</td>' +
              '<td class="text-right num">' + App.formatDecimal(mt.mape || 0, 1) + '%</td>' +
              '<td>' + (m.is_active ? '<span class="status-tag status-success">Đang kích hoạt</span>' : '<span class="status-tag status-neutral">Lưu trữ</span>') + '</td>' +
              '<td class="text-right">' +
              (!m.is_active ? '<button type="button" class="btn btn-secondary btn-sm activate-model-btn" data-id="' + m.id + '">Kích hoạt</button>' : '<span class="text-muted">Hiện hành</span>') +
              '</td>' +
              '</tr>';
          }).join('') +
          '</tbody></table></div>') +
        '</div>' +
        '<div class="card mt-16">' +
        '<div class="card-header"><h3 class="card-title">Giải thích các chỉ số đánh giá mô hình</h3><span class="card-subtitle">Kèm ví dụ thực tế để dễ đọc kết quả</span></div>' +
        '<div class="kv-grid" style="margin-bottom:0;">' +
        '<div><div class="kv-item-label">MAE (Sai số trung bình)</div><div class="text-muted" style="font-size:13px;">Trung bình dự báo lệch bao nhiêu sản phẩm so với bán thật. <strong>Càng nhỏ càng tốt.</strong><br><em>VD: MAE = 3,5 nghĩa là mỗi ngày đoán lệch trung bình khoảng 3–4 sản phẩm.</em></div></div>' +
        '<div><div class="kv-item-label">RMSE (Sai số phạt lệch lớn)</div><div class="text-muted" style="font-size:13px;">Giống MAE nhưng phạt nặng các ngày dự báo lệch lớn bất thường. <strong>Càng nhỏ càng ổn định.</strong><br><em>VD: Nếu có ngày lệch tới 15 SP trong khi ngày khác lệch 1 SP, RMSE sẽ tăng cao để cảnh báo.</em></div></div>' +
        '<div><div class="kv-item-label">R² (Độ phù hợp mô hình)</div><div class="text-muted" style="font-size:13px;">Mức độ mô hình giải thích được xu hướng bán hàng (tối đa 1,0). <strong>Càng gần 1,0 càng tốt.</strong><br><em>VD: R² = 0,85 nghĩa là mô hình nắm bắt được khoảng 85% quy luật bán hàng thực tế.</em></div></div>' +
        '<div><div class="kv-item-label">MAPE (Tỷ lệ sai số %)</div><div class="text-muted" style="font-size:13px;">Phần trăm sai lệch trung bình so với thực tế. <strong>Càng nhỏ càng tốt</strong> (dưới 20% là tốt).<br><em>VD: MAPE = 12% nghĩa là bán thật 100 SP thì máy đoán trong khoảng 88–112 SP.</em></div></div>' +
        '</div>' +
        '</div>';

      document.querySelectorAll('.select-base-model-radio').forEach(function (radio) {
        radio.addEventListener('change', function () {
          selectedBaseModelId = Number(radio.value);
        });
      });

      document.querySelectorAll('.activate-model-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          ActivateModel(Number(btn.getAttribute('data-id')));
        });
      });

      var freshStartBtn = document.getElementById('train-start-btn');
      if (freshStartBtn) {
        freshStartBtn.onclick = function () {
          var chosen = modelsCache.find(function (x) { return Number(x.id) === Number(selectedBaseModelId); });
          var baseText = chosen ? (' Dựa trên phiên bản mốc đã chọn: ' + chosen.version + '.') : '';
          App.showConfirm({
            title: 'Xác nhận huấn luyện mô hình AI',
            message: 'Hệ thống sẽ tổng hợp dữ liệu bán hàng mới nhất để huấn luyện phiên bản mô hình dự báo AI mới.' + baseText,
            confirmText: 'Bắt đầu huấn luyện',
            onConfirm: HuanLuyenModel
          });
        };
      }
    }

    // 12. ActivateModel() -> 13. ChayModel()
    function ActivateModel(id) {
      App.showConfirm({
        title: 'Xác nhận kích hoạt phiên bản mô hình',
        message: 'Áp dụng phiên bản #' + id + ' làm mô hình hiện hành? Các phiên bản cũ vẫn được giữ nguyên trong lịch sử.',
        confirmText: 'Kích hoạt',
        onConfirm: async function () {
          try {
            var r = await apiJson('/models/versions/' + id + '/activate', { method: 'PATCH' });
            App.showToast((r && r.message) ? r.message : 'Đã áp dụng model thành công.', 'success');
            await RetrainModel();
          } catch (err) {
            App.showToast(err.message || 'Không thể chạy model.', 'error');
          }
        }
      });
    }

    // 7. HuanLuyenModel() -> 8. BatDauTrain() -> 9f. SaveVersion()
    async function HuanLuyenModel() {
      var slot = document.getElementById('train-progress-slot');
      var errSlot = document.getElementById('train-error-slot');
      var startBtn = document.getElementById('train-start-btn');
      if (errSlot) errSlot.innerHTML = '';
      if (startBtn) startBtn.disabled = true;

      slot.innerHTML =
        '<div class="card mb-20">' +
        '<div class="card-header"><h3 class="card-title">Đang huấn luyện phiên bản mô hình mới</h3><span id="train-pct-label" class="num fw-600">25%</span></div>' +
        '<div class="progress-track"><div class="progress-fill" id="train-bar" style="width:25%;"></div></div>' +
        '<div class="stepper-bar steps-3" style="margin-bottom:0;">' +
        '<div class="step-node active" id="step-1"><span class="step-num">1</span><span>Tổng hợp dữ liệu bán hàng</span></div>' +
        '<div class="step-node" id="step-2"><span class="step-num">2</span><span>Huấn luyện mô hình AI</span></div>' +
        '<div class="step-node" id="step-3"><span class="step-num">3</span><span>Kiểm định độ chính xác</span></div>' +
        '</div>' +
        '</div>';

      var t1 = setTimeout(function () {
        var bar = document.getElementById('train-bar');
        if (!bar) return;
        bar.style.width = '60%';
        document.getElementById('train-pct-label').textContent = '60%';
        document.getElementById('step-1').className = 'step-node done';
        document.getElementById('step-2').className = 'step-node active';
      }, 350);

      try {
        var res = await apiJson('/models/retraining-jobs', {
          method: 'POST',
          body: JSON.stringify({ base_model_id: selectedBaseModelId || (activeModel ? activeModel.id : null) })
        });
        clearTimeout(t1);

        var candidate = res.candidate;
        var curr = res.current_active || activeModel;
        var cm = (curr && curr.metrics) ? curr.metrics : { mae: 0, rmse: 0, r2: 0, mape: 0 };
        var nm = candidate.metrics || { mae: 0, rmse: 0, r2: 0, mape: 0, samples: 0 };

        function diffCell(newVal, oldVal, lowerIsBetter, decimals, suffix) {
          if (!curr) return '<td class="text-right num text-muted">—</td>';
          var diff = Number(newVal) - Number(oldVal);
          var isBetter = lowerIsBetter ? (diff <= 0) : (diff >= 0);
          var cls = isBetter ? 'text-success' : 'text-danger';
          return '<td class="text-right num ' + cls + '">' + (diff >= 0 ? '+' : '') + App.formatDecimal(diff, decimals) + (suffix || '') + '</td>';
        }

        slot.innerHTML =
          '<div class="card mb-20">' +
          '<div class="card-header">' +
          '<div><h3 class="card-title">So sánh mô hình mới (' + App.escapeHtml(candidate.version) + ') với hiện hành</h3><div class="card-subtitle">Đã train xong · ' + App.formatNumber(nm.samples || 0) + ' mẫu (Train: ' + (nm.train_samples || '—') + ' / Test: ' + (nm.test_samples || '—') + ')</div></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-secondary" id="save-only-btn">Lưu nhưng không kích hoạt</button>' +
          '<button type="button" class="btn btn-primary" id="save-act-btn">Lưu và kích hoạt</button>' +
          '</div>' +
          '</div>' +
          '<div class="table-responsive"><table class="data-table"><thead><tr><th>Chỉ số</th><th class="text-right">Hiện hành (' + App.escapeHtml(curr ? curr.version : 'Chưa có') + ')</th><th class="text-right">Mô hình mới (' + App.escapeHtml(candidate.version) + ')</th><th class="text-right">Chênh lệch</th></tr></thead><tbody>' +
          '<tr><td class="fw-600">MAE (thấp hơn là tốt)</td><td class="text-right num">' + (curr ? App.formatDecimal(cm.mae, 2) : '—') + '</td><td class="text-right num fw-600">' + App.formatDecimal(nm.mae, 2) + '</td>' + diffCell(nm.mae, cm.mae, true, 2, '') + '</tr>' +
          '<tr><td class="fw-600">RMSE (thấp hơn là tốt)</td><td class="text-right num">' + (curr ? App.formatDecimal(cm.rmse, 2) : '—') + '</td><td class="text-right num fw-600">' + App.formatDecimal(nm.rmse, 2) + '</td>' + diffCell(nm.rmse, cm.rmse, true, 2, '') + '</tr>' +
          '<tr><td class="fw-600">R² (cao hơn là tốt)</td><td class="text-right num">' + (curr ? App.formatDecimal(cm.r2, 3) : '—') + '</td><td class="text-right num fw-600">' + App.formatDecimal(nm.r2, 3) + '</td>' + diffCell(nm.r2, cm.r2, false, 3, '') + '</tr>' +
          '<tr><td class="fw-600">MAPE % (thấp hơn là tốt)</td><td class="text-right num">' + (curr ? App.formatDecimal(cm.mape, 1) + '%' : '—') + '</td><td class="text-right num fw-600">' + App.formatDecimal(nm.mape, 1) + '%</td>' + diffCell(nm.mape, cm.mape, true, 1, '%') + '</tr>' +
          '</tbody></table></div>' +
          '</div>';

        async function SaveVersion(activateFlag) {
          var b1 = document.getElementById('save-act-btn');
          var b2 = document.getElementById('save-only-btn');
          if (b1) b1.disabled = true;
          if (b2) b2.disabled = true;
          try {
            var saveRes = await apiJson('/models/versions', {
              method: 'POST',
              body: JSON.stringify({
                version: candidate.version,
                trained_at: candidate.trained_at,
                metrics: candidate.metrics,
                activate: activateFlag
              })
            });
            App.showToast((saveRes && saveRes.message) ? saveRes.message : 'Đã train xong và lưu phiên bản mô hình.', 'success');
            await RetrainModel();
          } catch (saveErr) {
            App.showToast(saveErr.message || 'Không thể lưu phiên bản mô hình.', 'error');
            if (b1) b1.disabled = false;
            if (b2) b2.disabled = false;
          }
        }

        document.getElementById('save-act-btn').addEventListener('click', function () { SaveVersion(true); });
        document.getElementById('save-only-btn').addEventListener('click', function () { SaveVersion(false); });
      } catch (err) {
        clearTimeout(t1);
        slot.innerHTML = '';
        if (errSlot) errSlot.innerHTML = App.renderAlertBanner('error', err.message || 'Train thất bại.');
      } finally {
        if (startBtn) startBtn.disabled = false;
      }
    }

    RetrainModel();
  }

  // =========================================================================
  // =========================================================================
  // 17. QUẢN LÝ TÀI KHOẢN CHỦ CHI NHÁNH (UC-11, UC-12, UC-13)
  // Kết nối trực tiếp Backend API Laravel & MySQL
  // =========================================================================
  function renderChainUsersPage(ctx) {
    var state = { page: 1, search: '', branchId: '', status: '' };
    var branchesList = [];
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
      '<div class="card" id="users-table-slot"><div style="padding: 32px; text-align: center; color: var(--text-muted);">Đang tải danh sách tài khoản...</div></div>';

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
        App.showToast('Không thể tải danh sách chi nhánh từ máy chủ.', 'error');
      }

      await fetchUsers();
    }

    async function fetchUsers() {
      try {
        var uRes = await apiCall('/users?role=BRANCH_OWNER&per_page=100');
        if (uRes && uRes.data) {
          ownersList = uRes.data.data || uRes.data;
        }
        drawUsers();
      } catch (e) {
        ownersList = [];
        var slot = document.getElementById('users-table-slot');
        if (slot) {
          slot.innerHTML = App.renderAlertBanner('error', (e && e.message) ? e.message : 'Không thể tải danh sách tài khoản từ máy chủ.');
        }
      }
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
        '<div class="card-header"><h3 class="card-title">Danh sách tài khoản Chủ chi nhánh (' + filtered.length + ')</h3><span class="card-subtitle">Nhấn chuột phải vào một dòng để Cập nhật hoặc Khóa / Mở khóa</span></div>' +
        '<div class="table-responsive"><table class="data-table"><thead><tr>' +
        '<th>Họ và tên</th><th>Tên đăng nhập</th><th>Chi nhánh phụ trách</th><th>Trạng thái</th>' +
        '</tr></thead><tbody>' +
        paged.rows.map(function (u) {
          var isLocked = u.status === 'LOCKED';
          var branchName = u.branch ? u.branch.name : (App.getBranchName(u.branch_id) || 'Chưa gán');
          return '<tr class="row-clickable user-ctx-row" data-id="' + u.id + '">' +
            '<td class="fw-600">' + App.escapeHtml(u.full_name) + '</td>' +
            '<td class="num">' + App.escapeHtml(u.username) + '</td>' +
            '<td>' + App.escapeHtml(branchName) + '</td>' +
            '<td><span class="status-tag ' + (isLocked ? 'status-danger' : 'status-success') + '">' + (isLocked ? 'Đã khóa' : 'Hoạt động') + '</span></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        App.renderPagination(paged, 'usr-list');

      App.bindPagination('usr-list', function (next) {
        state.page = next;
        drawUsers();
      });

      function closeUserContextMenu() {
        var existing = document.getElementById('user-row-ctx-menu');
        if (existing) existing.remove();
      }

      function confirmToggleLock(user) {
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
      }

      function openUserContextMenu(e, user) {
        closeUserContextMenu();
        var isLocked = user.status === 'LOCKED';
        var menu = document.createElement('div');
        menu.id = 'user-row-ctx-menu';
        menu.className = 'ctx-menu';
        menu.innerHTML =
          '<button type="button" class="ctx-menu-item" id="ctx-edit-user">Cập nhật tài khoản</button>' +
          '<button type="button" class="ctx-menu-item ' + (isLocked ? '' : 'danger') + '" id="ctx-toggle-lock">' + (isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản') + '</button>';
        document.body.appendChild(menu);

        var menuW = menu.offsetWidth || 200;
        var menuH = menu.offsetHeight || 90;
        var posX = Math.min(e.clientX, window.innerWidth - menuW - 8);
        var posY = Math.min(e.clientY, window.innerHeight - menuH - 8);
        menu.style.left = Math.max(8, posX) + 'px';
        menu.style.top = Math.max(8, posY) + 'px';

        document.getElementById('ctx-edit-user').addEventListener('click', function () {
          closeUserContextMenu();
          openUserFormModal(user);
        });
        document.getElementById('ctx-toggle-lock').addEventListener('click', function () {
          closeUserContextMenu();
          confirmToggleLock(user);
        });

        var dismissHandler = function (ev) {
          if (!menu.contains(ev.target)) {
            closeUserContextMenu();
            document.removeEventListener('click', dismissHandler);
            document.removeEventListener('keydown', escHandler);
          }
        };
        var escHandler = function (ev) {
          if (ev.key === 'Escape') {
            closeUserContextMenu();
            document.removeEventListener('click', dismissHandler);
            document.removeEventListener('keydown', escHandler);
          }
        };
        setTimeout(function () {
          document.addEventListener('click', dismissHandler);
          document.addEventListener('keydown', escHandler);
        }, 0);
      }

      document.querySelectorAll('.user-ctx-row').forEach(function (tr) {
        tr.addEventListener('contextmenu', function (e) {
          e.preventDefault();
          var id = Number(tr.getAttribute('data-id'));
          var user = ownersList.find(function (x) { return x.id === id; });
          if (user) openUserContextMenu(e, user);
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

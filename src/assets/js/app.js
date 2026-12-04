/**
 * S_Market - Core Application Helpers
 * Auth, Theme, Collapsible Sidebar, Breadcrumb Header, Detail Drawer, Pagination, Charts
 */
(function (window, document) {
  'use strict';

  var LS_SESSION_KEY = 's_market_session';
  var LS_THEME_KEY = 's_market_theme';
  var LS_SIDEBAR_COLLAPSED = 's_market_sidebar_collapsed';
  var API_BASE_URL = 'http://127.0.0.1:8000/api';

  var chartRegistry = {};
  var currentRootPrefix = '';

  function getData() {
    return window.SMarketData;
  }

  // =========================================================================
  // Theme (Light / Dark Mode)
  // =========================================================================
  function getPreferredTheme() {
    var saved = null;
    try {
      saved = window.localStorage.getItem(LS_THEME_KEY);
    } catch (e) {
      saved = null;
    }
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  function applyTheme(theme) {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    var btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      var sunSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
      var moonSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
      btn.innerHTML = theme === 'dark'
        ? sunSvg + '<span>Sáng</span>'
        : moonSvg + '<span>Tối</span>';
      btn.setAttribute('aria-label', theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
      btn.setAttribute('title', theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
    }
    refreshAllChartsTheme();
  }

  function toggleTheme() {
    var isDark = document.documentElement.classList.contains('dark');
    var next = isDark ? 'light' : 'dark';
    try {
      window.localStorage.setItem(LS_THEME_KEY, next);
    } catch (e) {
      // Bỏ qua
    }
    applyTheme(next);
  }

  function getChartColors() {
    var isDark = document.documentElement.classList.contains('dark');
    return {
      isDark: isDark,
      text: isDark ? '#CBE0F8' : '#334A7C',
      title: isDark ? '#FFFFFF' : '#0C1B48',
      grid: isDark ? 'rgba(98, 167, 234, 0.16)' : 'rgba(12, 27, 72, 0.07)',
      tooltipBg: '#0C1B48',
      tooltipBorder: '#62A7EA',
      // Brand Palette: #0C1B48, #62A7EA, #F2EA1E + Semantic accents
      palette: [
        isDark ? '#62A7EA' : '#0C1B48', // Primary Brand (#0C1B48 / #62A7EA)
        isDark ? '#F2EA1E' : '#62A7EA', // Secondary Brand / Highlight
        isDark ? '#38bdf8' : '#F2EA1E', // Highlight Accent (#F2EA1E)
        isDark ? '#22c55e' : '#16a34a', // Emerald Green
        isDark ? '#8FB8E8' : '#334A7C', // Navy/Sky Muted
        isDark ? '#ef4444' : '#dc2626'  // Crimson Danger
      ]
    };
  }

  function renderChart(canvasId, configFactory) {
    var canvas = document.getElementById(canvasId);
    if (!canvas || typeof window.Chart === 'undefined') return null;

    if (chartRegistry[canvasId] && chartRegistry[canvasId].instance) {
      chartRegistry[canvasId].instance.destroy();
    }

    var palette = getChartColors();
    var config = configFactory(palette);
    config.options = config.options || {};
    config.options.responsive = true;
    config.options.maintainAspectRatio = false;
    config.options.plugins = config.options.plugins || {};
    config.options.plugins.tooltip = Object.assign({
      backgroundColor: palette.tooltipBg,
      titleColor: '#f8fafc',
      bodyColor: '#e2e8f0',
      borderColor: palette.tooltipBorder,
      borderWidth: 1,
      padding: 10,
      cornerRadius: 6
    }, config.options.plugins.tooltip || {});

    var instance = new window.Chart(canvas.getContext('2d'), config);
    chartRegistry[canvasId] = {
      factory: configFactory,
      instance: instance
    };
    return instance;
  }

  function destroyChart(canvasId) {
    if (chartRegistry[canvasId] && chartRegistry[canvasId].instance) {
      chartRegistry[canvasId].instance.destroy();
      delete chartRegistry[canvasId];
    }
  }

  function refreshAllChartsTheme() {
    Object.keys(chartRegistry).forEach(function (id) {
      var entry = chartRegistry[id];
      if (entry && entry.factory) {
        renderChart(id, entry.factory);
      }
    });
  }

  // =========================================================================
  // Auth & Session
  // =========================================================================
  function getApiToken() {
    try {
      var raw = window.localStorage.getItem(LS_SESSION_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed ? parsed.token : null;
    } catch (e) {
      return null;
    }
  }

  function getSession() {
    try {
      var raw = window.localStorage.getItem(LS_SESSION_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed) return null;

      // 1. Phiên đăng nhập thực tế từ Backend API (chứa token + thông tin user)
      if (parsed.user) {
        if (parsed.user.status === 'LOCKED') {
          window.localStorage.removeItem(LS_SESSION_KEY);
          return null;
        }
        if (!parsed.user.name && parsed.user.full_name) {
          parsed.user.name = parsed.user.full_name;
        }
        return parsed.user;
      }

      // 2. Tương thích ngược với phiên mock trước đó nếu có
      if (parsed.userId) {
        var user = getData().getUsers().find(function (u) { return u.id === parsed.userId; });
        if (!user || user.status === 'LOCKED') {
          window.localStorage.removeItem(LS_SESSION_KEY);
          return null;
        }
        return user;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Đăng nhập qua Backend Laravel API (POST /api/auth/login).
   * Tương ứng hàm dangNhap() trong Note workflow.
   */
  async function dangNhap(username, password) {
    var u = (username || '').trim();
    var p = (password || '').trim();
    if (!u || !p) {
      return { ok: false, message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 8000) : null;

    try {
      var response = await fetch(API_BASE_URL + '/auth/login', {
        method: 'POST',
        signal: controller ? controller.signal : undefined,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ username: u, password: p })
      });

      var data = await response.json();

      if (!response.ok) {
        return {
          ok: false,
          code: data.code || 'AUTH_ERROR',
          message: data.message || 'Tên đăng nhập hoặc mật khẩu không chính xác.'
        };
      }

      var userObj = data.data.user;
      userObj.name = userObj.full_name; // Đảm bảo tương thích với các trang hiển thị user.name

      var sessionObj = {
        token: data.data.token,
        userId: userObj.id,
        user: userObj,
        loggedInAt: new Date().toISOString()
      };

      try {
        window.localStorage.setItem(LS_SESSION_KEY, JSON.stringify(sessionObj));
      } catch (e) { }

      return { ok: true, user: userObj, token: data.data.token };
    } catch (err) {
      var isTimeout = err && err.name === 'AbortError';
      return {
        ok: false,
        code: isTimeout ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR',
        message: isTimeout
          ? 'Máy chủ Backend hoặc MySQL đang bị treo (quá 8 giây không phản hồi). Vui lòng khởi động lại MySQL trên XAMPP và chạy lại "php artisan serve --port=8000".'
          : 'Không thể kết nối đến máy chủ Backend (http://127.0.0.1:8000). Vui lòng đảm bảo server Laravel đang chạy.'
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Kiểm tra truy cập trang đăng nhập (truyCapDangNhap trong Note).
   * Nếu đã có phiên hợp lệ, tự động điều hướng về Dashboard tương ứng.
   */
  function truyCapDangNhap(rootPrefix) {
    var existing = getSession();
    if (existing) {
      window.location.replace(getDashboardPath(existing.role, rootPrefix || ''));
      return true;
    }
    return false;
  }

  /**
   * Hủy thao tác / xóa form đăng nhập (huyDangNhap trong Note).
   */
  function huyDangNhap(uInput, pInput, errSlot) {
    if (uInput) uInput.value = '';
    if (pInput) pInput.value = '';
    if (errSlot) errSlot.innerHTML = '';
  }

  function login(username, password) {
    return dangNhap(username, password);
  }

  function getLoginPath(rootPrefix) {
    var pathname = (window.location && window.location.pathname) ? window.location.pathname : '';
    if (pathname.indexOf('/src/pages/') !== -1) {
      return pathname.split('/src/pages/')[0] + '/login.html';
    }
    if (pathname.indexOf('/pages/') !== -1) {
      return pathname.split('/pages/')[0] + '/login.html';
    }
    var prefix = rootPrefix !== undefined ? rootPrefix : (currentRootPrefix || '../../../');
    return prefix + 'login.html';
  }

  /**
   * Đăng xuất khỏi hệ thống (UC-02).
   * Xóa session local ngay lập tức, gửi thông báo thu hồi Sanctum token (có timeout an toàn) và chuyển hướng về login.html.
   * Tương ứng với hàm dangXuat() / huySession() trong Note workflow.
   */
  async function dangXuat(rootPrefix) {
    var token = getApiToken();
    var targetUrl = getLoginPath(rootPrefix);

    // Xóa ngay session ở trình duyệt để đảm bảo thoát phiên tức thì
    clearSession();

    if (token) {
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 1000) : null;
      try {
        await fetch(API_BASE_URL + '/auth/logout', {
          method: 'POST',
          keepalive: true,
          signal: controller ? controller.signal : undefined,
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': 'Bearer ' + token
          }
        });
      } catch (e) {
        // Bỏ qua lỗi mạng hoặc timeout để luôn điều hướng về trang đăng nhập ngay
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    window.location.replace(targetUrl);
  }

  /**
   * Mở hộp thoại xác nhận đăng xuất (chonDangXuat() / moDangXuatUI() trong Note).
   */
  function chonDangXuat(rootPrefix) {
    showConfirm({
      title: 'Xác nhận đăng xuất',
      message: 'Bạn có chắc chắn muốn đăng xuất khỏi hệ thống S_Market?',
      confirmText: 'Đăng xuất',
      danger: true,
      onConfirm: function () {
        dangXuat(rootPrefix);
      }
    });
  }

  function clearSession() {
    try {
      window.localStorage.removeItem(LS_SESSION_KEY);
    } catch (e) {
      // Bỏ qua
    }
  }

  function getDashboardPath(role, rootPrefix) {
    var prefix = rootPrefix !== undefined ? rootPrefix : currentRootPrefix;
    return role === 'CHAIN_MANAGER'
      ? prefix + 'src/pages/chain/dashboard.html'
      : prefix + 'src/pages/branch/dashboard.html';
  }

  function requireAuth(expectedRole, rootPrefix) {
    currentRootPrefix = rootPrefix || '../../../';
    var user = getSession();
    if (!user) {
      window.location.replace(getLoginPath(currentRootPrefix));
      return null;
    }
    if (expectedRole && user.role !== expectedRole) {
      window.location.replace(getDashboardPath(user.role, currentRootPrefix));
      return null;
    }
    return user;
  }

  // =========================================================================
  // Formatters & Helpers
  // =========================================================================
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(val) {
    var n = Number(val || 0);
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatDecimal(val, digits) {
    var d = digits === undefined ? 1 : digits;
    var n = Number(val || 0);
    return n.toFixed(d).replace('.', ',');
  }

  function formatVND(amount) {
    var n = Math.round(Number(amount || 0));
    var sign = n < 0 ? '-' : '';
    var absStr = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return sign + absStr + ' ₫';
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    var clean = String(dateStr).slice(0, 10);
    var parts = clean.split('-');
    if (parts.length !== 3) return dateStr;
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function getInitials(fullName) {
    var parts = (fullName || 'U').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getBranchName(branchId) {
    if (!branchId) return 'Toàn chuỗi';
    var b = getData().branches.find(function (x) { return x.id === Number(branchId); });
    return b ? b.name : 'Chi nhánh #' + branchId;
  }

  function getBranchAddress(branchId) {
    var b = getData().branches.find(function (x) { return x.id === Number(branchId); });
    return b ? b.address : '—';
  }

  function getCategoryName(categoryId) {
    var c = getData().categories.find(function (x) { return x.id === Number(categoryId); });
    return c ? c.name : '—';
  }

  function getProductById(productId) {
    return getData().products.find(function (x) { return x.id === Number(productId); }) || null;
  }

  // =========================================================================
  // Pagination Helper
  // =========================================================================
  function paginateList(items, page, pageSize) {
    var size = pageSize || 8;
    var total = items.length;
    var totalPages = Math.max(1, Math.ceil(total / size));
    var safePage = Math.min(Math.max(1, page || 1), totalPages);
    var start = (safePage - 1) * size;
    return {
      rows: items.slice(start, start + size),
      page: safePage,
      pageSize: size,
      total: total,
      totalPages: totalPages,
      startIdx: total === 0 ? 0 : start + 1,
      endIdx: Math.min(total, start + size)
    };
  }

  function renderPagination(paged, keyPrefix) {
    if (paged.total <= paged.pageSize) {
      return paged.total > 0
        ? '<div class="pagination-bar"><span>Hiển thị ' + paged.total + ' / ' + paged.total + ' mục</span></div>'
        : '';
    }
    var btns = '';
    btns += '<button type="button" class="page-btn" data-pg-prefix="' + keyPrefix + '" data-pg="' + (paged.page - 1) + '"' + (paged.page <= 1 ? ' disabled' : '') + '>Trước</button>';
    for (var p = 1; p <= paged.totalPages; p++) {
      if (paged.totalPages > 7 && p > 2 && p < paged.totalPages - 1 && Math.abs(p - paged.page) > 1) {
        if (p === 3 || p === paged.totalPages - 2) {
          btns += '<span class="text-muted" style="padding:0 4px;">…</span>';
        }
        continue;
      }
      btns += '<button type="button" class="page-btn' + (p === paged.page ? ' active' : '') + '" data-pg-prefix="' + keyPrefix + '" data-pg="' + p + '">' + p + '</button>';
    }
    btns += '<button type="button" class="page-btn" data-pg-prefix="' + keyPrefix + '" data-pg="' + (paged.page + 1) + '"' + (paged.page >= paged.totalPages ? ' disabled' : '') + '>Sau</button>';

    return (
      '<div class="pagination-bar">' +
      '<span>Hiển thị ' + paged.startIdx + '–' + paged.endIdx + ' trên tổng ' + paged.total + ' mục</span>' +
      '<div class="pagination-controls">' + btns + '</div>' +
      '</div>'
    );
  }

  function bindPagination(keyPrefix, onChange) {
    document.querySelectorAll('.page-btn[data-pg-prefix="' + keyPrefix + '"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = Number(btn.getAttribute('data-pg'));
        if (!isNaN(next) && next >= 1) onChange(next);
      });
    });
  }

  // =========================================================================
  // Business Calculations (computed directly from ERD records)
  // =========================================================================
  function filterSales(opts) {
    var o = opts || {};
    var D = getData();
    return D.sales_records.filter(function (r) {
      if (o.branchId && r.branch_id !== Number(o.branchId)) return false;
      if (o.branchIds && o.branchIds.indexOf(r.branch_id) === -1) return false;
      if (o.fromDate && r.sale_date < o.fromDate) return false;
      if (o.toDate && r.sale_date > o.toDate) return false;
      if (o.productId && r.product_id !== Number(o.productId)) return false;
      if (o.categoryId) {
        var prod = getProductById(r.product_id);
        if (!prod || prod.category_id !== Number(o.categoryId)) return false;
      }
      return true;
    });
  }

  function summarizeSales(records) {
    var revenue = 0;
    var cost = 0;
    var qty = 0;
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      revenue += r.quantity * r.unit_price;
      cost += r.quantity * r.unit_cost;
      qty += r.quantity;
    }
    return {
      revenue: revenue,
      cost: cost,
      profit: revenue - cost,
      quantity: qty
    };
  }

  function getInventoryAlerts(branchId) {
    var D = getData();
    var targetBranches = branchId
      ? D.branches.filter(function (b) { return b.id === Number(branchId); })
      : D.branches;

    var lowStock = [];
    var nearExpiry = [];

    targetBranches.forEach(function (b) {
      D.products.forEach(function (p) {
        var lots = D.storage.filter(function (s) {
          return s.branch_id === b.id && s.product_id === p.id;
        });
        var totalQty = lots.reduce(function (sum, l) { return sum + l.qty_remaining; }, 0);
        if (totalQty < p.min_stock) {
          lowStock.push({
            branch_id: b.id,
            branch_name: b.name,
            product_id: p.id,
            product_code: p.code,
            product_name: p.name,
            category_id: p.category_id,
            unit: p.unit,
            qty_remaining: totalQty,
            min_stock: p.min_stock,
            shortage: p.min_stock - totalQty
          });
        }
        lots.forEach(function (lot) {
          var daysLeft = D.diffDays(D.AS_OF_DATE, lot.expiry_date);
          if (daysLeft <= 30) {
            nearExpiry.push({
              branch_id: b.id,
              branch_name: b.name,
              product_id: p.id,
              product_code: p.code,
              product_name: p.name,
              lot_code: lot.code,
              import_date: lot.import_date,
              expiry_date: lot.expiry_date,
              qty_remaining: lot.qty_remaining,
              days_left: daysLeft
            });
          }
        });
      });
    });

    nearExpiry.sort(function (a, b) { return a.days_left - b.days_left; });
    lowStock.sort(function (a, b) { return b.shortage - a.shortage; });

    return {
      lowStock: lowStock,
      nearExpiry: nearExpiry,
      totalCount: lowStock.length + nearExpiry.length
    };
  }

  // =========================================================================
  // UI Feedback: Toast, Modal, Detail Drawer, Confirm, Empty State
  // =========================================================================
  function showToast(message, type) {
    var container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3200);
  }

  function closeModal() {
    var existing = document.getElementById('app-modal-backdrop');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function showModal(opts) {
    closeModal();
    var backdrop = document.createElement('div');
    backdrop.id = 'app-modal-backdrop';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML =
      '<div class="modal-box" role="dialog" aria-modal="true">' +
      '<div class="modal-header">' +
      '<h3 class="modal-title">' + escapeHtml(opts.title || '') + '</h3>' +
      '<button type="button" class="icon-btn" id="modal-close-x" aria-label="Đóng">✕</button>' +
      '</div>' +
      '<div class="modal-body" id="modal-body-slot"></div>' +
      '<div class="modal-footer" id="modal-footer-slot"></div>' +
      '</div>';

    document.body.appendChild(backdrop);

    var bodySlot = document.getElementById('modal-body-slot');
    if (typeof opts.bodyHtml === 'string') {
      bodySlot.innerHTML = opts.bodyHtml;
    }

    var footerSlot = document.getElementById('modal-footer-slot');
    if (opts.footerHtml) {
      footerSlot.innerHTML = opts.footerHtml;
    } else {
      footerSlot.innerHTML = '<button type="button" class="btn btn-secondary" id="modal-ok-close">Đóng</button>';
      document.getElementById('modal-ok-close').addEventListener('click', closeModal);
    }

    document.getElementById('modal-close-x').addEventListener('click', closeModal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });

    if (typeof opts.onMount === 'function') {
      opts.onMount(backdrop);
    }
  }

  function closeDrawer() {
    var existing = document.getElementById('app-drawer-backdrop');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function openDrawer(opts) {
    closeDrawer();
    var backdrop = document.createElement('div');
    backdrop.id = 'app-drawer-backdrop';
    backdrop.className = 'drawer-backdrop';
    backdrop.innerHTML =
      '<aside class="drawer-panel" role="dialog" aria-modal="true">' +
      '<div class="drawer-header">' +
      '<div>' +
      '<h3 class="drawer-title">' + escapeHtml(opts.title || '') + '</h3>' +
      (opts.subtitle ? '<div class="drawer-subtitle">' + escapeHtml(opts.subtitle) + '</div>' : '') +
      '</div>' +
      '<button type="button" class="icon-btn" id="drawer-close-x" aria-label="Đóng">✕</button>' +
      '</div>' +
      '<div class="drawer-body" id="drawer-body-slot"></div>' +
      '<div class="drawer-footer" id="drawer-footer-slot"></div>' +
      '</aside>';

    document.body.appendChild(backdrop);

    var bodySlot = document.getElementById('drawer-body-slot');
    if (typeof opts.bodyHtml === 'string') {
      bodySlot.innerHTML = opts.bodyHtml;
    }

    var footerSlot = document.getElementById('drawer-footer-slot');
    if (opts.footerHtml) {
      footerSlot.innerHTML = opts.footerHtml;
    } else {
      footerSlot.innerHTML = '<button type="button" class="btn btn-secondary" id="drawer-ok-close">Đóng</button>';
      document.getElementById('drawer-ok-close').addEventListener('click', closeDrawer);
    }

    document.getElementById('drawer-close-x').addEventListener('click', closeDrawer);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeDrawer();
    });

    if (typeof opts.onMount === 'function') {
      opts.onMount(backdrop);
    }
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeModal();
      closeDrawer();
    }
  });

  function showConfirm(opts) {
    showModal({
      title: opts.title || 'Xác nhận thao tác',
      bodyHtml: '<p style="margin:0;color:var(--text-secondary);">' + escapeHtml(opts.message || '') + '</p>',
      footerHtml:
        '<button type="button" class="btn btn-secondary" id="confirm-cancel-btn">' + escapeHtml(opts.cancelText || 'Hủy') + '</button>' +
        '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" id="confirm-ok-btn">' + escapeHtml(opts.confirmText || 'Xác nhận') + '</button>',
      onMount: function () {
        document.getElementById('confirm-cancel-btn').addEventListener('click', closeModal);
        document.getElementById('confirm-ok-btn').addEventListener('click', function () {
          closeModal();
          if (typeof opts.onConfirm === 'function') opts.onConfirm();
        });
      }
    });
  }

  function renderEmptyState(title, desc, actionHtml) {
    return (
      '<div class="empty-state">' +
      '<div class="empty-state-title">' + escapeHtml(title || 'Không có dữ liệu') + '</div>' +
      (desc ? '<div class="empty-state-desc">' + escapeHtml(desc) + '</div>' : '') +
      (actionHtml || '') +
      '</div>'
    );
  }

  function renderAlertBanner(type, message) {
    return '<div class="alert-banner ' + escapeHtml(type) + '" role="alert"><span>' + escapeHtml(message) + '</span></div>';
  }

  // =========================================================================
  // Navigation & Shared App Shell
  // =========================================================================
  var BRANCH_NAV = [
    {
      group: 'Tổng quan & Giám sát',
      items: [
        { key: 'branch_dashboard', label: 'Dashboard chi nhánh', href: 'dashboard.html', icon: 'home' },
        { key: 'branch_alerts', label: 'Cảnh báo tồn kho', href: 'alerts.html', icon: 'bell' },
        { key: 'branch_inventory', label: 'Theo dõi tồn kho', href: 'inventory.html', icon: 'box' }
      ]
    },
    {
      group: 'Dữ liệu đầu vào',
      items: [
        { key: 'branch_import_storage', label: 'Import nhập hàng', href: 'import-storage.html', icon: 'upload' },
        { key: 'branch_import_sales', label: 'Import bán hàng', href: 'import-sales.html', icon: 'upload' },
        { key: 'branch_import_history', label: 'Lịch sử import', href: 'import-history.html', icon: 'history' }
      ]
    },
    {
      group: 'Kế hoạch nhập hàng',
      items: [
        { key: 'branch_replenishment', label: 'Đề xuất nhập hàng AI', href: 'replenishment.html', icon: 'sparkles' }
      ]
    }
  ];

  var CHAIN_NAV = [
    {
      group: 'Tổng quan & Tồn kho',
      items: [
        { key: 'chain_dashboard', label: 'Dashboard toàn chuỗi', href: 'dashboard.html', icon: 'home' },
        { key: 'chain_inventory', label: 'Tồn kho toàn chuỗi', href: 'inventory.html', icon: 'box' },
        { key: 'chain_alerts', label: 'Cảnh báo toàn chuỗi', href: 'alerts.html', icon: 'bell' }
      ]
    },
    {
      group: 'Phân tích kinh doanh',
      items: [
        { key: 'chain_revenue', label: 'Doanh thu chuỗi', href: 'revenue.html', icon: 'chart' },
        { key: 'chain_product_revenue', label: 'Theo sản phẩm / nhóm', href: 'product-revenue.html', icon: 'layers' },
        { key: 'chain_sales_performance', label: 'Bán chạy / Bán chậm', href: 'sales-performance.html', icon: 'trend' },
        { key: 'chain_compare_branches', label: 'So sánh chi nhánh', href: 'compare-branches.html', icon: 'compare' },
        { key: 'chain_compare_periods', label: 'So sánh hai giai đoạn', href: 'compare-periods.html', icon: 'calendar' }
      ]
    },
    {
      group: 'AI Dự báo & Đề xuất',
      items: [
        { key: 'chain_forecast', label: 'Dự báo nhu cầu (AI)', href: 'forecast.html', icon: 'sparkles' },
        { key: 'chain_replenishment', label: 'Tạo đề xuất nhập hàng', href: 'replenishment.html', icon: 'clipboard' },
        { key: 'chain_forecast_compare', label: 'Dự báo vs Thực tế', href: 'forecast-compare.html', icon: 'target' },
        { key: 'chain_forecast_history', label: 'Lịch sử dự báo', href: 'forecast-history.html', icon: 'history' },
        { key: 'chain_model_training', label: 'Huấn luyện mô hình AI', href: 'model-training.html', icon: 'cpu' }
      ]
    },
    {
      group: 'Quản trị hệ thống',
      items: [
        { key: 'chain_users', label: 'Tài khoản Chủ chi nhánh', href: 'users.html', icon: 'users' }
      ]
    }
  ];

  function getSvgIcon(name) {
    var icons = {
      home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
      bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
      box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
      upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
      history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
      chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
      layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
      trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
      compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
      calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
      clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
      target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
      cpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/></svg>',
      users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'
    };
    return icons[name] || '';
  }

  function findNavContext(navGroups, pageKey) {
    for (var i = 0; i < navGroups.length; i++) {
      var grp = navGroups[i];
      for (var j = 0; j < grp.items.length; j++) {
        if (grp.items[j].key === pageKey) {
          return { group: grp.group, label: grp.items[j].label };
        }
      }
    }
    return { group: 'Hệ thống', label: '' };
  }

  var LS_BELL_READ_PREFIX = 'smarket_bell_read_';

  function applySidebarCollapsedState() {
    var collapsed = false;
    try {
      collapsed = window.localStorage.getItem(LS_SIDEBAR_COLLAPSED) === '1';
    } catch (e) {
      collapsed = false;
    }
    var collapseBtn = document.getElementById('sidebar-collapse-btn');
    if (collapsed) {
      document.body.classList.add('sidebar-collapsed');
      if (collapseBtn) {
        collapseBtn.innerHTML = '»';
        collapseBtn.title = 'Mở rộng thanh bên';
        collapseBtn.setAttribute('aria-label', 'Mở rộng thanh bên');
      }
    } else {
      document.body.classList.remove('sidebar-collapsed');
      if (collapseBtn) {
        collapseBtn.innerHTML = '«';
        collapseBtn.title = 'Thu gọn thanh bên';
        collapseBtn.setAttribute('aria-label', 'Thu gọn thanh bên');
      }
    }
  }

  function toggleSidebarCollapse() {
    var isCollapsed = document.body.classList.toggle('sidebar-collapsed');
    try {
      window.localStorage.setItem(LS_SIDEBAR_COLLAPSED, isCollapsed ? '1' : '0');
    } catch (e) {
      // Bỏ qua
    }
    var collapseBtn = document.getElementById('sidebar-collapse-btn');
    if (collapseBtn) {
      collapseBtn.innerHTML = isCollapsed ? '»' : '«';
      collapseBtn.title = isCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên';
      collapseBtn.setAttribute('aria-label', isCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên');
    }
  }

  function renderAppShell(opts) {
    var pageKey = opts.pageKey;
    var pageTitle = opts.pageTitle;
    var expectedRole = opts.expectedRole;
    var rootPrefix = opts.rootPrefix || '../../../';

    var user = requireAuth(expectedRole, rootPrefix);
    if (!user) return null;

    applySidebarCollapsedState();

    var isChain = user.role === 'CHAIN_MANAGER';
    var navGroups = isChain ? CHAIN_NAV : BRANCH_NAV;
    var navMeta = findNavContext(navGroups, pageKey);
    var roleBase = isChain ? rootPrefix + 'src/pages/chain/' : rootPrefix + 'src/pages/branch/';
    var scopeLabel = isChain ? 'Toàn chuỗi (4 chi nhánh)' : getBranchName(user.branch_id);
    var roleText = isChain ? 'Quản lý chuỗi' : 'Chủ chi nhánh';

    var bellReadStorageKey = LS_BELL_READ_PREFIX + (isChain ? 'chain' : user.branch_id);
    var currentBellSignature = '';

    var navHtml = navGroups.map(function (grp) {
      var links = grp.items.map(function (it) {
        var activeCls = it.key === pageKey ? ' active' : '';
        return (
          '<li>' +
          '<a class="nav-link' + activeCls + '" href="' + roleBase + it.href + '" title="' + escapeHtml(it.label) + '">' +
          getSvgIcon(it.icon) +
          '<span>' + escapeHtml(it.label) + '</span>' +
          '</a>' +
          '</li>'
        );
      }).join('');
      return '<div><div class="nav-group-label">' + escapeHtml(grp.group) + '</div><ul class="nav-list">' + links + '</ul></div>';
    }).join('');

    var bellItemsHtml = '<div class="bell-item"><div class="bell-item-meta">Đang tải cảnh báo tồn kho...</div></div>';

    var sMarketLogoSvg =
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;">' +
      '<rect x="0.75" y="0.75" width="22.5" height="22.5" rx="5.5" fill="#0C1B48" stroke="#62A7EA" stroke-width="1.5"/>' +
      '<path d="M7 16.5C7 16.5 8 18 12 18C16 18 17 15.8 17 14.5C17 12.2 14.5 11.5 12 11C9.5 10.5 7.5 9.8 7.5 7.8C7.5 6.2 9 5 12 5C15 5 16.2 6.5 16.2 6.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="18" cy="6" r="2.3" fill="#F2EA1E"/>' +
      '</svg>';

    var rootEl = document.getElementById('app-root');
    rootEl.innerHTML =
      '<div class="app-shell">' +
      '<div class="sidebar-backdrop" id="sidebar-backdrop"></div>' +
      '<aside class="sidebar" id="app-sidebar">' +
      '<div class="sidebar-header">' +
      '<a href="' + roleBase + 'dashboard.html" class="sidebar-brand">' +
      '<span class="sidebar-brand-mark">' + sMarketLogoSvg + '</span>' +
      '<span class="sidebar-brand-text">S_MARKET</span>' +
      '</a>' +
      '<button type="button" class="sidebar-collapse-btn" id="sidebar-collapse-btn" title="Thu gọn thanh bên" aria-label="Thu gọn thanh bên">«</button>' +
      '<button type="button" class="sidebar-close-btn" id="sidebar-close-btn" aria-label="Đóng menu">✕</button>' +
      '</div>' +
      '<div class="sidebar-scope-info">' +
      '<div>' + escapeHtml(roleText) + '</div>' +
      '<div class="sidebar-scope-name">' + escapeHtml(scopeLabel) + '</div>' +
      '</div>' +
      '<nav class="sidebar-nav" aria-label="Điều hướng chính">' + navHtml + '</nav>' +
      '</aside>' +
      '<div class="main-wrapper">' +
      '<header class="top-header">' +
      '<div class="header-left">' +
      '<button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Mở menu">☰</button>' +
      '<div class="page-title-block">' +
      '<div class="breadcrumb"><span>S_Market</span><span class="breadcrumb-sep">/</span><span>' + escapeHtml(navMeta.group) + '</span><span class="breadcrumb-sep">/</span><span>' + escapeHtml(pageTitle) + '</span></div>' +
      '<h1 class="page-title">' + escapeHtml(pageTitle) + '</h1>' +
      '</div>' +
      '</div>' +
      '<div class="header-right">' +
      '<button type="button" class="icon-btn" id="theme-toggle-btn"></button>' +
      '<div class="bell-wrapper">' +
      '<button type="button" class="icon-btn" id="bell-toggle-btn" aria-label="Cảnh báo tồn kho" title="Cảnh báo tồn kho">' +
      getSvgIcon('bell').replace('<svg ', '<svg width="16" height="16" ') +
      '<span class="bell-count read-cleared" id="bell-badge">0</span>' +
      '</button>' +
      '<div class="bell-dropdown hidden" id="bell-dropdown">' +
      '<div class="bell-dropdown-header">' +
      '<span id="bell-dropdown-title">Cảnh báo tồn kho (0)</span>' +
      '<button type="button" class="mark-read-btn" id="bell-mark-read-btn" title="Đánh dấu tất cả đã xem">' +
      '✓ Đánh dấu đã xem' +
      '</button>' +
      '</div>' +
      '<div class="bell-dropdown-list" id="bell-dropdown-list">' + bellItemsHtml + '</div>' +
      '<div class="bell-dropdown-footer">' +
      '<a href="' + roleBase + 'alerts.html">Xem tất cả cảnh báo</a>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="user-chip" id="user-profile-btn" role="button" tabindex="0" title="Xem & cập nhật hồ sơ cá nhân" style="cursor:pointer;">' +
      '<div class="user-avatar" id="header-user-avatar">' + escapeHtml(getInitials(user.full_name)) + '</div>' +
      '<div class="user-meta">' +
      '<div class="user-name" id="header-user-name">' + escapeHtml(user.full_name) + '</div>' +
      '<div class="user-role">' + escapeHtml(roleText) + '</div>' +
      '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="logout-btn">Đăng xuất</button>' +
      '</div>' +
      '</header>' +
      '<main class="main-content" id="page-content"></main>' +
      '</div>' +
      '</div>';

    applyTheme(getPreferredTheme());

    var sidebar = document.getElementById('app-sidebar');
    var backdrop = document.getElementById('sidebar-backdrop');
    document.getElementById('mobile-menu-btn').addEventListener('click', function () {
      sidebar.classList.add('open');
      backdrop.classList.add('open');
    });
    function closeMobileDrawer() {
      sidebar.classList.remove('open');
      backdrop.classList.remove('open');
    }
    document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileDrawer);
    backdrop.addEventListener('click', closeMobileDrawer);

    document.getElementById('sidebar-collapse-btn').addEventListener('click', toggleSidebarCollapse);
    applySidebarCollapsedState();

    document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);

    var bellBtn = document.getElementById('bell-toggle-btn');
    var bellDropdown = document.getElementById('bell-dropdown');
    var bellBadge = document.getElementById('bell-badge');
    var bellTitle = document.getElementById('bell-dropdown-title');
    var bellListEl = document.getElementById('bell-dropdown-list');
    var markReadBtn = document.getElementById('bell-mark-read-btn');
    var latestBellKeys = [];
    var latestBellTodayKey = '';
    var latestBellTotalCount = 0;

    function getBellTodayKey() {
      var now = new Date();
      return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    }

    function readBellSeenState(todayKey) {
      try {
        var raw = window.localStorage.getItem(bellReadStorageKey);
        if (!raw) return { date: todayKey, seen: [] };
        var parsed = JSON.parse(raw);
        if (!parsed || parsed.date !== todayKey || !Array.isArray(parsed.seen)) {
          return { date: todayKey, seen: [] };
        }
        return parsed;
      } catch (_e) {
        return { date: todayKey, seen: [] };
      }
    }

    function writeBellSeenState(todayKey, seenArr) {
      try {
        window.localStorage.setItem(bellReadStorageKey, JSON.stringify({ date: todayKey, seen: seenArr }));
      } catch (_e) { }
    }

    async function refreshBellNotifications() {
      var token = getApiToken();
      if (!token) return;
      try {
        var endpoint = isChain ? '/inventory/chain/alerts' : '/inventory/branch/alerts';
        var resp = await fetch(API_BASE_URL + endpoint, {
          headers: { 'Accept': 'application/json', 'Authorization': 'Bearer ' + token }
        });
        if (!resp.ok) return;
        var json = await resp.json().catch(function () { return null; });
        if (!json) return;

        var lowList = json.low_stock_products || [];
        var expList = (json.expired_batches || []).concat(json.expiring_batches || []);
        var allItems = [];

        expList.forEach(function (a) {
          var d = Number(a.days_until_expiry);
          var statusLbl = d < 0 ? ('Quá hạn ' + Math.abs(d) + ' ngày') : ('Còn ' + d + ' ngày');
          allItems.push({
            key: 'EXP:' + a.id,
            title: (d < 0 ? 'Đã hết hạn: ' : 'Sắp hết hạn: ') + a.product_name,
            meta: (isChain && a.branch_name ? a.branch_name + ' · ' : '') + 'Lô ' + a.batch_code + ' · ' + statusLbl
          });
        });

        lowList.forEach(function (a) {
          allItems.push({
            key: 'LOW:' + (a.branch_id || '') + ':' + a.product_id,
            title: 'Tồn thấp: ' + a.product_name,
            meta: (isChain && a.branch_name ? a.branch_name + ' · ' : '') + 'Còn ' + formatNumber(a.current_stock) + ' / Tối thiểu ' + formatNumber(a.min_stock)
          });
        });

        var todayKey = getBellTodayKey();
        var currentKeyMap = {};
        allItems.forEach(function (it) { currentKeyMap[it.key] = true; });

        var seenState = readBellSeenState(todayKey);
        // Dọn các key không còn cảnh báo nữa để nếu tái phát sau này sẽ báo mới lại
        var prunedSeen = seenState.seen.filter(function (k) { return !!currentKeyMap[k]; });
        if (prunedSeen.length !== seenState.seen.length) {
          writeBellSeenState(todayKey, prunedSeen);
        }
        var seenMap = {};
        prunedSeen.forEach(function (k) { seenMap[k] = true; });

        var unreadItems = allItems.filter(function (it) { return !seenMap[it.key]; });
        latestBellKeys = allItems.map(function (it) { return it.key; });
        latestBellTodayKey = todayKey;
        latestBellTotalCount = allItems.length;

        if (bellBadge) {
          bellBadge.textContent = String(unreadItems.length);
          if (unreadItems.length === 0) {
            bellBadge.classList.add('read-cleared');
          } else {
            bellBadge.classList.remove('read-cleared');
          }
        }
        if (bellTitle) {
          bellTitle.textContent = unreadItems.length > 0
            ? ('Cảnh báo mới (' + unreadItems.length + ')')
            : ('Cảnh báo tồn kho (' + allItems.length + ')');
        }
        if (bellListEl) {
          if (unreadItems.length > 0) {
            bellListEl.innerHTML = unreadItems.slice(0, 6).map(function (it) {
              return '<div class="bell-item"><div class="bell-item-title">' + escapeHtml(it.title) + '</div><div class="bell-item-meta">' + escapeHtml(it.meta) + '</div></div>';
            }).join('');
          } else if (allItems.length > 0) {
            bellListEl.innerHTML = '<div class="bell-item"><div class="bell-item-meta">Bạn đã xem tất cả ' + allItems.length + ' cảnh báo hiện tại.</div></div>';
          } else {
            bellListEl.innerHTML = '<div class="bell-item"><div class="bell-item-meta">Không có cảnh báo tồn kho mới.</div></div>';
          }
        }
      } catch (_err) {
        // Bỏ qua lỗi mạng tạm thời cho chuông thông báo
      }
    }

    window.SMarketApp.refreshBellNotifications = refreshBellNotifications;
    refreshBellNotifications();

    bellBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      bellDropdown.classList.toggle('hidden');
    });

    if (markReadBtn) {
      markReadBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var todayKey = latestBellTodayKey || getBellTodayKey();
        writeBellSeenState(todayKey, latestBellKeys.slice());
        if (bellBadge) {
          bellBadge.textContent = '0';
          bellBadge.classList.add('read-cleared');
        }
        if (bellTitle) {
          bellTitle.textContent = 'Cảnh báo tồn kho (' + latestBellTotalCount + ')';
        }
        if (bellListEl) {
          bellListEl.innerHTML = latestBellTotalCount > 0
            ? '<div class="bell-item"><div class="bell-item-meta">Bạn đã xem tất cả ' + latestBellTotalCount + ' cảnh báo hiện tại.</div></div>'
            : '<div class="bell-item"><div class="bell-item-meta">Không có cảnh báo tồn kho mới.</div></div>';
        }
        showToast('Đã đánh dấu đã xem các cảnh báo hiện tại.', 'success');
        bellDropdown.classList.add('hidden');
      });
    }

    document.addEventListener('click', function (e) {
      if (!bellDropdown.contains(e.target) && !bellBtn.contains(e.target)) {
        bellDropdown.classList.add('hidden');
      }
    });

    async function openProfileModal() {
      var token = getApiToken();
      var profile = Object.assign({}, user);
      if (token) {
        try {
          var meResp = await fetch(API_BASE_URL + '/auth/me', {
            headers: { 'Accept': 'application/json', 'Authorization': 'Bearer ' + token }
          });
          var meJson = await meResp.json().catch(function () { return null; });
          if (meResp.ok && meJson && meJson.data && meJson.data.user) {
            profile = meJson.data.user;
          }
        } catch (_e) { }
      }

      var scopeText = profile.role === 'CHAIN_MANAGER'
        ? 'Quản lý chuỗi (Toàn hệ thống)'
        : ('Chủ chi nhánh · ' + ((profile.branch && profile.branch.name) ? profile.branch.name : getBranchName(profile.branch_id)));

      showModal({
        title: 'Hồ sơ cá nhân',
        bodyHtml:
          '<div id="prof-error"></div>' +
          '<div class="kv-grid mb-16">' +
            '<div><div class="kv-item-label">Tên đăng nhập</div><div class="kv-item-value num">' + escapeHtml(profile.username || '') + '</div></div>' +
            '<div><div class="kv-item-label">Vai trò &amp; Phạm vi</div><div class="kv-item-value">' + escapeHtml(scopeText) + '</div></div>' +
          '</div>' +
          '<div class="form-group mb-16"><label class="form-label" for="prof-fullname">Họ và tên *</label><input type="text" class="form-control" id="prof-fullname" value="' + escapeHtml(profile.full_name || '') + '"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="prof-email">Email</label><input type="email" class="form-control" id="prof-email" value="' + escapeHtml(profile.email || '') + '" placeholder="email@smarket.vn"></div>' +
          '<div class="form-group mb-16"><label class="form-label" for="prof-phone">Số điện thoại</label><input type="text" class="form-control" id="prof-phone" value="' + escapeHtml(profile.phone || '') + '" placeholder="0901234567"></div>' +
          '<div style="border-top:1px solid var(--border-color);padding-top:14px;margin-top:8px;">' +
            '<div style="font-size:13px;font-weight:600;margin-bottom:10px;color:var(--text-primary);">Đổi mật khẩu (để trống nếu không đổi)</div>' +
            '<div class="form-group mb-16"><label class="form-label" for="prof-curr-pass">Mật khẩu hiện tại</label><input type="password" class="form-control" id="prof-curr-pass" placeholder="Nhập mật khẩu hiện tại"></div>' +
            '<div class="form-group"><label class="form-label" for="prof-new-pass">Mật khẩu mới (tối thiểu 6 ký tự)</label><input type="password" class="form-control" id="prof-new-pass" placeholder="Nhập mật khẩu mới"></div>' +
          '</div>',
        footerHtml:
          '<button type="button" class="btn btn-secondary" id="prof-cancel">Hủy</button>' +
          '<button type="button" class="btn btn-primary" id="prof-save">Lưu thay đổi</button>',
        onMount: function () {
          document.getElementById('prof-cancel').addEventListener('click', closeModal);
          document.getElementById('prof-save').addEventListener('click', async function () {
            var errEl = document.getElementById('prof-error');
            var saveBtn = document.getElementById('prof-save');
            var fullName = document.getElementById('prof-fullname').value.trim();
            var email = document.getElementById('prof-email').value.trim();
            var phone = document.getElementById('prof-phone').value.trim();
            var currPass = document.getElementById('prof-curr-pass').value;
            var newPass = document.getElementById('prof-new-pass').value;

            if (!fullName) {
              errEl.innerHTML = renderAlertBanner('error', 'Vui lòng nhập họ và tên.');
              return;
            }
            if (newPass && newPass.length < 6) {
              errEl.innerHTML = renderAlertBanner('error', 'Mật khẩu mới phải có ít nhất 6 ký tự.');
              return;
            }
            if (newPass && !currPass) {
              errEl.innerHTML = renderAlertBanner('error', 'Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu.');
              return;
            }
            errEl.innerHTML = '';
            saveBtn.disabled = true;
            saveBtn.textContent = 'Đang lưu...';

            try {
              var payload = { full_name: fullName, email: email || null, phone: phone || null };
              if (newPass) {
                payload.current_password = currPass;
                payload.new_password = newPass;
              }
              var resp = await fetch(API_BASE_URL + '/auth/profile', {
                method: 'PATCH',
                headers: {
                  'Accept': 'application/json',
                  'Content-Type': 'application/json',
                  'Authorization': 'Bearer ' + getApiToken()
                },
                body: JSON.stringify(payload)
              });
              var json = await resp.json().catch(function () { return null; });
              if (!resp.ok) {
                errEl.innerHTML = renderAlertBanner('error', (json && json.message) ? json.message : 'Không thể cập nhật hồ sơ.');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Lưu thay đổi';
                return;
              }
              var updatedUser = (json && json.data && json.data.user) ? json.data.user : Object.assign({}, user, payload);
              user.full_name = updatedUser.full_name;
              user.email = updatedUser.email;
              user.phone = updatedUser.phone;
              try {
                var sess = getSession() || {};
                sess.user = Object.assign({}, sess.user || {}, updatedUser);
                window.localStorage.setItem(LS_SESSION, JSON.stringify(sess));
              } catch (_e) { }
              var nameEl = document.getElementById('header-user-name');
              var avatarEl = document.getElementById('header-user-avatar');
              if (nameEl) nameEl.textContent = updatedUser.full_name;
              if (avatarEl) avatarEl.textContent = getInitials(updatedUser.full_name);
              closeModal();
              showToast('Đã cập nhật hồ sơ cá nhân thành công.', 'success');
            } catch (_err) {
              errEl.innerHTML = renderAlertBanner('error', 'Lỗi kết nối máy chủ khi cập nhật hồ sơ.');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Lưu thay đổi';
            }
          });
        }
      });
    }

    var profileBtn = document.getElementById('user-profile-btn');
    if (profileBtn) {
      profileBtn.addEventListener('click', openProfileModal);
    }

    document.getElementById('logout-btn').addEventListener('click', function () {
      chonDangXuat(rootPrefix);
    });

    return {
      user: user,
      container: document.getElementById('page-content')
    };
  }

  applyTheme(getPreferredTheme());

  window.SMarketApp = {
    getPreferredTheme: getPreferredTheme,
    applyTheme: applyTheme,
    toggleTheme: toggleTheme,
    getChartColors: getChartColors,
    renderChart: renderChart,
    destroyChart: destroyChart,
    getApiToken: getApiToken,
    getSession: getSession,
    dangNhap: dangNhap,
    truyCapDangNhap: truyCapDangNhap,
    huyDangNhap: huyDangNhap,
    login: login,
    dangXuat: dangXuat,
    chonDangXuat: chonDangXuat,
    clearSession: clearSession,
    API_BASE_URL: API_BASE_URL,
    getDashboardPath: getDashboardPath,
    requireAuth: requireAuth,
    renderAppShell: renderAppShell,
    escapeHtml: escapeHtml,
    formatNumber: formatNumber,
    formatDecimal: formatDecimal,
    formatVND: formatVND,
    formatDate: formatDate,
    getBranchName: getBranchName,
    getBranchAddress: getBranchAddress,
    getCategoryName: getCategoryName,
    getProductById: getProductById,
    paginateList: paginateList,
    renderPagination: renderPagination,
    bindPagination: bindPagination,
    filterSales: filterSales,
    summarizeSales: summarizeSales,
    getInventoryAlerts: getInventoryAlerts,
    refreshBellNotifications: function () {},
    showToast: showToast,
    showModal: showModal,
    closeModal: closeModal,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    showConfirm: showConfirm,
    renderEmptyState: renderEmptyState,
    renderAlertBanner: renderAlertBanner
  };
})(window, document);

/* ============================================================
   BảoHành Pro — ứng dụng quản lý bảo hành & sửa chữa
   Vanilla JS · localStorage · không cần build
   ============================================================ */
(function () {
  'use strict';

  const { Store, Utils: U, Auth, Charts, STATUS, PRIORITY, CATEGORIES, PART_CATEGORIES, SERVICE_CATEGORIES, PAYMENT_METHODS, APPOINTMENT_TYPES, APPOINTMENT_STATUS, PURCHASE_STATUS, STAFF } = window.BH;
  let state = Store.load();

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const PAGE_META = {
    dashboard: { section: 'Vận hành', title: 'Tổng quan' },
    tickets: { section: 'Vận hành', title: 'Phiếu sửa chữa' },
    board: { section: 'Vận hành', title: 'Bảng công việc' },
    appointments: { section: 'Vận hành', title: 'Lịch hẹn' },
    customers: { section: 'Danh mục', title: 'Khách hàng' },
    devices: { section: 'Danh mục', title: 'Thiết bị' },
    inventory: { section: 'Danh mục', title: 'Kho linh kiện' },
    services: { section: 'Danh mục', title: 'Bảng giá dịch vụ' },
    suppliers: { section: 'Danh mục', title: 'Nhà cung cấp' },
    invoices: { section: 'Tài chính & bảo hành', title: 'Hóa đơn' },
    warranties: { section: 'Tài chính & bảo hành', title: 'Phiếu bảo hành' },
    reports: { section: 'Phân tích', title: 'Báo cáo' },
    activity: { section: 'Phân tích', title: 'Nhật ký hoạt động' },
    settings: { section: 'Hệ thống', title: 'Cài đặt' }
  };

  const STATUS_COLORS = {
    received: 'var(--chart-2)',
    diagnosing: 'var(--chart-5)',
    repairing: 'var(--chart-6)',
    waiting_parts: 'var(--accent)',
    completed: 'var(--chart-4)',
    delivered: 'var(--chart-7)',
    cancelled: 'var(--danger)'
  };

  const MOVEMENT_TYPES = {
    in: { label: 'Nhập kho', tone: 'green' },
    out: { label: 'Xuất kho', tone: 'red' },
    return: { label: 'Hoàn kho', tone: 'blue' },
    adjust: { label: 'Điều chỉnh', tone: 'amber' }
  };

  const UI = {
    page: 'dashboard',
    ticket: { q: '', status: 'all', priority: 'all' },
    customer: { q: '', devices: 'all' },
    device: { q: '', warranty: 'all' },
    part: { q: '', stock: 'all' },
    service: { q: '', category: 'all', active: 'all' },
    supplier: { q: '' },
    invoice: { q: '', status: 'all' },
    certificate: { q: '', status: 'all' },
    appointment: { q: '', status: 'all', type: 'all' },
    activity: { q: '', action: 'all', entity: 'all' },
    board: { q: '', technician: 'all' },
    modalOpen: false,
    lastFocus: null,
    confirmAction: null,
    dashData: null,
    reportData: null,
    alerts: [],
    paletteItems: [],
    paletteIndex: 0,
    paletteOpen: false,
    paletteQuery: '',
    csvImport: null,
    pg: {
      ticket: { page: 1, size: 10 },
      customer: { page: 1, size: 10 },
      device: { page: 1, size: 10 },
      part: { page: 1, size: 10 },
      service: { page: 1, size: 10 },
      invoice: { page: 1, size: 10 },
      certificate: { page: 1, size: 10 },
      appointment: { page: 1, size: 10 },
      activity: { page: 1, size: 20 },
      supplier: { page: 1, size: 10 },
      purchase: { page: 1, size: 10 }
    },
    movement: { q: '', type: 'all', partId: '' }
  };

  /* ------------------------------------------------------------
     Boot & auth
     ------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', boot);

  function boot() {
    applyTheme();
    bindEvents();
    if (Auth.current()) {
      showApp();
    } else {
      showAuth();
    }
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if ((state.settings.theme || 'system') === 'system') applyTheme();
    });
  }

  function showAuth() {
    $('#app-shell').hidden = true;
    $('#auth-screen').hidden = false;
    document.title = 'Đăng nhập · BảoHành Pro';
    renderAuthStats();
    setTimeout(() => { const el = $('#login-username'); if (el) el.focus(); }, 40);
  }

  function showApp() {
    $('#auth-screen').hidden = true;
    $('#app-shell').hidden = false;
    paintUser(Auth.current() || Auth.DEMO);
    refreshChrome();
    navigate(pageFromHash(), { replace: true });
  }

  function handleLogin() {
    const err = $('#login-error');
    const password = $('#login-password');
    const username = $('#login-username').value;
    const session = Auth.login(username, password.value, $('#login-remember').checked);
    if (!session) {
      if (err) {
        err.textContent = 'Tên đăng nhập hoặc mật khẩu không đúng. Dùng admin / admin123 để đăng nhập bản demo.';
        err.hidden = false;
      }
      password.setAttribute('aria-invalid', 'true');
      password.focus();
      password.select();
      return;
    }
    if (err) err.hidden = true;
    password.removeAttribute('aria-invalid');
    showApp();
    toast('Chào ' + session.name + ', chúc bạn một ngày làm việc hiệu quả.', 'success', 'Đăng nhập thành công');
  }

  function logout() {
    Auth.logout();
    closeModal(true);
    closeDropdowns();
    closeSidebar();
    showAuth();
    toast('Bạn đã đăng xuất khỏi hệ thống.', 'info');
  }

  function renderAuthStats() {
    const el = $('#auth-stats');
    if (!el) return;
    const active = state.tickets.filter(isActive).length;
    const delivered = state.tickets.filter((t) => t.status === 'delivered').length;
    const waiting = state.tickets.filter((t) => t.status === 'waiting_parts').length;
    el.innerHTML = [
      ['Đang xử lý', active],
      ['Đã giao máy', delivered],
      ['Chờ linh kiện', waiting]
    ].map(([label, value]) => `<div class="auth-stat"><strong>${value}</strong><span>${U.esc(label)}</span></div>`).join('');
  }

  function paintUser(user) {
    const u = user || Auth.DEMO;
    const set = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
    set('#side-avatar', u.initials);
    set('#topbar-avatar', u.initials);
    set('#side-user-name', u.name);
    set('#side-user-role', u.role);
    set('#topbar-user-name', u.name);
    set('#topbar-user-role', u.role);
    set('#user-menu-name', u.name);
    set('#user-menu-role', u.role);
  }

  /* ------------------------------------------------------------
     Theme
     ------------------------------------------------------------ */
  function resolveTheme() {
    const pref = state.settings.theme || 'system';
    if (pref === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return pref === 'dark' ? 'dark' : 'light';
  }

  function applyTheme() {
    const resolved = resolveTheme();
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0b1220' : '#f4f7fb');
  }

  function toggleTheme() {
    state.settings.theme = resolveTheme() === 'dark' ? 'light' : 'dark';
    Store.save();
    applyTheme();
    toast('Đã chuyển sang chế độ ' + (state.settings.theme === 'dark' ? 'tối' : 'sáng') + '.', 'info');
    if (UI.page === 'settings') renderPage({ focus: false, scroll: false });
  }

  /* ------------------------------------------------------------
     Routing
     ------------------------------------------------------------ */
  const PAGES = {
    dashboard: pageDashboard,
    tickets: pageTickets,
    board: pageBoard,
    appointments: pageAppointments,
    customers: pageCustomers,
    devices: pageDevices,
    inventory: pageInventory,
    services: pageServices,
    suppliers: pageSuppliers,
    invoices: pageInvoices,
    warranties: pageWarranties,
    reports: pageReports,
    activity: pageActivity,
    settings: pageSettings
  };

  function pageFromHash() {
    const raw = String(location.hash || '').replace(/^#\/?/, '').trim();
    return PAGES[raw] ? raw : 'dashboard';
  }

  function navigate(page, opts) {
    const target = PAGES[page] ? page : 'dashboard';
    const hash = '#/' + target;
    const o = opts || {};
    if (o.replace) {
      history.replaceState(null, '', hash);
      route(target);
    } else if (location.hash === hash) {
      route(target);
    } else {
      location.hash = hash;
    }
  }

  function route(page) {
    UI.page = PAGES[page] ? page : 'dashboard';
    updateNav();
    closeSidebar();
    closeDropdowns();
    renderPage({ focus: true, scroll: true });
    refreshChrome();
  }

  function renderPage(opts) {
    const o = opts || {};
    const root = $('#page-root');
    if (!root) return;
    const render = PAGES[UI.page] || pageDashboard;
    root.innerHTML = render();
    if (UI.page === 'dashboard') mountDashboardCharts();
    if (UI.page === 'reports') mountReportCharts();
    root.classList.remove('page-enter');
    if (o.animate !== false) {
      void root.offsetWidth;
      root.classList.add('page-enter');
    }
    if (o.focus) root.focus({ preventScroll: true });
    if (o.scroll) window.scrollTo(0, 0);
  }

  function updateNav() {
    const meta = PAGE_META[UI.page] || PAGE_META.dashboard;
    const section = $('#crumb-section');
    const page = $('#crumb-page');
    if (section) section.textContent = meta.section;
    if (page) page.textContent = meta.title;
    document.title = meta.title + ' · BảoHành Pro';
    $$('[data-nav]').forEach((link) => {
      const active = link.dataset.nav === UI.page;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function refreshChrome() {
    const active = state.tickets.filter(isActive).length;
    const low = state.parts.filter((p) => Number(p.stock) <= Number(p.minStock)).length;
    const alerts = getAlerts();
    const todayAppts = (state.appointments || []).filter((a) => a.status === 'scheduled' && U.daysUntil(a.at) === 0).length;
    const openInvoices = (state.invoices || []).filter((inv) => Store.invoiceTotals(inv).balance > 0).length;
    const expiringCerts = (state.certificates || []).filter((c) => Store.certificateStatus(c).status === 'expiring').length;

    const navTicket = $('#nav-ticket-count');
    if (navTicket) {
      navTicket.textContent = active;
      navTicket.hidden = active === 0;
    }
    const navStock = $('#nav-stock-count');
    if (navStock) {
      navStock.textContent = low;
      navStock.hidden = low === 0;
    }
    const navAppt = $('#nav-appt-count');
    if (navAppt) {
      navAppt.textContent = todayAppts;
      navAppt.hidden = todayAppts === 0;
    }
    const navInvoice = $('#nav-invoice-count');
    if (navInvoice) {
      navInvoice.textContent = openInvoices;
      navInvoice.hidden = openInvoices === 0;
    }
    const navCert = $('#nav-cert-count');
    if (navCert) {
      navCert.textContent = expiringCerts;
      navCert.hidden = expiringCerts === 0;
    }
    const notif = $('#notif-count');
    if (notif) {
      notif.textContent = alerts.length;
      notif.hidden = alerts.length === 0;
    }
    const notifBtn = $('#notif-btn');
    if (notifBtn) notifBtn.setAttribute('aria-label', 'Thông báo' + (alerts.length ? ' (' + alerts.length + ')' : ''));
  }

  function openSidebar() {
    const sidebar = $('#sidebar');
    const overlay = $('#sidebar-overlay');
    const btn = $('.topbar__menu');
    if (!sidebar) return;
    sidebar.classList.add('is-open');
    if (overlay) overlay.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    const first = $('#sidebar .nav-link');
    if (first) first.focus({ preventScroll: true });
  }

  function closeSidebar() {
    const sidebar = $('#sidebar');
    const overlay = $('#sidebar-overlay');
    const btn = $('.topbar__menu');
    if (sidebar) sidebar.classList.remove('is-open');
    if (overlay) overlay.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function closeDropdowns() {
    ['#notif-panel', '#user-menu'].forEach((sel) => {
      const el = $(sel);
      if (el) el.hidden = true;
    });
    const notifBtn = $('#notif-btn');
    const userBtn = $('.topbar__user');
    if (notifBtn) notifBtn.setAttribute('aria-expanded', 'false');
    if (userBtn) userBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleDropdown(panelId, buttonId) {
    const panel = $('#' + panelId);
    const btn = $('#' + buttonId);
    if (!panel) return;
    const willOpen = panel.hidden;
    closeDropdowns();
    if (willOpen) {
      if (panelId === 'notif-panel') renderNotifPanel();
      panel.hidden = false;
      if (btn) btn.setAttribute('aria-expanded', 'true');
    }
  }

  /* ------------------------------------------------------------
     Small render helpers
     ------------------------------------------------------------ */
  function icon(name, cls) {
    return `<svg class="icon ${cls || ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
  }

  function badge(label, tone, dot) {
    return `<span class="badge badge--${tone}">${dot === false ? '' : '<span class="dot"></span>'}${U.esc(label)}</span>`;
  }

  function statusBadge(status) {
    const s = STATUS[status] || STATUS.received;
    return badge(s.label, s.tone);
  }

  function priorityBadge(priority) {
    const p = PRIORITY[priority] || PRIORITY.normal;
    return `<span class="badge badge--${p.tone} badge--plain">${U.esc(p.label)}</span>`;
  }

  function avatar(name, cls) {
    return `<span class="avatar ${U.avatarClass(name)} ${cls || ''}">${U.esc(U.initials(name))}</span>`;
  }

  function isActive(ticket) {
    return ['received', 'diagnosing', 'repairing', 'waiting_parts'].indexOf(ticket.status) >= 0;
  }

  function isPaid(ticket) {
    return ticket.status === 'completed' || ticket.status === 'delivered';
  }

  function isOverdue(ticket) {
    return isActive(ticket) && U.daysUntil(ticket.dueAt) < 0;
  }

  function customerOf(id) {
    return state.customers.find((c) => c.id === id) || null;
  }

  function deviceOf(id) {
    return state.devices.find((d) => d.id === id) || null;
  }

  function deviceLabel(device) {
    if (!device) return 'Thiết bị đã xóa';
    return [device.brand, device.model].filter(Boolean).join(' ');
  }

  function customerName(id) {
    const c = customerOf(id);
    return c ? c.name : 'Khách hàng đã xóa';
  }

  function pageHead(title, sub, actions) {
    return `<div class="page-head">
      <div>
        <h1 class="page-head__title">${U.esc(title)}</h1>
        <p class="page-head__sub">${sub || ''}</p>
      </div>
      <div class="page-actions">${actions || ''}</div>
    </div>`;
  }

  function emptyState(iconName, title, text, action) {
    return `<div class="empty">
      <span class="empty__icon">${icon(iconName)}</span>
      <p class="empty__title">${U.esc(title)}</p>
      <p class="empty__text">${U.esc(text || '')}</p>
      ${action || ''}
    </div>`;
  }

  function dueCell(ticket) {
    if (!isActive(ticket)) {
      return `<span class="muted">${U.fmtDate(ticket.dueAt)}</span>`;
    }
    const days = U.daysUntil(ticket.dueAt);
    if (days < 0) {
      return `<span class="strong text-danger">${U.fmtDate(ticket.dueAt)}</span><div class="cell-sub text-danger">Quá hạn ${Math.abs(days)} ngày</div>`;
    }
    return `<span class="strong">${U.fmtDate(ticket.dueAt)}</span><div class="cell-sub">${U.relativeDay(ticket.dueAt)}</div>`;
  }

  function costCell(ticket) {
    if (ticket.finalCost > 0) return `<span class="strong num">${U.fmtMoney(ticket.finalCost)}</span>`;
    if (ticket.estimatedCost > 0) return `<span class="muted num">~ ${U.fmtMoney(ticket.estimatedCost)}</span>`;
    return '<span class="faint">—</span>';
  }

  function countBy(list, keyFn) {
    return list.reduce((map, item) => {
      const key = keyFn(item);
      map[key] = (map[key] || 0) + 1;
      return map;
    }, {});
  }

  function lastMonths(n) {
    const out = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ key: U.monthKey(d), label: U.monthLabel(d), date: d });
    }
    return out;
  }

  function revenueInMonth(key) {
    return state.tickets
      .filter((t) => isPaid(t) && U.monthKey(t.completedAt) === key)
      .reduce((sum, t) => sum + (Number(t.finalCost) || 0), 0);
  }

  function pctChange(current, previous) {
    if (!previous) return null;
    return Math.round(((current - previous) / previous) * 100);
  }

  /* ------------------------------------------------------------
     Shared page helpers
     ------------------------------------------------------------ */
  const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };

  function norm(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  function matches(value, query) {
    return norm(value).indexOf(query) >= 0;
  }

  function optionList(items, selected) {
    return items.map((item) => {
      const value = Array.isArray(item) ? item[0] : item;
      const label = Array.isArray(item) ? item[1] : item;
      return `<option value="${U.esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${U.esc(label)}</option>`;
    }).join('');
  }

  function ticketSort(a, b) {
    const aActive = isActive(a) ? 0 : 1;
    const bActive = isActive(b) ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    if (aActive === 0) {
      const overdue = Number(isOverdue(b)) - Number(isOverdue(a));
      if (overdue) return overdue;
      const priority = (PRIORITY_RANK[a.priority] || 2) - (PRIORITY_RANK[b.priority] || 2);
      if (priority) return priority;
      return (U.parseDate(a.dueAt) || 0) - (U.parseDate(b.dueAt) || 0);
    }
    return (U.parseDate(b.receivedAt) || 0) - (U.parseDate(a.receivedAt) || 0);
  }

  function filteredTickets() {
    const q = norm(UI.ticket.q);
    return state.tickets.filter((t) => {
      if (UI.ticket.status !== 'all' && t.status !== UI.ticket.status) return false;
      if (UI.ticket.priority !== 'all' && t.priority !== UI.ticket.priority) return false;
      if (!q) return true;
      const customer = customerOf(t.customerId);
      const device = deviceOf(t.deviceId);
      return matches([t.id, t.issue, t.diagnosis, t.technician, customer ? customer.name : '', customer ? customer.phone : '', device ? deviceLabel(device) : '', device ? device.serial : ''].join(' '), q);
    }).sort(ticketSort);
  }

  function filteredCustomers() {
    const q = norm(UI.customer.q);
    return state.customers.filter((c) => {
      const count = Store.devicesOf(c.id).length;
      if (UI.customer.devices === 'with' && count === 0) return false;
      if (UI.customer.devices === 'none' && count > 0) return false;
      if (!q) return true;
      return matches([c.id, c.name, c.phone, c.email, c.address].join(' '), q);
    }).sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
  }

  function totalSpent(customerId) {
    return state.tickets
      .filter((t) => t.customerId === customerId && isPaid(t))
      .reduce((sum, t) => sum + (Number(t.finalCost) || 0), 0);
  }

  function partsCost(ticket) {
    return (ticket && Array.isArray(ticket.parts) ? ticket.parts : [])
      .reduce((sum, p) => sum + ((Number(p.qty) || 0) * (Number(p.unitCost) || 0)), 0);
  }

  function recordMovement(part, type, qty, before, after, note, ticketId) {
    if (!part || !qty) return null;
    if (!Array.isArray(state.movements)) state.movements = [];
    const movement = Store.mkMovement({
      id: Store.nextId('movement'),
      partId: part.id,
      partName: part.name,
      sku: part.sku,
      type,
      qty,
      before,
      after,
      note: note || '',
      ticketId: ticketId || ''
    });
    state.movements.push(movement);
    return movement;
  }

  /* ------------------------------------------------------------
     Activity log & shared entity helpers
     ------------------------------------------------------------ */
  function logActivity(action, entity, entityId, summary) {
    if (!Array.isArray(state.activity)) state.activity = [];
    const user = Auth.current() || Auth.DEMO;
    state.activity.unshift(Store.mkActivity({
      id: Store.nextId('activity'),
      actor: user.name,
      action,
      entity,
      entityId: entityId || '',
      summary
    }));
    if (state.activity.length > 800) state.activity.length = 800;
  }

  function ticketServicesCost(ticket) {
    return (ticket && Array.isArray(ticket.services) ? ticket.services : [])
      .reduce((sum, s) => sum + ((Number(s.qty) || 0) * (Number(s.unitPrice) || 0)), 0);
  }

  function ticketQuote(ticket) {
    return partsCost(ticket) + ticketServicesCost(ticket);
  }

  function serviceById(id) { return (state.services || []).find((s) => s.id === id) || null; }
  function supplierById(id) { return (state.suppliers || []).find((s) => s.id === id) || null; }
  function invoiceById(id) { return (state.invoices || []).find((i) => i.id === id) || null; }
  function invoiceOfTicket(ticketId) { return (state.invoices || []).find((i) => i.ticketId === ticketId) || null; }
  function certificateById(id) { return (state.certificates || []).find((c) => c.id === id) || null; }
  function certificatesOfTicket(ticketId) { return (state.certificates || []).filter((c) => c.ticketId === ticketId); }
  function appointmentById(id) { return (state.appointments || []).find((a) => a.id === id) || null; }
  function purchaseById(id) { return (state.purchases || []).find((p) => p.id === id) || null; }

  function invoiceTone(inv) {
    const t = Store.invoiceTotals(inv);
    if (t.balance <= 0) return 'green';
    if (t.paid > 0) return 'amber';
    return 'red';
  }

  function invoiceLabel(inv) {
    const t = Store.invoiceTotals(inv);
    if (t.balance <= 0) return 'Đã thanh toán';
    if (t.paid > 0) return 'Thanh toán một phần';
    return 'Chưa thanh toán';
  }

  function invoiceOverdue(inv) {
    const t = Store.invoiceTotals(inv);
    return t.balance > 0 && U.daysUntil(inv.dueAt) < 0;
  }

  function certTone(cert) {
    return Store.certificateStatus(cert).tone;
  }

  function appointmentTone(appt) {
    if (appt.status === 'done') return 'green';
    if (appt.status === 'cancelled') return 'slate';
    if (U.daysUntil(appt.at) < 0) return 'red';
    if (U.daysUntil(appt.at) === 0) return 'amber';
    return 'blue';
  }

  function paymentMethodBadge(method) {
    const meta = PAYMENT_METHODS[method] || PAYMENT_METHODS.cash;
    return badge(meta.label, meta.tone, false);
  }

  function customerOptionList(selected) {
    return state.customers.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((c) => `<option value="${U.esc(c.id)}"${c.id === selected ? ' selected' : ''}>${U.esc(c.name)} · ${U.esc(c.phone)}</option>`).join('');
  }

  function ticketOptionList(selected, filter) {
    const list = state.tickets.filter((t) => (filter ? filter(t) : true)).slice().sort((a, b) => (U.parseDate(b.receivedAt) || 0) - (U.parseDate(a.receivedAt) || 0));
    return '<option value="">Không gắn phiếu</option>' + list.map((t) => {
      const customer = customerOf(t.customerId);
      const device = deviceOf(t.deviceId);
      return `<option value="${U.esc(t.id)}"${t.id === selected ? ' selected' : ''}>${U.esc(t.id)} · ${U.esc(customer ? customer.name : 'Khách đã xóa')} · ${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')}</option>`;
    }).join('');
  }

  function supplierOptions(selected) {
    return state.suppliers.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((s) => `<option value="${U.esc(s.id)}"${s.id === selected ? ' selected' : ''}>${U.esc(s.name)} · ${U.esc(s.phone || 'chưa có SĐT')}</option>`).join('');
  }

  function partOptions(selected, includeEmpty) {
    return (includeEmpty ? '<option value="">Chọn linh kiện</option>' : '') + state.parts.slice()
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((p) => `<option value="${U.esc(p.id)}"${p.id === selected ? ' selected' : ''}>${U.esc(p.name)} · ${U.esc(p.sku)} · tồn ${U.fmtNumber(p.stock)} ${U.esc(p.unit)}</option>`).join('');
  }

  /* ------------------------------------------------------------
     Pagination
     ------------------------------------------------------------ */
  function paginate(list, scope) {
    const cfg = UI.pg[scope] || (UI.pg[scope] = { page: 1, size: 10 });
    const total = list.length;
    const pages = Math.max(1, Math.ceil(total / cfg.size));
    cfg.page = Math.min(Math.max(1, cfg.page || 1), pages);
    const start = (cfg.page - 1) * cfg.size;
    return {
      items: list.slice(start, start + cfg.size),
      total,
      page: cfg.page,
      pages,
      size: cfg.size,
      from: total ? start + 1 : 0,
      to: Math.min(start + cfg.size, total)
    };
  }

  function pagerHtml(scope, pg) {
    const labels = {
      ticket: 'phiếu', customer: 'khách hàng', device: 'thiết bị', part: 'linh kiện',
      service: 'dịch vụ', invoice: 'hóa đơn', certificate: 'phiếu bảo hành',
      appointment: 'lịch hẹn', activity: 'hoạt động', supplier: 'nhà cung cấp', purchase: 'phiếu nhập'
    };
    const numbers = [];
    if (pg.pages <= 7) {
      for (let i = 1; i <= pg.pages; i += 1) numbers.push(i);
    } else {
      numbers.push(1);
      if (pg.page > 3) numbers.push('gap-start');
      for (let i = Math.max(2, pg.page - 1); i <= Math.min(pg.pages - 1, pg.page + 1); i += 1) numbers.push(i);
      if (pg.page < pg.pages - 2) numbers.push('gap-end');
      numbers.push(pg.pages);
    }
    const pageButtons = numbers.map((n) => {
      if (typeof n !== 'number') return '<span class="pager__gap" aria-hidden="true">…</span>';
      return `<button class="pager__btn ${n === pg.page ? 'is-active' : ''}" data-action="pg" data-scope="${scope}" data-page="${n}" aria-label="Trang ${n}"${n === pg.page ? ' aria-current="page"' : ''}>${n}</button>`;
    }).join('');
    return `<div class="pager" data-pager="${scope}" tabindex="-1" aria-label="Phân trang ${labels[scope] || ''}">
      <span class="pager__info">Hiển thị <strong>${pg.from}–${pg.to}</strong> / ${pg.total} ${labels[scope] || ''}</span>
      <div class="pager__controls">
        <button class="icon-btn icon-btn--sm" data-action="pg" data-scope="${scope}" data-page="${pg.page - 1}" aria-label="Trang trước" ${pg.page <= 1 ? 'disabled' : ''}>${icon('chevron-left')}</button>
        <div class="pager__pages">${pageButtons}</div>
        <button class="icon-btn icon-btn--sm" data-action="pg" data-scope="${scope}" data-page="${pg.page + 1}" aria-label="Trang sau" ${pg.page >= pg.pages ? 'disabled' : ''}>${icon('chevron-right')}</button>
      </div>
      <label class="pager__size"><span>Mỗi trang</span>
        <select class="select select--xs" data-page-size="${scope}" aria-label="Số dòng mỗi trang">
          ${optionList([[10, '10'], [20, '20'], [50, '50']], pg.size)}
        </select>
      </label>
    </div>`;
  }

  function renderPaginated(scope) {
    renderPage({ focus: false, scroll: false, animate: false });
    const pager = $('[data-pager="' + scope + '"]');
    if (pager) {
      try { pager.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
  }

  /* ------------------------------------------------------------
     Dashboard
     ------------------------------------------------------------ */
  function dashboardData() {
    const now = new Date();
    const currentKey = U.monthKey(now);
    const active = state.tickets.filter(isActive);
    const overdue = active.filter(isOverdue);
    const waiting = active.filter((t) => t.status === 'waiting_parts');
    const months = lastMonths(6).map((m) => Object.assign({}, m, { revenue: revenueInMonth(m.key) }));
    const previous = months.length > 1 ? months[months.length - 2].revenue : 0;
    const revenue = months[months.length - 1].revenue;
    const deliveredThisMonth = state.tickets.filter((t) => t.status === 'delivered' && U.monthKey(t.completedAt) === currentKey);
    const onTime = deliveredThisMonth.filter((t) => U.parseDate(t.completedAt) && U.parseDate(t.dueAt) && U.parseDate(t.completedAt) <= U.parseDate(t.dueAt)).length;
    const onTimeRate = deliveredThisMonth.length ? Math.round((onTime / deliveredThisMonth.length) * 100) : null;
    const statusSegments = ['received', 'diagnosing', 'repairing', 'waiting_parts'].map((status) => ({
      key: status,
      label: STATUS[status].label,
      value: active.filter((t) => t.status === status).length,
      color: STATUS_COLORS[status]
    }));
    const attention = state.tickets
      .filter((t) => isActive(t) && (isOverdue(t) || t.priority === 'urgent' || t.priority === 'high' || t.status === 'waiting_parts'))
      .sort(ticketSort)
      .slice(0, 6);
    const warranty = state.devices
      .map((device) => ({ device, warranty: Store.warrantyOf(device) }))
      .filter((item) => item.warranty.status === 'expiring' || item.warranty.status === 'expired')
      .sort((a, b) => a.warranty.days - b.warranty.days)
      .slice(0, 5);
    const lowStock = state.parts
      .filter((p) => Number(p.stock) <= Number(p.minStock))
      .sort((a, b) => (Number(a.stock) - Number(a.minStock)) - (Number(b.stock) - Number(b.minStock)))
      .slice(0, 5);

    return {
      active, overdue, waiting, months, revenue, previous,
      revChange: pctChange(revenue, previous),
      deliveredThisMonth, onTimeRate,
      statusSegments,
      attention, warranty, lowStock,
      currentKey
    };
  }

  function pageDashboard() {
    const d = dashboardData();
    UI.dashData = d;
    const trend = d.revChange;
    const trendHtml = trend == null
      ? '<span>Chưa có dữ liệu tháng trước</span>'
      : `<span class="kpi__trend ${trend < 0 ? 'kpi__trend--down' : ''}">${icon(trend < 0 ? 'arrow-down-right' : 'arrow-up-right')}${Math.abs(trend)}%</span><span>so với tháng trước</span>`;
    const onTimeHtml = d.onTimeRate == null
      ? '<span>Chưa có phiếu giao trong tháng</span>'
      : `<span>${d.onTimeRate}% giao đúng hạn</span>`;

    const legend = d.statusSegments.map((s) => `<div class="legend-item">
      <span class="legend-dot" style="background:${s.color}"></span>
      <span>${U.esc(s.label)}</span>
      <strong>${s.value}</strong>
    </div>`).join('');

    const attentionRows = d.attention.length ? d.attention.map((t) => {
      const customer = customerOf(t.customerId);
      const device = deviceOf(t.deviceId);
      const overdue = isOverdue(t);
      const tone = overdue ? 'red' : (t.priority === 'urgent' ? 'red' : t.status === 'waiting_parts' ? 'orange' : 'amber');
      const iconName = overdue ? 'alert' : t.status === 'waiting_parts' ? 'inbox' : 'clock';
      const end = overdue
        ? `<span class="badge badge--red">Quá hạn</span>`
        : statusBadge(t.status);
      return `<button class="mini-item" data-action="view-ticket" data-id="${U.esc(t.id)}">
        <span class="mini-item__icon mini-item__icon--${tone === 'red' ? 'danger' : 'blue'}">${icon(iconName)}</span>
        <span class="mini-item__body">
          <span class="mini-item__title">${U.esc(t.id)} · ${U.esc(customer ? customer.name : 'Khách đã xóa')}</span>
          <span class="mini-item__meta">${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')} · ${U.esc(t.issue)}</span>
        </span>
        <span class="mini-item__end">${end}</span>
      </button>`;
    }).join('') : `<div class="notif-empty">${icon('check-circle')}<div>Không có phiếu nào cần chú ý.</div></div>`;

    const warrantyRows = d.warranty.length ? d.warranty.map((item) => {
      const customer = customerOf(item.device.customerId);
      const expired = item.warranty.status === 'expired';
      return `<button class="mini-item" data-action="view-device" data-id="${U.esc(item.device.id)}">
        <span class="mini-item__icon ${expired ? 'mini-item__icon--danger' : ''}">${icon('shield')}</span>
        <span class="mini-item__body">
          <span class="mini-item__title">${U.esc(deviceLabel(item.device))}</span>
          <span class="mini-item__meta">${U.esc(customer ? customer.name : 'Khách đã xóa')} · ${expired ? 'Hết hạn' : 'Còn ' + item.warranty.days + ' ngày'}</span>
        </span>
        <span class="mini-item__end">${U.fmtDate(item.warranty.end)}</span>
      </button>`;
    }).join('') : `<div class="notif-empty">${icon('shield')}<div>Không có bảo hành nào sắp hết hạn.</div></div>`;

    const stockRows = d.lowStock.length ? d.lowStock.map((p) => {
      const out = Number(p.stock) <= 0;
      return `<button class="mini-item" data-action="edit-part" data-id="${U.esc(p.id)}">
        <span class="mini-item__icon ${out ? 'mini-item__icon--danger' : ''}">${icon('box')}</span>
        <span class="mini-item__body">
          <span class="mini-item__title">${U.esc(p.name)}</span>
          <span class="mini-item__meta">${U.esc(p.sku)} · Tối thiểu ${U.fmtNumber(p.minStock)} ${U.esc(p.unit)}</span>
        </span>
        <span class="mini-item__end">${out ? '<span class="badge badge--red">Hết hàng</span>' : '<span class="badge badge--amber">Sắp hết</span>'}</span>
      </button>`;
    }).join('') : `<div class="notif-empty">${icon('check-circle')}<div>Tồn kho đang ở mức an toàn.</div></div>`;

    return pageHead(
      'Tổng quan',
      `Tình hình vận hành hôm nay, ${U.fmtDate(new Date())}.`,
      `<button class="btn btn--secondary" data-action="goto" data-page="reports">${icon('chart')}Xem báo cáo</button>
       <button class="btn btn--primary" data-action="new-ticket">${icon('plus')}Tạo phiếu</button>`
    ) + `
      <div class="kpi-grid">
        <div class="kpi">
          <div class="kpi__top"><span class="kpi__label">Phiếu đang xử lý</span><span class="kpi__icon">${icon('ticket')}</span></div>
          <p class="kpi__value">${U.fmtNumber(d.active.length)}</p>
          <div class="kpi__meta"><span>${d.waiting.length} phiếu chờ linh kiện</span></div>
        </div>
        <div class="kpi">
          <div class="kpi__top"><span class="kpi__label">Doanh thu tháng này</span><span class="kpi__icon kpi__icon--green">${icon('money')}</span></div>
          <p class="kpi__value" title="${U.fmtMoney(d.revenue)}">${U.esc(U.fmtCompact(d.revenue))}</p>
          <div class="kpi__meta">${trendHtml}</div>
        </div>
        <div class="kpi">
          <div class="kpi__top"><span class="kpi__label">Đã giao máy tháng này</span><span class="kpi__icon kpi__icon--violet">${icon('check-circle')}</span></div>
          <p class="kpi__value">${U.fmtNumber(d.deliveredThisMonth.length)}</p>
          <div class="kpi__meta">${onTimeHtml}</div>
        </div>
        <div class="kpi">
          <div class="kpi__top"><span class="kpi__label">Phiếu quá hạn</span><span class="kpi__icon kpi__icon--amber">${icon('alert')}</span></div>
          <p class="kpi__value ${d.overdue.length ? 'text-danger' : ''}">${U.fmtNumber(d.overdue.length)}</p>
          <div class="kpi__meta"><span>${d.overdue.length ? 'Cần ưu tiên xử lý ngay' : 'Tất cả phiếu đều đúng hạn'}</span></div>
        </div>
      </div>

      <div class="dash-grid">
        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Doanh thu 6 tháng gần nhất</h2><p class="card__sub">Tính trên các phiếu đã hoàn thành hoặc giao máy.</p></div>
            <a class="card__link" href="#/reports">Báo cáo chi tiết ${icon('chevron-right')}</a>
          </div>
          <div class="card__body"><div class="chart-box" id="chart-revenue"></div></div>
        </section>

        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Phiếu đang xử lý</h2><p class="card__sub">Phân bố theo trạng thái hiện tại.</p></div>
          </div>
          <div class="card__body">
            <div class="donut-wrap">
              <div class="donut" id="chart-status"></div>
              <div class="donut-legend">${legend}</div>
            </div>
          </div>
          <div class="card__foot"><a class="card__link" href="#/tickets">Mở danh sách phiếu ${icon('chevron-right')}</a></div>
        </section>
      </div>

      <div class="dash-grid">
        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Cần chú ý</h2><p class="card__sub">Phiếu quá hạn, ưu tiên cao hoặc đang chờ linh kiện.</p></div>
            <a class="card__link" href="#/tickets">Tất cả phiếu ${icon('chevron-right')}</a>
          </div>
          <div class="card__body"><div class="mini-list">${attentionRows}</div></div>
        </section>

        <div class="stack--tight">
          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Bảo hành sắp hết hạn</h2><p class="card__sub">Thiết bị hết hạn hoặc còn dưới 30 ngày.</p></div>
              <a class="card__link" href="#/devices">Thiết bị ${icon('chevron-right')}</a>
            </div>
            <div class="card__body"><div class="mini-list">${warrantyRows}</div></div>
          </section>

          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Linh kiện cần nhập</h2><p class="card__sub">Tồn kho bằng hoặc dưới mức tối thiểu.</p></div>
              <a class="card__link" href="#/inventory">Kho ${icon('chevron-right')}</a>
            </div>
            <div class="card__body"><div class="mini-list">${stockRows}</div></div>
          </section>
        </div>
      </div>`;
  }

  function mountDashboardCharts() {
    const d = UI.dashData;
    if (!d) return;
    Charts.barChart($('#chart-revenue'), {
      labels: d.months.map((m) => m.label),
      values: d.months.map((m) => m.revenue),
      format: U.fmtCompact,
      height: 240,
      ariaLabel: 'Doanh thu 6 tháng gần nhất'
    });
    Charts.donutChart($('#chart-status'), {
      segments: d.statusSegments,
      size: 180,
      thickness: 22,
      centerValue: d.active.length,
      centerLabel: 'Phiếu',
      ariaLabel: 'Phân bố phiếu đang xử lý theo trạng thái'
    });
  }

  /* ------------------------------------------------------------
     Tickets page
     ------------------------------------------------------------ */
  function ticketRow(t) {
    const customer = customerOf(t.customerId);
    const device = deviceOf(t.deviceId);
    return `<tr class="row-click" data-action="view-ticket" data-id="${U.esc(t.id)}">
      <td>
        <button class="link-strong mono" data-action="view-ticket" data-id="${U.esc(t.id)}">${U.esc(t.id)}</button>
        <div class="cell-sub">${U.fmtDate(t.receivedAt)}</div>
      </td>
      <td>
        <div class="cell-main">${avatar(customer ? customer.name : '?', 'avatar--sm')}<span class="truncate">${U.esc(customer ? customer.name : 'Khách đã xóa')}</span></div>
        <div class="cell-sub">${U.esc(customer ? customer.phone : '—')}</div>
      </td>
      <td>
        <div class="strong truncate">${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')}</div>
        <div class="cell-sub mono">${U.esc(device ? device.serial : '—')}</div>
      </td>
      <td>${statusBadge(t.status)}</td>
      <td>${priorityBadge(t.priority)}</td>
      <td class="hide-md">${U.esc(t.technician || '—')}</td>
      <td class="cell-tight">${dueCell(t)}</td>
      <td class="num hide-sm">${costCell(t)}</td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="view-ticket" data-id="${U.esc(t.id)}" aria-label="Xem phiếu ${U.esc(t.id)}">${icon('eye')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-ticket" data-id="${U.esc(t.id)}" aria-label="Sửa phiếu ${U.esc(t.id)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm" data-action="print-ticket" data-id="${U.esc(t.id)}" aria-label="In phiếu ${U.esc(t.id)}">${icon('printer')}</button>
      </td>
    </tr>`;
  }

  function ticketsTableBody(list) {
    const rows = list || filteredTickets();
    if (!rows.length) {
      return `<tr><td colspan="9">${emptyState('inbox', 'Không tìm thấy phiếu phù hợp', 'Thử thay đổi từ khóa hoặc bộ lọc để xem thêm kết quả.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="ticket">Xóa bộ lọc</button>')}</td></tr>`;
    }
    return rows.map(ticketRow).join('');
  }

  function pageTickets() {
    const all = filteredTickets();
    const pg = paginate(all, 'ticket');
    const active = state.tickets.filter(isActive).length;
    return pageHead(
      'Phiếu sửa chữa',
      `${state.tickets.length} phiếu tổng cộng · ${active} phiếu đang xử lý.`,
      `<button class="btn btn--secondary" data-action="export-tickets">${icon('download')}Xuất CSV</button>
       <button class="btn btn--primary" data-action="new-ticket">${icon('plus')}Tạo phiếu</button>`
    ) + `
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="ticket.q" value="${U.esc(UI.ticket.q)}" placeholder="Tìm mã phiếu, khách hàng, thiết bị..." aria-label="Tìm phiếu sửa chữa" />
          </div>
          <select class="select" data-filter="ticket.status" aria-label="Lọc theo trạng thái">
            ${optionList([['all', 'Tất cả trạng thái']].concat(Object.keys(STATUS).map((k) => [k, STATUS[k].label])), UI.ticket.status)}
          </select>
          <select class="select" data-filter="ticket.priority" aria-label="Lọc theo ưu tiên">
            ${optionList([['all', 'Tất cả ưu tiên']].concat(Object.keys(PRIORITY).map((k) => [k, PRIORITY[k].label])), UI.ticket.priority)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="ticket">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count" id="tickets-count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Phiếu</th>
                <th>Khách hàng</th>
                <th>Thiết bị</th>
                <th>Trạng thái</th>
                <th>Ưu tiên</th>
                <th class="hide-md">Phụ trách</th>
                <th>Hạn trả</th>
                <th class="num hide-sm">Chi phí</th>
                <th class="row-actions"><span class="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody id="tickets-body">${ticketsTableBody(pg.items)}</tbody>
          </table>
        </div>
        ${pagerHtml('ticket', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Customers page
     ------------------------------------------------------------ */
  function customerRow(c) {
    const devices = Store.devicesOf(c.id);
    const tickets = Store.ticketsOf(c.id);
    const spent = totalSpent(c.id);
    return `<tr class="row-click" data-action="view-customer" data-id="${U.esc(c.id)}">
      <td>
        <div class="cell-main">${avatar(c.name)}<span class="truncate">${U.esc(c.name)}</span></div>
        <div class="cell-sub mono">${U.esc(c.id)}</div>
      </td>
      <td>
        <div class="strong">${U.esc(c.phone)}</div>
        <div class="cell-sub truncate">${U.esc(c.email || '—')}</div>
      </td>
      <td class="cell-tight">
        <span class="strong">${devices.length}</span> <span class="muted">thiết bị</span>
      </td>
      <td class="cell-tight"><span class="strong">${tickets.length}</span> <span class="muted">phiếu</span></td>
      <td class="num"><span class="strong">${spent ? U.fmtMoney(spent) : '—'}</span></td>
      <td class="hide-md muted">${U.fmtDate(c.createdAt)}</td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="view-customer" data-id="${U.esc(c.id)}" aria-label="Xem khách hàng ${U.esc(c.name)}">${icon('eye')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-customer" data-id="${U.esc(c.id)}" aria-label="Sửa khách hàng ${U.esc(c.name)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-customer" data-id="${U.esc(c.id)}" aria-label="Xóa khách hàng ${U.esc(c.name)}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function customersTableBody(list) {
    const rows = list || filteredCustomers();
    if (!rows.length) {
      return `<tr><td colspan="7">${emptyState('users', 'Không tìm thấy khách hàng', 'Thử từ khóa khác hoặc thêm khách hàng mới vào hệ thống.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="customer">Xóa bộ lọc</button>')}</td></tr>`;
    }
    return rows.map(customerRow).join('');
  }

  function pageCustomers() {
    const all = filteredCustomers();
    const pg = paginate(all, 'customer');
    return pageHead(
      'Khách hàng',
      `${state.customers.length} khách hàng · ${state.devices.length} thiết bị đang được quản lý.`,
      `<button class="btn btn--secondary" data-action="export-customers">${icon('download')}Xuất CSV</button>
       <button class="btn btn--primary" data-action="new-customer">${icon('plus')}Thêm khách hàng</button>`
    ) + `
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="customer.q" value="${U.esc(UI.customer.q)}" placeholder="Tìm tên, số điện thoại, email..." aria-label="Tìm khách hàng" />
          </div>
          <select class="select" data-filter="customer.devices" aria-label="Lọc theo số thiết bị">
            ${optionList([['all', 'Tất cả khách hàng'], ['with', 'Có thiết bị'], ['none', 'Chưa có thiết bị']], UI.customer.devices)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="customer">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count" id="customers-count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Liên hệ</th>
                <th>Thiết bị</th>
                <th>Phiếu</th>
                <th class="num">Tổng chi tiêu</th>
                <th class="hide-md">Ngày tham gia</th>
                <th class="row-actions"><span class="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody id="customers-body">${customersTableBody(pg.items)}</tbody>
          </table>
        </div>
        ${pagerHtml('customer', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Devices page
     ------------------------------------------------------------ */
  function warrantyBadge(warranty) {
    if (warranty.status === 'expired') return badge('Hết bảo hành', 'red');
    if (warranty.status === 'expiring') return badge('Sắp hết hạn', 'amber');
    return badge('Còn bảo hành', 'green');
  }

  function filteredDevices() {
    const q = norm(UI.device.q);
    return state.devices.filter((d) => {
      const w = Store.warrantyOf(d);
      if (UI.device.warranty !== 'all' && w.status !== UI.device.warranty) return false;
      if (!q) return true;
      const customer = customerOf(d.customerId);
      return matches([d.id, d.brand, d.model, d.serial, d.category, customer ? customer.name : '', customer ? customer.phone : ''].join(' '), q);
    }).sort((a, b) => {
      const wa = Store.warrantyOf(a);
      const wb = Store.warrantyOf(b);
      const rank = { expiring: 0, expired: 1, active: 2, unknown: 3 };
      if (rank[wa.status] !== rank[wb.status]) return rank[wa.status] - rank[wb.status];
      return String(deviceLabel(a)).localeCompare(String(deviceLabel(b)), 'vi');
    });
  }

  function deviceRow(d) {
    const customer = customerOf(d.customerId);
    const warranty = Store.warrantyOf(d);
    const tickets = Store.ticketsOf(d.customerId).filter((t) => t.deviceId === d.id);
    return `<tr class="row-click" data-action="view-device" data-id="${U.esc(d.id)}">
      <td>
        <div class="cell-main">${icon('device')}<span class="truncate">${U.esc(deviceLabel(d))}</span></div>
        <div class="cell-sub">${U.esc(d.category)} · ${U.esc(d.serial || 'Chưa có serial')}</div>
      </td>
      <td>
        <div class="strong truncate">${U.esc(customer ? customer.name : 'Khách đã xóa')}</div>
        <div class="cell-sub">${U.esc(customer ? customer.phone : '—')}</div>
      </td>
      <td class="hide-md mono cell-tight">${U.esc(d.serial || '—')}</td>
      <td class="cell-tight">${U.fmtDate(d.purchaseDate)}<div class="cell-sub">${U.fmtNumber(d.warrantyMonths)} tháng</div></td>
      <td class="cell-tight">
        <div>${warrantyBadge(warranty)}</div>
        <div class="cell-sub">${warranty.end ? 'Đến ' + U.fmtDate(warranty.end) : '—'}</div>
      </td>
      <td class="cell-tight"><span class="strong">${tickets.length}</span> <span class="muted">phiếu</span></td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="view-device" data-id="${U.esc(d.id)}" aria-label="Xem thiết bị ${U.esc(deviceLabel(d))}">${icon('eye')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-device" data-id="${U.esc(d.id)}" aria-label="Sửa thiết bị ${U.esc(deviceLabel(d))}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-device" data-id="${U.esc(d.id)}" aria-label="Xóa thiết bị ${U.esc(deviceLabel(d))}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function devicesTableBody(list) {
    const rows = list || filteredDevices();
    if (!rows.length) {
      return `<tr><td colspan="7">${emptyState('device', 'Không tìm thấy thiết bị', 'Thử bộ lọc khác hoặc thêm thiết bị mới cho khách hàng.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="device">Xóa bộ lọc</button>')}</td></tr>`;
    }
    return rows.map(deviceRow).join('');
  }

  function pageDevices() {
    const all = filteredDevices();
    const pg = paginate(all, 'device');
    const expiring = state.devices.filter((d) => Store.warrantyOf(d).status === 'expiring').length;
    return pageHead(
      'Thiết bị',
      `${state.devices.length} thiết bị · ${expiring} thiết bị sắp hết bảo hành.`,
      `<button class="btn btn--secondary" data-action="export-devices">${icon('download')}Xuất CSV</button>
       <button class="btn btn--primary" data-action="new-device">${icon('plus')}Thêm thiết bị</button>`
    ) + `
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="device.q" value="${U.esc(UI.device.q)}" placeholder="Tìm thiết bị, serial, khách hàng..." aria-label="Tìm thiết bị" />
          </div>
          <select class="select" data-filter="device.warranty" aria-label="Lọc theo bảo hành">
            ${optionList([['all', 'Tất cả bảo hành'], ['active', 'Còn bảo hành'], ['expiring', 'Sắp hết hạn'], ['expired', 'Hết bảo hành']], UI.device.warranty)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="device">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count" id="devices-count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Thiết bị</th>
                <th>Khách hàng</th>
                <th class="hide-md">Serial</th>
                <th>Ngày mua</th>
                <th>Bảo hành</th>
                <th>Phiếu</th>
                <th class="row-actions"><span class="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody id="devices-body">${devicesTableBody(pg.items)}</tbody>
          </table>
        </div>
        ${pagerHtml('device', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Inventory page
     ------------------------------------------------------------ */
  function filteredParts() {
    const q = norm(UI.part.q);
    return state.parts.filter((p) => {
      const stock = Number(p.stock) || 0;
      const min = Number(p.minStock) || 0;
      if (UI.part.stock === 'low' && stock > min) return false;
      if (UI.part.stock === 'out' && stock > 0) return false;
      if (UI.part.stock === 'in' && stock <= min) return false;
      if (!q) return true;
      return matches([p.id, p.sku, p.name, p.category, p.supplier, p.unit].join(' '), q);
    }).sort((a, b) => {
      const diff = (Number(a.stock) - Number(a.minStock)) - (Number(b.stock) - Number(b.minStock));
      if (diff) return diff;
      return String(a.name).localeCompare(String(b.name), 'vi');
    });
  }

  function stockTone(part) {
    if (Number(part.stock) <= 0) return 'danger';
    if (Number(part.stock) <= Number(part.minStock)) return 'warn';
    return 'ok';
  }

  function partRow(p) {
    const stock = Number(p.stock) || 0;
    const min = Number(p.minStock) || 0;
    const tone = stockTone(p);
    const pct = Math.max(stock > 0 ? 4 : 0, Math.min(100, Math.round((stock / Math.max(min * 2, 1)) * 100)));
    const value = stock * (Number(p.cost) || 0);
    return `<tr>
      <td>
        <div class="cell-main">${icon('box')}<span class="truncate">${U.esc(p.name)}</span></div>
        <div class="cell-sub mono">${U.esc(p.sku)}</div>
      </td>
      <td class="hide-md">${U.esc(p.category)}<div class="cell-sub">${U.esc(p.supplier || '—')}</div></td>
      <td>
        <div class="stock-cell">
          <div class="stock-cell__top"><span class="stock-cell__qty">${U.fmtNumber(stock)} ${U.esc(p.unit)}</span>${tone === 'danger' ? '<span class="badge badge--red">Hết</span>' : tone === 'warn' ? '<span class="badge badge--amber">Thấp</span>' : ''}</div>
          <div class="progress"><div class="progress__bar progress__bar--${tone}" style="width:${pct}%"></div></div>
          <span class="cell-sub">Tối thiểu ${U.fmtNumber(min)} ${U.esc(p.unit)}</span>
        </div>
      </td>
      <td class="num hide-sm">${U.fmtMoney(p.cost)}</td>
      <td class="num hide-sm">${value ? U.fmtMoney(value) : '—'}</td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="stock-history" data-id="${U.esc(p.id)}" aria-label="Lịch sử kho ${U.esc(p.name)}">${icon('clock')}</button>
        <button class="icon-btn icon-btn--sm" data-action="stock-adjust" data-id="${U.esc(p.id)}" data-delta="-1" aria-label="Giảm tồn kho ${U.esc(p.name)}" ${stock <= 0 ? 'disabled' : ''}>${icon('minus')}</button>
        <button class="icon-btn icon-btn--sm" data-action="stock-adjust" data-id="${U.esc(p.id)}" data-delta="1" aria-label="Tăng tồn kho ${U.esc(p.name)}">${icon('plus')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-part" data-id="${U.esc(p.id)}" aria-label="Sửa linh kiện ${U.esc(p.name)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-part" data-id="${U.esc(p.id)}" aria-label="Xóa linh kiện ${U.esc(p.name)}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function partsTableBody(list) {
    const rows = list || filteredParts();
    if (!rows.length) {
      return `<tr><td colspan="6">${emptyState('box', 'Không tìm thấy linh kiện', 'Thử từ khóa khác hoặc thêm linh kiện mới vào kho.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="part">Xóa bộ lọc</button>')}</td></tr>`;
    }
    return rows.map(partRow).join('');
  }

  function pageInventory() {
    const all = filteredParts();
    const pg = paginate(all, 'part');
    const low = state.parts.filter((p) => Number(p.stock) <= Number(p.minStock)).length;
    const out = state.parts.filter((p) => Number(p.stock) <= 0).length;
    const value = state.parts.reduce((sum, p) => sum + ((Number(p.stock) || 0) * (Number(p.cost) || 0)), 0);
    return pageHead(
      'Kho linh kiện',
      `${state.parts.length} mã linh kiện · ${low} mã cần nhập thêm.`,
      `<button class="btn btn--secondary" data-action="stock-history">${icon('clock')}Lịch sử kho</button>
       <button class="btn btn--secondary" data-action="export-parts">${icon('download')}Xuất CSV</button>
       <button class="btn btn--primary" data-action="new-part">${icon('plus')}Thêm linh kiện</button>`
    ) + `
      <div class="summary-strip">
        <div class="summary-item"><span class="summary-item__icon">${icon('box')}</span><div><strong>${U.fmtNumber(state.parts.length)}</strong><span>Mã linh kiện</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--amber">${icon('alert')}</span><div><strong>${U.fmtNumber(low)}</strong><span>Cần nhập thêm</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--red">${icon('inbox')}</span><div><strong>${U.fmtNumber(out)}</strong><span>Đã hết hàng</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--green">${icon('money')}</span><div><strong>${U.esc(U.fmtCompact(value))}</strong><span>Giá trị tồn kho</span></div></div>
      </div>

      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="part.q" value="${U.esc(UI.part.q)}" placeholder="Tìm tên, SKU, nhà cung cấp..." aria-label="Tìm linh kiện" />
          </div>
          <select class="select" data-filter="part.stock" aria-label="Lọc theo tồn kho">
            ${optionList([['all', 'Tất cả tồn kho'], ['low', 'Sắp hết'], ['out', 'Đã hết'], ['in', 'Đủ hàng']], UI.part.stock)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="part">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count" id="parts-count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Linh kiện</th>
                <th class="hide-md">Nhóm / Nhà cung cấp</th>
                <th>Tồn kho</th>
                <th class="num hide-sm">Đơn giá</th>
                <th class="num hide-sm">Giá trị</th>
                <th class="row-actions"><span class="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody id="parts-body">${partsTableBody(pg.items)}</tbody>
          </table>
        </div>
        ${pagerHtml('part', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Stock history
     ------------------------------------------------------------ */
  function movementBadge(type) {
    const meta = MOVEMENT_TYPES[type] || MOVEMENT_TYPES.adjust;
    return `<span class="badge badge--${meta.tone}">${meta.label}</span>`;
  }

  function filteredMovements(partId) {
    const q = norm(UI.movement.q);
    const type = UI.movement.type;
    return (state.movements || []).filter((m) => {
      if (partId && m.partId !== partId) return false;
      if (type !== 'all' && m.type !== type) return false;
      if (!q) return true;
      return matches([m.id, m.partId, m.partName, m.sku, m.note, m.ticketId].join(' '), q);
    }).sort((a, b) => (U.parseDate(b.at) || 0) - (U.parseDate(a.at) || 0));
  }

  function openStockHistory(partId) {
    const nextPart = partId || '';
    if (UI.movement.partId !== nextPart) {
      UI.movement.q = '';
      UI.movement.type = 'all';
    }
    UI.movement.partId = nextPart;
    const part = nextPart ? Store.partById(nextPart) : null;
    const list = filteredMovements(nextPart);
    const up = list.reduce((sum, m) => sum + (Number(m.qty) > 0 ? Number(m.qty) : 0), 0);
    const down = list.reduce((sum, m) => sum + (Number(m.qty) < 0 ? Math.abs(Number(m.qty)) : 0), 0);
    const partOptions = '<option value="">Tất cả linh kiện</option>' + state.parts.slice()
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((p) => `<option value="${U.esc(p.id)}"${p.id === nextPart ? ' selected' : ''}>${U.esc(p.name)} · ${U.esc(p.sku)}</option>`).join('');
    const rows = list.length ? list.map((m) => {
      const qty = Number(m.qty) || 0;
      const positive = qty > 0;
      const ticketLink = m.ticketId
        ? `<button class="link-strong mono" data-action="view-ticket" data-id="${U.esc(m.ticketId)}">${U.esc(m.ticketId)}</button>`
        : '';
      return `<tr>
        <td><span class="strong">${U.fmtDateTime(m.at)}</span><div class="cell-sub mono">${U.esc(m.id)}</div></td>
        <td><div class="cell-main">${icon('box')}<span class="truncate">${U.esc(m.partName)}</span></div><div class="cell-sub mono">${U.esc(m.sku || '—')}</div></td>
        <td>${movementBadge(m.type)}</td>
        <td class="num"><span class="movement-qty movement-qty--${positive ? 'up' : 'down'}">${positive ? '+' : '-'}${U.fmtNumber(Math.abs(qty))}</span></td>
        <td class="num"><span class="movement-balance">${U.fmtNumber(m.before)} → ${U.fmtNumber(m.after)}</span></td>
        <td>${ticketLink}${m.note ? `<div class="cell-sub movement-note" title="${U.esc(m.note)}">${U.esc(m.note)}</div>` : ''}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="6">${emptyState('clock', 'Chưa có biến động kho', 'Các lần nhập, xuất hoặc hoàn kho sẽ được ghi nhận tại đây.')}</td></tr>`;

    const body = `<div class="movement-toolbar">
        <div class="toolbar__search">
          ${icon('search')}
          <input class="input" type="search" data-mfilter="q" value="${U.esc(UI.movement.q)}" placeholder="Tìm mã, linh kiện, phiếu, ghi chú..." aria-label="Tìm lịch sử kho" />
        </div>
        <select class="select" data-mfilter="type" aria-label="Lọc theo loại biến động">
          ${optionList([['all', 'Tất cả loại']].concat(Object.keys(MOVEMENT_TYPES).map((k) => [k, MOVEMENT_TYPES[k].label])), UI.movement.type)}
        </select>
        <select class="select" data-mfilter="partId" aria-label="Lọc theo linh kiện">${partOptions}</select>
      </div>
      <div class="movement-summary">
        <span class="movement-chip movement-chip--up">Nhập / hoàn <strong>+${U.fmtNumber(up)}</strong></span>
        <span class="movement-chip movement-chip--down">Xuất / giảm <strong>-${U.fmtNumber(down)}</strong></span>
        <span class="movement-chip">${U.fmtNumber(list.length)} bản ghi</span>
      </div>
      <div class="table-wrap">
        <table class="table movement-table">
          <thead><tr><th>Thời gian</th><th>Linh kiện</th><th>Loại</th><th class="num">Thay đổi</th><th class="num">Tồn kho</th><th>Liên kết / ghi chú</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;

    openModal({
      title: part ? 'Lịch sử kho · ' + part.name : 'Lịch sử nhập/xuất kho',
      sub: part ? `${part.sku} · tồn hiện tại ${U.fmtNumber(part.stock)} ${part.unit}.` : 'Toàn bộ biến động tồn kho của trung tâm.',
      size: 'xl',
      body,
      footerSplit: true,
      footer: `<button class="btn btn--secondary btn--sm" data-action="export-movements">${icon('download')}Xuất CSV</button>
        <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>`
    });
  }

  /* ------------------------------------------------------------
     Reports page
     ------------------------------------------------------------ */
  function reportData() {
    const paid = state.tickets.filter(isPaid);
    const totalRevenue = paid.reduce((sum, t) => sum + (Number(t.finalCost) || 0), 0);
    const average = paid.length ? totalRevenue / paid.length : 0;
    const delivered = state.tickets.filter((t) => t.status === 'delivered');
    const onTime = delivered.filter((t) => U.parseDate(t.completedAt) && U.parseDate(t.dueAt) && U.parseDate(t.completedAt) <= U.parseDate(t.dueAt)).length;
    const onTimeRate = delivered.length ? Math.round((onTime / delivered.length) * 100) : null;
    const months = lastMonths(6).map((m) => {
      const tickets = paid.filter((t) => U.monthKey(t.completedAt) === m.key);
      const revenue = tickets.reduce((sum, t) => sum + (Number(t.finalCost) || 0), 0);
      return Object.assign({}, m, { revenue, count: tickets.length, average: tickets.length ? revenue / tickets.length : 0 });
    });
    months.forEach((m, i) => {
      m.growth = i > 0 ? pctChange(m.revenue, months[i - 1].revenue) : null;
    });
    const tech = STAFF.map((name) => {
      const tickets = paid.filter((t) => t.technician === name);
      const revenue = tickets.reduce((sum, t) => sum + (Number(t.finalCost) || 0), 0);
      return { name, tickets: tickets.length, revenue };
    }).sort((a, b) => b.revenue - a.revenue);
    const statusSegments = Object.keys(STATUS).map((status) => ({
      label: STATUS[status].label,
      value: state.tickets.filter((t) => t.status === status).length,
      color: STATUS_COLORS[status]
    })).filter((s) => s.value > 0);
    const topCustomers = state.customers.map((c) => ({
      customer: c,
      spent: totalSpent(c.id),
      tickets: Store.ticketsOf(c.id).length
    })).filter((x) => x.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, 5);
    const partUsage = new Map();
    state.tickets.forEach((t) => {
      (t.parts || []).forEach((p) => {
        const key = p.partId || p.sku || p.name;
        const current = partUsage.get(key) || { partId: p.partId || '', name: p.name || 'Linh kiện', sku: p.sku || '', qty: 0, cost: 0, tickets: 0 };
        current.qty += Number(p.qty) || 0;
        current.cost += (Number(p.qty) || 0) * (Number(p.unitCost) || 0);
        current.tickets += 1;
        partUsage.set(key, current);
      });
    });
    const topParts = Array.from(partUsage.values()).sort((a, b) => b.qty - a.qty || b.cost - a.cost).slice(0, 5);
    const totalPartsCost = state.tickets.reduce((sum, t) => sum + partsCost(t), 0);
    return { paid, totalRevenue, average, delivered, onTimeRate, months, tech, statusSegments, topCustomers, topParts, totalPartsCost };
  }

  function pageReports() {
    const d = reportData();
    UI.reportData = d;
    const active = state.tickets.filter(isActive).length;
    const overdue = state.tickets.filter(isOverdue).length;
    const legend = d.statusSegments.map((s) => `<div class="legend-item">
      <span class="legend-dot" style="background:${s.color}"></span>
      <span>${U.esc(s.label)}</span>
      <strong>${U.fmtNumber(s.value)}</strong>
    </div>`).join('');

    const monthRows = d.months.slice().reverse().map((m, idx) => {
      const growth = m.growth == null
        ? '<span class="faint">—</span>'
        : `<span class="badge ${m.growth < 0 ? 'badge--red' : 'badge--green'} badge--plain">${m.growth < 0 ? '' : '+'}${m.growth}%</span>`;
      return `<tr>
        <td><span class="strong">${U.esc(m.label)}</span>${idx === 0 ? ' <span class="badge badge--blue">Hiện tại</span>' : ''}<div class="cell-sub">${m.key}</div></td>
        <td class="cell-tight">${U.fmtNumber(m.count)} phiếu</td>
        <td class="num strong">${U.fmtMoney(m.revenue)}</td>
        <td class="num hide-sm">${m.average ? U.fmtMoney(m.average) : '—'}</td>
        <td class="num">${growth}</td>
      </tr>`;
    }).join('');

    const topRows = d.topCustomers.length ? d.topCustomers.map((x) => `<button class="mini-item" data-action="view-customer" data-id="${U.esc(x.customer.id)}">
      ${avatar(x.customer.name, 'avatar--sm')}
      <span class="mini-item__body">
        <span class="mini-item__title">${U.esc(x.customer.name)}</span>
        <span class="mini-item__meta">${x.tickets} phiếu · ${U.esc(x.customer.phone)}</span>
      </span>
      <span class="mini-item__end">${U.fmtMoney(x.spent)}</span>
    </button>`).join('') : `<div class="notif-empty">${icon('users')}<div>Chưa có dữ liệu chi tiêu.</div></div>`;

    const topPartRows = d.topParts.length ? d.topParts.map((p) => `<div class="mini-item">
      <span class="mini-item__icon mini-item__icon--blue">${icon('box')}</span>
      <span class="mini-item__body">
        <span class="mini-item__title">${U.esc(p.name)}</span>
        <span class="mini-item__meta">${U.esc(p.sku || '—')} · ${U.esc(U.fmtMoney(p.cost))} · ${p.tickets} phiếu</span>
      </span>
      <span class="mini-item__end">${U.fmtNumber(p.qty)}</span>
    </div>`).join('') : `<div class="notif-empty">${icon('box')}<div>Chưa có linh kiện nào được sử dụng.</div></div>`;

    return pageHead(
      'Báo cáo',
      'Doanh thu, hiệu suất kỹ thuật viên và cơ cấu phiếu sửa chữa.',
      `<button class="btn btn--secondary" data-action="export-tickets">${icon('download')}Xuất dữ liệu</button>
       <button class="btn btn--primary" data-action="new-ticket">${icon('plus')}Tạo phiếu</button>`
    ) + `
      <div class="summary-strip">
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--green">${icon('money')}</span><div><strong title="${U.fmtMoney(d.totalRevenue)}">${U.esc(U.fmtCompact(d.totalRevenue))}</strong><span>Tổng doanh thu đã thu</span></div></div>
        <div class="summary-item"><span class="summary-item__icon">${icon('ticket')}</span><div><strong>${d.average ? U.esc(U.fmtCompact(d.average)) : '—'}</strong><span>Giá trị phiếu trung bình</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--amber">${icon('check-circle')}</span><div><strong>${d.onTimeRate == null ? '—' : d.onTimeRate + '%'}</strong><span>Tỉ lệ giao đúng hạn</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--red">${icon('alert')}</span><div><strong>${U.fmtNumber(active)}</strong><span>Đang xử lý · ${overdue} quá hạn</span></div></div>
      </div>

      <div class="report-grid">
        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Doanh thu theo tháng</h2><p class="card__sub">Sáu tháng gần nhất, theo ngày hoàn thành hoặc giao máy.</p></div>
          </div>
          <div class="card__body"><div class="chart-box" id="report-revenue"></div></div>
        </section>

        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Hiệu suất kỹ thuật viên</h2><p class="card__sub">Doanh thu từ các phiếu đã hoàn thành.</p></div>
          </div>
          <div class="card__body"><div class="hbar-list" id="report-tech"></div></div>
        </section>
      </div>

      <div class="report-grid">
        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Doanh thu chi tiết</h2><p class="card__sub">So sánh với tháng liền trước.</p></div>
          </div>
          <div class="table-wrap">
            <table class="table" style="min-width:520px">
              <thead><tr><th>Tháng</th><th>Số phiếu</th><th class="num">Doanh thu</th><th class="num hide-sm">TB / phiếu</th><th class="num">Tăng trưởng</th></tr></thead>
              <tbody>${monthRows}</tbody>
            </table>
          </div>
        </section>

        <div class="stack--tight">
          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Cơ cấu trạng thái</h2><p class="card__sub">Toàn bộ phiếu trong hệ thống.</p></div>
            </div>
            <div class="card__body">
              <div class="donut-wrap">
                <div class="donut" id="report-status"></div>
                <div class="donut-legend">${legend || '<span class="muted">Chưa có dữ liệu.</span>'}</div>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Top khách hàng</h2><p class="card__sub">Theo tổng chi tiêu đã thanh toán.</p></div>
            </div>
            <div class="card__body"><div class="mini-list">${topRows}</div></div>
          </section>

          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Top linh kiện sử dụng</h2><p class="card__sub">Theo số lượng dùng trong phiếu · tổng chi phí ${U.esc(U.fmtMoney(d.totalPartsCost))}.</p></div>
            </div>
            <div class="card__body"><div class="mini-list">${topPartRows}</div></div>
          </section>
        </div>
      </div>`;
  }

  function mountReportCharts() {
    const d = UI.reportData;
    if (!d) return;
    Charts.barChart($('#report-revenue'), {
      labels: d.months.map((m) => m.label),
      values: d.months.map((m) => m.revenue),
      format: U.fmtCompact,
      height: 260,
      ariaLabel: 'Doanh thu theo tháng'
    });
    Charts.hbar($('#report-tech'), {
      items: d.tech.map((t) => ({ label: t.name, value: t.revenue, color: 'var(--chart-1)' })),
      format: U.fmtCompact
    });
    Charts.donutChart($('#report-status'), {
      segments: d.statusSegments,
      size: 180,
      thickness: 22,
      centerValue: state.tickets.length,
      centerLabel: 'Phiếu',
      ariaLabel: 'Cơ cấu trạng thái phiếu sửa chữa'
    });
  }

  /* ------------------------------------------------------------
     Settings page
     ------------------------------------------------------------ */
  function pageSettings() {
    const s = state.settings;
    const theme = s.theme || 'system';
    return pageHead('Cài đặt', 'Thông tin trung tâm, giao diện và dữ liệu hệ thống.') + `
      <div class="settings-grid">
        <section class="card">
          <div class="card__head">
            <div><h2 class="card__title">Thông tin trung tâm</h2><p class="card__sub">Các thông tin này hiển thị trên phiếu in và trong ứng dụng.</p></div>
          </div>
          <div class="card__body">
            <form id="settings-form" class="form-grid form-grid--2" novalidate>
              <div class="field field--full">
                <label class="field__label" for="set-shop-name">Tên trung tâm <span class="req">*</span></label>
                <input class="input" id="set-shop-name" name="shopName" value="${U.esc(s.shopName)}" required />
              </div>
              <div class="field">
                <label class="field__label" for="set-phone">Số điện thoại</label>
                <input class="input" id="set-phone" name="phone" value="${U.esc(s.phone)}" />
              </div>
              <div class="field">
                <label class="field__label" for="set-email">Email</label>
                <input class="input" id="set-email" name="email" type="email" value="${U.esc(s.email)}" />
              </div>
              <div class="field field--full">
                <label class="field__label" for="set-address">Địa chỉ</label>
                <input class="input" id="set-address" name="address" value="${U.esc(s.address)}" />
              </div>
              <div class="field">
                <label class="field__label" for="set-warranty">Bảo hành mặc định (tháng)</label>
                <input class="input" id="set-warranty" name="defaultWarrantyMonths" type="number" min="0" max="120" step="1" value="${U.esc(s.defaultWarrantyMonths)}" />
              </div>
              <div class="field">
                <label class="field__label" for="set-threshold">Ngưỡng tồn kho thấp</label>
                <input class="input" id="set-threshold" name="lowStockThreshold" type="number" min="0" step="1" value="${U.esc(s.lowStockThreshold)}" />
                <span class="field__hint">Dùng làm giá trị gợi ý khi thêm linh kiện mới.</span>
              </div>
              <div class="field field--full">
                <button class="btn btn--primary" type="submit">${icon('check')}Lưu thay đổi</button>
              </div>
            </form>
          </div>
        </section>

        <div class="stack--tight">
          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Giao diện</h2><p class="card__sub">Chọn chế độ hiển thị phù hợp với bạn.</p></div>
            </div>
            <div class="card__body">
              <div class="theme-options">
                <label class="theme-option">
                  <input type="radio" name="theme" value="light" ${theme === 'light' ? 'checked' : ''} />
                  <strong>${icon('sun')}Sáng</strong><small>Nền sáng, phù hợp ban ngày</small>
                </label>
                <label class="theme-option">
                  <input type="radio" name="theme" value="dark" ${theme === 'dark' ? 'checked' : ''} />
                  <strong>${icon('moon')}Tối</strong><small>Giảm chói khi làm việc tối</small>
                </label>
                <label class="theme-option">
                  <input type="radio" name="theme" value="system" ${theme === 'system' ? 'checked' : ''} />
                  <strong>${icon('settings')}Hệ thống</strong><small>Theo cài đặt thiết bị</small>
                </label>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Dữ liệu</h2><p class="card__sub">Sao lưu, khôi phục hoặc đặt lại dữ liệu demo.</p></div>
            </div>
            <div class="card__body">
              <div class="data-actions">
                <button class="data-action" data-action="export-backup">
                  ${icon('download')}
                  <span><strong>Sao lưu toàn bộ dữ liệu</strong><small>Tải tệp JSON về máy để lưu trữ.</small></span>
                </button>
                <button class="data-action" data-action="import-backup">
                  ${icon('upload')}
                  <span><strong>Khôi phục từ tệp JSON</strong><small>Thay thế dữ liệu hiện tại bằng bản sao lưu.</small></span>
                </button>
                <button class="data-action" data-action="open-import">
                  ${icon('file')}
                  <span><strong>Nhập dữ liệu từ CSV</strong><small>Thêm nhanh khách hàng, thiết bị hoặc linh kiện.</small></span>
                </button>
                <button class="data-action data-action--danger" data-action="reset-data">
                  ${icon('refresh')}
                  <span><strong>Đặt lại dữ liệu mẫu</strong><small>Xóa thay đổi và nạp lại bộ dữ liệu demo.</small></span>
                </button>
              </div>
              <p class="settings-note" style="margin-top:14px">${icon('info')}<span>Dữ liệu được lưu trong localStorage của trình duyệt. Hãy sao lưu định kỳ nếu dùng cho công việc thực tế.</span></p>
            </div>
          </section>

          <section class="card">
            <div class="card__head">
              <div><h2 class="card__title">Tài khoản</h2><p class="card__sub">Phiên đăng nhập demo trên trình duyệt này.</p></div>
            </div>
            <div class="card__body">
              <div class="row" style="gap:12px">
                <span class="avatar avatar--lg">${U.esc((Auth.current() || Auth.DEMO).initials)}</span>
                <div style="min-width:0;flex:1">
                  <div class="strong">${U.esc((Auth.current() || Auth.DEMO).name)}</div>
                  <div class="muted" style="font-size:12px">${U.esc((Auth.current() || Auth.DEMO).role)}</div>
                </div>
                <button class="btn btn--secondary btn--sm" data-action="logout">${icon('logout')}Đăng xuất</button>
              </div>
              <p class="field__hint" style="margin-top:12px">BảoHành Pro · phiên bản 3.0 · dữ liệu cục bộ.</p>
            </div>
          </section>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------
     Board page (Kanban)
     ------------------------------------------------------------ */
  const BOARD_FLOW = ['received', 'diagnosing', 'repairing', 'waiting_parts', 'completed'];

  function boardTickets() {
    const q = norm(UI.board.q);
    return state.tickets.filter((t) => {
      if (BOARD_FLOW.indexOf(t.status) < 0) return false;
      if (UI.board.technician !== 'all' && t.technician !== UI.board.technician) return false;
      if (!q) return true;
      const customer = customerOf(t.customerId);
      const device = deviceOf(t.deviceId);
      return matches([t.id, t.issue, t.technician, customer ? customer.name : '', customer ? customer.phone : '', device ? deviceLabel(device) : '', device ? device.serial : ''].join(' '), q);
    }).sort(ticketSort);
  }

  function boardCard(t) {
    const customer = customerOf(t.customerId);
    const device = deviceOf(t.deviceId);
    const idx = BOARD_FLOW.indexOf(t.status);
    const overdue = isOverdue(t);
    return `<article class="board-card${overdue ? ' board-card--overdue' : ''}">
      <button class="board-card__main" data-action="view-ticket" data-id="${U.esc(t.id)}">
        <span class="board-card__top">
          <span class="mono strong">${U.esc(t.id)}</span>
          ${priorityBadge(t.priority)}
        </span>
        <span class="board-card__customer">${U.esc(customer ? customer.name : 'Khách đã xóa')}</span>
        <span class="board-card__device">${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')}</span>
        <span class="board-card__issue">${U.esc(t.issue)}</span>
        <span class="board-card__meta">
          <span>${icon('user')}${U.esc(t.technician || '—')}</span>
          <span class="${overdue ? 'text-danger strong' : ''}">${icon('calendar')}${U.fmtDate(t.dueAt)}</span>
        </span>
      </button>
      <div class="board-card__foot">
        <button class="icon-btn icon-btn--sm" data-action="board-move" data-id="${U.esc(t.id)}" data-dir="-1" aria-label="Lùi trạng thái phiếu ${U.esc(t.id)}" ${idx <= 0 ? 'disabled' : ''}>${icon('chevron-left')}</button>
        <span class="board-card__status">${STATUS[t.status].label}</span>
        <button class="icon-btn icon-btn--sm" data-action="board-move" data-id="${U.esc(t.id)}" data-dir="1" aria-label="Tiến trạng thái phiếu ${U.esc(t.id)}">${icon('chevron-right')}</button>
      </div>
    </article>`;
  }

  function pageBoard() {
    const list = boardTickets();
    const columns = BOARD_FLOW.map((status) => {
      const items = list.filter((t) => t.status === status);
      return `<section class="board-col board-col--${status}" aria-label="${U.esc(STATUS[status].label)}">
        <header class="board-col__head">
          <span class="board-col__dot" style="background:${STATUS_COLORS[status]}"></span>
          <h2 class="board-col__title">${U.esc(STATUS[status].label)}</h2>
          <span class="board-col__count">${items.length}</span>
        </header>
        <div class="board-col__body">${items.length ? items.map(boardCard).join('') : `<div class="board-col__empty">Không có phiếu</div>`}</div>
      </section>`;
    }).join('');
    return pageHead(
      'Bảng công việc',
      `${list.length} phiếu đang hiển thị · chuyển trạng thái nhanh bằng nút mũi tên trên thẻ.`,
      `<button class="btn btn--secondary" data-action="goto" data-page="tickets">${icon('list')}Xem dạng bảng</button>
       <button class="btn btn--primary" data-action="new-ticket">${icon('plus')}Tạo phiếu</button>`
    ) + `
      <div class="toolbar toolbar--card">
        <div class="toolbar__search">
          ${icon('search')}
          <input class="input" type="search" data-filter="board.q" value="${U.esc(UI.board.q)}" placeholder="Tìm mã phiếu, khách hàng, thiết bị..." aria-label="Tìm phiếu trên bảng công việc" />
        </div>
        <select class="select" data-filter="board.technician" aria-label="Lọc theo kỹ thuật viên">
          ${optionList([['all', 'Tất cả kỹ thuật viên']].concat(STAFF.map((s) => [s, s])), UI.board.technician)}
        </select>
        <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="board">${icon('refresh')}Xóa lọc</button>
        <span class="toolbar__count"><strong>${list.length}</strong> phiếu</span>
      </div>
      <div class="board" role="region" aria-label="Bảng công việc theo trạng thái">${columns}</div>`;
  }

  /* ------------------------------------------------------------
     Appointments page
     ------------------------------------------------------------ */
  function filteredAppointments() {
    const q = norm(UI.appointment.q);
    return (state.appointments || []).filter((a) => {
      if (UI.appointment.status !== 'all' && a.status !== UI.appointment.status) return false;
      if (UI.appointment.type !== 'all' && a.type !== UI.appointment.type) return false;
      if (!q) return true;
      const customer = customerOf(a.customerId);
      return matches([a.id, a.title, a.note, a.ticketId, customer ? customer.name : '', customer ? customer.phone : ''].join(' '), q);
    }).sort((a, b) => {
      const rank = { scheduled: 0, done: 1, cancelled: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return (U.parseDate(a.at) || 0) - (U.parseDate(b.at) || 0);
    });
  }

  function appointmentRow(a) {
    const customer = customerOf(a.customerId);
    const type = APPOINTMENT_TYPES[a.type] || APPOINTMENT_TYPES.consult;
    const status = APPOINTMENT_STATUS[a.status] || APPOINTMENT_STATUS.scheduled;
    const overdue = a.status === 'scheduled' && U.daysUntil(a.at) < 0;
    return `<tr>
      <td>
        <div class="strong">${U.fmtDate(a.at)}</div>
        <div class="cell-sub">${U.fmtTime(a.at)} · ${U.fmtNumber(a.duration)} phút</div>
      </td>
      <td>
        <div class="cell-main"><span class="strong truncate">${U.esc(a.title)}</span></div>
        <div class="cell-sub mono">${U.esc(a.id)}${a.ticketId ? ' · ' + U.esc(a.ticketId) : ''}</div>
      </td>
      <td>
        <div class="strong truncate">${U.esc(customer ? customer.name : 'Khách đã xóa')}</div>
        <div class="cell-sub">${U.esc(customer ? customer.phone : '—')}</div>
      </td>
      <td>${badge(type.label, type.tone, false)}</td>
      <td>${badge(status.label, status.tone)}${overdue ? '<div class="cell-sub text-danger">Đã qua giờ hẹn</div>' : ''}</td>
      <td class="row-actions">
        ${a.status === 'scheduled' ? `<button class="icon-btn icon-btn--sm" data-action="appointment-done" data-id="${U.esc(a.id)}" aria-label="Đánh dấu hoàn tất ${U.esc(a.id)}">${icon('check')}</button>
        <button class="icon-btn icon-btn--sm" data-action="appointment-cancel" data-id="${U.esc(a.id)}" aria-label="Hủy lịch hẹn ${U.esc(a.id)}">${icon('x')}</button>` : ''}
        <button class="icon-btn icon-btn--sm" data-action="edit-appointment" data-id="${U.esc(a.id)}" aria-label="Sửa lịch hẹn ${U.esc(a.id)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-appointment" data-id="${U.esc(a.id)}" aria-label="Xóa lịch hẹn ${U.esc(a.id)}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function pageAppointments() {
    const all = filteredAppointments();
    const pg = paginate(all, 'appointment');
    const scheduled = (state.appointments || []).filter((a) => a.status === 'scheduled');
    const today = scheduled.filter((a) => U.daysUntil(a.at) === 0).length;
    const soon = scheduled.filter((a) => U.daysUntil(a.at) > 0 && U.daysUntil(a.at) <= 7).length;
    const late = scheduled.filter((a) => U.daysUntil(a.at) < 0).length;
    const rows = pg.items.length ? pg.items.map(appointmentRow).join('') : `<tr><td colspan="6">${emptyState('calendar', 'Không có lịch hẹn phù hợp', 'Thay đổi bộ lọc hoặc tạo lịch hẹn mới cho khách hàng.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="appointment">Xóa bộ lọc</button>')}</td></tr>`;
    return pageHead(
      'Lịch hẹn & nhắc việc',
      `${scheduled.length} lịch đang chờ · ${today} lịch hôm nay · ${late} lịch đã qua giờ hẹn.`,
      `<button class="btn btn--primary" data-action="new-appointment">${icon('plus')}Tạo lịch hẹn</button>`
    ) + `
      <div class="summary-strip">
        <div class="summary-item"><span class="summary-item__icon">${icon('calendar')}</span><div><strong>${U.fmtNumber(today)}</strong><span>Hẹn hôm nay</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--amber">${icon('clock')}</span><div><strong>${U.fmtNumber(soon)}</strong><span>Trong 7 ngày tới</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--red">${icon('alert')}</span><div><strong>${U.fmtNumber(late)}</strong><span>Đã qua giờ hẹn</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--green">${icon('check-circle')}</span><div><strong>${U.fmtNumber((state.appointments || []).filter((a) => a.status === 'done').length)}</strong><span>Đã hoàn tất</span></div></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="appointment.q" value="${U.esc(UI.appointment.q)}" placeholder="Tìm tiêu đề, khách hàng, mã phiếu..." aria-label="Tìm lịch hẹn" />
          </div>
          <select class="select" data-filter="appointment.status" aria-label="Lọc theo trạng thái lịch hẹn">
            ${optionList([['all', 'Tất cả trạng thái']].concat(Object.keys(APPOINTMENT_STATUS).map((k) => [k, APPOINTMENT_STATUS[k].label])), UI.appointment.status)}
          </select>
          <select class="select" data-filter="appointment.type" aria-label="Lọc theo loại lịch hẹn">
            ${optionList([['all', 'Tất cả loại']].concat(Object.keys(APPOINTMENT_TYPES).map((k) => [k, APPOINTMENT_TYPES[k].label])), UI.appointment.type)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="appointment">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Thời gian</th><th>Lịch hẹn</th><th>Khách hàng</th><th>Loại</th><th>Trạng thái</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${pagerHtml('appointment', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Services page
     ------------------------------------------------------------ */
  function filteredServices() {
    const q = norm(UI.service.q);
    return (state.services || []).filter((s) => {
      if (UI.service.category !== 'all' && s.category !== UI.service.category) return false;
      if (UI.service.active === 'active' && !s.active) return false;
      if (UI.service.active === 'inactive' && s.active) return false;
      if (!q) return true;
      return matches([s.id, s.sku, s.name, s.category, s.description].join(' '), q);
    }).sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
  }

  function serviceRow(s) {
    return `<tr>
      <td>
        <div class="cell-main">${icon('wrench')}<span class="truncate">${U.esc(s.name)}</span></div>
        <div class="cell-sub mono">${U.esc(s.id)} · ${U.esc(s.sku || '—')}</div>
      </td>
      <td>${badge(s.category, 'slate', false)}</td>
      <td class="num strong">${U.fmtMoney(s.price)}</td>
      <td class="num hide-sm">${U.fmtNumber(s.duration)} phút</td>
      <td>${s.active ? badge('Đang áp dụng', 'green') : badge('Tạm ngưng', 'slate')}</td>
      <td class="hide-md"><span class="truncate">${U.esc(s.description || '—')}</span></td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="edit-service" data-id="${U.esc(s.id)}" aria-label="Sửa dịch vụ ${U.esc(s.name)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-service" data-id="${U.esc(s.id)}" aria-label="Xóa dịch vụ ${U.esc(s.name)}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function pageServices() {
    const all = filteredServices();
    const pg = paginate(all, 'service');
    const active = (state.services || []).filter((s) => s.active).length;
    const avg = all.length ? all.reduce((sum, s) => sum + (Number(s.price) || 0), 0) / all.length : 0;
    const rows = pg.items.length ? pg.items.map(serviceRow).join('') : `<tr><td colspan="7">${emptyState('wrench', 'Không có dịch vụ phù hợp', 'Thêm dịch vụ mới hoặc thay đổi bộ lọc.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="service">Xóa bộ lọc</button>')}</td></tr>`;
    return pageHead(
      'Bảng giá dịch vụ',
      `${(state.services || []).length} dịch vụ · ${active} đang áp dụng · giá trung bình ${U.fmtMoney(avg)}.`,
      `<button class="btn btn--primary" data-action="new-service">${icon('plus')}Thêm dịch vụ</button>`
    ) + `
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="service.q" value="${U.esc(UI.service.q)}" placeholder="Tìm tên, mã, mô tả dịch vụ..." aria-label="Tìm dịch vụ" />
          </div>
          <select class="select" data-filter="service.category" aria-label="Lọc theo nhóm dịch vụ">
            ${optionList([['all', 'Tất cả nhóm']].concat(SERVICE_CATEGORIES.map((c) => [c, c])), UI.service.category)}
          </select>
          <select class="select" data-filter="service.active" aria-label="Lọc theo trạng thái dịch vụ">
            ${optionList([['all', 'Tất cả trạng thái'], ['active', 'Đang áp dụng'], ['inactive', 'Tạm ngưng']], UI.service.active)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="service">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Dịch vụ</th><th>Nhóm</th><th class="num">Đơn giá</th><th class="num hide-sm">Thời gian</th><th>Trạng thái</th><th class="hide-md">Mô tả</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${pagerHtml('service', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Suppliers & purchase orders
     ------------------------------------------------------------ */
  function filteredSuppliers() {
    const q = norm(UI.supplier.q);
    return (state.suppliers || []).filter((s) => {
      if (!q) return true;
      return matches([s.id, s.name, s.phone, s.email, s.address, s.note].join(' '), q);
    }).sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
  }

  function supplierRow(s) {
    const purchases = (state.purchases || []).filter((p) => p.supplierId === s.id);
    const value = purchases.reduce((sum, p) => sum + (Number(p.total) || 0), 0);
    return `<tr>
      <td>
        <div class="cell-main">${icon('truck')}<span class="truncate">${U.esc(s.name)}</span></div>
        <div class="cell-sub mono">${U.esc(s.id)}</div>
      </td>
      <td><div class="strong">${U.esc(s.phone || '—')}</div><div class="cell-sub truncate">${U.esc(s.email || '—')}</div></td>
      <td class="hide-md"><span class="truncate">${U.esc(s.address || '—')}</span></td>
      <td class="cell-tight"><span class="strong">${purchases.length}</span> <span class="muted">phiếu nhập</span></td>
      <td class="num hide-sm">${value ? U.fmtMoney(value) : '—'}</td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="new-purchase" data-supplier="${U.esc(s.id)}" aria-label="Tạo phiếu nhập cho ${U.esc(s.name)}">${icon('plus')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-supplier" data-id="${U.esc(s.id)}" aria-label="Sửa nhà cung cấp ${U.esc(s.name)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-supplier" data-id="${U.esc(s.id)}" aria-label="Xóa nhà cung cấp ${U.esc(s.name)}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function purchaseRow(p) {
    const supplier = supplierById(p.supplierId);
    const meta = PURCHASE_STATUS[p.status] || PURCHASE_STATUS.draft;
    const qty = (p.items || []).reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    return `<tr>
      <td>
        <button class="link-strong mono" data-action="view-purchase" data-id="${U.esc(p.id)}">${U.esc(p.id)}</button>
        <div class="cell-sub">${U.fmtDate(p.at)}</div>
      </td>
      <td><div class="strong truncate">${U.esc(supplier ? supplier.name : 'Nhà cung cấp đã xóa')}</div><div class="cell-sub">${(p.items || []).length} mặt hàng · ${U.fmtNumber(qty)} đơn vị</div></td>
      <td>${badge(meta.label, meta.tone)}</td>
      <td class="num strong">${U.fmtMoney(p.total)}</td>
      <td class="hide-md"><span class="truncate">${U.esc(p.note || '—')}</span></td>
      <td class="row-actions">
        ${p.status === 'draft' ? `<button class="icon-btn icon-btn--sm" data-action="receive-purchase" data-id="${U.esc(p.id)}" aria-label="Nhập kho phiếu ${U.esc(p.id)}">${icon('package-check')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-purchase" data-id="${U.esc(p.id)}" aria-label="Sửa phiếu nhập ${U.esc(p.id)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-purchase" data-id="${U.esc(p.id)}" aria-label="Xóa phiếu nhập ${U.esc(p.id)}">${icon('trash')}</button>` : `<button class="icon-btn icon-btn--sm" data-action="view-purchase" data-id="${U.esc(p.id)}" aria-label="Xem phiếu nhập ${U.esc(p.id)}">${icon('eye')}</button>`}
      </td>
    </tr>`;
  }

  function pageSuppliers() {
    const all = filteredSuppliers();
    const pg = paginate(all, 'supplier');
    const purchases = (state.purchases || []).slice().sort((a, b) => (U.parseDate(b.at) || 0) - (U.parseDate(a.at) || 0));
    const totalValue = purchases.filter((p) => p.status === 'received').reduce((sum, p) => sum + (Number(p.total) || 0), 0);
    const drafts = purchases.filter((p) => p.status === 'draft').length;
    const supplierRows = pg.items.length ? pg.items.map(supplierRow).join('') : `<tr><td colspan="6">${emptyState('truck', 'Chưa có nhà cung cấp', 'Thêm nhà cung cấp để tạo phiếu nhập kho và theo dõi công nợ.', '<button class="btn btn--secondary" data-action="new-supplier">Thêm nhà cung cấp</button>')}</td></tr>`;
    const purchaseRows = purchases.length ? purchases.map(purchaseRow).join('') : `<tr><td colspan="6">${emptyState('package-check', 'Chưa có phiếu nhập kho', 'Tạo phiếu nhập để bổ sung linh kiện vào kho.', '<button class="btn btn--secondary" data-action="new-purchase">Tạo phiếu nhập</button>')}</td></tr>`;
    return pageHead(
      'Nhà cung cấp & nhập kho',
      `${(state.suppliers || []).length} nhà cung cấp · ${purchases.length} phiếu nhập · ${drafts} phiếu tạm.`,
      `<button class="btn btn--secondary" data-action="new-supplier">${icon('plus')}Thêm nhà cung cấp</button>
       <button class="btn btn--primary" data-action="new-purchase">${icon('package-check')}Tạo phiếu nhập</button>`
    ) + `
      <div class="summary-strip">
        <div class="summary-item"><span class="summary-item__icon">${icon('truck')}</span><div><strong>${U.fmtNumber((state.suppliers || []).length)}</strong><span>Nhà cung cấp</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--amber">${icon('file')}</span><div><strong>${U.fmtNumber(drafts)}</strong><span>Phiếu nhập tạm</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--green">${icon('money')}</span><div><strong>${U.esc(U.fmtCompact(totalValue))}</strong><span>Giá trị đã nhập</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--red">${icon('box')}</span><div><strong>${U.fmtNumber(state.parts.filter((p) => Number(p.stock) <= Number(p.minStock)).length)}</strong><span>Mã cần nhập thêm</span></div></div>
      </div>

      <section class="card">
        <div class="card__head"><div><h2 class="card__title">Danh sách nhà cung cấp</h2><p class="card__sub">Liên hệ và giá trị nhập hàng theo từng đối tác.</p></div></div>
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="supplier.q" value="${U.esc(UI.supplier.q)}" placeholder="Tìm tên, điện thoại, email..." aria-label="Tìm nhà cung cấp" />
          </div>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="supplier">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Nhà cung cấp</th><th>Liên hệ</th><th class="hide-md">Địa chỉ</th><th>Phiếu nhập</th><th class="num hide-sm">Giá trị</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead>
            <tbody>${supplierRows}</tbody>
          </table>
        </div>
        ${pagerHtml('supplier', pg)}
      </section>

      <section class="card">
        <div class="card__head"><div><h2 class="card__title">Phiếu nhập kho</h2><p class="card__sub">Phiếu tạm có thể sửa hoặc xóa; phiếu đã nhập sẽ khóa và cộng tồn kho.</p></div></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Phiếu</th><th>Nhà cung cấp</th><th>Trạng thái</th><th class="num">Tổng tiền</th><th class="hide-md">Ghi chú</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead>
            <tbody>${purchaseRows}</tbody>
          </table>
        </div>
      </section>`;
  }

  /* ------------------------------------------------------------
     Invoices page
     ------------------------------------------------------------ */
  function filteredInvoices() {
    const q = norm(UI.invoice.q);
    return (state.invoices || []).filter((inv) => {
      const totals = Store.invoiceTotals(inv);
      const overdue = invoiceOverdue(inv);
      if (UI.invoice.status === 'unpaid' && !(totals.balance > 0 && totals.paid <= 0)) return false;
      if (UI.invoice.status === 'partial' && !(totals.balance > 0 && totals.paid > 0)) return false;
      if (UI.invoice.status === 'paid' && totals.balance > 0) return false;
      if (UI.invoice.status === 'overdue' && !overdue) return false;
      if (!q) return true;
      const ticket = Store.ticketById(inv.ticketId);
      const customer = ticket ? customerOf(ticket.customerId) : null;
      return matches([inv.id, inv.ticketId, inv.note, ticket ? ticket.issue : '', customer ? customer.name : '', customer ? customer.phone : ''].join(' '), q);
    }).sort((a, b) => (U.parseDate(b.issuedAt) || 0) - (U.parseDate(a.issuedAt) || 0));
  }

  function invoiceRow(inv) {
    const t = Store.invoiceTotals(inv);
    const ticket = Store.ticketById(inv.ticketId);
    const customer = ticket ? customerOf(ticket.customerId) : null;
    const overdue = invoiceOverdue(inv);
    return `<tr>
      <td>
        <button class="link-strong mono" data-action="view-invoice" data-id="${U.esc(inv.id)}">${U.esc(inv.id)}</button>
        <div class="cell-sub">${U.fmtDate(inv.issuedAt)}</div>
      </td>
      <td>
        <div class="strong truncate">${U.esc(customer ? customer.name : 'Khách đã xóa')}</div>
        <div class="cell-sub mono">${U.esc(inv.ticketId || '—')}</div>
      </td>
      <td class="cell-tight">${U.fmtDate(inv.dueAt)}${overdue ? '<div class="cell-sub text-danger">Quá hạn</div>' : ''}</td>
      <td class="num strong">${U.fmtMoney(t.total)}</td>
      <td class="num">${t.paid ? U.fmtMoney(t.paid) : '<span class="faint">—</span>'}</td>
      <td class="num ${t.balance ? 'strong text-danger' : 'muted'}">${t.balance ? U.fmtMoney(t.balance) : 'Đủ'}</td>
      <td>${badge(invoiceLabel(inv), invoiceTone(inv))}</td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="view-invoice" data-id="${U.esc(inv.id)}" aria-label="Xem hóa đơn ${U.esc(inv.id)}">${icon('eye')}</button>
        ${t.balance > 0 ? `<button class="icon-btn icon-btn--sm" data-action="invoice-payment" data-id="${U.esc(inv.id)}" aria-label="Ghi thanh toán ${U.esc(inv.id)}">${icon('wallet')}</button>` : ''}
        <button class="icon-btn icon-btn--sm" data-action="edit-invoice" data-id="${U.esc(inv.id)}" aria-label="Sửa hóa đơn ${U.esc(inv.id)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm" data-action="print-invoice" data-id="${U.esc(inv.id)}" aria-label="In hóa đơn ${U.esc(inv.id)}">${icon('printer')}</button>
      </td>
    </tr>`;
  }

  function pageInvoices() {
    const all = filteredInvoices();
    const pg = paginate(all, 'invoice');
    const totals = (state.invoices || []).reduce((acc, inv) => {
      const t = Store.invoiceTotals(inv);
      acc.total += t.total;
      acc.paid += t.paid;
      acc.balance += t.balance;
      if (invoiceOverdue(inv)) acc.overdue += 1;
      return acc;
    }, { total: 0, paid: 0, balance: 0, overdue: 0 });
    const rows = pg.items.length ? pg.items.map(invoiceRow).join('') : `<tr><td colspan="8">${emptyState('receipt', 'Chưa có hóa đơn phù hợp', 'Tạo hóa đơn từ phiếu sửa chữa hoặc thay đổi bộ lọc.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="invoice">Xóa bộ lọc</button>')}</td></tr>`;
    return pageHead(
      'Hóa đơn & thanh toán',
      `${(state.invoices || []).length} hóa đơn · còn phải thu ${U.fmtMoney(totals.balance)} · ${totals.overdue} hóa đơn quá hạn.`,
      `<button class="btn btn--secondary" data-action="export-invoices">${icon('download')}Xuất CSV</button>
       <button class="btn btn--primary" data-action="new-invoice">${icon('plus')}Tạo hóa đơn</button>`
    ) + `
      <div class="summary-strip">
        <div class="summary-item"><span class="summary-item__icon">${icon('receipt')}</span><div><strong>${U.esc(U.fmtCompact(totals.total))}</strong><span>Tổng giá trị hóa đơn</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--green">${icon('wallet')}</span><div><strong>${U.esc(U.fmtCompact(totals.paid))}</strong><span>Đã thu</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--amber">${icon('clock')}</span><div><strong>${U.esc(U.fmtCompact(totals.balance))}</strong><span>Còn phải thu</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--red">${icon('alert')}</span><div><strong>${U.fmtNumber(totals.overdue)}</strong><span>Hóa đơn quá hạn</span></div></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="invoice.q" value="${U.esc(UI.invoice.q)}" placeholder="Tìm mã hóa đơn, khách hàng, phiếu..." aria-label="Tìm hóa đơn" />
          </div>
          <select class="select" data-filter="invoice.status" aria-label="Lọc theo trạng thái hóa đơn">
            ${optionList([['all', 'Tất cả trạng thái'], ['unpaid', 'Chưa thanh toán'], ['partial', 'Thanh toán một phần'], ['paid', 'Đã thanh toán'], ['overdue', 'Quá hạn']], UI.invoice.status)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="invoice">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Hóa đơn</th><th>Khách hàng</th><th>Hạn thu</th><th class="num">Tổng tiền</th><th class="num">Đã thu</th><th class="num">Còn lại</th><th>Trạng thái</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${pagerHtml('invoice', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Warranty certificates page
     ------------------------------------------------------------ */
  function filteredCertificates() {
    const q = norm(UI.certificate.q);
    return (state.certificates || []).filter((cert) => {
      const st = Store.certificateStatus(cert);
      if (UI.certificate.status !== 'all' && st.status !== UI.certificate.status) return false;
      if (!q) return true;
      const customer = customerOf(cert.customerId);
      const device = deviceOf(cert.deviceId);
      return matches([cert.id, cert.ticketId, cert.serial, cert.terms, cert.note, customer ? customer.name : '', customer ? customer.phone : '', device ? deviceLabel(device) : ''].join(' '), q);
    }).sort((a, b) => (U.parseDate(a.endAt) || 0) - (U.parseDate(b.endAt) || 0));
  }

  function certificateRow(cert) {
    const st = Store.certificateStatus(cert);
    const customer = customerOf(cert.customerId);
    const device = deviceOf(cert.deviceId);
    return `<tr>
      <td>
        <button class="link-strong mono" data-action="view-certificate" data-id="${U.esc(cert.id)}">${U.esc(cert.id)}</button>
        <div class="cell-sub mono">${U.esc(cert.ticketId || '—')}</div>
      </td>
      <td>
        <div class="strong truncate">${U.esc(customer ? customer.name : 'Khách đã xóa')}</div>
        <div class="cell-sub">${U.esc(customer ? customer.phone : '—')}</div>
      </td>
      <td>
        <div class="strong truncate">${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')}</div>
        <div class="cell-sub mono">${U.esc(cert.serial || '—')}</div>
      </td>
      <td class="cell-tight">${U.fmtDate(cert.startAt)} → ${U.fmtDate(cert.endAt)}<div class="cell-sub">${U.fmtNumber(cert.months)} tháng</div></td>
      <td>${badge(st.label, st.tone)}${st.status === 'expiring' ? `<div class="cell-sub text-danger">Còn ${st.days} ngày</div>` : st.status === 'expired' ? `<div class="cell-sub text-danger">Đã hết ${Math.abs(st.days)} ngày</div>` : ''}</td>
      <td class="row-actions">
        <button class="icon-btn icon-btn--sm" data-action="view-certificate" data-id="${U.esc(cert.id)}" aria-label="Xem phiếu bảo hành ${U.esc(cert.id)}">${icon('eye')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-certificate" data-id="${U.esc(cert.id)}" aria-label="Sửa phiếu bảo hành ${U.esc(cert.id)}">${icon('edit')}</button>
        <button class="icon-btn icon-btn--sm" data-action="print-certificate" data-id="${U.esc(cert.id)}" aria-label="In phiếu bảo hành ${U.esc(cert.id)}">${icon('printer')}</button>
        <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-certificate" data-id="${U.esc(cert.id)}" aria-label="Xóa phiếu bảo hành ${U.esc(cert.id)}">${icon('trash')}</button>
      </td>
    </tr>`;
  }

  function pageWarranties() {
    const all = filteredCertificates();
    const pg = paginate(all, 'certificate');
    const counts = (state.certificates || []).reduce((acc, c) => {
      const st = Store.certificateStatus(c).status;
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    }, {});
    const rows = pg.items.length ? pg.items.map(certificateRow).join('') : `<tr><td colspan="6">${emptyState('award', 'Chưa có phiếu bảo hành phù hợp', 'Cấp phiếu bảo hành từ phiếu sửa chữa đã hoàn thành hoặc thay đổi bộ lọc.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="certificate">Xóa bộ lọc</button>')}</td></tr>`;
    return pageHead(
      'Phiếu bảo hành',
      `${(state.certificates || []).length} phiếu đã cấp · ${counts.expiring || 0} sắp hết hạn · ${counts.expired || 0} đã hết hạn.`,
      `<button class="btn btn--secondary" data-action="export-certificates">${icon('download')}Xuất CSV</button>
       <button class="btn btn--primary" data-action="new-certificate">${icon('plus')}Cấp phiếu bảo hành</button>`
    ) + `
      <div class="summary-strip">
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--green">${icon('shield')}</span><div><strong>${U.fmtNumber(counts.active || 0)}</strong><span>Đang hiệu lực</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--amber">${icon('clock')}</span><div><strong>${U.fmtNumber(counts.expiring || 0)}</strong><span>Sắp hết hạn (≤30 ngày)</span></div></div>
        <div class="summary-item"><span class="summary-item__icon summary-item__icon--red">${icon('alert')}</span><div><strong>${U.fmtNumber(counts.expired || 0)}</strong><span>Đã hết hạn</span></div></div>
        <div class="summary-item"><span class="summary-item__icon">${icon('award')}</span><div><strong>${U.fmtNumber((state.certificates || []).length)}</strong><span>Tổng phiếu đã cấp</span></div></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="certificate.q" value="${U.esc(UI.certificate.q)}" placeholder="Tìm mã phiếu, serial, khách hàng..." aria-label="Tìm phiếu bảo hành" />
          </div>
          <select class="select" data-filter="certificate.status" aria-label="Lọc theo trạng thái bảo hành">
            ${optionList([['all', 'Tất cả trạng thái'], ['active', 'Đang hiệu lực'], ['expiring', 'Sắp hết hạn'], ['expired', 'Đã hết hạn']], UI.certificate.status)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="certificate">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count"><strong>${all.length}</strong> kết quả</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Phiếu</th><th>Khách hàng</th><th>Thiết bị</th><th>Thời hạn</th><th>Trạng thái</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${pagerHtml('certificate', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Activity log page
     ------------------------------------------------------------ */
  const ACTIVITY_META = {
    create: { label: 'Tạo mới', tone: 'blue', icon: 'plus' },
    update: { label: 'Cập nhật', tone: 'amber', icon: 'edit' },
    delete: { label: 'Xóa', tone: 'red', icon: 'trash' },
    status: { label: 'Đổi trạng thái', tone: 'violet', icon: 'refresh' },
    payment: { label: 'Thanh toán', tone: 'green', icon: 'wallet' },
    stock: { label: 'Kho', tone: 'orange', icon: 'box' },
    receive: { label: 'Nhập kho', tone: 'green', icon: 'package-check' },
    import: { label: 'Nhập dữ liệu', tone: 'violet', icon: 'upload' },
    settings: { label: 'Cài đặt', tone: 'slate', icon: 'settings' },
    backup: { label: 'Sao lưu', tone: 'blue', icon: 'download' },
    restore: { label: 'Khôi phục', tone: 'violet', icon: 'upload' },
    reset: { label: 'Đặt lại', tone: 'red', icon: 'refresh' },
    print: { label: 'In ấn', tone: 'slate', icon: 'printer' }
  };

  const ENTITY_LABELS = {
    ticket: 'Phiếu sửa chữa', customer: 'Khách hàng', device: 'Thiết bị', part: 'Linh kiện',
    service: 'Dịch vụ', supplier: 'Nhà cung cấp', purchase: 'Phiếu nhập', invoice: 'Hóa đơn',
    certificate: 'Phiếu bảo hành', appointment: 'Lịch hẹn', settings: 'Cài đặt', system: 'Hệ thống'
  };

  function filteredActivity() {
    const q = norm(UI.activity.q);
    return (state.activity || []).filter((a) => {
      if (UI.activity.action !== 'all' && a.action !== UI.activity.action) return false;
      if (UI.activity.entity !== 'all' && a.entity !== UI.activity.entity) return false;
      if (!q) return true;
      return matches([a.id, a.actor, a.action, a.entity, a.entityId, a.summary].join(' '), q);
    }).sort((a, b) => (U.parseDate(b.at) || 0) - (U.parseDate(a.at) || 0));
  }

  function activityRow(a) {
    const meta = ACTIVITY_META[a.action] || ACTIVITY_META.update;
    return `<li class="activity-item">
      <span class="activity-item__icon activity-item__icon--${meta.tone}">${icon(meta.icon)}</span>
      <div class="activity-item__body">
        <div class="activity-item__title"><strong>${U.esc(a.actor)}</strong> ${U.esc(a.summary)}</div>
        <div class="activity-item__meta">
          ${badge(meta.label, meta.tone, false)}
          <span>${U.esc(ENTITY_LABELS[a.entity] || a.entity)}</span>
          ${a.entityId ? `<span class="mono">${U.esc(a.entityId)}</span>` : ''}
          <span>${U.fmtDateTime(a.at)}</span>
        </div>
      </div>
    </li>`;
  }

  function pageActivity() {
    const all = filteredActivity();
    const pg = paginate(all, 'activity');
    const actions = Object.keys(ACTIVITY_META);
    const entities = Object.keys(ENTITY_LABELS);
    const list = pg.items.length ? `<ul class="activity-list">${pg.items.map(activityRow).join('')}</ul>` : emptyState('history', 'Chưa có hoạt động phù hợp', 'Thao tác tạo, sửa, thanh toán và nhập kho sẽ được ghi lại tại đây.', '<button class="btn btn--secondary" data-action="clear-filters" data-scope="activity">Xóa bộ lọc</button>');
    return pageHead(
      'Nhật ký hoạt động',
      `${(state.activity || []).length} bản ghi · tra soát thao tác quan trọng trên hệ thống.`,
      `<button class="btn btn--secondary" data-action="export-activity">${icon('download')}Xuất CSV</button>`
    ) + `
      <section class="card">
        <div class="toolbar">
          <div class="toolbar__search">
            ${icon('search')}
            <input class="input" type="search" data-filter="activity.q" value="${U.esc(UI.activity.q)}" placeholder="Tìm người thao tác, nội dung, mã đối tượng..." aria-label="Tìm nhật ký hoạt động" />
          </div>
          <select class="select" data-filter="activity.action" aria-label="Lọc theo loại thao tác">
            ${optionList([['all', 'Tất cả thao tác']].concat(actions.map((k) => [k, ACTIVITY_META[k].label])), UI.activity.action)}
          </select>
          <select class="select" data-filter="activity.entity" aria-label="Lọc theo đối tượng">
            ${optionList([['all', 'Tất cả đối tượng']].concat(entities.map((k) => [k, ENTITY_LABELS[k]])), UI.activity.entity)}
          </select>
          <button class="btn btn--ghost btn--sm" data-action="clear-filters" data-scope="activity">${icon('refresh')}Xóa lọc</button>
          <span class="toolbar__count"><strong>${all.length}</strong> bản ghi</span>
        </div>
        <div class="card__body">${list}</div>
        ${pagerHtml('activity', pg)}
      </section>`;
  }

  /* ------------------------------------------------------------
     Modal system
     ------------------------------------------------------------ */
  let modalTimer = 0;

  function openModal(opts) {
    const o = opts || {};
    const root = $('#modal-root');
    if (!root) return null;
    clearTimeout(modalTimer);
    if (!UI.modalOpen) UI.lastFocus = document.activeElement;
    const drawer = !!o.drawer;
    const size = o.size ? ' modal--' + o.size : '';
    const footer = o.footer ? `<div class="modal__foot ${o.footerSplit ? 'modal__foot--split' : ''}">${o.footer}</div>` : '';
    root.innerHTML = `<div class="modal-overlay ${drawer ? 'modal-overlay--drawer' : ''}" data-action="modal-backdrop">
      <div class="modal ${drawer ? 'modal--drawer' : ''}${size}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
        <div class="modal__head">
          <div>
            <h2 class="modal__title" id="modal-title">${U.esc(o.title || '')}</h2>
            ${o.sub ? `<p class="modal__sub">${o.sub}</p>` : ''}
          </div>
          <button class="icon-btn" data-action="close-modal" aria-label="Đóng hộp thoại">${icon('x')}</button>
        </div>
        <div class="modal__body">${o.body || ''}</div>
        ${footer}
      </div>
    </div>`;
    document.body.classList.add('modal-open');
    document.body.classList.toggle('modal-open--drawer', drawer);
    UI.modalOpen = true;
    const modal = $('.modal', root);
    requestAnimationFrame(() => {
      if (modal) modal.classList.add('is-open');
      const foot = $('.modal__foot', root);
      if (drawer && foot) {
        const h = Math.ceil(foot.getBoundingClientRect().height);
        if (h) document.documentElement.style.setProperty('--drawer-foot', h + 'px');
      }
    });
    const focusTarget = o.focus ? $(o.focus, root) : $('input:not([type="hidden"]), select, textarea, button', root);
    if (focusTarget) setTimeout(() => { try { focusTarget.focus({ preventScroll: true }); } catch (err) { /* noop */ } }, 40);
    return modal;
  }

  function closeModal(force) {
    const root = $('#modal-root');
    if (!root) return;
    const overlay = $('.modal-overlay', root);
    if (!overlay) {
      UI.modalOpen = false;
      document.body.classList.remove('modal-open');
      document.body.classList.remove('modal-open--drawer');
      return;
    }
    const modal = $('.modal', root);
    UI.modalOpen = false;
    UI.confirmAction = null;
    document.body.classList.remove('modal-open');
    document.body.classList.remove('modal-open--drawer');
    clearTimeout(modalTimer);
    if (force) {
      root.innerHTML = '';
    } else {
      if (modal) modal.classList.remove('is-open');
      modalTimer = setTimeout(() => { root.innerHTML = ''; }, 180);
    }
    if (UI.lastFocus && document.contains(UI.lastFocus)) {
      try { UI.lastFocus.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
    UI.lastFocus = null;
  }

  function trapFocus(event) {
    if (!UI.modalOpen || event.key !== 'Tab') return;
    const root = $('#modal-root');
    if (!root) return;
    const focusables = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!root.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function confirmDialog(opts) {
    const o = opts || {};
    UI.confirmAction = o.onConfirm || null;
    openModal({
      title: o.title || 'Xác nhận thao tác',
      sub: o.sub || '',
      size: 'sm',
      body: `<p class="confirm-text">${o.text || ''}</p>`,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn ${o.tone === 'danger' ? 'btn--danger' : 'btn--primary'}" data-action="confirm-ok">${U.esc(o.confirmLabel || 'Xác nhận')}</button>`,
      focus: '[data-action="confirm-ok"]'
    });
  }

  /* ------------------------------------------------------------
     Forms
     ------------------------------------------------------------ */
  function ticketDeviceOptions(customerId, selected) {
    const devices = state.devices.filter((d) => d.customerId === customerId);
    if (!devices.length) return '<option value="">Khách hàng chưa có thiết bị</option>';
    return '<option value="">Chọn thiết bị</option>' + devices.map((d) => `<option value="${U.esc(d.id)}"${d.id === selected ? ' selected' : ''}>${U.esc(deviceLabel(d))} · ${U.esc(d.serial || 'chưa có serial')}</option>`).join('');
  }

  function openTicketForm(ticket, opts) {
    if (!state.customers.length) {
      toast('Hãy thêm khách hàng trước khi tạo phiếu sửa chữa.', 'warning');
      openCustomerForm();
      return;
    }
    const o = opts || {};
    const editing = !!ticket;
    const customerId = ticket ? ticket.customerId : (o.customerId && customerOf(o.customerId) ? o.customerId : state.customers[0].id);
    const devices = state.devices.filter((d) => d.customerId === customerId);
    const deviceId = ticket ? ticket.deviceId : (o.deviceId || (devices.length === 1 ? devices[0].id : ''));
    const today = U.toISODate(new Date());
    const defaultDue = U.toISODate(new Date(Date.now() + 3 * 86400000));
    const status = ticket ? ticket.status : 'received';
    const priority = ticket ? ticket.priority : 'normal';
    const technician = ticket ? ticket.technician : STAFF[0];
    const customerOptions = state.customers.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((c) => `<option value="${U.esc(c.id)}"${c.id === customerId ? ' selected' : ''}>${U.esc(c.name)} · ${U.esc(c.phone)}</option>`).join('');

    const body = `<form id="ticket-form" data-id="${ticket ? U.esc(ticket.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field">
          <label class="field__label" for="tk-customer">Khách hàng <span class="req">*</span></label>
          <select class="select" id="tk-customer" name="customerId" data-role="ticket-customer">${customerOptions}</select>
        </div>
        <div class="field">
          <label class="field__label" for="tk-device">Thiết bị <span class="req">*</span></label>
          <select class="select" id="tk-device" name="deviceId" data-role="ticket-device">${ticketDeviceOptions(customerId, deviceId)}</select>
          <span class="field__hint" data-role="ticket-device-hint">${devices.length ? 'Chọn thiết bị cần sửa chữa.' : 'Khách hàng chưa có thiết bị trong hệ thống.'}</span>
        </div>
        ${devices.length ? '' : `<div class="field field--full"><div class="callout">${icon('alert')}<span>Khách hàng này chưa có thiết bị. <button type="button" class="link-btn" data-action="new-device" data-customer="${U.esc(customerId)}">Thêm thiết bị</button> trước khi tạo phiếu.</span></div></div>`}
        <div class="field field--full">
          <label class="field__label" for="tk-issue">Mô tả lỗi <span class="req">*</span></label>
          <textarea class="textarea" id="tk-issue" name="issue" placeholder="Tình trạng máy, lỗi khách phản ánh..." required>${U.esc(ticket ? ticket.issue : '')}</textarea>
        </div>
        <div class="field field--full">
          <label class="field__label" for="tk-diagnosis">Chẩn đoán của kỹ thuật viên</label>
          <textarea class="textarea" id="tk-diagnosis" name="diagnosis" placeholder="Nguyên nhân, hướng xử lý..." style="min-height:68px">${U.esc(ticket ? ticket.diagnosis : '')}</textarea>
        </div>
        <div class="field">
          <label class="field__label" for="tk-status">Trạng thái</label>
          <select class="select" id="tk-status" name="status">${optionList(Object.keys(STATUS).map((k) => [k, STATUS[k].label]), status)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="tk-priority">Ưu tiên</label>
          <select class="select" id="tk-priority" name="priority">${optionList(Object.keys(PRIORITY).map((k) => [k, PRIORITY[k].label]), priority)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="tk-technician">Kỹ thuật viên</label>
          <select class="select" id="tk-technician" name="technician">${optionList(STAFF, technician)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="tk-received">Ngày tiếp nhận</label>
          <input class="input" id="tk-received" name="receivedAt" type="date" value="${U.esc(ticket ? U.toISODate(ticket.receivedAt) : today)}" />
        </div>
        <div class="field">
          <label class="field__label" for="tk-due">Hạn trả khách</label>
          <input class="input" id="tk-due" name="dueAt" type="date" value="${U.esc(ticket ? U.toISODate(ticket.dueAt) : defaultDue)}" />
        </div>
        <div class="field">
          <label class="field__label" for="tk-estimated">Chi phí tạm tính</label>
          <input class="input" id="tk-estimated" name="estimatedCost" type="number" min="0" step="1000" inputmode="numeric" value="${ticket ? Number(ticket.estimatedCost) || 0 : 0}" />
        </div>
        <div class="field">
          <label class="field__label" for="tk-final">Chi phí thực tế</label>
          <input class="input" id="tk-final" name="finalCost" type="number" min="0" step="1000" inputmode="numeric" value="${ticket ? Number(ticket.finalCost) || 0 : 0}" />
        </div>
        <div class="field field--full">
          <label class="checkbox"><input type="checkbox" name="warranty" ${ticket && ticket.warranty ? 'checked' : ''} /><span>Sửa chữa trong thời hạn bảo hành</span></label>
        </div>
        <div class="field field--full">
          <label class="field__label" for="tk-notes">Ghi chú nội bộ</label>
          <textarea class="textarea" id="tk-notes" name="notes" placeholder="Lưu ý khi sửa chữa, phụ tùng đã dùng..." style="min-height:64px">${U.esc(ticket ? ticket.notes : '')}</textarea>
        </div>
      </div>
    </form>`;

    openModal({
      title: editing ? 'Sửa phiếu ' + ticket.id : 'Tạo phiếu sửa chữa',
      sub: editing ? 'Cập nhật thông tin và trạng thái xử lý của phiếu.' : 'Mã phiếu sẽ được tạo tự động khi lưu.',
      size: 'lg',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="ticket-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Tạo phiếu'}</button>`
    });
  }

  function openCustomerForm(customer) {
    const editing = !!customer;
    const body = `<form id="customer-form" data-id="${customer ? U.esc(customer.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="cu-name">Họ và tên <span class="req">*</span></label>
          <input class="input" id="cu-name" name="name" value="${U.esc(customer ? customer.name : '')}" autocomplete="name" required />
        </div>
        <div class="field">
          <label class="field__label" for="cu-phone">Số điện thoại <span class="req">*</span></label>
          <input class="input" id="cu-phone" name="phone" value="${U.esc(customer ? customer.phone : '')}" inputmode="tel" autocomplete="tel" required />
        </div>
        <div class="field">
          <label class="field__label" for="cu-email">Email</label>
          <input class="input" id="cu-email" name="email" type="email" value="${U.esc(customer ? customer.email : '')}" autocomplete="email" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="cu-address">Địa chỉ</label>
          <input class="input" id="cu-address" name="address" value="${U.esc(customer ? customer.address : '')}" autocomplete="street-address" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="cu-note">Ghi chú</label>
          <textarea class="textarea" id="cu-note" name="note" placeholder="Sở thích liên hệ, lưu ý riêng...">${U.esc(customer ? customer.note : '')}</textarea>
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa khách hàng' : 'Thêm khách hàng',
      sub: editing ? 'Cập nhật thông tin liên hệ của khách hàng.' : 'Thông tin khách hàng dùng để liên hệ và tra cứu thiết bị.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="customer-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Thêm khách hàng'}</button>`
    });
  }

  function openDeviceForm(device, opts) {
    if (!state.customers.length) {
      toast('Hãy thêm khách hàng trước khi thêm thiết bị.', 'warning');
      openCustomerForm();
      return;
    }
    const o = opts || {};
    const editing = !!device;
    const customerId = device ? device.customerId : (o.customerId && customerOf(o.customerId) ? o.customerId : state.customers[0].id);
    const customerOptions = state.customers.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((c) => `<option value="${U.esc(c.id)}"${c.id === customerId ? ' selected' : ''}>${U.esc(c.name)} · ${U.esc(c.phone)}</option>`).join('');
    const body = `<form id="device-form" data-id="${device ? U.esc(device.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="dv-customer">Khách hàng sở hữu <span class="req">*</span></label>
          <select class="select" id="dv-customer" name="customerId">${customerOptions}</select>
        </div>
        <div class="field">
          <label class="field__label" for="dv-category">Loại thiết bị</label>
          <select class="select" id="dv-category" name="category">${optionList(CATEGORIES, device ? device.category : CATEGORIES[0])}</select>
        </div>
        <div class="field">
          <label class="field__label" for="dv-brand">Hãng <span class="req">*</span></label>
          <input class="input" id="dv-brand" name="brand" value="${U.esc(device ? device.brand : '')}" placeholder="Apple, Samsung, Dell..." required />
        </div>
        <div class="field">
          <label class="field__label" for="dv-model">Model <span class="req">*</span></label>
          <input class="input" id="dv-model" name="model" value="${U.esc(device ? device.model : '')}" placeholder="iPhone 15 Pro Max..." required />
        </div>
        <div class="field">
          <label class="field__label" for="dv-serial">Số serial / IMEI</label>
          <input class="input mono" id="dv-serial" name="serial" value="${U.esc(device ? device.serial : '')}" placeholder="Tùy chọn" />
        </div>
        <div class="field">
          <label class="field__label" for="dv-purchase">Ngày mua</label>
          <input class="input" id="dv-purchase" name="purchaseDate" type="date" value="${U.esc(device ? U.toISODate(device.purchaseDate) : U.toISODate(new Date()))}" />
        </div>
        <div class="field">
          <label class="field__label" for="dv-warranty">Thời hạn bảo hành (tháng)</label>
          <input class="input" id="dv-warranty" name="warrantyMonths" type="number" min="0" max="120" step="1" value="${U.esc(device ? device.warrantyMonths : (state.settings.defaultWarrantyMonths || 12))}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="dv-note">Ghi chú</label>
          <textarea class="textarea" id="dv-note" name="note" placeholder="Màu sắc, cấu hình, tình trạng ngoại quan...">${U.esc(device ? device.note : '')}</textarea>
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa thiết bị' : 'Thêm thiết bị',
      sub: editing ? 'Cập nhật thông tin thiết bị và thời hạn bảo hành.' : 'Thiết bị sẽ được gắn với khách hàng đã chọn.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="device-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Thêm thiết bị'}</button>`
    });
  }

  function openPartForm(part) {
    const editing = !!part;
    const body = `<form id="part-form" data-id="${part ? U.esc(part.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="pt-name">Tên linh kiện <span class="req">*</span></label>
          <input class="input" id="pt-name" name="name" value="${U.esc(part ? part.name : '')}" placeholder="Màn hình iPhone 15 Pro Max..." required />
        </div>
        <div class="field">
          <label class="field__label" for="pt-sku">Mã SKU <span class="req">*</span></label>
          <input class="input mono" id="pt-sku" name="sku" value="${U.esc(part ? part.sku : '')}" placeholder="LCD-IP15PM" required />
        </div>
        <div class="field">
          <label class="field__label" for="pt-category">Nhóm linh kiện</label>
          <select class="select" id="pt-category" name="category">${optionList(PART_CATEGORIES, part ? part.category : PART_CATEGORIES[0])}</select>
        </div>
        <div class="field">
          <label class="field__label" for="pt-supplier">Nhà cung cấp</label>
          <input class="input" id="pt-supplier" name="supplier" value="${U.esc(part ? part.supplier : '')}" placeholder="Linh Kiện Sài Gòn..." />
        </div>
        <div class="field">
          <label class="field__label" for="pt-unit">Đơn vị tính</label>
          <input class="input" id="pt-unit" name="unit" value="${U.esc(part ? part.unit : 'cái')}" placeholder="cái, bộ, sợi..." />
        </div>
        <div class="field">
          <label class="field__label" for="pt-stock">Tồn kho</label>
          <input class="input" id="pt-stock" name="stock" type="number" min="0" step="1" value="${part ? Number(part.stock) || 0 : 0}" />
        </div>
        <div class="field">
          <label class="field__label" for="pt-min">Mức tối thiểu</label>
          <input class="input" id="pt-min" name="minStock" type="number" min="0" step="1" value="${part ? Number(part.minStock) || 0 : (state.settings.lowStockThreshold || 5)}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="pt-cost">Đơn giá nhập</label>
          <input class="input" id="pt-cost" name="cost" type="number" min="0" step="1000" inputmode="numeric" value="${part ? Number(part.cost) || 0 : 0}" />
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa linh kiện' : 'Thêm linh kiện',
      sub: editing ? 'Cập nhật thông tin và mức tồn kho của linh kiện.' : 'Linh kiện mới sẽ được thêm vào kho.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="part-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Thêm linh kiện'}</button>`
    });
  }

  /* ------------------------------------------------------------
     Detail drawers
     ------------------------------------------------------------ */
  /* ------------------------------------------------------------
     Service catalog forms
     ------------------------------------------------------------ */
  function openServiceForm(service) {
    const editing = !!service;
    const body = `<form id="service-form" data-id="${service ? U.esc(service.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="sv-name">Tên dịch vụ <span class="req">*</span></label>
          <input class="input" id="sv-name" name="name" value="${U.esc(service ? service.name : '')}" placeholder="Thay màn hình, vệ sinh máy..." required />
        </div>
        <div class="field">
          <label class="field__label" for="sv-sku">Mã dịch vụ</label>
          <input class="input mono" id="sv-sku" name="sku" value="${U.esc(service ? service.sku : '')}" placeholder="DV-THAY-LCD" />
        </div>
        <div class="field">
          <label class="field__label" for="sv-category">Nhóm dịch vụ</label>
          <select class="select" id="sv-category" name="category">${optionList(SERVICE_CATEGORIES, service ? service.category : SERVICE_CATEGORIES[0])}</select>
        </div>
        <div class="field">
          <label class="field__label" for="sv-price">Đơn giá <span class="req">*</span></label>
          <input class="input" id="sv-price" name="price" type="number" min="0" step="1000" inputmode="numeric" value="${service ? Number(service.price) || 0 : 0}" required />
        </div>
        <div class="field">
          <label class="field__label" for="sv-duration">Thời gian (phút)</label>
          <input class="input" id="sv-duration" name="duration" type="number" min="0" step="5" value="${service ? Number(service.duration) || 0 : 30}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="sv-desc">Mô tả</label>
          <textarea class="textarea" id="sv-desc" name="description" placeholder="Phạm vi công việc, lưu ý khi báo giá...">${U.esc(service ? service.description : '')}</textarea>
        </div>
        <div class="field field--full">
          <label class="checkbox"><input type="checkbox" name="active" ${!service || service.active ? 'checked' : ''} /><span>Đang áp dụng trong bảng giá</span></label>
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa dịch vụ' : 'Thêm dịch vụ',
      sub: editing ? 'Cập nhật giá và thời gian thực hiện dịch vụ.' : 'Dịch vụ mới sẽ xuất hiện trong bảng giá và phiếu sửa chữa.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="service-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Thêm dịch vụ'}</button>`
    });
  }

  /* ------------------------------------------------------------
     Supplier forms & purchase orders
     ------------------------------------------------------------ */
  function openSupplierForm(supplier) {
    const editing = !!supplier;
    const body = `<form id="supplier-form" data-id="${supplier ? U.esc(supplier.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="sp-name">Tên nhà cung cấp <span class="req">*</span></label>
          <input class="input" id="sp-name" name="name" value="${U.esc(supplier ? supplier.name : '')}" placeholder="Linh Kiện Sài Gòn..." required />
        </div>
        <div class="field">
          <label class="field__label" for="sp-phone">Số điện thoại</label>
          <input class="input" id="sp-phone" name="phone" value="${U.esc(supplier ? supplier.phone : '')}" inputmode="tel" />
        </div>
        <div class="field">
          <label class="field__label" for="sp-email">Email</label>
          <input class="input" id="sp-email" name="email" type="email" value="${U.esc(supplier ? supplier.email : '')}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="sp-address">Địa chỉ</label>
          <input class="input" id="sp-address" name="address" value="${U.esc(supplier ? supplier.address : '')}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="sp-note">Ghi chú</label>
          <textarea class="textarea" id="sp-note" name="note" placeholder="Điều kiện giao hàng, đổi trả, công nợ...">${U.esc(supplier ? supplier.note : '')}</textarea>
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp',
      sub: editing ? 'Cập nhật thông tin liên hệ của đối tác.' : 'Nhà cung cấp dùng để tạo phiếu nhập kho và theo dõi giá vốn.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="supplier-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}</button>`
    });
  }

  function purchaseItemRow(item) {
    const p = item && item.partId ? Store.partById(item.partId) : null;
    const cost = item ? Number(item.unitCost) || 0 : (p ? Number(p.cost) || 0 : 0);
    return `<div class="purchase-row">
      <select class="select" name="itemPart" data-purchase-part aria-label="Linh kiện nhập kho">${partOptions(item ? item.partId : '', true)}</select>
      <input class="input" name="itemQty" type="number" min="1" step="1" value="${item ? Number(item.qty) || 1 : 1}" aria-label="Số lượng nhập" />
      <input class="input" name="itemCost" type="number" min="0" step="1000" value="${cost}" aria-label="Đơn giá nhập" data-purchase-cost />
      <button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-action="purchase-remove-row" aria-label="Bỏ dòng linh kiện">${icon('trash')}</button>
    </div>`;
  }

  function recalcPurchaseTotal() {
    const form = $('#purchase-form');
    const out = $('#purchase-total');
    if (!form || !out) return;
    let total = 0;
    $$('.purchase-row', form).forEach((row) => {
      const qty = Number($('[name="itemQty"]', row) ? $('[name="itemQty"]', row).value : 0) || 0;
      const cost = Number($('[name="itemCost"]', row) ? $('[name="itemCost"]', row).value : 0) || 0;
      total += qty * cost;
    });
    out.textContent = U.fmtMoney(total);
  }

  function openPurchaseForm(purchase, opts) {
    if (!state.suppliers.length) {
      toast('Hãy thêm nhà cung cấp trước khi tạo phiếu nhập.', 'warning');
      openSupplierForm();
      return;
    }
    if (!state.parts.length) {
      toast('Kho linh kiện đang trống. Hãy thêm linh kiện trước.', 'warning');
      openPartForm();
      return;
    }
    const o = opts || {};
    const editing = !!purchase;
    if (editing && purchase.status === 'received') {
      openPurchaseDetail(purchase.id);
      return;
    }
    const supplierId = purchase ? purchase.supplierId : (o.supplierId && supplierById(o.supplierId) ? o.supplierId : state.suppliers[0].id);
    const items = purchase && purchase.items && purchase.items.length ? purchase.items : [null];
    const body = `<form id="purchase-form" data-id="${purchase ? U.esc(purchase.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field">
          <label class="field__label" for="pu-supplier">Nhà cung cấp <span class="req">*</span></label>
          <select class="select" id="pu-supplier" name="supplierId">${supplierOptions(supplierId)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="pu-at">Ngày nhập</label>
          <input class="input" id="pu-at" name="at" type="date" value="${U.toISODate(purchase ? purchase.at : new Date())}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="pu-note">Ghi chú</label>
          <input class="input" id="pu-note" name="note" value="${U.esc(purchase ? purchase.note : '')}" placeholder="Đợt nhập, điều kiện giao hàng..." />
        </div>
      </div>
      <div class="section-head">
        <span class="section-head__title">Linh kiện nhập kho</span>
        <button class="btn btn--secondary btn--sm" type="button" data-action="purchase-add-row">${icon('plus')}Thêm dòng</button>
      </div>
      <div class="purchase-items" id="purchase-items">${items.map(purchaseItemRow).join('')}</div>
      <div class="purchase-total"><span>Tổng tiền nhập</span><strong id="purchase-total">${U.fmtMoney(purchase ? purchase.total : 0)}</strong></div>
      <p class="field__hint">Phiếu tạo ở trạng thái tạm. Khi bấm “Nhập kho”, tồn kho sẽ được cộng và phiếu bị khóa.</p>
    </form>`;
    openModal({
      title: editing ? 'Sửa phiếu nhập' : 'Tạo phiếu nhập kho',
      sub: editing ? 'Cập nhật mặt hàng trước khi nhập kho.' : 'Chọn linh kiện, số lượng và đơn giá nhập thực tế.',
      body,
      size: 'lg',
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="purchase-form">${icon('save')}${editing ? 'Lưu phiếu tạm' : 'Tạo phiếu tạm'}</button>`
    });
  }

  function openPurchaseDetail(id) {
    const purchase = purchaseById(id);
    if (!purchase) {
      toast('Không tìm thấy phiếu nhập.', 'error');
      return;
    }
    const supplier = supplierById(purchase.supplierId);
    const meta = PURCHASE_STATUS[purchase.status] || PURCHASE_STATUS.draft;
    const rows = (purchase.items || []).map((item) => `<tr>
      <td><div class="strong">${U.esc(item.name)}</div><div class="cell-sub mono">${U.esc(item.sku || '—')}</div></td>
      <td class="num">${U.fmtNumber(item.qty)}</td>
      <td class="num">${U.fmtMoney(item.unitCost)}</td>
      <td class="num strong">${U.fmtMoney((Number(item.qty) || 0) * (Number(item.unitCost) || 0))}</td>
    </tr>`).join('');
    const body = `<div class="detail-head">
      <div class="detail-head__id"><strong class="mono">${U.esc(purchase.id)}</strong>${badge(meta.label, meta.tone)}</div>
      <div class="muted" style="font-size:12px">${U.fmtDate(purchase.at)}</div>
    </div>
    <div class="detail-section">
      <div class="detail-grid">
        ${detailBlock('Nhà cung cấp', supplier ? `<span class="strong">${U.esc(supplier.name)}</span><small>${U.esc(supplier.phone || '—')}</small>` : 'Nhà cung cấp đã xóa')}
        ${detailBlock('Số mặt hàng', U.fmtNumber((purchase.items || []).length))}
        ${detailBlock('Tổng tiền', `<span class="strong">${U.fmtMoney(purchase.total)}</span>`)}
        ${detailBlock('Ghi chú', U.esc(purchase.note || '—'))}
      </div>
    </div>
    <div class="detail-section">
      <div class="detail-section__title">Chi tiết nhập kho</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Linh kiện</th><th class="num">SL</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
    openModal({
      title: 'Chi tiết phiếu nhập',
      sub: supplier ? 'Nhập hàng từ ' + supplier.name : 'Phiếu nhập kho',
      drawer: true,
      body,
      footerSplit: true,
      footer: `<div class="row">${purchase.status === 'draft' ? `<button class="btn btn--primary btn--sm" data-action="receive-purchase" data-id="${U.esc(purchase.id)}">${icon('package-check')}Nhập kho</button>` : ''}</div>
        <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>`
    });
  }

  function receivePurchase(id) {
    const purchase = purchaseById(id);
    if (!purchase) return;
    if (purchase.status === 'received') {
      toast('Phiếu này đã được nhập kho.', 'info');
      return;
    }
    const supplier = supplierById(purchase.supplierId);
    confirmDialog({
      title: 'Xác nhận nhập kho',
      text: `<strong>${(purchase.items || []).length} mặt hàng</strong> của phiếu <strong>${U.esc(purchase.id)}</strong>${supplier ? ' từ ' + U.esc(supplier.name) : ''} sẽ được cộng vào tồn kho. Phiếu sẽ bị khóa sau khi nhập.`,
      confirmLabel: 'Nhập kho',
      onConfirm: () => {
        (purchase.items || []).forEach((item) => {
          const part = Store.partById(item.partId);
          if (!part) return;
          const before = Number(part.stock) || 0;
          const after = before + (Number(item.qty) || 0);
          part.stock = after;
          part.cost = Number(item.unitCost) || part.cost;
          recordMovement(part, 'in', Number(item.qty) || 0, before, after, 'Nhập kho từ phiếu ' + purchase.id, '');
        });
        purchase.status = 'received';
        logActivity('receive', 'purchase', purchase.id, 'Nhập kho phiếu ' + purchase.id + ' với ' + U.fmtMoney(purchase.total) + '.');
        Store.save();
        closeModal(true);
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã nhập kho ' + purchase.id + ' và cộng tồn linh kiện.', 'success', 'Nhập kho thành công');
      }
    });
  }

  /* ------------------------------------------------------------
     Invoices & payments
     ------------------------------------------------------------ */
  function invoiceBase(ticket) {
    if (!ticket) return 0;
    return Number(ticket.finalCost) || ticketQuote(ticket);
  }

  function recalcInvoicePreview() {
    const form = $('#invoice-form');
    if (!form) return;
    const subtotal = Number(form.elements.subtotal ? form.elements.subtotal.value : 0) || 0;
    const discount = Number(form.elements.discount ? form.elements.discount.value : 0) || 0;
    const taxPercent = Number(form.elements.taxPercent ? form.elements.taxPercent.value : 0) || 0;
    const tax = Math.round((Math.max(0, subtotal - discount)) * taxPercent / 100);
    const total = Math.max(0, subtotal - discount + tax);
    const taxEl = $('#invoice-tax');
    const totalEl = $('#invoice-total');
    if (taxEl) taxEl.textContent = U.fmtMoney(tax);
    if (totalEl) totalEl.textContent = U.fmtMoney(total);
  }

  function openInvoiceForm(invoice, opts) {
    const o = opts || {};
    const editing = !!invoice;
    if (!state.tickets.length) {
      toast('Hãy tạo phiếu sửa chữa trước khi lập hóa đơn.', 'warning');
      return;
    }
    const ticketFilter = (t) => editing ? (t.id === invoice.ticketId || !invoiceOfTicket(t.id)) : !invoiceOfTicket(t.id);
    const available = state.tickets.filter(ticketFilter);
    if (!editing && !available.length) {
      toast('Tất cả phiếu sửa chữa đã có hóa đơn. Hãy chỉnh sửa hóa đơn hiện có.', 'info');
      return;
    }
    const ticketId = invoice ? invoice.ticketId : (o.ticketId && ticketFilter(Store.ticketById(o.ticketId)) ? o.ticketId : (available[0] ? available[0].id : ''));
    const ticket = Store.ticketById(ticketId);
    const body = `<form id="invoice-form" data-id="${invoice ? U.esc(invoice.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="iv-ticket">Phiếu sửa chữa <span class="req">*</span></label>
          <select class="select" id="iv-ticket" name="ticketId" data-role="invoice-ticket">${ticketOptionList(ticketId, ticketFilter)}</select>
          <span class="field__hint">Mỗi phiếu chỉ có một hóa đơn. Tạm tính được gợi ý từ chi phí phiếu.</span>
        </div>
        <div class="field">
          <label class="field__label" for="iv-issued">Ngày lập</label>
          <input class="input" id="iv-issued" name="issuedAt" type="date" value="${U.toISODate(invoice ? invoice.issuedAt : new Date())}" />
        </div>
        <div class="field">
          <label class="field__label" for="iv-due">Hạn thanh toán</label>
          <input class="input" id="iv-due" name="dueAt" type="date" value="${U.toISODate(invoice ? invoice.dueAt : new Date())}" />
        </div>
        <div class="field">
          <label class="field__label" for="iv-subtotal">Tạm tính <span class="req">*</span></label>
          <input class="input" id="iv-subtotal" name="subtotal" type="number" min="0" step="1000" inputmode="numeric" value="${invoice ? Number(invoice.subtotal) || 0 : invoiceBase(ticket)}" required />
        </div>
        <div class="field">
          <label class="field__label" for="iv-discount">Giảm giá</label>
          <input class="input" id="iv-discount" name="discount" type="number" min="0" step="1000" inputmode="numeric" value="${invoice ? Number(invoice.discount) || 0 : 0}" />
        </div>
        <div class="field">
          <label class="field__label" for="iv-tax">Thuế VAT (%)</label>
          <input class="input" id="iv-tax" name="taxPercent" type="number" min="0" max="100" step="1" value="${invoice ? Number(invoice.taxPercent) || 0 : 0}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="iv-note">Ghi chú</label>
          <input class="input" id="iv-note" name="note" value="${U.esc(invoice ? invoice.note : '')}" placeholder="Điều kiện thanh toán, lưu ý xuất hóa đơn..." />
        </div>
      </div>
      <div class="invoice-preview">
        <div><span>Thuế</span><strong id="invoice-tax">${U.fmtMoney(0)}</strong></div>
        <div class="invoice-preview__total"><span>Tổng thanh toán</span><strong id="invoice-total">${U.fmtMoney(invoice ? Store.invoiceTotals(invoice).total : 0)}</strong></div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa hóa đơn' : 'Tạo hóa đơn',
      sub: editing ? 'Cập nhật giá trị và hạn thanh toán.' : 'Lập hóa đơn cho phiếu sửa chữa và theo dõi công nợ.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="invoice-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Tạo hóa đơn'}</button>`
    });
    recalcInvoicePreview();
  }

  function openPaymentForm(invoiceId) {
    const invoice = invoiceById(invoiceId);
    if (!invoice) {
      toast('Không tìm thấy hóa đơn.', 'error');
      return;
    }
    const totals = Store.invoiceTotals(invoice);
    if (totals.balance <= 0) {
      toast('Hóa đơn này đã được thanh toán đủ.', 'info');
      return;
    }
    const ticket = Store.ticketById(invoice.ticketId);
    const customer = ticket ? customerOf(ticket.customerId) : null;
    const body = `<form id="payment-form" data-id="${U.esc(invoice.id)}" novalidate>
      <div class="invoice-summary">
        <div><span>Hóa đơn</span><strong class="mono">${U.esc(invoice.id)}</strong></div>
        <div><span>Khách hàng</span><strong>${U.esc(customer ? customer.name : 'Khách đã xóa')}</strong></div>
        <div><span>Tổng tiền</span><strong>${U.fmtMoney(totals.total)}</strong></div>
        <div><span>Đã thu</span><strong>${U.fmtMoney(totals.paid)}</strong></div>
        <div class="invoice-summary__balance"><span>Còn lại</span><strong>${U.fmtMoney(totals.balance)}</strong></div>
      </div>
      <div class="form-grid form-grid--2" style="margin-top:16px">
        <div class="field">
          <label class="field__label" for="pm-amount">Số tiền thu <span class="req">*</span></label>
          <input class="input" id="pm-amount" name="amount" type="number" min="1" max="${totals.balance}" step="1000" inputmode="numeric" value="${totals.balance}" required />
        </div>
        <div class="field">
          <label class="field__label" for="pm-method">Phương thức</label>
          <select class="select" id="pm-method" name="method">${optionList(Object.keys(PAYMENT_METHODS).map((k) => [k, PAYMENT_METHODS[k].label]), 'cash')}</select>
        </div>
        <div class="field field--full">
          <label class="field__label" for="pm-at">Thời điểm thu</label>
          <input class="input" id="pm-at" name="at" type="datetime-local" value="${datetimeLocal(new Date())}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="pm-note">Ghi chú</label>
          <input class="input" id="pm-note" name="note" placeholder="Tiền cọc, chuyển khoản, mã giao dịch..." />
        </div>
      </div>
    </form>`;
    openModal({
      title: 'Ghi nhận thanh toán',
      sub: 'Khoản thu sẽ được cộng vào hóa đơn và ghi vào nhật ký.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="payment-form">${icon('wallet')}Ghi nhận thu</button>`
    });
  }

  function deletePayment(invoiceId, paymentId) {
    const invoice = invoiceById(invoiceId);
    if (!invoice) return;
    const payment = (invoice.payments || []).find((p) => p.id === paymentId);
    if (!payment) return;
    confirmDialog({
      title: 'Xóa khoản thanh toán',
      text: `Khoản thu <strong>${U.fmtMoney(payment.amount)}</strong> (${U.esc(PAYMENT_METHODS[payment.method] ? PAYMENT_METHODS[payment.method].label : payment.method)}) sẽ bị xóa khỏi hóa đơn <strong>${U.esc(invoice.id)}</strong>.`,
      tone: 'danger',
      confirmLabel: 'Xóa khoản thu',
      onConfirm: () => {
        invoice.payments = (invoice.payments || []).filter((p) => p.id !== paymentId);
        logActivity('payment', 'invoice', invoice.id, 'Xóa khoản thu ' + U.fmtMoney(payment.amount) + ' khỏi hóa đơn ' + invoice.id + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        openInvoiceDetail(invoice.id);
        toast('Đã xóa khoản thanh toán.', 'success');
      }
    });
  }

  function openInvoiceDetail(id) {
    const invoice = invoiceById(id);
    if (!invoice) {
      toast('Không tìm thấy hóa đơn.', 'error');
      return;
    }
    const totals = Store.invoiceTotals(invoice);
    const ticket = Store.ticketById(invoice.ticketId);
    const customer = ticket ? customerOf(ticket.customerId) : null;
    const device = ticket ? deviceOf(ticket.deviceId) : null;
    const overdue = invoiceOverdue(invoice);
    const payments = (invoice.payments || []).slice().sort((a, b) => (U.parseDate(b.at) || 0) - (U.parseDate(a.at) || 0));
    const paymentRows = payments.length ? payments.map((p) => `<tr>
      <td><div class="strong">${U.fmtDateTime(p.at)}</div><div class="cell-sub mono">${U.esc(p.id || '—')}</div></td>
      <td>${paymentMethodBadge(p.method)}</td>
      <td class="hide-sm"><span class="truncate">${U.esc(p.note || '—')}</span></td>
      <td class="num strong">${U.fmtMoney(p.amount)}</td>
      <td class="row-actions"><button class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete-payment" data-id="${U.esc(invoice.id)}" data-payment="${U.esc(p.id || '')}" aria-label="Xóa khoản thanh toán ${U.fmtMoney(p.amount)}">${icon('trash')}</button></td>
    </tr>`).join('') : `<tr><td colspan="5"><div class="parts-empty">Chưa ghi nhận khoản thanh toán nào.</div></td></tr>`;
    const body = `<div class="detail-head">
      <div class="detail-head__id"><strong class="mono">${U.esc(invoice.id)}</strong>${badge(invoiceLabel(invoice), invoiceTone(invoice))}${overdue ? badge('Quá hạn', 'red') : ''}</div>
      <div class="muted" style="font-size:12px">Lập ${U.fmtDate(invoice.issuedAt)} · hạn ${U.fmtDate(invoice.dueAt)}</div>
    </div>
    <div class="detail-section">
      <div class="detail-grid">
        ${detailBlock('Khách hàng', customer ? `<span class="strong">${U.esc(customer.name)}</span><small>${U.esc(customer.phone)}</small>` : 'Khách đã xóa')}
        ${detailBlock('Phiếu sửa chữa', ticket ? `<button class="link-btn mono" data-action="view-ticket" data-id="${U.esc(ticket.id)}">${U.esc(ticket.id)}</button>` : '—')}
        ${detailBlock('Thiết bị', device ? U.esc(deviceLabel(device)) : '—')}
        ${detailBlock('Ghi chú', U.esc(invoice.note || '—'))}
      </div>
    </div>
    <div class="detail-section">
      <div class="detail-section__title">Tổng hợp thanh toán</div>
      <div class="invoice-summary">
        <div><span>Tạm tính</span><strong>${U.fmtMoney(totals.subtotal)}</strong></div>
        <div><span>Giảm giá</span><strong>${totals.discount ? '-' + U.fmtMoney(totals.discount) : '—'}</strong></div>
        <div><span>Thuế (${U.fmtNumber(invoice.taxPercent)}%)</span><strong>${U.fmtMoney(totals.tax)}</strong></div>
        <div><span>Tổng tiền</span><strong>${U.fmtMoney(totals.total)}</strong></div>
        <div><span>Đã thu</span><strong>${U.fmtMoney(totals.paid)}</strong></div>
        <div class="invoice-summary__balance"><span>Còn lại</span><strong>${U.fmtMoney(totals.balance)}</strong></div>
      </div>
    </div>
    <div class="detail-section">
      <div class="detail-section__title"><span>Lịch sử thanh toán (${payments.length})</span>${totals.balance > 0 ? `<button class="link-btn" data-action="invoice-payment" data-id="${U.esc(invoice.id)}">${icon('plus')}Ghi thu</button>` : ''}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Thời gian</th><th>Phương thức</th><th class="hide-sm">Ghi chú</th><th class="num">Số tiền</th><th class="row-actions"><span class="sr-only">Thao tác</span></th></tr></thead><tbody>${paymentRows}</tbody></table></div>
    </div>`;
    openModal({
      title: 'Chi tiết hóa đơn',
      sub: 'Theo dõi giá trị, công nợ và các khoản đã thu.',
      drawer: true,
      body,
      footerSplit: true,
      footer: `<div class="row">
          <button class="btn btn--secondary btn--sm" data-action="print-invoice" data-id="${U.esc(invoice.id)}">${icon('printer')}In hóa đơn</button>
          ${totals.balance > 0 ? `<button class="btn btn--primary btn--sm" data-action="invoice-payment" data-id="${U.esc(invoice.id)}">${icon('wallet')}Ghi thu</button>` : ''}
        </div>
        <div class="row">
          <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>
          <button class="btn btn--primary btn--sm" data-action="edit-invoice" data-id="${U.esc(invoice.id)}">${icon('edit')}Chỉnh sửa</button>
        </div>`
    });
  }

  function invoiceLineItems(ticket, subtotal) {
    const rows = [];
    if (ticket) {
      (ticket.services || []).forEach((s) => rows.push({ name: s.name, detail: 'Dịch vụ', qty: Number(s.qty) || 1, price: Number(s.unitPrice) || 0 }));
      (ticket.parts || []).forEach((p) => rows.push({ name: p.name, detail: p.sku || 'Linh kiện', qty: Number(p.qty) || 1, price: Number(p.unitCost) || 0 }));
    }
    const sum = rows.reduce((total, r) => total + r.qty * r.price, 0);
    const remainder = Math.max(0, Number(subtotal || 0) - sum);
    if (remainder > 0 || !rows.length) {
      rows.push({ name: 'Công sửa chữa & dịch vụ', detail: ticket ? ticket.id : '', qty: 1, price: rows.length ? remainder : Number(subtotal) || 0 });
    }
    return rows;
  }

  function printInvoice(id) {
    const invoice = invoiceById(id);
    if (!invoice) {
      toast('Không tìm thấy hóa đơn để in.', 'error');
      return;
    }
    const totals = Store.invoiceTotals(invoice);
    const ticket = Store.ticketById(invoice.ticketId);
    const customer = ticket ? customerOf(ticket.customerId) : null;
    const device = ticket ? deviceOf(ticket.deviceId) : null;
    const shop = state.settings;
    const win = window.open('', '_blank', 'width=860,height=1000');
    if (!win) {
      toast('Trình duyệt đã chặn cửa sổ in. Hãy cho phép popup rồi thử lại.', 'error');
      return;
    }
    const lines = invoiceLineItems(ticket, invoice.subtotal);
    const html = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8" />
<title>Hóa đơn ${U.esc(invoice.id)} · ${U.esc(shop.shopName)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.55; }
  .head { display: flex; justify-content: space-between; gap: 24px; padding-bottom: 16px; border-bottom: 2px solid #1e40af; }
  .shop-name { font-size: 19px; font-weight: 800; letter-spacing: -.02em; color: #1e40af; }
  .shop-meta { margin-top: 4px; color: #475569; font-size: 11px; }
  .doc-title { text-align: right; }
  .doc-title h1 { margin: 0; font-size: 21px; letter-spacing: .08em; }
  .doc-title p { margin: 4px 0 0; color: #64748b; font-size: 11px; }
  .ticket-id { display: inline-block; margin-top: 8px; padding: 4px 10px; border-radius: 4px; background: #e9eefc; color: #1e40af; font-family: Consolas, monospace; font-weight: 700; font-size: 13px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 18px; }
  .box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 11px 13px; }
  .label { font-size: 9px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #94a3b8; }
  .value { margin-top: 3px; font-size: 12px; }
  .value small { display: block; color: #64748b; font-size: 10.5px; }
  table { width: 100%; border-collapse: collapse; margin-top: 18px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 11.5px; }
  th { background: #f8fafc; color: #475569; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
  td.money, th.money { text-align: right; font-variant-numeric: tabular-nums; }
  .totals { margin-top: 14px; margin-left: auto; width: 300px; }
  .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
  .totals .grand { margin-top: 6px; padding-top: 10px; border-top: 2px solid #1e40af; font-size: 15px; font-weight: 800; color: #1e40af; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 36px; text-align: center; }
  .sign strong { display: block; font-size: 11.5px; }
  .sign span { display: block; margin-top: 2px; font-size: 10px; color: #64748b; }
  .sign .line { height: 64px; }
  .foot { margin-top: 30px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 9.5px; display: flex; justify-content: space-between; gap: 12px; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style></head>
<body>
  <div class="head">
    <div><div class="shop-name">${U.esc(shop.shopName)}</div><div class="shop-meta">${U.esc(shop.address)}</div><div class="shop-meta">Điện thoại: ${U.esc(shop.phone)} · Email: ${U.esc(shop.email)}</div></div>
    <div class="doc-title"><h1>HÓA ĐƠN</h1><p>Ngày in: ${U.fmtDateTime(new Date())}</p><span class="ticket-id">${U.esc(invoice.id)}</span></div>
  </div>
  <div class="grid">
    <div class="box"><div class="label">Khách hàng</div><div class="value">${U.esc(customer ? customer.name : 'Khách đã xóa')}<small>${U.esc(customer ? customer.phone : '')}${customer && customer.email ? ' · ' + U.esc(customer.email) : ''}</small><small>${U.esc(customer ? customer.address : '')}</small></div></div>
    <div class="box"><div class="label">Thiết bị / Phiếu</div><div class="value">${U.esc(device ? deviceLabel(device) : '—')}<small>Phiếu ${U.esc(ticket ? ticket.id : '—')} · Serial ${U.esc(device ? device.serial || '—' : '—')}</small></div></div>
    <div class="box"><div class="label">Ngày lập</div><div class="value">${U.fmtDate(invoice.issuedAt)}<small>Hạn thanh toán: ${U.fmtDate(invoice.dueAt)}</small></div></div>
    <div class="box"><div class="label">Trạng thái</div><div class="value">${U.esc(invoiceLabel(invoice))}<small>${invoice.note ? U.esc(invoice.note) : ''}</small></div></div>
  </div>
  <table><thead><tr><th>Nội dung</th><th class="money">SL</th><th class="money">Đơn giá</th><th class="money">Thành tiền</th></tr></thead><tbody>
    ${lines.map((r) => `<tr><td>${U.esc(r.name)}<br /><small style="color:#64748b">${U.esc(r.detail || '')}</small></td><td class="money">${U.fmtNumber(r.qty)}</td><td class="money">${U.fmtMoney(r.price)}</td><td class="money">${U.fmtMoney(r.qty * r.price)}</td></tr>`).join('')}
  </tbody></table>
  <div class="totals">
    <div><span>Tạm tính</span><strong>${U.fmtMoney(totals.subtotal)}</strong></div>
    ${totals.discount ? `<div><span>Giảm giá</span><strong>-${U.fmtMoney(totals.discount)}</strong></div>` : ''}
    <div><span>Thuế (${U.fmtNumber(invoice.taxPercent)}%)</span><strong>${U.fmtMoney(totals.tax)}</strong></div>
    <div class="grand"><span>Tổng thanh toán</span><strong>${U.fmtMoney(totals.total)}</strong></div>
    <div><span>Đã thu</span><strong>${U.fmtMoney(totals.paid)}</strong></div>
    <div><span>Còn lại</span><strong>${U.fmtMoney(totals.balance)}</strong></div>
  </div>
  <div class="sign"><div><strong>Khách hàng</strong><span>Ký, ghi rõ họ tên</span><div class="line"></div></div><div><strong>Người lập hóa đơn</strong><span>Ký, ghi rõ họ tên</span><div class="line"></div></div></div>
  <div class="foot"><span>Hóa đơn được tạo từ BảoHành Pro · ${U.esc(shop.shopName)}</span><span>${U.esc(invoice.id)}</span></div>
</body></html>`;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.setTimeout(() => { win.print(); }, 350);
  }

  /* ------------------------------------------------------------
     Warranty certificates
     ------------------------------------------------------------ */
  function datetimeLocal(value) {
    const d = U.parseDate(value) || new Date();
    return `${d.getFullYear()}-${U.pad2(d.getMonth() + 1)}-${U.pad2(d.getDate())}T${U.pad2(d.getHours())}:${U.pad2(d.getMinutes())}`;
  }

  function deviceOptions(customerId, selected) {
    const list = state.devices.filter((d) => !customerId || d.customerId === customerId)
      .sort((a, b) => String(deviceLabel(a)).localeCompare(String(deviceLabel(b)), 'vi'));
    return list.map((d) => `<option value="${U.esc(d.id)}"${d.id === selected ? ' selected' : ''}>${U.esc(deviceLabel(d))} · ${U.esc(d.serial || 'chưa có serial')}</option>`).join('');
  }

  function recalcCertificateEnd() {
    const form = $('#certificate-form');
    if (!form) return;
    const start = form.elements.startAt ? form.elements.startAt.value : '';
    const months = Number(form.elements.months ? form.elements.months.value : 0) || 0;
    const end = U.addMonths(start, months);
    const out = $('#cert-end');
    if (out) out.textContent = end ? U.fmtDate(end) : '—';
  }

  function refreshCertificateDevices(form) {
    if (!form) return;
    const customerId = form.elements.customerId ? form.elements.customerId.value : '';
    const select = form.elements.deviceId;
    if (!select) return;
    const current = select.value;
    const list = state.devices.filter((d) => !customerId || d.customerId === customerId);
    select.innerHTML = deviceOptions(customerId, list.some((d) => d.id === current) ? current : (list[0] ? list[0].id : ''));
    const device = Store.deviceById(select.value);
    if (form.elements.serial) form.elements.serial.value = device ? device.serial || '' : '';
  }

  function openCertificateForm(cert, opts) {
    const o = opts || {};
    const editing = !!cert;
    if (!state.tickets.length) {
      toast('Hãy tạo phiếu sửa chữa trước khi cấp phiếu bảo hành.', 'warning');
      return;
    }
    const ticketId = cert ? cert.ticketId : (o.ticketId && Store.ticketById(o.ticketId) ? o.ticketId : state.tickets[0].id);
    const ticket = Store.ticketById(ticketId);
    const customerId = cert ? cert.customerId : (ticket ? ticket.customerId : (state.customers[0] ? state.customers[0].id : ''));
    const deviceId = cert ? cert.deviceId : (ticket ? ticket.deviceId : '');
    const device = Store.deviceById(deviceId);
    const startAt = U.toISODate(cert ? cert.startAt : new Date());
    const months = cert ? Number(cert.months) || 0 : Number(state.settings.defaultWarrantyMonths) || 12;
    const end = U.addMonths(startAt, months);
    const body = `<form id="certificate-form" data-id="${cert ? U.esc(cert.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="ct-ticket">Phiếu sửa chữa <span class="req">*</span></label>
          <select class="select" id="ct-ticket" name="ticketId" data-role="cert-ticket">${ticketOptionList(ticketId)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ct-customer">Khách hàng <span class="req">*</span></label>
          <select class="select" id="ct-customer" name="customerId" data-role="cert-customer">${customerOptionList(customerId)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ct-device">Thiết bị <span class="req">*</span></label>
          <select class="select" id="ct-device" name="deviceId" data-role="cert-device">${deviceOptions(customerId, deviceId)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ct-serial">Số serial / IMEI</label>
          <input class="input mono" id="ct-serial" name="serial" value="${U.esc(cert ? cert.serial : (device ? device.serial : ''))}" placeholder="Serial trên thiết bị" />
        </div>
        <div class="field">
          <label class="field__label" for="ct-months">Thời hạn (tháng) <span class="req">*</span></label>
          <input class="input" id="ct-months" name="months" type="number" min="0" max="120" step="1" value="${months}" data-role="cert-months" required />
        </div>
        <div class="field">
          <label class="field__label" for="ct-start">Ngày bắt đầu</label>
          <input class="input" id="ct-start" name="startAt" type="date" value="${startAt}" data-role="cert-start" />
        </div>
        <div class="field">
          <label class="field__label">Ngày hết hạn</label>
          <div class="input input--readonly" id="cert-end">${U.fmtDate(end)}</div>
        </div>
        <div class="field field--full">
          <label class="field__label" for="ct-terms">Điều khoản bảo hành</label>
          <textarea class="textarea" id="ct-terms" name="terms" placeholder="Phạm vi bảo hành, trường hợp loại trừ...">${U.esc(cert ? cert.terms : 'Bảo hành phần cứng đã thay thế. Không áp dụng cho rơi vỡ, vào nước hoặc can thiệp bên ngoài.')}</textarea>
        </div>
        <div class="field field--full">
          <label class="field__label" for="ct-note">Ghi chú nội bộ</label>
          <input class="input" id="ct-note" name="note" value="${U.esc(cert ? cert.note : '')}" placeholder="Nhắc gia hạn, liên hệ khách..." />
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa phiếu bảo hành' : 'Cấp phiếu bảo hành',
      sub: editing ? 'Cập nhật thời hạn và điều khoản bảo hành.' : 'Phiếu bảo hành dùng để tra cứu và in cho khách hàng.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="certificate-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Cấp phiếu'}</button>`
    });
  }

  function openCertificateDetail(id) {
    const cert = certificateById(id);
    if (!cert) {
      toast('Không tìm thấy phiếu bảo hành.', 'error');
      return;
    }
    const st = Store.certificateStatus(cert);
    const customer = customerOf(cert.customerId);
    const device = deviceOf(cert.deviceId);
    const body = `<div class="detail-head">
      <div class="detail-head__id"><strong class="mono">${U.esc(cert.id)}</strong>${badge(st.label, st.tone)}</div>
      <div class="muted" style="font-size:12px">${st.status === 'expired' ? 'Đã hết hạn ' + Math.abs(st.days) + ' ngày' : 'Còn ' + st.days + ' ngày'}</div>
    </div>
    <div class="detail-section">
      <div class="detail-grid">
        ${detailBlock('Khách hàng', customer ? `<span class="strong">${U.esc(customer.name)}</span><small>${U.esc(customer.phone)}</small>` : 'Khách đã xóa')}
        ${detailBlock('Thiết bị', device ? `<span class="strong">${U.esc(deviceLabel(device))}</span><small>${U.esc(cert.serial || 'Chưa có serial')}</small>` : 'Thiết bị đã xóa')}
        ${detailBlock('Phiếu sửa chữa', cert.ticketId ? `<button class="link-btn mono" data-action="view-ticket" data-id="${U.esc(cert.ticketId)}">${U.esc(cert.ticketId)}</button>` : '—')}
        ${detailBlock('Thời hạn', `${U.fmtNumber(cert.months)} tháng`)}
        ${detailBlock('Bắt đầu', U.fmtDate(cert.startAt))}
        ${detailBlock('Hết hạn', U.fmtDate(cert.endAt))}
      </div>
    </div>
    <div class="detail-section">
      <div class="detail-section__title">Điều khoản bảo hành</div>
      <div class="detail-note">${U.esc(cert.terms || '—')}</div>
      ${cert.note ? `<div class="detail-section__title" style="margin-top:14px">Ghi chú</div><div class="detail-note">${U.esc(cert.note)}</div>` : ''}
    </div>`;
    openModal({
      title: 'Chi tiết phiếu bảo hành',
      sub: 'Tra cứu thời hạn và điều khoản bảo hành.',
      drawer: true,
      body,
      footerSplit: true,
      footer: `<div class="row">
          <button class="btn btn--secondary btn--sm" data-action="print-certificate" data-id="${U.esc(cert.id)}">${icon('printer')}In phiếu</button>
          <button class="btn btn--danger-ghost btn--sm" data-action="delete-certificate" data-id="${U.esc(cert.id)}">${icon('trash')}Xóa</button>
        </div>
        <div class="row">
          <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>
          <button class="btn btn--primary btn--sm" data-action="edit-certificate" data-id="${U.esc(cert.id)}">${icon('edit')}Chỉnh sửa</button>
        </div>`
    });
  }

  function printCertificate(id) {
    const cert = certificateById(id);
    if (!cert) {
      toast('Không tìm thấy phiếu bảo hành để in.', 'error');
      return;
    }
    const st = Store.certificateStatus(cert);
    const customer = customerOf(cert.customerId);
    const device = deviceOf(cert.deviceId);
    const shop = state.settings;
    const win = window.open('', '_blank', 'width=900,height=1000');
    if (!win) {
      toast('Trình duyệt đã chặn cửa sổ in. Hãy cho phép popup rồi thử lại.', 'error');
      return;
    }
    const html = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8" />
<title>Phiếu bảo hành ${U.esc(cert.id)} · ${U.esc(shop.shopName)}</title>
<style>
  @page { size: A4; margin: 13mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.6; }
  .sheet { border: 3px double #1e40af; border-radius: 8px; padding: 26px 30px; }
  .head { display: flex; justify-content: space-between; gap: 24px; padding-bottom: 14px; border-bottom: 1px solid #cbd5e1; }
  .shop-name { font-size: 17px; font-weight: 800; color: #1e40af; }
  .shop-meta { margin-top: 3px; color: #475569; font-size: 10.5px; }
  .doc-title { text-align: right; }
  .doc-title h1 { margin: 0; font-size: 23px; letter-spacing: .14em; color: #1e40af; }
  .doc-title p { margin: 4px 0 0; color: #64748b; font-size: 10.5px; }
  .ticket-id { display: inline-block; margin-top: 8px; padding: 4px 10px; border-radius: 4px; background: #e9eefc; color: #1e40af; font-family: Consolas, monospace; font-weight: 700; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 18px; }
  .box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; }
  .label { font-size: 9px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #94a3b8; }
  .value { margin-top: 3px; font-size: 12px; }
  .value small { display: block; color: #64748b; font-size: 10.5px; }
  .period { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; margin-top: 16px; }
  .period .box { text-align: center; background: #f8fafc; }
  .period strong { display: block; margin-top: 3px; font-size: 16px; color: #1e40af; }
  .section { margin-top: 18px; }
  .section h2 { margin: 0 0 6px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: #1e40af; }
  .note { padding: 11px 13px; border-radius: 6px; background: #f8fafc; border: 1px solid #e2e8f0; min-height: 46px; }
  .status { margin-top: 14px; padding: 9px 12px; border-radius: 6px; font-weight: 700; }
  .status.ok { background: #e7f6ec; color: #15803d; }
  .status.warn { background: #fdf3e3; color: #b45309; }
  .status.bad { background: #fdeceb; color: #b91c1c; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 34px; text-align: center; }
  .sign strong { display: block; font-size: 11.5px; }
  .sign span { display: block; margin-top: 2px; font-size: 10px; color: #64748b; }
  .sign .line { height: 62px; }
  .foot { margin-top: 22px; padding-top: 9px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 9.5px; display: flex; justify-content: space-between; gap: 12px; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style></head>
<body>
  <div class="sheet">
    <div class="head">
      <div><div class="shop-name">${U.esc(shop.shopName)}</div><div class="shop-meta">${U.esc(shop.address)}</div><div class="shop-meta">Điện thoại: ${U.esc(shop.phone)} · Email: ${U.esc(shop.email)}</div></div>
      <div class="doc-title"><h1>PHIẾU BẢO HÀNH</h1><p>Ngày cấp: ${U.fmtDate(cert.createdAt)}</p><span class="ticket-id">${U.esc(cert.id)}</span></div>
    </div>
    <div class="grid">
      <div class="box"><div class="label">Khách hàng</div><div class="value">${U.esc(customer ? customer.name : 'Khách đã xóa')}<small>${U.esc(customer ? customer.phone : '')}${customer && customer.email ? ' · ' + U.esc(customer.email) : ''}</small></div></div>
      <div class="box"><div class="label">Thiết bị</div><div class="value">${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')}<small>Serial: ${U.esc(cert.serial || '—')}</small></div></div>
    </div>
    <div class="period">
      <div class="box"><div class="label">Thời hạn</div><strong>${U.fmtNumber(cert.months)} tháng</strong></div>
      <div class="box"><div class="label">Bắt đầu</div><strong>${U.fmtDate(cert.startAt)}</strong></div>
      <div class="box"><div class="label">Hết hạn</div><strong>${U.fmtDate(cert.endAt)}</strong></div>
    </div>
    <div class="section"><h2>Điều khoản bảo hành</h2><div class="note">${U.esc(cert.terms || '—')}</div></div>
    <div class="status ${st.status === 'active' ? 'ok' : st.status === 'expiring' ? 'warn' : 'bad'}">Trạng thái: ${U.esc(st.label)}${st.status === 'expired' ? ' · đã hết hạn ' + Math.abs(st.days) + ' ngày' : ' · còn ' + st.days + ' ngày'}</div>
    <div class="sign"><div><strong>Khách hàng</strong><span>Ký, ghi rõ họ tên</span><div class="line"></div></div><div><strong>Đại diện trung tâm</strong><span>Ký, ghi rõ họ tên</span><div class="line"></div></div></div>
    <div class="foot"><span>Phiếu bảo hành do BảoHành Pro cấp · ${U.esc(shop.shopName)}</span><span>${U.esc(cert.id)}${cert.ticketId ? ' · ' + U.esc(cert.ticketId) : ''}</span></div>
  </div>
</body></html>`;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.setTimeout(() => { win.print(); }, 350);
  }

  /* ------------------------------------------------------------
     Appointments
     ------------------------------------------------------------ */
  function openAppointmentForm(appt, opts) {
    const o = opts || {};
    const editing = !!appt;
    const ticketId = appt ? appt.ticketId : (o.ticketId && Store.ticketById(o.ticketId) ? o.ticketId : '');
    const ticket = Store.ticketById(ticketId);
    const customerId = appt ? appt.customerId : (o.customerId || (ticket ? ticket.customerId : (state.customers[0] ? state.customers[0].id : '')));
    const title = appt ? appt.title : (ticket ? 'Trao đổi về phiếu ' + ticket.id : '');
    const at = appt ? appt.at : new Date(Date.now() + 86400000);
    const body = `<form id="appointment-form" data-id="${appt ? U.esc(appt.id) : ''}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="ap-title">Tiêu đề <span class="req">*</span></label>
          <input class="input" id="ap-title" name="title" value="${U.esc(title)}" placeholder="Khách nhận máy, tư vấn báo giá..." required />
        </div>
        <div class="field">
          <label class="field__label" for="ap-type">Loại lịch hẹn</label>
          <select class="select" id="ap-type" name="type">${optionList(Object.keys(APPOINTMENT_TYPES).map((k) => [k, APPOINTMENT_TYPES[k].label]), appt ? appt.type : 'consult')}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ap-status">Trạng thái</label>
          <select class="select" id="ap-status" name="status">${optionList(Object.keys(APPOINTMENT_STATUS).map((k) => [k, APPOINTMENT_STATUS[k].label]), appt ? appt.status : 'scheduled')}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ap-customer">Khách hàng</label>
          <select class="select" id="ap-customer" name="customerId">${customerOptionList(customerId)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ap-ticket">Phiếu sửa chữa</label>
          <select class="select" id="ap-ticket" name="ticketId" data-role="appt-ticket">${ticketOptionList(ticketId)}</select>
        </div>
        <div class="field">
          <label class="field__label" for="ap-at">Thời gian hẹn <span class="req">*</span></label>
          <input class="input" id="ap-at" name="at" type="datetime-local" value="${datetimeLocal(at)}" required />
        </div>
        <div class="field">
          <label class="field__label" for="ap-duration">Thời lượng (phút)</label>
          <input class="input" id="ap-duration" name="duration" type="number" min="15" step="15" value="${appt ? Number(appt.duration) || 30 : 30}" />
        </div>
        <div class="field field--full">
          <label class="field__label" for="ap-note">Ghi chú</label>
          <textarea class="textarea" id="ap-note" name="note" placeholder="Dặn dò khách, chuẩn bị linh kiện...">${U.esc(appt ? appt.note : '')}</textarea>
        </div>
      </div>
    </form>`;
    openModal({
      title: editing ? 'Sửa lịch hẹn' : 'Tạo lịch hẹn',
      sub: editing ? 'Cập nhật thời gian và trạng thái lịch hẹn.' : 'Đặt lịch nhận máy, trả máy hoặc tư vấn cho khách.',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="appointment-form">${icon('check')}${editing ? 'Lưu thay đổi' : 'Tạo lịch hẹn'}</button>`
    });
  }

  /* ------------------------------------------------------------
     CSV import
     ------------------------------------------------------------ */
  const CSV_IMPORT_TYPES = {
    customers: {
      label: 'Khách hàng',
      hint: 'Cột bắt buộc: name (họ tên), phone (điện thoại). Tùy chọn: email, address, note.',
      required: [['name', 'Họ tên'], ['phone', 'Điện thoại']],
      aliases: {
        name: ['hoten', 'ten', 'tenkhachhang', 'name', 'khachhang'],
        phone: ['dienthoai', 'sdt', 'phone', 'sodienthoai'],
        email: ['email', 'mail'],
        address: ['diachi', 'address'],
        note: ['ghichu', 'note']
      }
    },
    devices: {
      label: 'Thiết bị',
      hint: 'Cột bắt buộc: brand (hãng), model. Cần phone hoặc customerId để gắn khách hàng. Tùy chọn: serial, category, purchaseDate, warrantyMonths, note.',
      required: [['brand', 'Hãng'], ['model', 'Model']],
      aliases: {
        customerPhone: ['dienthoai', 'sdt', 'phone', 'sodienthoai', 'dienthoaikhach'],
        customerId: ['makhachhang', 'makh', 'customerid'],
        category: ['loai', 'loaithietbi', 'category'],
        brand: ['hang', 'hangsanxuat', 'brand'],
        model: ['model', 'tenmay', 'thietbi'],
        serial: ['serial', 'imei', 'soserial'],
        purchaseDate: ['ngaymua', 'purchasedate'],
        warrantyMonths: ['baohanh', 'thoihanbaohanh', 'warrantymonths', 'baohanhthang'],
        note: ['ghichu', 'note']
      }
    },
    parts: {
      label: 'Linh kiện',
      hint: 'Cột bắt buộc: name (tên linh kiện), sku. Tùy chọn: category, supplier, unit, stock, minStock, cost.',
      required: [['name', 'Tên linh kiện'], ['sku', 'SKU']],
      aliases: {
        name: ['ten', 'tenlinhkien', 'name', 'linhkien'],
        sku: ['sku', 'masku', 'mavach', 'code'],
        category: ['nhom', 'loai', 'category'],
        supplier: ['nhacungcap', 'supplier'],
        unit: ['donvi', 'dvt', 'unit'],
        stock: ['tonkho', 'soluong', 'stock'],
        minStock: ['muctoithieu', 'minstock', 'nguong'],
        cost: ['dongia', 'gianhap', 'cost', 'price']
      }
    }
  };

  function csvNormHeader(value) {
    return String(value || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function parseCSVText(text) {
    const src = String(text || '').replace(/^\uFEFF/, '');
    if (!src.trim()) return [];
    const firstLine = src.split(/\r?\n/)[0] || '';
    const comma = (firstLine.match(/,/g) || []).length;
    const semi = (firstLine.match(/;/g) || []).length;
    const delimiter = semi > comma ? ';' : ',';
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i += 1; }
          else quoted = false;
        } else field += ch;
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch !== '\r') {
        field += ch;
      }
    }
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  }

  function csvColumnIndexes(headerRow, aliases) {
    const normalized = headerRow.map(csvNormHeader);
    const map = {};
    Object.keys(aliases).forEach((field) => {
      const names = aliases[field];
      const idx = normalized.findIndex((h) => names.indexOf(h) >= 0);
      if (idx >= 0) map[field] = idx;
    });
    return map;
  }

  function csvPreview(type, text) {
    const conf = CSV_IMPORT_TYPES[type];
    const table = parseCSVText(text);
    if (table.length < 2) {
      return { type, rows: [], valid: 0, duplicates: 0, errors: 0, missing: conf.required.map((r) => r[1]), empty: true };
    }
    const header = table[0];
    const map = csvColumnIndexes(header, conf.aliases);
    const missing = conf.required.filter((r) => map[r[0]] == null).map((r) => r[1]);
    const seenPhones = {};
    const seenSerials = {};
    const seenSkus = {};
    state.customers.forEach((c) => { seenPhones[csvNormHeader(c.phone)] = c; });
    state.devices.forEach((d) => { if (d.serial) seenSerials[csvNormHeader(d.serial)] = d; });
    state.parts.forEach((p) => { seenSkus[csvNormHeader(p.sku)] = p; });
    const rows = [];
    for (let i = 1; i < table.length; i += 1) {
      const raw = table[i];
      const get = (field) => (map[field] == null ? '' : String(raw[map[field]] == null ? '' : raw[map[field]]).trim());
      const errors = [];
      const data = {};
      let duplicate = false;
      let label = '';
      if (type === 'customers') {
        data.name = get('name');
        data.phone = get('phone');
        data.email = get('email');
        data.address = get('address');
        data.note = get('note');
        label = data.name || data.phone;
        if (!data.name) errors.push('Thiếu họ tên');
        if (!data.phone) errors.push('Thiếu điện thoại');
        if (data.phone) {
          const key = csvNormHeader(data.phone);
          if (seenPhones[key]) duplicate = true;
          else seenPhones[key] = true;
        }
      } else if (type === 'devices') {
        data.customerPhone = get('customerPhone');
        data.customerId = get('customerId');
        data.category = get('category') || CATEGORIES[0];
        data.brand = get('brand');
        data.model = get('model');
        data.serial = get('serial');
        data.purchaseDate = get('purchaseDate') ? U.toISODate(get('purchaseDate')) : U.toISODate(new Date());
        data.warrantyMonths = Math.max(0, Number(get('warrantyMonths')) || 0);
        data.note = get('note');
        label = (data.brand + ' ' + data.model).trim();
        if (!data.brand) errors.push('Thiếu hãng');
        if (!data.model) errors.push('Thiếu model');
        let customer = null;
        if (data.customerId) customer = Store.customerById(data.customerId);
        if (!customer && data.customerPhone) {
          const key = csvNormHeader(data.customerPhone);
          customer = state.customers.find((c) => csvNormHeader(c.phone) === key) || null;
        }
        if (!customer) errors.push('Không tìm thấy khách hàng theo SĐT/mã');
        else data.customerId = customer.id;
        if (data.serial) {
          const key = csvNormHeader(data.serial);
          if (seenSerials[key]) duplicate = true;
          else seenSerials[key] = true;
        }
      } else {
        data.name = get('name');
        data.sku = get('sku');
        data.category = get('category') || PART_CATEGORIES[0];
        data.supplier = get('supplier');
        data.unit = get('unit') || 'cái';
        data.stock = Math.max(0, Number(get('stock')) || 0);
        data.minStock = Math.max(0, Number(get('minStock')) || 0);
        data.cost = Math.max(0, Number(get('cost')) || 0);
        label = data.name || data.sku;
        if (!data.name) errors.push('Thiếu tên linh kiện');
        if (!data.sku) errors.push('Thiếu SKU');
        if (data.sku) {
          const key = csvNormHeader(data.sku);
          if (seenSkus[key]) duplicate = true;
          else seenSkus[key] = true;
        }
      }
      rows.push({ line: i + 1, data, label, errors, duplicate });
    }
    const errors = rows.filter((r) => r.errors.length).length;
    const duplicates = rows.filter((r) => !r.errors.length && r.duplicate).length;
    const valid = rows.filter((r) => !r.errors.length && !r.duplicate).length;
    return { type, rows, valid, duplicates, errors, missing, empty: false };
  }

  function renderCsvPreview() {
    const box = $('#csv-preview');
    if (!box) return;
    const imp = UI.csvImport;
    if (!imp || !imp.text || !String(imp.text).trim()) {
      box.innerHTML = `<div class="csv-empty">${icon('upload')}<div>Chọn tệp CSV hoặc dán nội dung để xem trước dữ liệu.</div></div>`;
      return;
    }
    const preview = csvPreview(imp.type, imp.text);
    imp.preview = preview;
    if (preview.empty) {
      box.innerHTML = `<div class="csv-empty">${icon('file')}<div>Chưa đủ dữ liệu. Cần ít nhất một dòng tiêu đề và một dòng dữ liệu.</div></div>`;
      return;
    }
    const missing = preview.missing.length ? `<div class="csv-alert">${icon('alert')}Thiếu cột bắt buộc: <strong>${preview.missing.map(U.esc).join(', ')}</strong>. Kiểm tra lại dòng tiêu đề.</div>` : '';
    const shown = preview.rows.slice(0, 12);
    const rows = shown.map((r) => {
      const status = r.errors.length
        ? badge('Lỗi', 'red')
        : r.duplicate
          ? badge('Bỏ qua', 'amber')
          : badge('Hợp lệ', 'green');
      const note = r.errors.length ? r.errors.join(' · ') : r.duplicate ? 'Trùng dữ liệu hiện có' : 'Sẽ được thêm mới';
      return `<tr class="${r.errors.length ? 'csv-row--error' : ''}">
        <td class="mono">${r.line}</td>
        <td><span class="truncate strong">${U.esc(r.label || '—')}</span></td>
        <td>${status}</td>
        <td><span class="cell-sub">${U.esc(note)}</span></td>
      </tr>`;
    }).join('');
    const more = preview.rows.length > shown.length ? `<p class="field__hint">Đang hiển thị ${shown.length}/${preview.rows.length} dòng.</p>` : '';
    box.innerHTML = `${missing}
      <div class="csv-summary">
        <span class="badge badge--green">${preview.valid} hợp lệ</span>
        <span class="badge badge--amber">${preview.duplicates} bỏ qua</span>
        <span class="badge badge--red">${preview.errors} lỗi</span>
      </div>
      <div class="table-wrap"><table class="table table--compact"><thead><tr><th>Dòng</th><th>Nội dung</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${more}`;
  }

  function openImportModal() {
    UI.csvImport = { type: 'customers', text: '', preview: null };
    const body = `<div class="csv-import">
      <div class="form-grid form-grid--2">
        <div class="field">
          <label class="field__label" for="csv-type">Loại dữ liệu</label>
          <select class="select" id="csv-type">${optionList(Object.keys(CSV_IMPORT_TYPES).map((k) => [k, CSV_IMPORT_TYPES[k].label]), 'customers')}</select>
        </div>
        <div class="field">
          <label class="field__label" for="csv-file">Tệp CSV</label>
          <input class="input" id="csv-file" type="file" accept=".csv,text/csv,text/plain" />
        </div>
      </div>
      <p class="field__hint" id="csv-hint">${U.esc(CSV_IMPORT_TYPES.customers.hint)}</p>
      <div class="field">
        <label class="field__label" for="csv-text">Hoặc dán nội dung CSV</label>
        <textarea class="textarea textarea--mono" id="csv-text" rows="5" placeholder="name,phone,email&#10;Nguyễn Văn A,0901234567,a@email.com"></textarea>
      </div>
      <div id="csv-preview"></div>
    </div>`;
    openModal({
      title: 'Nhập dữ liệu từ CSV',
      sub: 'Dòng đầu tiên là tiêu đề. Dữ liệu trùng sẽ được bỏ qua, dòng lỗi sẽ không nhập.',
      size: 'lg',
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" data-action="csv-commit">${icon('upload')}Nhập dữ liệu</button>`
    });
    renderCsvPreview();
  }

  function handleCsvFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const area = $('#csv-text');
      if (area) area.value = text;
      if (UI.csvImport) UI.csvImport.text = text;
      renderCsvPreview();
      toast('Đã đọc tệp ' + file.name + '. Kiểm tra bản xem trước trước khi nhập.', 'info');
    };
    reader.onerror = () => toast('Không đọc được tệp CSV. Vui lòng thử lại.', 'error');
    reader.readAsText(file, 'utf-8');
  }

  function commitCsvImport() {
    const imp = UI.csvImport;
    if (!imp || !imp.text) {
      toast('Chưa có dữ liệu để nhập. Hãy chọn tệp hoặc dán nội dung CSV.', 'warning');
      return;
    }
    const preview = csvPreview(imp.type, imp.text);
    if (!preview.valid) {
      toast('Không có dòng hợp lệ để nhập. Kiểm tra lại dữ liệu và tiêu đề cột.', 'warning');
      return;
    }
    let added = 0;
    preview.rows.forEach((row) => {
      if (row.errors.length || row.duplicate) return;
      const d = row.data;
      if (imp.type === 'customers') {
        state.customers.push({
          id: Store.nextId('customer'),
          name: d.name,
          phone: d.phone,
          email: d.email,
          address: d.address,
          note: d.note,
          createdAt: new Date().toISOString()
        });
        added += 1;
      } else if (imp.type === 'devices') {
        state.devices.push({
          id: Store.nextId('device'),
          customerId: d.customerId,
          category: d.category,
          brand: d.brand,
          model: d.model,
          serial: d.serial,
          purchaseDate: d.purchaseDate,
          warrantyMonths: d.warrantyMonths,
          note: d.note
        });
        added += 1;
      } else {
        const part = {
          id: Store.nextId('part'),
          sku: d.sku,
          name: d.name,
          category: d.category,
          supplier: d.supplier,
          stock: d.stock,
          minStock: d.minStock,
          unit: d.unit,
          cost: d.cost
        };
        state.parts.push(part);
        if (part.stock > 0) recordMovement(part, 'in', part.stock, 0, part.stock, 'Nhập từ tệp CSV');
        added += 1;
      }
    });
    const typeLabel = CSV_IMPORT_TYPES[imp.type].label;
    logActivity('import', 'system', '', `Nhập ${added} ${typeLabel.toLowerCase()} từ tệp CSV (bỏ qua ${preview.duplicates} trùng, ${preview.errors} lỗi).`);
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(`Đã nhập ${added} ${typeLabel.toLowerCase()}, bỏ qua ${preview.duplicates} dòng trùng.`, 'success', 'Nhập CSV hoàn tất');
  }

  function detailBlock(label, value) {
    return `<div class="detail-block"><div class="detail-label">${U.esc(label)}</div><div class="detail-value">${value || '—'}</div></div>`;
  }

  function timelineHtml(ticket) {
    const items = (ticket.timeline || []).slice().sort((a, b) => (U.parseDate(a.at) || 0) - (U.parseDate(b.at) || 0));
    if (!items.length) return '<p class="muted" style="font-size:12px">Chưa có lịch sử xử lý.</p>';
    return `<div class="timeline">${items.map((item, index) => {
      const s = STATUS[item.status] || STATUS.received;
      const last = index === items.length - 1;
      return `<div class="timeline__item">
        <span class="timeline__dot ${last ? 'timeline__dot--current' : 'timeline__dot--done'}">${icon(last ? 'clock' : 'check')}</span>
        <div class="timeline__body">
          <div class="timeline__title">${U.esc(s.label)}</div>
          <div class="timeline__meta">${U.fmtDateTime(item.at)}${item.by ? ' · ' + U.esc(item.by) : ''}</div>
          ${item.note ? `<div class="timeline__note">${U.esc(item.note)}</div>` : ''}
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function ticketPartsHtml(ticket) {
    const list = Array.isArray(ticket.parts) ? ticket.parts : [];
    if (!list.length) {
      return `<div class="parts-empty">Chưa ghi nhận linh kiện. Thêm linh kiện để tự động trừ tồn kho và tính chi phí.</div>`;
    }
    const rows = list.map((p) => {
      const qty = Number(p.qty) || 0;
      const unitCost = Number(p.unitCost) || 0;
      return `<tr>
        <td>
          <div class="parts-table__name">${U.esc(p.name)}</div>
          <div class="cell-sub mono">${U.esc(p.sku || '—')}</div>
        </td>
        <td class="num">${U.fmtNumber(qty)}</td>
        <td class="num">${U.fmtMoney(unitCost)}</td>
        <td class="num strong">${U.fmtMoney(qty * unitCost)}</td>
        <td class="parts-table__actions">
          <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="remove-ticket-part" data-id="${U.esc(ticket.id)}" data-part="${U.esc(p.partId)}" aria-label="Hoàn kho linh kiện ${U.esc(p.name)}">${icon('trash')}</button>
        </td>
      </tr>`;
    }).join('');
    return `<table class="parts-table">
      <thead><tr><th>Linh kiện</th><th class="num">SL</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th><th class="parts-table__actions"><span class="sr-only">Thao tác</span></th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3" class="num">Tổng chi phí linh kiện</td><td class="num">${U.fmtMoney(partsCost(ticket))}</td><td></td></tr></tfoot>
    </table>`;
  }

  function openAddTicketPart(ticketId) {
    const ticket = Store.ticketById(ticketId);
    if (!ticket) {
      toast('Không tìm thấy phiếu sửa chữa.', 'error');
      return;
    }
    if (!state.parts.length) {
      toast('Kho linh kiện đang trống. Hãy thêm linh kiện trước.', 'warning');
      openPartForm();
      return;
    }
    const availableParts = state.parts.filter((p) => Number(p.stock) > 0);
    if (!availableParts.length) {
      toast('Tất cả linh kiện đang hết tồn kho. Hãy nhập thêm hàng trước.', 'warning');
      return;
    }
    const options = availableParts.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((p) => `<option value="${U.esc(p.id)}">${U.esc(p.name)} · ${U.esc(p.sku)} · tồn ${U.fmtNumber(p.stock)} ${U.esc(p.unit)}</option>`).join('');
    const body = `<form id="ticket-part-form" data-id="${U.esc(ticket.id)}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="tp-part">Linh kiện sử dụng <span class="req">*</span></label>
          <select class="select" id="tp-part" name="partId" required>${options}</select>
          <span class="field__hint">Chỉ hiển thị linh kiện còn tồn kho. Tồn kho sẽ được trừ tự động.</span>
        </div>
        <div class="field">
          <label class="field__label" for="tp-qty">Số lượng <span class="req">*</span></label>
          <input class="input" id="tp-qty" name="qty" type="number" min="1" step="1" value="1" required />
        </div>
        <div class="field">
          <label class="field__label" for="tp-note">Ghi chú</label>
          <input class="input" id="tp-note" name="note" placeholder="Thay màn hình, vệ sinh..." />
        </div>
      </div>
    </form>`;
    openModal({
      title: 'Thêm linh kiện cho phiếu',
      sub: `Phiếu ${ticket.id} · ${customerName(ticket.customerId)}`,
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="ticket-part-form">${icon('check')}Thêm linh kiện</button>`
    });
  }

  function confirmRemoveTicketPart(ticketId, partId) {
    const ticket = Store.ticketById(ticketId);
    if (!ticket) return;
    const entry = (ticket.parts || []).find((p) => p.partId === partId);
    if (!entry) {
      toast('Không tìm thấy linh kiện trong phiếu.', 'error');
      return;
    }
    const part = Store.partById(partId);
    confirmDialog({
      title: 'Hoàn kho linh kiện',
      text: `<strong>${U.esc(entry.name)}</strong> (SL ${U.fmtNumber(entry.qty)}) sẽ được bỏ khỏi phiếu <strong>${U.esc(ticket.id)}</strong> và hoàn lại kho${part ? ' (hiện còn ' + U.fmtNumber(part.stock) + ' ' + U.esc(part.unit) + ')' : ''}.`,
      confirmLabel: 'Hoàn kho',
      onConfirm: () => {
        if (part) {
          const before = Number(part.stock) || 0;
          const after = before + (Number(entry.qty) || 0);
          part.stock = after;
          recordMovement(part, 'return', Number(entry.qty) || 0, before, after, 'Hoàn kho từ phiếu ' + ticket.id, ticket.id);
        }
        ticket.parts = (ticket.parts || []).filter((p) => p.partId !== partId);
        logActivity('stock', 'ticket', ticket.id, 'Hoàn kho ' + U.fmtNumber(entry.qty) + ' ' + entry.name + ' từ phiếu ' + ticket.id + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        openTicketDetail(ticket.id);
        toast('Đã hoàn kho ' + entry.name + ' từ phiếu ' + ticket.id + '.', 'success', 'Hoàn kho thành công');
      }
    });
  }

  function ticketServicesHtml(ticket) {
    const list = Array.isArray(ticket.services) ? ticket.services : [];
    if (!list.length) {
      return `<div class="parts-empty">Chưa ghi nhận dịch vụ. Thêm dịch vụ để tính công sửa chữa vào hóa đơn.</div>`;
    }
    const rows = list.map((s, index) => {
      const qty = Number(s.qty) || 0;
      const unitPrice = Number(s.unitPrice) || 0;
      return `<tr>
        <td>
          <div class="parts-table__name">${U.esc(s.name)}</div>
          <div class="cell-sub mono">${U.esc(s.serviceId || '—')}</div>
        </td>
        <td class="num">${U.fmtNumber(qty)}</td>
        <td class="num">${U.fmtMoney(unitPrice)}</td>
        <td class="num strong">${U.fmtMoney(qty * unitPrice)}</td>
        <td class="parts-table__actions">
          <button class="icon-btn icon-btn--sm icon-btn--danger" data-action="remove-ticket-service" data-id="${U.esc(ticket.id)}" data-index="${index}" aria-label="Bỏ dịch vụ ${U.esc(s.name)}">${icon('trash')}</button>
        </td>
      </tr>`;
    }).join('');
    return `<table class="parts-table">
      <thead><tr><th>Dịch vụ</th><th class="num">SL</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th><th class="parts-table__actions"><span class="sr-only">Thao tác</span></th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3" class="num">Tổng công dịch vụ</td><td class="num">${U.fmtMoney(ticketServicesCost(ticket))}</td><td></td></tr></tfoot>
    </table>`;
  }

  function openAddTicketService(ticketId) {
    const ticket = Store.ticketById(ticketId);
    if (!ticket) {
      toast('Không tìm thấy phiếu sửa chữa.', 'error');
      return;
    }
    const active = (state.services || []).filter((s) => s.active);
    if (!active.length) {
      toast('Bảng giá chưa có dịch vụ đang áp dụng. Hãy thêm dịch vụ trước.', 'warning');
      openServiceForm();
      return;
    }
    const options = active.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map((s) => `<option value="${U.esc(s.id)}" data-price="${Number(s.price) || 0}">${U.esc(s.name)} · ${U.fmtMoney(s.price)}</option>`).join('');
    const body = `<form id="ticket-service-form" data-id="${U.esc(ticket.id)}" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="field__label" for="ts-service">Dịch vụ <span class="req">*</span></label>
          <select class="select" id="ts-service" name="serviceId" data-role="ticket-service-select" required>${options}</select>
          <span class="field__hint">Dịch vụ không trừ tồn kho, chỉ dùng để tính công và lập hóa đơn.</span>
        </div>
        <div class="field">
          <label class="field__label" for="ts-qty">Số lượng <span class="req">*</span></label>
          <input class="input" id="ts-qty" name="qty" type="number" min="1" step="1" value="1" required />
        </div>
        <div class="field">
          <label class="field__label" for="ts-price">Đơn giá thực tế</label>
          <input class="input" id="ts-price" name="unitPrice" type="number" min="0" step="1000" value="${Number(active[0].price) || 0}" data-role="ticket-service-price" />
        </div>
      </div>
    </form>`;
    openModal({
      title: 'Thêm dịch vụ cho phiếu',
      sub: `Phiếu ${ticket.id} · ${customerName(ticket.customerId)}`,
      body,
      footer: `<button class="btn btn--secondary" data-action="close-modal">Hủy</button>
        <button class="btn btn--primary" type="submit" form="ticket-service-form">${icon('check')}Thêm dịch vụ</button>`
    });
  }

  function confirmRemoveTicketService(ticketId, index) {
    const ticket = Store.ticketById(ticketId);
    if (!ticket) return;
    const list = Array.isArray(ticket.services) ? ticket.services : [];
    const entry = list[index];
    if (!entry) return;
    confirmDialog({
      title: 'Bỏ dịch vụ khỏi phiếu',
      text: `<strong>${U.esc(entry.name)}</strong> (SL ${U.fmtNumber(entry.qty)}) sẽ bị bỏ khỏi phiếu <strong>${U.esc(ticket.id)}</strong>.`,
      confirmLabel: 'Bỏ dịch vụ',
      tone: 'danger',
      onConfirm: () => {
        ticket.services = list.filter((s, i) => i !== index);
        logActivity('update', 'ticket', ticket.id, 'Bỏ dịch vụ ' + entry.name + ' khỏi phiếu ' + ticket.id + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        openTicketDetail(ticket.id);
        toast('Đã bỏ dịch vụ khỏi phiếu ' + ticket.id + '.', 'success');
      }
    });
  }

  function openTicketDetail(id) {
    const ticket = Store.ticketById(id);
    if (!ticket) {
      toast('Không tìm thấy phiếu sửa chữa.', 'error');
      return;
    }
    const customer = customerOf(ticket.customerId);
    const device = deviceOf(ticket.deviceId);
    const warranty = device ? Store.warrantyOf(device) : null;
    const invoice = invoiceOfTicket(ticket.id);
    const certs = certificatesOfTicket(ticket.id);
    const appts = (state.appointments || []).filter((a) => a.ticketId === ticket.id && a.status === 'scheduled');
    const invoiceTotals = invoice ? Store.invoiceTotals(invoice) : null;
    const statusForm = `<form id="status-form" class="status-form" data-id="${U.esc(ticket.id)}">
      <div class="status-form__row">
        <select class="select" name="status" aria-label="Trạng thái mới">${optionList(Object.keys(STATUS).map((k) => [k, STATUS[k].label]), ticket.status)}</select>
        <input class="input" name="cost" type="number" min="0" step="1000" inputmode="numeric" value="${Number(ticket.finalCost) || 0}" aria-label="Chi phí thực tế" />
        <input class="input" name="note" placeholder="Ghi chú cập nhật..." aria-label="Ghi chú cập nhật" />
        <button class="btn btn--primary" type="submit">${icon('check')}Cập nhật</button>
      </div>
    </form>`;

    const body = `<div class="detail-head">
      <div class="detail-head__id">
        <strong>${U.esc(ticket.id)}</strong>
        ${statusBadge(ticket.status)}
        ${priorityBadge(ticket.priority)}
      </div>
      <div>${isOverdue(ticket) ? badge('Quá hạn xử lý', 'red') : ''}</div>
    </div>

    <div class="detail-section">
      <div class="detail-grid">
        ${detailBlock('Khách hàng', customer ? `<span class="strong">${U.esc(customer.name)}</span><small>${U.esc(customer.phone)}${customer.email ? ' · ' + U.esc(customer.email) : ''}</small>` : '<span class="muted">Khách hàng đã xóa</span>')}
        ${detailBlock('Thiết bị', device ? `<span class="strong">${U.esc(deviceLabel(device))}</span><small>${U.esc(device.category)} · ${U.esc(device.serial || 'Chưa có serial')}</small>` : '<span class="muted">Thiết bị đã xóa</span>')}
        ${detailBlock('Kỹ thuật viên', U.esc(ticket.technician || '—'))}
        ${detailBlock('Bảo hành', ticket.warranty ? badge('Trong bảo hành', 'green') : '<span class="muted">Ngoài bảo hành</span>')}
        ${detailBlock('Ngày tiếp nhận', `${U.fmtDate(ticket.receivedAt)}<small>${U.fmtTime(ticket.receivedAt)}</small>`)}
        ${detailBlock('Hạn trả khách', `${U.fmtDate(ticket.dueAt)}<small>${isActive(ticket) ? U.relativeDay(ticket.dueAt) : 'Đã kết thúc'}</small>`)}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section__title">Mô tả lỗi</div>
      <div class="detail-note">${U.esc(ticket.issue)}</div>
      <div class="detail-section__title" style="margin-top:14px">Chẩn đoán</div>
      <div class="detail-note ${ticket.diagnosis ? '' : 'muted'}">${ticket.diagnosis ? U.esc(ticket.diagnosis) : 'Chưa có chẩn đoán từ kỹ thuật viên.'}</div>
      ${ticket.notes ? `<div class="detail-section__title" style="margin-top:14px">Ghi chú nội bộ</div><div class="detail-note">${U.esc(ticket.notes)}</div>` : ''}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">Chi phí</div>
      <div class="detail-cost detail-cost--3">
        <div class="cost-box"><span>Tạm tính</span><strong>${U.fmtMoney(ticket.estimatedCost)}</strong></div>
        <div class="cost-box"><span>Linh kiện</span><strong>${partsCost(ticket) ? U.fmtMoney(partsCost(ticket)) : '—'}</strong></div>
        <div class="cost-box"><span>Thực tế</span><strong>${ticket.finalCost ? U.fmtMoney(ticket.finalCost) : '—'}</strong></div>
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section__title">
        <span>Linh kiện sử dụng (${(ticket.parts || []).length})</span>
        <button class="link-btn" data-action="add-ticket-part" data-id="${U.esc(ticket.id)}">${icon('plus')}Thêm linh kiện</button>
      </div>
      ${ticketPartsHtml(ticket)}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">
        <span>Dịch vụ thực hiện (${(ticket.services || []).length})</span>
        <button class="link-btn" data-action="add-ticket-service" data-id="${U.esc(ticket.id)}">${icon('plus')}Thêm dịch vụ</button>
      </div>
      ${ticketServicesHtml(ticket)}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">
        <span>Hóa đơn</span>
        ${invoice ? '' : `<button class="link-btn" data-action="new-invoice" data-ticket="${U.esc(ticket.id)}">${icon('plus')}Lập hóa đơn</button>`}
      </div>
      ${invoice ? `<div class="mini-item">
        <span class="mini-item__icon ${invoiceTone(invoice) === 'green' ? 'mini-item__icon--green' : invoiceTone(invoice) === 'amber' ? 'mini-item__icon--amber' : 'mini-item__icon--danger'}">${icon('receipt')}</span>
        <span class="mini-item__body">
          <span class="mini-item__title">${U.esc(invoice.id)} · ${U.fmtMoney(invoiceTotals.total)}</span>
          <span class="mini-item__meta">Đã thu ${U.fmtMoney(invoiceTotals.paid)} · còn ${U.fmtMoney(invoiceTotals.balance)}${invoiceOverdue(invoice) ? ' · quá hạn' : ''}</span>
        </span>
        <span class="mini-item__end">${badge(invoiceLabel(invoice), invoiceTone(invoice))}</span>
        <button class="icon-btn icon-btn--sm" data-action="view-invoice" data-id="${U.esc(invoice.id)}" aria-label="Xem hóa đơn ${U.esc(invoice.id)}">${icon('eye')}</button>
        ${invoiceTotals.balance > 0 ? `<button class="icon-btn icon-btn--sm" data-action="invoice-payment" data-id="${U.esc(invoice.id)}" aria-label="Ghi thanh toán ${U.esc(invoice.id)}">${icon('wallet')}</button>` : ''}
      </div>` : `<div class="parts-empty">Chưa lập hóa đơn cho phiếu này. Tạm tính theo linh kiện và dịch vụ: <strong>${U.fmtMoney(ticketQuote(ticket))}</strong>.</div>`}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">
        <span>Phiếu bảo hành (${certs.length})</span>
        <button class="link-btn" data-action="new-certificate" data-ticket="${U.esc(ticket.id)}">${icon('plus')}Cấp phiếu</button>
      </div>
      ${certs.length ? `<div class="mini-list">${certs.map((cert) => {
        const st = Store.certificateStatus(cert);
        return `<div class="mini-item">
          <span class="mini-item__icon ${st.status === 'active' ? 'mini-item__icon--green' : st.status === 'expiring' ? 'mini-item__icon--amber' : 'mini-item__icon--danger'}">${icon('award')}</span>
          <span class="mini-item__body">
            <span class="mini-item__title">${U.esc(cert.id)} · ${U.fmtNumber(cert.months)} tháng</span>
            <span class="mini-item__meta">${U.fmtDate(cert.startAt)} → ${U.fmtDate(cert.endAt)}</span>
          </span>
          <span class="mini-item__end">${badge(st.label, st.tone)}</span>
          <button class="icon-btn icon-btn--sm" data-action="view-certificate" data-id="${U.esc(cert.id)}" aria-label="Xem phiếu bảo hành ${U.esc(cert.id)}">${icon('eye')}</button>
        </div>`;
      }).join('')}</div>` : `<div class="parts-empty">Chưa cấp phiếu bảo hành cho phiếu sửa chữa này.</div>`}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">
        <span>Lịch hẹn sắp tới (${appts.length})</span>
        <button class="link-btn" data-action="new-appointment" data-ticket="${U.esc(ticket.id)}" data-customer="${U.esc(ticket.customerId)}">${icon('plus')}Đặt lịch</button>
      </div>
      ${appts.length ? `<div class="mini-list">${appts.map((a) => `<div class="mini-item">
        <span class="mini-item__icon mini-item__icon--blue">${icon('calendar')}</span>
        <span class="mini-item__body">
          <span class="mini-item__title">${U.esc(a.title)}</span>
          <span class="mini-item__meta">${U.fmtDateTime(a.at)} · ${U.fmtNumber(a.duration)} phút</span>
        </span>
        <span class="mini-item__end">${badge((APPOINTMENT_TYPES[a.type] || APPOINTMENT_TYPES.consult).label, (APPOINTMENT_TYPES[a.type] || APPOINTMENT_TYPES.consult).tone, false)}</span>
      </div>`).join('')}</div>` : `<div class="parts-empty">Không có lịch hẹn nào đang chờ cho phiếu này.</div>`}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">Cập nhật trạng thái</div>
      ${statusForm}
      ${device && warranty ? `<p class="field__hint" style="margin-top:10px">Thiết bị ${warranty.status === 'expired' ? 'đã hết bảo hành' : warranty.status === 'expiring' ? 'sắp hết bảo hành' : 'còn bảo hành'} · hạn bảo hành ${U.fmtDate(warranty.end)}.</p>` : ''}
    </div>

    <div class="detail-section">
      <div class="detail-section__title">Lịch sử xử lý</div>
      ${timelineHtml(ticket)}
    </div>`;

    openModal({
      title: 'Chi tiết phiếu sửa chữa',
      sub: 'Theo dõi tiến độ, chi phí và lịch sử cập nhật.',
      drawer: true,
      body,
      footerSplit: true,
      footer: `<div class="row">
          <button class="btn btn--secondary btn--sm" data-action="print-ticket" data-id="${U.esc(ticket.id)}">${icon('printer')}In phiếu</button>
          <button class="btn btn--danger-ghost btn--sm" data-action="delete-ticket" data-id="${U.esc(ticket.id)}">${icon('trash')}Xóa</button>
        </div>
        <div class="row">
          <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>
          <button class="btn btn--primary btn--sm" data-action="edit-ticket" data-id="${U.esc(ticket.id)}">${icon('edit')}Chỉnh sửa</button>
        </div>`
    });
  }

  function openCustomerDetail(id) {
    const customer = Store.customerById(id);
    if (!customer) {
      toast('Không tìm thấy khách hàng.', 'error');
      return;
    }
    const devices = Store.devicesOf(id);
    const tickets = Store.ticketsOf(id).slice().sort(ticketSort);
    const deviceRows = devices.length ? devices.map((d) => {
      const warranty = Store.warrantyOf(d);
      return `<div class="mini-item">
        <span class="mini-item__icon mini-item__icon--blue">${icon('device')}</span>
        <span class="mini-item__body">
          <span class="mini-item__title">${U.esc(deviceLabel(d))}</span>
          <span class="mini-item__meta">${U.esc(d.serial || 'Chưa có serial')} · ${U.esc(warranty.label)}</span>
        </span>
        <button class="icon-btn icon-btn--sm" data-action="view-device" data-id="${U.esc(d.id)}" aria-label="Xem thiết bị ${U.esc(deviceLabel(d))}">${icon('eye')}</button>
        <button class="icon-btn icon-btn--sm" data-action="edit-device" data-id="${U.esc(d.id)}" aria-label="Sửa thiết bị ${U.esc(deviceLabel(d))}">${icon('edit')}</button>
      </div>`;
    }).join('') : `<div class="notif-empty">${icon('device')}<div>Khách hàng chưa có thiết bị nào.</div></div>`;
    const ticketRows = tickets.length ? tickets.map((t) => `<button class="mini-item" data-action="view-ticket" data-id="${U.esc(t.id)}">
      <span class="mini-item__icon ${isOverdue(t) ? 'mini-item__icon--danger' : 'mini-item__icon--blue'}">${icon('ticket')}</span>
      <span class="mini-item__body">
        <span class="mini-item__title">${U.esc(t.id)} · ${U.esc(deviceOf(t.deviceId) ? deviceLabel(deviceOf(t.deviceId)) : 'Thiết bị đã xóa')}</span>
        <span class="mini-item__meta">${U.fmtDate(t.receivedAt)} · ${U.esc(t.issue)}</span>
      </span>
      <span class="mini-item__end">${statusBadge(t.status)}</span>
    </button>`).join('') : `<div class="notif-empty">${icon('inbox')}<div>Chưa có phiếu sửa chữa nào.</div></div>`;

    const body = `<div class="detail-head">
      <div class="detail-head__id">${avatar(customer.name, 'avatar--lg')}<div><strong>${U.esc(customer.name)}</strong><div class="muted" style="font-size:12px">${U.esc(customer.id)}</div></div></div>
      <div class="row"><span class="badge badge--blue">${devices.length} thiết bị</span><span class="badge badge--slate">${tickets.length} phiếu</span></div>
    </div>

    <div class="detail-section">
      <div class="detail-grid">
        ${detailBlock('Điện thoại', `<a class="link-btn" href="tel:${U.esc(String(customer.phone).replace(/\s+/g, ''))}">${U.esc(customer.phone)}</a>`)}
        ${detailBlock('Email', customer.email ? `<a class="link-btn" href="mailto:${U.esc(customer.email)}">${U.esc(customer.email)}</a>` : '—')}
        ${detailBlock('Địa chỉ', U.esc(customer.address || '—'))}
        ${detailBlock('Ngày tham gia', U.fmtDate(customer.createdAt))}
        ${detailBlock('Tổng chi tiêu', `<span class="strong">${totalSpent(customer.id) ? U.fmtMoney(totalSpent(customer.id)) : '—'}</span>`)}
        ${detailBlock('Ghi chú', U.esc(customer.note || '—'))}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section__title"><span>Thiết bị (${devices.length})</span><button class="link-btn" data-action="new-device" data-customer="${U.esc(customer.id)}">Thêm thiết bị</button></div>
      <div class="mini-list">${deviceRows}</div>
    </div>

    <div class="detail-section">
      <div class="detail-section__title"><span>Lịch sử phiếu (${tickets.length})</span></div>
      <div class="mini-list">${ticketRows}</div>
    </div>`;

    openModal({
      title: 'Hồ sơ khách hàng',
      sub: 'Thông tin liên hệ, thiết bị và lịch sử sửa chữa.',
      drawer: true,
      body,
      footerSplit: true,
      footer: `<button class="btn btn--secondary btn--sm" data-action="new-device" data-customer="${U.esc(customer.id)}">${icon('plus')}Thêm thiết bị</button>
        <div class="row">
          <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>
          <button class="btn btn--primary btn--sm" data-action="edit-customer" data-id="${U.esc(customer.id)}">${icon('edit')}Sửa hồ sơ</button>
          <button class="btn btn--primary btn--sm" data-action="new-ticket" data-customer="${U.esc(customer.id)}">${icon('plus')}Tạo phiếu</button>
        </div>`
    });
  }

  function openDeviceDetail(id) {
    const device = Store.deviceById(id);
    if (!device) {
      toast('Không tìm thấy thiết bị.', 'error');
      return;
    }
    const customer = customerOf(device.customerId);
    const warranty = Store.warrantyOf(device);
    const tickets = state.tickets.filter((t) => t.deviceId === device.id).slice().sort(ticketSort);
    const ticketRows = tickets.length ? tickets.map((t) => `<button class="mini-item" data-action="view-ticket" data-id="${U.esc(t.id)}">
      <span class="mini-item__icon ${isOverdue(t) ? 'mini-item__icon--danger' : 'mini-item__icon--blue'}">${icon('ticket')}</span>
      <span class="mini-item__body">
        <span class="mini-item__title">${U.esc(t.id)} · ${U.esc(t.issue)}</span>
        <span class="mini-item__meta">${U.fmtDate(t.receivedAt)} · ${U.esc(t.technician)}</span>
      </span>
      <span class="mini-item__end">${statusBadge(t.status)}</span>
    </button>`).join('') : `<div class="notif-empty">${icon('inbox')}<div>Thiết bị chưa có phiếu sửa chữa nào.</div></div>`;

    const body = `<div class="detail-head">
      <div class="detail-head__id">${icon('device', 'icon--lg')}<div><strong>${U.esc(deviceLabel(device))}</strong><div class="muted" style="font-size:12px">${U.esc(device.category)} · ${U.esc(device.id)}</div></div></div>
      <div>${warrantyBadge(warranty)}</div>
    </div>

    <div class="detail-section">
      <div class="detail-grid">
        ${detailBlock('Khách hàng', customer ? `<button class="link-btn" data-action="view-customer" data-id="${U.esc(customer.id)}">${U.esc(customer.name)}</button><small>${U.esc(customer.phone)}</small>` : '<span class="muted">Khách hàng đã xóa</span>')}
        ${detailBlock('Serial / IMEI', `<span class="mono">${U.esc(device.serial || '—')}</span>`)}
        ${detailBlock('Hãng / Model', `${U.esc(device.brand)}<small>${U.esc(device.model)}</small>`)}
        ${detailBlock('Ngày mua', U.fmtDate(device.purchaseDate))}
        ${detailBlock('Bảo hành', `${U.fmtNumber(device.warrantyMonths)} tháng<small>Đến ${U.fmtDate(warranty.end)}</small>`)}
        ${detailBlock('Trạng thái bảo hành', `${warrantyBadge(warranty)}<small>${warranty.status === 'expired' ? 'Đã hết ' + Math.abs(warranty.days) + ' ngày' : 'Còn ' + warranty.days + ' ngày'}</small>`)}
      </div>
      ${device.note ? `<div class="detail-section__title" style="margin-top:16px">Ghi chú</div><div class="detail-note">${U.esc(device.note)}</div>` : ''}
    </div>

    <div class="detail-section">
      <div class="detail-section__title"><span>Lịch sử sửa chữa (${tickets.length})</span></div>
      <div class="mini-list">${ticketRows}</div>
    </div>`;

    openModal({
      title: 'Chi tiết thiết bị',
      sub: 'Thông tin bảo hành và lịch sử sửa chữa.',
      drawer: true,
      body,
      footerSplit: true,
      footer: `<button class="btn btn--secondary btn--sm" data-action="edit-device" data-id="${U.esc(device.id)}">${icon('edit')}Sửa thiết bị</button>
        <div class="row">
          <button class="btn btn--secondary btn--sm" data-action="close-modal">Đóng</button>
          <button class="btn btn--primary btn--sm" data-action="new-ticket" data-customer="${U.esc(device.customerId)}" data-device="${U.esc(device.id)}">${icon('plus')}Tạo phiếu</button>
        </div>`
    });
  }

  /* ------------------------------------------------------------
     Print
     ------------------------------------------------------------ */
  function printTicket(id) {
    const ticket = Store.ticketById(id);
    if (!ticket) {
      toast('Không tìm thấy phiếu để in.', 'error');
      return;
    }
    const customer = customerOf(ticket.customerId);
    const device = deviceOf(ticket.deviceId);
    const shop = state.settings;
    const win = window.open('', '_blank', 'width=860,height=1000');
    if (!win) {
      toast('Trình duyệt đã chặn cửa sổ in. Hãy cho phép popup rồi thử lại.', 'error');
      return;
    }
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Phiếu ${U.esc(ticket.id)} · ${U.esc(shop.shopName)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.55; }
  .head { display: flex; justify-content: space-between; gap: 24px; padding-bottom: 16px; border-bottom: 2px solid #1e40af; }
  .shop-name { font-size: 19px; font-weight: 800; letter-spacing: -.02em; color: #1e40af; }
  .shop-meta { margin-top: 4px; color: #475569; font-size: 11px; }
  .doc-title { text-align: right; }
  .doc-title h1 { margin: 0; font-size: 21px; letter-spacing: .08em; color: #0f172a; }
  .doc-title p { margin: 4px 0 0; color: #64748b; font-size: 11px; }
  .ticket-id { display: inline-block; margin-top: 8px; padding: 4px 10px; border-radius: 4px; background: #e9eefc; color: #1e40af; font-family: Consolas, monospace; font-weight: 700; font-size: 13px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 18px; }
  .box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 11px 13px; }
  .label { font-size: 9px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #94a3b8; }
  .value { margin-top: 3px; font-size: 12px; color: #0f172a; }
  .value small { display: block; color: #64748b; font-size: 10.5px; }
  .section { margin-top: 18px; }
  .section h2 { margin: 0 0 7px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: #1e40af; }
  .note { padding: 11px 13px; border-radius: 6px; background: #f8fafc; border: 1px solid #e2e8f0; min-height: 42px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 11.5px; }
  th { background: #f8fafc; color: #475569; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
  td.money, th.money { text-align: right; font-variant-numeric: tabular-nums; }
  .total td { font-weight: 700; color: #0f172a; border-bottom: 0; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 34px; text-align: center; }
  .sign div { padding-top: 8px; }
  .sign strong { display: block; font-size: 11.5px; }
  .sign span { display: block; margin-top: 2px; font-size: 10px; color: #64748b; }
  .sign .line { height: 64px; }
  .foot { margin-top: 30px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 9.5px; display: flex; justify-content: space-between; gap: 12px; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="shop-name">${U.esc(shop.shopName)}</div>
      <div class="shop-meta">${U.esc(shop.address)}</div>
      <div class="shop-meta">Điện thoại: ${U.esc(shop.phone)} · Email: ${U.esc(shop.email)}</div>
    </div>
    <div class="doc-title">
      <h1>PHIẾU SỬA CHỮA</h1>
      <p>Ngày in: ${U.fmtDateTime(new Date())}</p>
      <span class="ticket-id">${U.esc(ticket.id)}</span>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="label">Khách hàng</div>
      <div class="value">${U.esc(customer ? customer.name : 'Khách đã xóa')}<small>${U.esc(customer ? customer.phone : '')}${customer && customer.email ? ' · ' + U.esc(customer.email) : ''}</small><small>${U.esc(customer ? customer.address : '')}</small></div>
    </div>
    <div class="box">
      <div class="label">Thiết bị</div>
      <div class="value">${U.esc(device ? deviceLabel(device) : 'Thiết bị đã xóa')}<small>${U.esc(device ? device.category : '')} · Serial: ${U.esc(device ? device.serial : '—')}</small></div>
    </div>
    <div class="box">
      <div class="label">Tiếp nhận</div>
      <div class="value">${U.fmtDateTime(ticket.receivedAt)}<small>Hạn trả: ${U.fmtDate(ticket.dueAt)}</small></div>
    </div>
    <div class="box">
      <div class="label">Xử lý</div>
      <div class="value">${U.esc(STATUS[ticket.status] ? STATUS[ticket.status].label : ticket.status)}<small>Kỹ thuật viên: ${U.esc(ticket.technician || '—')} · ${ticket.warranty ? 'Trong bảo hành' : 'Ngoài bảo hành'}</small></div>
    </div>
  </div>

  <div class="section">
    <h2>Tình trạng / Yêu cầu của khách</h2>
    <div class="note">${U.esc(ticket.issue)}</div>
  </div>

  ${ticket.diagnosis ? `<div class="section"><h2>Chẩn đoán &amp; hướng xử lý</h2><div class="note">${U.esc(ticket.diagnosis)}</div></div>` : ''}

  ${(ticket.parts && ticket.parts.length) ? `<div class="section">
    <h2>Linh kiện sử dụng</h2>
    <table>
      <thead><tr><th>Linh kiện</th><th>SL</th><th class="money">Đơn giá</th><th class="money">Thành tiền</th></tr></thead>
      <tbody>
        ${ticket.parts.map((p) => `<tr><td>${U.esc(p.name)}<br /><small style="color:#64748b">${U.esc(p.sku || '')}</small></td><td>${U.fmtNumber(p.qty)}</td><td class="money">${U.fmtMoney(p.unitCost)}</td><td class="money">${U.fmtMoney((Number(p.qty) || 0) * (Number(p.unitCost) || 0))}</td></tr>`).join('')}
        <tr class="total"><td colspan="3">Tổng chi phí linh kiện</td><td class="money">${U.fmtMoney(partsCost(ticket))}</td></tr>
      </tbody>
    </table>
  </div>` : ''}

  <div class="section">
    <h2>Chi phí</h2>
    <table>
      <thead><tr><th>Nội dung</th><th class="money">Số tiền</th></tr></thead>
      <tbody>
        <tr><td>Chi phí tạm tính</td><td class="money">${U.fmtMoney(ticket.estimatedCost)}</td></tr>
        <tr class="total"><td>Chi phí thực tế</td><td class="money">${ticket.finalCost ? U.fmtMoney(ticket.finalCost) : 'Chưa chốt'}</td></tr>
      </tbody>
    </table>
  </div>

  ${ticket.notes ? `<div class="section"><h2>Ghi chú</h2><div class="note">${U.esc(ticket.notes)}</div></div>` : ''}

  <div class="sign">
    <div><strong>Khách hàng</strong><span>Ký, ghi rõ họ tên</span><div class="line"></div></div>
    <div><strong>Kỹ thuật viên</strong><span>Ký, ghi rõ họ tên</span><div class="line"></div></div>
  </div>

  <div class="foot"><span>Phiếu được tạo từ BảoHành Pro · ${U.esc(shop.shopName)}</span><span>${U.esc(ticket.id)}</span></div>
</body>
</html>`;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.setTimeout(() => { win.print(); }, 350);
  }

  /* ------------------------------------------------------------
     Command palette
     ------------------------------------------------------------ */
  const PAGE_ICONS = {
    dashboard: 'grid', tickets: 'ticket', board: 'columns', appointments: 'calendar',
    customers: 'users', devices: 'device', inventory: 'box', services: 'list',
    suppliers: 'truck', invoices: 'receipt', warranties: 'award', reports: 'chart',
    activity: 'history', settings: 'settings'
  };

  function buildPaletteItems() {
    const items = [];
    Object.keys(PAGE_META).forEach((page) => {
      items.push({ group: 'Trang', icon: PAGE_ICONS[page] || 'grid', title: PAGE_META[page].title, meta: PAGE_META[page].section, kind: 'page', page });
    });
    [
      ['Tạo phiếu sửa chữa', 'Mở biểu mẫu tiếp nhận thiết bị', 'plus', 'new-ticket'],
      ['Thêm khách hàng', 'Tạo hồ sơ khách hàng mới', 'users', 'new-customer'],
      ['Thêm thiết bị', 'Gắn thiết bị vào hồ sơ khách hàng', 'device', 'new-device'],
      ['Thêm linh kiện', 'Bổ sung mã hàng vào kho', 'box', 'new-part'],
      ['Thêm dịch vụ', 'Bổ sung dịch vụ vào bảng giá', 'list', 'new-service'],
      ['Thêm nhà cung cấp', 'Tạo hồ sơ đối tác cung ứng', 'truck', 'new-supplier'],
      ['Tạo phiếu nhập kho', 'Nhập linh kiện từ nhà cung cấp', 'package-check', 'new-purchase'],
      ['Tạo hóa đơn', 'Lập hóa đơn cho phiếu sửa chữa', 'receipt', 'new-invoice'],
      ['Cấp phiếu bảo hành', 'Tạo phiếu bảo hành cho khách', 'award', 'new-certificate'],
      ['Tạo lịch hẹn', 'Đặt lịch nhận máy, trả máy, tư vấn', 'calendar', 'new-appointment'],
      ['Nhập dữ liệu CSV', 'Thêm nhanh khách hàng, thiết bị, linh kiện', 'upload', 'open-import']
    ].forEach(([title, meta, iconName, action]) => {
      items.push({ group: 'Thao tác nhanh', icon: iconName, title, meta, kind: 'action', action });
    });
    state.tickets.slice().sort(ticketSort).forEach((t) => {
      const customer = customerOf(t.customerId);
      items.push({
        group: 'Phiếu sửa chữa', icon: 'ticket', kind: 'ticket', id: t.id,
        title: t.id + ' · ' + (customer ? customer.name : 'Khách đã xóa'),
        meta: t.issue + ' · ' + (STATUS[t.status] ? STATUS[t.status].label : t.status)
      });
    });
    state.customers.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi')).forEach((c) => {
      items.push({ group: 'Khách hàng', icon: 'users', kind: 'customer', id: c.id, title: c.name, meta: c.phone + (c.email ? ' · ' + c.email : '') });
    });
    state.devices.forEach((d) => {
      const customer = customerOf(d.customerId);
      items.push({
        group: 'Thiết bị', icon: 'device', kind: 'device', id: d.id,
        title: deviceLabel(d), meta: (d.serial || 'Chưa có serial') + (customer ? ' · ' + customer.name : '')
      });
    });
    state.parts.forEach((p) => {
      items.push({
        group: 'Kho linh kiện', icon: 'box', kind: 'part', id: p.id,
        title: p.name, meta: p.sku + ' · Tồn ' + p.stock + ' ' + p.unit
      });
    });
    return items;
  }

  function renderPaletteResults() {
    const results = $('#palette-results');
    if (!results) return;
    const input = $('#palette-input');
    const query = norm(input ? input.value : '');
    UI.paletteQuery = query;
    const all = buildPaletteItems();
    const filtered = (query ? all.filter((item) => matches(item.title + ' ' + item.meta + ' ' + item.group, query)) : all).slice(0, 30);
    UI.paletteItems = filtered;
    if (!filtered.length) {
      UI.paletteIndex = 0;
      results.innerHTML = `<div class="palette__empty">${icon('search')}<div style="margin-top:8px">Không tìm thấy kết quả cho “${U.esc(input ? input.value : '')}”.</div></div>`;
      return;
    }
    if (UI.paletteIndex >= filtered.length) UI.paletteIndex = 0;
    let html = '';
    let group = '';
    filtered.forEach((item, index) => {
      if (item.group !== group) {
        group = item.group;
        html += `<div class="palette__group-label">${U.esc(group)}</div>`;
      }
      html += `<button class="palette__item ${index === UI.paletteIndex ? 'is-active' : ''}" data-action="palette-select" data-index="${index}">
        ${icon(item.icon)}
        <span class="palette__item__body"><strong>${U.esc(item.title)}</strong><small>${U.esc(item.meta)}</small></span>
        <span class="palette__item__meta">${U.esc(item.group)}</span>
      </button>`;
    });
    results.innerHTML = html;
    const active = $('.palette__item.is-active', results);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function paletteActive(index) {
    const results = $('#palette-results');
    if (!results || !UI.paletteItems.length) return;
    UI.paletteIndex = (index + UI.paletteItems.length) % UI.paletteItems.length;
    $$('.palette__item', results).forEach((el, i) => el.classList.toggle('is-active', i === UI.paletteIndex));
    const active = $('.palette__item.is-active', results);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function openPalette() {
    if (UI.paletteOpen || UI.modalOpen) return;
    const root = $('#modal-root');
    if (!root) return;
    UI.paletteOpen = true;
    UI.paletteIndex = 0;
    UI.lastFocus = document.activeElement;
    root.innerHTML = `<div class="palette-overlay" data-action="palette-backdrop">
      <div class="palette" role="dialog" aria-modal="true" aria-label="Tìm kiếm nhanh">
        <div class="palette__search">
          ${icon('search')}
          <input id="palette-input" type="text" placeholder="Tìm phiếu, khách hàng, thiết bị, linh kiện..." autocomplete="off" spellcheck="false" aria-label="Từ khóa tìm kiếm nhanh" />
          <kbd>ESC</kbd>
        </div>
        <div class="palette__results" id="palette-results"></div>
        <div class="palette__foot">
          <span><kbd>↑</kbd> <kbd>↓</kbd> di chuyển</span>
          <span><kbd>Enter</kbd> mở</span>
          <span class="spacer"></span>
          <span>${state.tickets.length} phiếu · ${state.customers.length} khách hàng</span>
        </div>
      </div>
    </div>`;
    document.body.classList.add('modal-open');
    document.body.classList.remove('modal-open--drawer');
    renderPaletteResults();
    setTimeout(() => { const input = $('#palette-input'); if (input) input.focus(); }, 40);
  }

  function closePalette(restore) {
    if (!UI.paletteOpen) return;
    UI.paletteOpen = false;
    const root = $('#modal-root');
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
    document.body.classList.remove('modal-open--drawer');
    if (restore !== false && UI.lastFocus && document.contains(UI.lastFocus)) {
      try { UI.lastFocus.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
    UI.lastFocus = null;
  }

  function selectPaletteItem(index) {
    const item = UI.paletteItems[index];
    if (!item) return;
    closePalette(true);
    if (item.kind === 'page') {
      navigate(item.page);
    } else if (item.kind === 'ticket') {
      openTicketDetail(item.id);
    } else if (item.kind === 'customer') {
      openCustomerDetail(item.id);
    } else if (item.kind === 'device') {
      openDeviceDetail(item.id);
    } else if (item.kind === 'part') {
      const part = Store.partById(item.id);
      if (part) openPartForm(part);
    } else if (item.kind === 'action') {
      if (item.action === 'new-ticket') openTicketForm();
      if (item.action === 'new-customer') openCustomerForm();
      if (item.action === 'new-device') openDeviceForm();
      if (item.action === 'new-part') openPartForm();
      if (item.action === 'new-service') openServiceForm();
      if (item.action === 'new-supplier') openSupplierForm();
      if (item.action === 'new-purchase') openPurchaseForm();
      if (item.action === 'new-invoice') openInvoiceForm();
      if (item.action === 'new-certificate') openCertificateForm();
      if (item.action === 'new-appointment') openAppointmentForm();
      if (item.action === 'open-import') openImportModal();
    }
  }

  /* ------------------------------------------------------------
     Events
     ------------------------------------------------------------ */
  function bindEvents() {
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeydown);
    window.addEventListener('hashchange', () => {
      const raw = String(location.hash || '').replace(/^#\/?/, '').trim();
      if (raw && !PAGES[raw]) {
        history.replaceState(null, '', '#/dashboard');
        route('dashboard');
        return;
      }
      route(pageFromHash());
    });
    const restore = $('#restore-input');
    if (restore) restore.addEventListener('change', () => handleRestoreFile(restore));
  }

  function onDocumentClick(event) {
    if (event.target.id === 'sidebar-overlay') {
      closeSidebar();
      return;
    }
    if (!event.target.closest('.dropdown-wrap')) closeDropdowns();

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if ((action === 'modal-backdrop' || action === 'palette-backdrop') && event.target !== actionEl) return;
    handleAction(action, actionEl, event);
  }

  function handleAction(action, el) {
    const id = el.dataset.id || '';
    switch (action) {
      case 'toggle-theme':
        toggleTheme();
        break;
      case 'logout':
        logout();
        break;
      case 'toggle-sidebar':
        if ($('#sidebar') && $('#sidebar').classList.contains('is-open')) closeSidebar();
        else openSidebar();
        break;
      case 'close-sidebar':
        closeSidebar();
        break;
      case 'toggle-notif':
        toggleDropdown('notif-panel', 'notif-btn');
        break;
      case 'toggle-user': {
        const panel = $('#user-menu');
        const btn = $('.topbar__user');
        if (!panel) return;
        const willOpen = panel.hidden;
        closeDropdowns();
        if (willOpen) {
          panel.hidden = false;
          if (btn) btn.setAttribute('aria-expanded', 'true');
        }
        break;
      }
      case 'goto':
        navigate(el.dataset.page || 'dashboard');
        break;
      case 'open-search':
        openPalette();
        break;
      case 'toggle-password': {
        const wrap = el.closest('.input-icon');
        const input = wrap ? $('input', wrap) : null;
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        el.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        input.focus();
        break;
      }
      case 'forgot-password':
        toast('Bản demo sử dụng tài khoản admin với mật khẩu admin123. Hãy liên hệ quản trị viên để cấp lại mật khẩu thật.', 'info', 'Quên mật khẩu');
        break;
      case 'close-modal':
        closeModal(false);
        break;
      case 'modal-backdrop':
        closeModal(false);
        break;
      case 'confirm-ok': {
        const fn = UI.confirmAction;
        UI.confirmAction = null;
        closeModal(true);
        if (fn) fn();
        break;
      }
      case 'palette-backdrop':
        closePalette(true);
        break;
      case 'palette-select':
        selectPaletteItem(Number(el.dataset.index));
        break;
      case 'clear-filters':
        clearFilters(el.dataset.scope);
        break;
      case 'new-ticket':
        openTicketForm(null, { customerId: el.dataset.customer, deviceId: el.dataset.device });
        break;
      case 'edit-ticket': {
        const ticket = Store.ticketById(id);
        if (ticket) openTicketForm(ticket);
        break;
      }
      case 'view-ticket':
        openTicketDetail(id);
        break;
      case 'delete-ticket':
        confirmDeleteTicket(id);
        break;
      case 'print-ticket':
        printTicket(id);
        break;
      case 'new-customer':
        openCustomerForm();
        break;
      case 'view-customer':
        openCustomerDetail(id);
        break;
      case 'edit-customer': {
        const customer = Store.customerById(id);
        if (customer) openCustomerForm(customer);
        break;
      }
      case 'delete-customer':
        confirmDeleteCustomer(id);
        break;
      case 'new-device':
        openDeviceForm(null, { customerId: el.dataset.customer });
        break;
      case 'view-device':
        openDeviceDetail(id);
        break;
      case 'edit-device': {
        const device = Store.deviceById(id);
        if (device) openDeviceForm(device);
        break;
      }
      case 'delete-device':
        confirmDeleteDevice(id);
        break;
      case 'new-part':
        openPartForm();
        break;
      case 'edit-part': {
        const part = Store.partById(id);
        if (part) openPartForm(part);
        break;
      }
      case 'delete-part':
        confirmDeletePart(id);
        break;
      case 'stock-adjust':
        adjustStock(id, Number(el.dataset.delta) || 0);
        break;
      case 'stock-history':
        openStockHistory(id);
        break;
      case 'add-ticket-part':
        openAddTicketPart(id);
        break;
      case 'remove-ticket-part':
        confirmRemoveTicketPart(id, el.dataset.part || '');
        break;
      case 'add-ticket-service':
        openAddTicketService(id);
        break;
      case 'remove-ticket-service':
        confirmRemoveTicketService(id, Number(el.dataset.index));
        break;
      case 'new-service':
        openServiceForm();
        break;
      case 'edit-service': {
        const service = serviceById(id);
        if (service) openServiceForm(service);
        break;
      }
      case 'delete-service':
        confirmDeleteService(id);
        break;
      case 'new-supplier':
        openSupplierForm();
        break;
      case 'edit-supplier': {
        const supplier = supplierById(id);
        if (supplier) openSupplierForm(supplier);
        break;
      }
      case 'delete-supplier':
        confirmDeleteSupplier(id);
        break;
      case 'new-purchase':
        openPurchaseForm(null, { supplierId: el.dataset.supplier });
        break;
      case 'edit-purchase': {
        const purchase = purchaseById(id);
        if (purchase) openPurchaseForm(purchase);
        break;
      }
      case 'view-purchase':
        openPurchaseDetail(id);
        break;
      case 'receive-purchase':
        receivePurchase(id);
        break;
      case 'delete-purchase':
        confirmDeletePurchase(id);
        break;
      case 'purchase-add-row': {
        const box = $('#purchase-items');
        if (box) {
          box.insertAdjacentHTML('beforeend', purchaseItemRow(null));
          recalcPurchaseTotal();
          const rows = $$('.purchase-row', box);
          const last = rows[rows.length - 1];
          const select = last ? $('[name="itemPart"]', last) : null;
          if (select) select.focus();
        }
        break;
      }
      case 'purchase-remove-row': {
        const row = el.closest('.purchase-row');
        const box = $('#purchase-items');
        if (row && box && $$('.purchase-row', box).length > 1) {
          row.remove();
          recalcPurchaseTotal();
        } else {
          toast('Phiếu nhập cần ít nhất một dòng linh kiện.', 'warning');
        }
        break;
      }
      case 'new-invoice':
        openInvoiceForm(null, { ticketId: el.dataset.ticket });
        break;
      case 'edit-invoice': {
        const invoice = invoiceById(id);
        if (invoice) openInvoiceForm(invoice);
        break;
      }
      case 'view-invoice':
        openInvoiceDetail(id);
        break;
      case 'invoice-payment':
        openPaymentForm(id);
        break;
      case 'delete-payment':
        deletePayment(id, el.dataset.payment || '');
        break;
      case 'print-invoice':
        printInvoice(id);
        break;
      case 'new-certificate':
        openCertificateForm(null, { ticketId: el.dataset.ticket });
        break;
      case 'edit-certificate': {
        const cert = certificateById(id);
        if (cert) openCertificateForm(cert);
        break;
      }
      case 'view-certificate':
        openCertificateDetail(id);
        break;
      case 'print-certificate':
        printCertificate(id);
        break;
      case 'delete-certificate':
        confirmDeleteCertificate(id);
        break;
      case 'new-appointment':
        openAppointmentForm(null, { ticketId: el.dataset.ticket, customerId: el.dataset.customer });
        break;
      case 'edit-appointment': {
        const appt = appointmentById(id);
        if (appt) openAppointmentForm(appt);
        break;
      }
      case 'appointment-done':
        setAppointmentStatus(id, 'done');
        break;
      case 'appointment-cancel':
        setAppointmentStatus(id, 'cancelled');
        break;
      case 'delete-appointment':
        confirmDeleteAppointment(id);
        break;
      case 'board-move':
        moveBoardTicket(id, Number(el.dataset.dir) || 0);
        break;
      case 'open-import':
        openImportModal();
        break;
      case 'csv-commit':
        commitCsvImport();
        break;
      case 'export-invoices':
        exportInvoices();
        break;
      case 'export-certificates':
        exportCertificates();
        break;
      case 'export-activity':
        exportActivity();
        break;
      case 'pg': {
        const scope = el.dataset.scope;
        if (!UI.pg[scope]) break;
        UI.pg[scope].page = Math.max(1, Number(el.dataset.page) || 1);
        renderPaginated(scope);
        break;
      }
      case 'export-tickets':
        exportTickets();
        break;
      case 'export-customers':
        exportCustomers();
        break;
      case 'export-devices':
        exportDevices();
        break;
      case 'export-parts':
        exportParts();
        break;
      case 'export-movements':
        exportMovements();
        break;
      case 'export-backup':
        exportBackup();
        break;
      case 'import-backup':
        triggerRestore();
        break;
      case 'reset-data':
        confirmResetData();
        break;
      case 'notif-open':
        openNotification(el);
        break;
      case 'toast-close': {
        const toastEl = el.closest('.toast');
        if (toastEl) dismissToast(toastEl);
        break;
      }
      default:
        break;
    }
  }

  function clearFilters(scope) {
    if (scope === 'ticket') UI.ticket = { q: '', status: 'all', priority: 'all' };
    if (scope === 'customer') UI.customer = { q: '', devices: 'all' };
    if (scope === 'device') UI.device = { q: '', warranty: 'all' };
    if (scope === 'part') UI.part = { q: '', stock: 'all' };
    if (UI.pg[scope]) UI.pg[scope].page = 1;
    renderPage({ focus: false, scroll: false, animate: false });
  }

  /* ------------------------------------------------------------
     Delete / stock helpers
     ------------------------------------------------------------ */
  function confirmDeleteTicket(id) {
    const ticket = Store.ticketById(id);
    if (!ticket) return;
    confirmDialog({
      title: 'Xóa phiếu ' + ticket.id,
      text: `Phiếu <strong>${U.esc(ticket.id)}</strong> của <strong>${U.esc(customerName(ticket.customerId))}</strong> sẽ bị xóa vĩnh viễn khỏi hệ thống. Hành động này không thể hoàn tác.`,
      tone: 'danger',
      confirmLabel: 'Xóa phiếu',
      onConfirm: () => {
        state.tickets = state.tickets.filter((t) => t.id !== id);
        logActivity('delete', 'ticket', id, 'Xóa phiếu ' + id + ' của ' + customerName(ticket.customerId) + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa phiếu ' + id + '.', 'success', 'Xóa thành công');
      }
    });
  }

  function confirmDeleteCustomer(id) {
    const customer = Store.customerById(id);
    if (!customer) return;
    const devices = Store.devicesOf(id).length;
    const tickets = Store.ticketsOf(id).length;
    confirmDialog({
      title: 'Xóa khách hàng',
      text: `Hồ sơ <strong>${U.esc(customer.name)}</strong> cùng <strong>${devices} thiết bị</strong> và <strong>${tickets} phiếu sửa chữa</strong> liên quan sẽ bị xóa vĩnh viễn. Hành động này không thể hoàn tác.`,
      tone: 'danger',
      confirmLabel: 'Xóa khách hàng',
      onConfirm: () => {
        state.tickets = state.tickets.filter((t) => t.customerId !== id);
        state.devices = state.devices.filter((d) => d.customerId !== id);
        state.customers = state.customers.filter((c) => c.id !== id);
        logActivity('delete', 'customer', id, 'Xóa hồ sơ khách hàng ' + customer.name + ' cùng thiết bị và phiếu liên quan.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa hồ sơ khách hàng ' + customer.name + '.', 'success', 'Xóa thành công');
      }
    });
  }

  function confirmDeleteDevice(id) {
    const device = Store.deviceById(id);
    if (!device) return;
    const tickets = state.tickets.filter((t) => t.deviceId === id).length;
    if (tickets) {
      toast('Không thể xóa thiết bị đã có ' + tickets + ' phiếu sửa chữa. Hãy xóa hoặc chuyển các phiếu liên quan trước.', 'warning', 'Không thể xóa');
      return;
    }
    confirmDialog({
      title: 'Xóa thiết bị',
      text: `Thiết bị <strong>${U.esc(deviceLabel(device))}</strong> (${U.esc(device.serial || 'chưa có serial')}) sẽ bị xóa khỏi hồ sơ khách hàng.`,
      tone: 'danger',
      confirmLabel: 'Xóa thiết bị',
      onConfirm: () => {
        state.devices = state.devices.filter((d) => d.id !== id);
        logActivity('delete', 'device', id, 'Xóa thiết bị ' + deviceLabel(device) + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa thiết bị ' + deviceLabel(device) + '.', 'success', 'Xóa thành công');
      }
    });
  }

  function confirmDeletePart(id) {
    const part = Store.partById(id);
    if (!part) return;
    confirmDialog({
      title: 'Xóa linh kiện',
      text: `Mã hàng <strong>${U.esc(part.name)}</strong> (${U.esc(part.sku)}) sẽ bị xóa khỏi kho linh kiện.`,
      tone: 'danger',
      confirmLabel: 'Xóa linh kiện',
      onConfirm: () => {
        state.parts = state.parts.filter((p) => p.id !== id);
        logActivity('delete', 'part', id, 'Xóa linh kiện ' + part.name + ' (' + part.sku + ').');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa linh kiện ' + part.name + '.', 'success', 'Xóa thành công');
      }
    });
  }

  function confirmDeleteService(id) {
    const service = serviceById(id);
    if (!service) return;
    confirmDialog({
      title: 'Xóa dịch vụ',
      text: `Dịch vụ <strong>${U.esc(service.name)}</strong> sẽ bị xóa khỏi bảng giá. Các phiếu đã dùng dịch vụ này vẫn giữ tên và đơn giá đã lưu.`,
      tone: 'danger',
      confirmLabel: 'Xóa dịch vụ',
      onConfirm: () => {
        state.services = (state.services || []).filter((s) => s.id !== id);
        logActivity('delete', 'service', id, 'Xóa dịch vụ ' + service.name + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa dịch vụ ' + service.name + '.', 'success');
      }
    });
  }

  function confirmDeleteSupplier(id) {
    const supplier = supplierById(id);
    if (!supplier) return;
    const purchases = (state.purchases || []).filter((p) => p.supplierId === id);
    if (purchases.length) {
      toast('Nhà cung cấp này đã có ' + purchases.length + ' phiếu nhập. Hãy giữ lại để bảo toàn lịch sử kho.', 'warning');
      return;
    }
    confirmDialog({
      title: 'Xóa nhà cung cấp',
      text: `Nhà cung cấp <strong>${U.esc(supplier.name)}</strong> sẽ bị xóa khỏi danh mục.`,
      tone: 'danger',
      confirmLabel: 'Xóa nhà cung cấp',
      onConfirm: () => {
        state.suppliers = (state.suppliers || []).filter((s) => s.id !== id);
        logActivity('delete', 'supplier', id, 'Xóa nhà cung cấp ' + supplier.name + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa nhà cung cấp ' + supplier.name + '.', 'success');
      }
    });
  }

  function confirmDeletePurchase(id) {
    const purchase = purchaseById(id);
    if (!purchase) return;
    if (purchase.status === 'received') {
      toast('Phiếu đã nhập kho không thể xóa. Hãy điều chỉnh tồn kho nếu cần.', 'warning');
      return;
    }
    confirmDialog({
      title: 'Xóa phiếu nhập tạm',
      text: `Phiếu <strong>${U.esc(purchase.id)}</strong> với ${(purchase.items || []).length} mặt hàng sẽ bị xóa. Tồn kho chưa bị ảnh hưởng.`,
      tone: 'danger',
      confirmLabel: 'Xóa phiếu',
      onConfirm: () => {
        state.purchases = (state.purchases || []).filter((p) => p.id !== id);
        logActivity('delete', 'purchase', id, 'Xóa phiếu nhập tạm ' + purchase.id + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa phiếu nhập ' + purchase.id + '.', 'success');
      }
    });
  }

  function confirmDeleteCertificate(id) {
    const cert = certificateById(id);
    if (!cert) return;
    confirmDialog({
      title: 'Xóa phiếu bảo hành',
      text: `Phiếu bảo hành <strong>${U.esc(cert.id)}</strong> sẽ bị xóa. Khách hàng sẽ không còn tra cứu được thời hạn này.`,
      tone: 'danger',
      confirmLabel: 'Xóa phiếu',
      onConfirm: () => {
        state.certificates = (state.certificates || []).filter((c) => c.id !== id);
        logActivity('delete', 'certificate', id, 'Xóa phiếu bảo hành ' + cert.id + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa phiếu bảo hành ' + cert.id + '.', 'success');
      }
    });
  }

  function confirmDeleteAppointment(id) {
    const appt = appointmentById(id);
    if (!appt) return;
    confirmDialog({
      title: 'Xóa lịch hẹn',
      text: `Lịch hẹn <strong>${U.esc(appt.title)}</strong> (${U.fmtDateTime(appt.at)}) sẽ bị xóa.`,
      tone: 'danger',
      confirmLabel: 'Xóa lịch hẹn',
      onConfirm: () => {
        state.appointments = (state.appointments || []).filter((a) => a.id !== id);
        logActivity('delete', 'appointment', id, 'Xóa lịch hẹn ' + appt.title + '.');
        Store.save();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã xóa lịch hẹn.', 'success');
      }
    });
  }

  function setAppointmentStatus(id, status) {
    const appt = appointmentById(id);
    if (!appt) return;
    appt.status = status;
    const meta = APPOINTMENT_STATUS[status] || APPOINTMENT_STATUS.scheduled;
    logActivity('status', 'appointment', id, 'Cập nhật lịch hẹn ' + appt.id + ' sang ' + meta.label + '.');
    Store.save();
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast('Lịch hẹn ' + appt.id + ' đã chuyển sang ' + meta.label + '.', 'success');
  }

  function moveBoardTicket(id, dir) {
    const ticket = Store.ticketById(id);
    if (!ticket || !dir) return;
    const idx = BOARD_FLOW.indexOf(ticket.status);
    if (idx < 0) return;
    const next = idx + dir;
    if (next < 0 || next >= BOARD_FLOW.length) {
      toast('Không thể chuyển thêm ở cột này. Hãy mở phiếu để cập nhật trạng thái giao máy hoặc hủy.', 'info');
      return;
    }
    const status = BOARD_FLOW[next];
    ticket.status = status;
    if (status === 'completed' && !ticket.completedAt) ticket.completedAt = new Date().toISOString();
    if (!Array.isArray(ticket.timeline)) ticket.timeline = [];
    ticket.timeline.push({
      status,
      at: new Date().toISOString(),
      note: 'Chuyển trạng thái từ bảng công việc',
      by: ticket.technician || STAFF[0]
    });
    logActivity('status', 'ticket', ticket.id, 'Chuyển ' + ticket.id + ' sang ' + STATUS[status].label + ' từ bảng công việc.');
    Store.save();
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(ticket.id + ' đã chuyển sang ' + STATUS[status].label + '.', 'success');
  }

  function adjustStock(id, delta) {
    const part = Store.partById(id);
    if (!part) return;
    const current = Number(part.stock) || 0;
    const next = Math.max(0, current + delta);
    if (next === current) {
      toast('Tồn kho đã ở mức 0, không thể giảm thêm.', 'warning');
      return;
    }
    part.stock = next;
    recordMovement(
      part,
      delta > 0 ? 'in' : 'out',
      delta,
      current,
      next,
      delta > 0 ? 'Điều chỉnh tăng tồn kho thủ công' : 'Điều chỉnh giảm tồn kho thủ công'
    );
    logActivity('stock', 'part', part.id, 'Điều chỉnh tồn kho ' + part.name + ': ' + U.fmtNumber(current) + ' → ' + U.fmtNumber(next) + '.');
    Store.save();
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast('Đã cập nhật tồn kho ' + part.name + ': ' + U.fmtNumber(next) + ' ' + part.unit + '.', 'success');
  }

  /* ------------------------------------------------------------
     Notifications & toasts
     ------------------------------------------------------------ */
  function getAlerts() {
    const alerts = [];
    state.tickets.filter(isOverdue).forEach((t) => {
      const customer = customerOf(t.customerId);
      const device = deviceOf(t.deviceId);
      const days = Math.abs(U.daysUntil(t.dueAt));
      alerts.push({
        tone: 'red', icon: 'alert', kind: 'ticket', id: t.id,
        title: 'Phiếu ' + t.id + ' quá hạn ' + days + ' ngày',
        text: (customer ? customer.name : 'Khách đã xóa') + ' · ' + (device ? deviceLabel(device) : 'Thiết bị đã xóa'),
        time: 'Hạn trả ' + U.fmtDate(t.dueAt)
      });
    });
    state.tickets.filter((t) => isActive(t) && t.priority === 'urgent' && !isOverdue(t)).forEach((t) => {
      alerts.push({
        tone: 'amber', icon: 'clock', kind: 'ticket', id: t.id,
        title: 'Phiếu khẩn cấp ' + t.id,
        text: customerName(t.customerId) + ' · ' + t.issue,
        time: 'Hạn trả ' + U.fmtDate(t.dueAt)
      });
    });
    state.parts.filter((p) => Number(p.stock) <= Number(p.minStock)).sort((a, b) => Number(a.stock) - Number(b.stock)).forEach((p) => {
      alerts.push({
        tone: Number(p.stock) <= 0 ? 'red' : 'amber', icon: 'box', kind: 'part', id: p.id,
        title: Number(p.stock) <= 0 ? 'Hết linh kiện: ' + p.name : 'Sắp hết: ' + p.name,
        text: 'Còn ' + U.fmtNumber(p.stock) + ' ' + p.unit + ' · tối thiểu ' + U.fmtNumber(p.minStock),
        time: 'Mã ' + p.sku
      });
    });
    state.devices.map((device) => ({ device, warranty: Store.warrantyOf(device) }))
      .filter((x) => x.warranty.status === 'expiring')
      .sort((a, b) => a.warranty.days - b.warranty.days)
      .forEach((x) => {
        const customer = customerOf(x.device.customerId);
        alerts.push({
          tone: 'blue', icon: 'shield', kind: 'device', id: x.device.id,
          title: 'Bảo hành sắp hết: ' + deviceLabel(x.device),
          text: (customer ? customer.name : 'Khách đã xóa') + ' · còn ' + x.warranty.days + ' ngày',
          time: 'Hết hạn ' + U.fmtDate(x.warranty.end)
        });
      });
    (state.invoices || []).forEach((inv) => {
      if (!invoiceOverdue(inv)) return;
      const totals = Store.invoiceTotals(inv);
      const ticket = Store.ticketById(inv.ticketId);
      const customer = ticket ? customerOf(ticket.customerId) : null;
      alerts.push({
        tone: 'red', icon: 'receipt', kind: 'invoice', id: inv.id,
        title: 'Hóa đơn ' + inv.id + ' quá hạn thu',
        text: (customer ? customer.name : 'Khách đã xóa') + ' · còn ' + U.fmtMoney(totals.balance),
        time: 'Hạn thu ' + U.fmtDate(inv.dueAt)
      });
    });
    (state.appointments || []).filter((a) => a.status === 'scheduled').forEach((a) => {
      const diff = U.daysUntil(a.at);
      if (diff > 0) return;
      const customer = customerOf(a.customerId);
      alerts.push({
        tone: diff < 0 ? 'red' : 'amber', icon: 'calendar', kind: 'appointment', id: a.id,
        title: (diff < 0 ? 'Lịch hẹn đã qua: ' : 'Lịch hẹn hôm nay: ') + a.title,
        text: (customer ? customer.name : 'Khách đã xóa') + ' · ' + U.fmtTime(a.at),
        time: diff < 0 ? 'Trễ ' + Math.abs(diff) + ' ngày' : 'Hôm nay'
      });
    });
    (state.certificates || []).map((cert) => ({ cert, st: Store.certificateStatus(cert) }))
      .filter((x) => x.st.status === 'expiring')
      .sort((a, b) => a.st.days - b.st.days)
      .forEach((x) => {
        const customer = customerOf(x.cert.customerId);
        const device = deviceOf(x.cert.deviceId);
        alerts.push({
          tone: 'amber', icon: 'award', kind: 'certificate', id: x.cert.id,
          title: 'Bảo hành sắp hết: ' + (device ? deviceLabel(device) : x.cert.id),
          text: (customer ? customer.name : 'Khách đã xóa') + ' · còn ' + x.st.days + ' ngày',
          time: 'Hết hạn ' + U.fmtDate(x.cert.endAt)
        });
      });
    return alerts.slice(0, 20);
  }

  function renderNotifPanel() {
    const panel = $('#notif-panel');
    if (!panel) return;
    const alerts = getAlerts();
    const head = `<div class="notif-panel__head">
      <strong>Thông báo</strong>
      <span class="badge ${alerts.length ? 'badge--orange' : 'badge--green'}">${alerts.length ? alerts.length + ' mục' : 'Đã xử lý'}</span>
    </div>`;
    if (!alerts.length) {
      panel.innerHTML = head + `<div class="notif-empty">${icon('check-circle')}<div>Không có cảnh báo nào. Mọi thứ đang ổn!</div></div>`;
      return;
    }
    const list = alerts.map((alert) => {
      const tone = alert.tone === 'red' ? 'red' : alert.tone === 'amber' ? 'amber' : 'blue';
      return `<button class="notif-item" data-action="notif-open" data-kind="${U.esc(alert.kind)}" data-id="${U.esc(alert.id)}">
        <span class="notif-item__icon notif-item__icon--${tone}">${icon(alert.icon)}</span>
        <span class="notif-item__body">
          <strong>${U.esc(alert.title)}</strong>
          <span>${U.esc(alert.text)}</span>
          <small>${U.esc(alert.time)}</small>
        </span>
      </button>`;
    }).join('');
    panel.innerHTML = head + `<div class="notif-list">${list}</div>`;
  }

  function openNotification(el) {
    const kind = el.dataset.kind;
    const id = el.dataset.id;
    closeDropdowns();
    if (kind === 'ticket') openTicketDetail(id);
    else if (kind === 'device') openDeviceDetail(id);
    else if (kind === 'invoice') openInvoiceDetail(id);
    else if (kind === 'certificate') openCertificateDetail(id);
    else if (kind === 'appointment') {
      const appt = appointmentById(id);
      if (appt) openAppointmentForm(appt);
    }
    else if (kind === 'part') {
      const part = Store.partById(id);
      if (part) openPartForm(part);
    }
  }

  function dismissToast(el) {
    if (!el || !el.isConnected || el.classList.contains('is-leaving')) return;
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 180);
  }

  function toast(message, type, title) {
    const root = $('#toast-root');
    if (!root) return;
    const tone = type || 'info';
    const iconName = tone === 'success' ? 'check-circle' : tone === 'error' || tone === 'warning' ? 'alert' : 'info';
    const el = document.createElement('div');
    el.className = 'toast toast--' + tone;
    el.setAttribute('role', 'status');
    el.innerHTML = `${icon(iconName, 'toast__icon')}
      <div class="toast__body">${title ? `<strong>${U.esc(title)}</strong>` : ''}<span>${U.esc(message)}</span></div>
      <button class="toast__close" data-action="toast-close" aria-label="Đóng thông báo">${icon('x')}</button>`;
    root.appendChild(el);
    while (root.children.length > 4) root.removeChild(root.firstElementChild);
    setTimeout(() => dismissToast(el), 4800);
  }

  /* ------------------------------------------------------------
     Form submit handlers
     ------------------------------------------------------------ */
  function fieldValue(fd, name) {
    return String(fd.get(name) == null ? '' : fd.get(name)).trim();
  }

  function numberValue(fd, name) {
    const n = Number(fd.get(name));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function markInvalid(form, name, message) {
    const el = form.elements[name];
    if (el && el.setAttribute) {
      el.setAttribute('aria-invalid', 'true');
      try { el.focus(); } catch (err) { /* noop */ }
    }
    if (message) toast(message, 'warning');
  }

  function onSubmit(event) {
    const form = event.target;
    if (!form || !form.id) return;
    if (form.id === 'login-form') {
      event.preventDefault();
      handleLogin();
      return;
    }
    const handlers = {
      'ticket-form': saveTicketForm,
      'customer-form': saveCustomerForm,
      'device-form': saveDeviceForm,
      'part-form': savePartForm,
      'ticket-part-form': saveTicketPartForm,
      'ticket-service-form': saveTicketServiceForm,
      'service-form': saveServiceForm,
      'supplier-form': saveSupplierForm,
      'purchase-form': savePurchaseForm,
      'invoice-form': saveInvoiceForm,
      'payment-form': savePaymentForm,
      'certificate-form': saveCertificateForm,
      'appointment-form': saveAppointmentForm,
      'settings-form': saveSettingsForm,
      'status-form': saveStatusForm
    };
    if (handlers[form.id]) {
      event.preventDefault();
      handlers[form.id](form);
    }
  }

  function saveTicketForm(form) {
    const fd = new FormData(form);
    const customerId = fieldValue(fd, 'customerId');
    const deviceId = fieldValue(fd, 'deviceId');
    const issue = fieldValue(fd, 'issue');
    if (!customerId) {
      markInvalid(form, 'customerId', 'Vui lòng chọn khách hàng.');
      return;
    }
    if (!deviceId) {
      markInvalid(form, 'deviceId', 'Vui lòng chọn thiết bị cần sửa chữa. Nếu khách chưa có thiết bị, hãy thêm thiết bị trước.');
      return;
    }
    if (!issue) {
      markInvalid(form, 'issue', 'Vui lòng mô tả lỗi hoặc yêu cầu của khách hàng.');
      return;
    }
    const receivedAt = fieldValue(fd, 'receivedAt') || U.toISODate(new Date());
    const dueAt = fieldValue(fd, 'dueAt') || receivedAt;
    if (dueAt < receivedAt) {
      markInvalid(form, 'dueAt', 'Hạn trả khách không được trước ngày tiếp nhận.');
      return;
    }
    const status = fieldValue(fd, 'status') || 'received';
    const payload = {
      customerId,
      deviceId,
      issue,
      diagnosis: fieldValue(fd, 'diagnosis'),
      status: STATUS[status] ? status : 'received',
      priority: PRIORITY[fieldValue(fd, 'priority')] ? fieldValue(fd, 'priority') : 'normal',
      technician: fieldValue(fd, 'technician') || STAFF[0],
      receivedAt,
      dueAt,
      estimatedCost: numberValue(fd, 'estimatedCost'),
      finalCost: numberValue(fd, 'finalCost'),
      warranty: !!fd.get('warranty'),
      notes: fieldValue(fd, 'notes')
    };
    const editingId = form.dataset.id;
    let ticket;
    if (editingId) {
      ticket = Store.ticketById(editingId);
      if (!ticket) {
        toast('Không tìm thấy phiếu cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      const previousStatus = ticket.status;
      Object.assign(ticket, payload);
      if (ticket.status === 'completed' || ticket.status === 'delivered') {
        if (!ticket.completedAt) ticket.completedAt = new Date().toISOString();
      } else {
        ticket.completedAt = null;
      }
      if (previousStatus !== ticket.status) {
        if (!Array.isArray(ticket.timeline)) ticket.timeline = [];
        ticket.timeline.push({
          status: ticket.status,
          at: new Date().toISOString(),
          note: 'Cập nhật trạng thái từ biểu mẫu chỉnh sửa',
          by: ticket.technician || STAFF[0]
        });
      }
    } else {
      const now = new Date().toISOString();
      ticket = Object.assign({
        id: Store.nextId('ticket'),
        completedAt: (payload.status === 'completed' || payload.status === 'delivered') ? now : null,
        timeline: []
      }, payload);
      ticket.timeline = Store.buildTimeline(ticket);
      state.tickets.push(ticket);
    }
    logActivity(editingId ? 'update' : 'create', 'ticket', ticket.id,
      (editingId ? 'Cập nhật phiếu ' : 'Tạo phiếu ') + ticket.id + ' cho ' + customerName(ticket.customerId) + '.');
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật phiếu ' + ticket.id + '.' : 'Đã tạo phiếu ' + ticket.id + ' cho ' + customerName(ticket.customerId) + '.', 'success', editingId ? 'Lưu thành công' : 'Tạo phiếu thành công');
  }

  function saveTicketPartForm(form) {
    const ticket = Store.ticketById(form.dataset.id);
    if (!ticket) {
      toast('Không tìm thấy phiếu cần thêm linh kiện.', 'error');
      return;
    }
    const fd = new FormData(form);
    const partId = fieldValue(fd, 'partId');
    const part = Store.partById(partId);
    if (!part) {
      markInvalid(form, 'partId', 'Vui lòng chọn linh kiện còn tồn kho.');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(fd.get('qty')) || 0));
    if (!qty) {
      markInvalid(form, 'qty', 'Số lượng phải lớn hơn 0.');
      return;
    }
    const available = Number(part.stock) || 0;
    if (available < qty) {
      markInvalid(form, 'qty', `Tồn kho chỉ còn ${U.fmtNumber(available)} ${part.unit}, không đủ ${U.fmtNumber(qty)} ${part.unit}.`);
      return;
    }
    if (!Array.isArray(ticket.parts)) ticket.parts = [];
    const existing = ticket.parts.find((p) => p.partId === partId);
    if (existing) {
      existing.qty = (Number(existing.qty) || 0) + qty;
      existing.unitCost = Number(existing.unitCost) || Number(part.cost) || 0;
    } else {
      ticket.parts.push({
        partId: part.id,
        name: part.name,
        sku: part.sku,
        qty,
        unitCost: Number(part.cost) || 0
      });
    }
    const before = available;
    const after = available - qty;
    part.stock = after;
    const note = fieldValue(fd, 'note');
    recordMovement(
      part,
      'out',
      -qty,
      before,
      after,
      note ? note + ' · Phiếu ' + ticket.id : 'Sử dụng cho phiếu ' + ticket.id,
      ticket.id
    );
    logActivity('stock', 'ticket', ticket.id, 'Xuất ' + U.fmtNumber(qty) + ' ' + part.unit + ' ' + part.name + ' cho phiếu ' + ticket.id + '.');
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    openTicketDetail(ticket.id);
    toast(`Đã thêm ${U.fmtNumber(qty)} ${part.unit} ${part.name} vào phiếu ${ticket.id}.`, 'success', 'Đã trừ tồn kho');
  }

  function saveServiceForm(form) {
    const fd = new FormData(form);
    const name = fieldValue(fd, 'name');
    const price = numberValue(fd, 'price');
    if (!name) {
      markInvalid(form, 'name', 'Vui lòng nhập tên dịch vụ.');
      return;
    }
    if (!price) {
      markInvalid(form, 'price', 'Đơn giá dịch vụ phải lớn hơn 0.');
      return;
    }
    const payload = {
      name,
      sku: fieldValue(fd, 'sku'),
      category: fieldValue(fd, 'category') || SERVICE_CATEGORIES[0],
      price,
      duration: Math.max(0, Number(fd.get('duration')) || 0),
      description: fieldValue(fd, 'description'),
      active: !!fd.get('active')
    };
    const editingId = form.dataset.id;
    if (editingId) {
      const service = serviceById(editingId);
      if (!service) {
        toast('Không tìm thấy dịch vụ cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(service, payload);
      logActivity('update', 'service', service.id, 'Cập nhật dịch vụ ' + service.name + '.');
    } else {
      const service = Store.mkService(Object.assign({ id: Store.nextId('service') }, payload));
      state.services.push(service);
      logActivity('create', 'service', service.id, 'Thêm dịch vụ ' + service.name + ' vào bảng giá.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật dịch vụ ' + name + '.' : 'Đã thêm dịch vụ ' + name + '.', 'success', editingId ? 'Lưu thành công' : 'Thêm dịch vụ thành công');
  }

  function saveSupplierForm(form) {
    const fd = new FormData(form);
    const name = fieldValue(fd, 'name');
    if (!name) {
      markInvalid(form, 'name', 'Vui lòng nhập tên nhà cung cấp.');
      return;
    }
    const payload = {
      name,
      phone: fieldValue(fd, 'phone'),
      email: fieldValue(fd, 'email'),
      address: fieldValue(fd, 'address'),
      note: fieldValue(fd, 'note')
    };
    const editingId = form.dataset.id;
    if (editingId) {
      const supplier = supplierById(editingId);
      if (!supplier) {
        toast('Không tìm thấy nhà cung cấp cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(supplier, payload);
      logActivity('update', 'supplier', supplier.id, 'Cập nhật nhà cung cấp ' + supplier.name + '.');
    } else {
      const supplier = Store.mkSupplier(Object.assign({ id: Store.nextId('supplier') }, payload));
      state.suppliers.push(supplier);
      logActivity('create', 'supplier', supplier.id, 'Thêm nhà cung cấp ' + supplier.name + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật nhà cung cấp.' : 'Đã thêm nhà cung cấp ' + name + '.', 'success', editingId ? 'Lưu thành công' : 'Thêm nhà cung cấp thành công');
  }

  function savePurchaseForm(form) {
    const fd = new FormData(form);
    const supplierId = fieldValue(fd, 'supplierId');
    if (!supplierId) {
      markInvalid(form, 'supplierId', 'Vui lòng chọn nhà cung cấp.');
      return;
    }
    const items = [];
    let rowError = null;
    $$('.purchase-row', form).forEach((row) => {
      const select = $('[name="itemPart"]', row);
      const partId = select ? select.value : '';
      if (!partId) return;
      const part = Store.partById(partId);
      if (!part) return;
      const qty = Math.max(0, Number($('[name="itemQty"]', row) ? $('[name="itemQty"]', row).value : 0) || 0);
      const unitCost = Math.max(0, Number($('[name="itemCost"]', row) ? $('[name="itemCost"]', row).value : 0) || 0);
      if (!qty) {
        rowError = 'Số lượng nhập phải lớn hơn 0.';
        return;
      }
      items.push({ partId: part.id, name: part.name, sku: part.sku, qty, unitCost });
    });
    if (rowError) {
      toast(rowError, 'warning');
      return;
    }
    if (!items.length) {
      toast('Vui lòng chọn ít nhất một linh kiện để nhập kho.', 'warning');
      return;
    }
    const at = fieldValue(fd, 'at') ? new Date(fieldValue(fd, 'at') + 'T12:00:00').toISOString() : new Date().toISOString();
    const payload = {
      supplierId,
      at,
      note: fieldValue(fd, 'note'),
      items
    };
    const editingId = form.dataset.id;
    if (editingId) {
      const purchase = purchaseById(editingId);
      if (!purchase || purchase.status !== 'draft') {
        toast('Không thể sửa phiếu đã nhập kho.', 'warning');
        closeModal(true);
        return;
      }
      Object.assign(purchase, Store.mkPurchase(Object.assign({}, purchase, payload, { status: 'draft' })));
      logActivity('update', 'purchase', purchase.id, 'Cập nhật phiếu nhập tạm ' + purchase.id + '.');
    } else {
      const purchase = Store.mkPurchase(Object.assign({ id: Store.nextId('purchase'), status: 'draft' }, payload));
      state.purchases.push(purchase);
      logActivity('create', 'purchase', purchase.id, 'Tạo phiếu nhập tạm ' + purchase.id + ' từ ' + (supplierById(supplierId) ? supplierById(supplierId).name : 'nhà cung cấp') + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã lưu phiếu nhập tạm.' : 'Đã tạo phiếu nhập tạm. Bấm “Nhập kho” để cộng tồn.', 'success', editingId ? 'Lưu thành công' : 'Tạo phiếu thành công');
  }

  function saveInvoiceForm(form) {
    const fd = new FormData(form);
    const ticketId = fieldValue(fd, 'ticketId');
    if (!ticketId) {
      markInvalid(form, 'ticketId', 'Vui lòng chọn phiếu sửa chữa.');
      return;
    }
    const issuedAt = fieldValue(fd, 'issuedAt') || U.toISODate(new Date());
    const dueAt = fieldValue(fd, 'dueAt') || issuedAt;
    if (dueAt < issuedAt) {
      markInvalid(form, 'dueAt', 'Hạn thanh toán không được trước ngày lập.');
      return;
    }
    const subtotal = numberValue(fd, 'subtotal');
    if (!subtotal) {
      markInvalid(form, 'subtotal', 'Tạm tính phải lớn hơn 0.');
      return;
    }
    const payload = {
      ticketId,
      issuedAt: new Date(issuedAt + 'T09:00:00').toISOString(),
      dueAt: new Date(dueAt + 'T17:00:00').toISOString(),
      subtotal,
      discount: Math.max(0, Number(fd.get('discount')) || 0),
      taxPercent: Math.max(0, Math.min(100, Number(fd.get('taxPercent')) || 0)),
      note: fieldValue(fd, 'note')
    };
    const editingId = form.dataset.id;
    let invoice;
    if (editingId) {
      invoice = invoiceById(editingId);
      if (!invoice) {
        toast('Không tìm thấy hóa đơn cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(invoice, payload);
      logActivity('update', 'invoice', invoice.id, 'Cập nhật hóa đơn ' + invoice.id + '.');
    } else {
      const existing = invoiceOfTicket(ticketId);
      if (existing) {
        toast('Phiếu ' + ticketId + ' đã có hóa đơn ' + existing.id + '.', 'warning');
        return;
      }
      invoice = Store.mkInvoice(Object.assign({ id: Store.nextId('invoice'), payments: [] }, payload));
      state.invoices.push(invoice);
      logActivity('create', 'invoice', invoice.id, 'Lập hóa đơn ' + invoice.id + ' cho phiếu ' + ticketId + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật hóa đơn ' + invoice.id + '.' : 'Đã lập hóa đơn ' + invoice.id + '.', 'success', editingId ? 'Lưu thành công' : 'Tạo hóa đơn thành công');
    openInvoiceDetail(invoice.id);
  }

  function savePaymentForm(form) {
    const invoice = invoiceById(form.dataset.id);
    if (!invoice) {
      toast('Không tìm thấy hóa đơn.', 'error');
      return;
    }
    const totals = Store.invoiceTotals(invoice);
    const fd = new FormData(form);
    const amount = numberValue(fd, 'amount');
    if (!amount) {
      markInvalid(form, 'amount', 'Số tiền thu phải lớn hơn 0.');
      return;
    }
    if (amount > totals.balance) {
      markInvalid(form, 'amount', 'Số tiền thu vượt quá số còn lại (' + U.fmtMoney(totals.balance) + ').');
      return;
    }
    const atValue = fieldValue(fd, 'at');
    const payment = Store.mkPayment({
      id: Store.nextId('payment'),
      amount,
      method: fieldValue(fd, 'method'),
      at: atValue ? new Date(atValue).toISOString() : new Date().toISOString(),
      note: fieldValue(fd, 'note')
    });
    invoice.payments.push(payment);
    logActivity('payment', 'invoice', invoice.id, 'Ghi nhận thanh toán ' + U.fmtMoney(amount) + ' cho hóa đơn ' + invoice.id + '.');
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast('Đã ghi nhận ' + U.fmtMoney(amount) + ' cho hóa đơn ' + invoice.id + '.', 'success', 'Thu tiền thành công');
    openInvoiceDetail(invoice.id);
  }

  function saveCertificateForm(form) {
    const fd = new FormData(form);
    const ticketId = fieldValue(fd, 'ticketId');
    const customerId = fieldValue(fd, 'customerId');
    const deviceId = fieldValue(fd, 'deviceId');
    const months = Math.max(0, Number(fd.get('months')) || 0);
    if (!ticketId) {
      markInvalid(form, 'ticketId', 'Vui lòng chọn phiếu sửa chữa.');
      return;
    }
    if (!customerId) {
      markInvalid(form, 'customerId', 'Vui lòng chọn khách hàng.');
      return;
    }
    if (!deviceId) {
      markInvalid(form, 'deviceId', 'Vui lòng chọn thiết bị.');
      return;
    }
    if (!months) {
      markInvalid(form, 'months', 'Thời hạn bảo hành phải lớn hơn 0 tháng.');
      return;
    }
    const startAt = fieldValue(fd, 'startAt') || U.toISODate(new Date());
    const end = U.addMonths(startAt, months);
    const payload = {
      ticketId,
      customerId,
      deviceId,
      serial: fieldValue(fd, 'serial'),
      months,
      startAt,
      endAt: U.toISODate(end),
      terms: fieldValue(fd, 'terms'),
      note: fieldValue(fd, 'note')
    };
    const editingId = form.dataset.id;
    let cert;
    if (editingId) {
      cert = certificateById(editingId);
      if (!cert) {
        toast('Không tìm thấy phiếu bảo hành cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(cert, payload);
      logActivity('update', 'certificate', cert.id, 'Cập nhật phiếu bảo hành ' + cert.id + '.');
    } else {
      cert = Store.mkCertificate(Object.assign({ id: Store.nextId('certificate'), createdAt: new Date().toISOString() }, payload));
      state.certificates.push(cert);
      logActivity('create', 'certificate', cert.id, 'Cấp phiếu bảo hành ' + cert.id + ' cho ' + customerName(customerId) + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật phiếu bảo hành ' + cert.id + '.' : 'Đã cấp phiếu bảo hành ' + cert.id + '.', 'success', editingId ? 'Lưu thành công' : 'Cấp phiếu thành công');
    openCertificateDetail(cert.id);
  }

  function saveAppointmentForm(form) {
    const fd = new FormData(form);
    const title = fieldValue(fd, 'title');
    const atValue = fieldValue(fd, 'at');
    if (!title) {
      markInvalid(form, 'title', 'Vui lòng nhập tiêu đề lịch hẹn.');
      return;
    }
    if (!atValue) {
      markInvalid(form, 'at', 'Vui lòng chọn thời gian hẹn.');
      return;
    }
    const payload = {
      title,
      type: APPOINTMENT_TYPES[fieldValue(fd, 'type')] ? fieldValue(fd, 'type') : 'consult',
      customerId: fieldValue(fd, 'customerId'),
      ticketId: fieldValue(fd, 'ticketId'),
      at: new Date(atValue).toISOString(),
      duration: Math.max(15, Number(fd.get('duration')) || 30),
      status: APPOINTMENT_STATUS[fieldValue(fd, 'status')] ? fieldValue(fd, 'status') : 'scheduled',
      note: fieldValue(fd, 'note')
    };
    const editingId = form.dataset.id;
    let appt;
    if (editingId) {
      appt = appointmentById(editingId);
      if (!appt) {
        toast('Không tìm thấy lịch hẹn cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(appt, payload);
      logActivity('update', 'appointment', appt.id, 'Cập nhật lịch hẹn ' + appt.title + '.');
    } else {
      appt = Store.mkAppointment(Object.assign({ id: Store.nextId('appointment') }, payload));
      state.appointments.push(appt);
      logActivity('create', 'appointment', appt.id, 'Tạo lịch hẹn ' + appt.title + ' lúc ' + U.fmtDateTime(appt.at) + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật lịch hẹn.' : 'Đã tạo lịch hẹn ' + appt.id + '.', 'success', editingId ? 'Lưu thành công' : 'Tạo lịch hẹn thành công');
  }

  function saveTicketServiceForm(form) {
    const ticket = Store.ticketById(form.dataset.id);
    if (!ticket) {
      toast('Không tìm thấy phiếu sửa chữa.', 'error');
      return;
    }
    const fd = new FormData(form);
    const serviceId = fieldValue(fd, 'serviceId');
    const service = serviceById(serviceId);
    if (!service) {
      markInvalid(form, 'serviceId', 'Vui lòng chọn dịch vụ.');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(fd.get('qty')) || 0));
    const unitPrice = Math.max(0, Number(fd.get('unitPrice')) || 0);
    if (!Array.isArray(ticket.services)) ticket.services = [];
    ticket.services.push({ serviceId: service.id, name: service.name, qty, unitPrice });
    logActivity('update', 'ticket', ticket.id, 'Thêm dịch vụ ' + service.name + ' cho phiếu ' + ticket.id + '.');
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    openTicketDetail(ticket.id);
    toast('Đã thêm dịch vụ ' + service.name + ' cho phiếu ' + ticket.id + '.', 'success');
  }

  function saveCustomerForm(form) {
    const fd = new FormData(form);
    const name = fieldValue(fd, 'name');
    const phone = fieldValue(fd, 'phone');
    if (!name) {
      markInvalid(form, 'name', 'Vui lòng nhập họ tên khách hàng.');
      return;
    }
    if (!phone) {
      markInvalid(form, 'phone', 'Vui lòng nhập số điện thoại liên hệ.');
      return;
    }
    const payload = {
      name,
      phone,
      email: fieldValue(fd, 'email'),
      address: fieldValue(fd, 'address'),
      note: fieldValue(fd, 'note')
    };
    const editingId = form.dataset.id;
    if (editingId) {
      const customer = Store.customerById(editingId);
      if (!customer) {
        toast('Không tìm thấy khách hàng cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(customer, payload);
      logActivity('update', 'customer', customer.id, 'Cập nhật hồ sơ khách hàng ' + customer.name + '.');
    } else {
      const customer = Object.assign({
        id: Store.nextId('customer'),
        createdAt: new Date().toISOString()
      }, payload);
      state.customers.push(customer);
      logActivity('create', 'customer', customer.id, 'Thêm khách hàng ' + customer.name + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật hồ sơ ' + name + '.' : 'Đã thêm khách hàng ' + name + '.', 'success', editingId ? 'Lưu thành công' : 'Thêm khách hàng thành công');
  }

  function saveDeviceForm(form) {
    const fd = new FormData(form);
    const customerId = fieldValue(fd, 'customerId');
    const brand = fieldValue(fd, 'brand');
    const model = fieldValue(fd, 'model');
    const serial = fieldValue(fd, 'serial');
    if (!customerId) {
      markInvalid(form, 'customerId', 'Vui lòng chọn khách hàng sở hữu thiết bị.');
      return;
    }
    if (!brand) {
      markInvalid(form, 'brand', 'Vui lòng nhập hãng sản xuất.');
      return;
    }
    if (!model) {
      markInvalid(form, 'model', 'Vui lòng nhập model thiết bị.');
      return;
    }
    const editingId = form.dataset.id;
    if (serial) {
      const duplicate = state.devices.find((d) => d.id !== editingId && norm(d.serial) === norm(serial));
      if (duplicate) {
        markInvalid(form, 'serial', 'Serial/IMEI này đã tồn tại trên thiết bị ' + duplicate.id + '.');
        return;
      }
    }
    const payload = {
      customerId,
      category: fieldValue(fd, 'category') || CATEGORIES[0],
      brand,
      model,
      serial,
      purchaseDate: fieldValue(fd, 'purchaseDate') || U.toISODate(new Date()),
      warrantyMonths: Math.max(0, Number(fd.get('warrantyMonths')) || 0),
      note: fieldValue(fd, 'note')
    };
    if (editingId) {
      const device = Store.deviceById(editingId);
      if (!device) {
        toast('Không tìm thấy thiết bị cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      Object.assign(device, payload);
      logActivity('update', 'device', device.id, 'Cập nhật thiết bị ' + deviceLabel(device) + '.');
    } else {
      const device = Object.assign({ id: Store.nextId('device') }, payload);
      state.devices.push(device);
      logActivity('create', 'device', device.id, 'Thêm thiết bị ' + deviceLabel(device) + ' cho ' + customerName(device.customerId) + '.');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật thiết bị.' : 'Đã thêm thiết bị ' + brand + ' ' + model + '.', 'success', editingId ? 'Lưu thành công' : 'Thêm thiết bị thành công');
  }

  function savePartForm(form) {
    const fd = new FormData(form);
    const name = fieldValue(fd, 'name');
    const sku = fieldValue(fd, 'sku');
    if (!name) {
      markInvalid(form, 'name', 'Vui lòng nhập tên linh kiện.');
      return;
    }
    if (!sku) {
      markInvalid(form, 'sku', 'Vui lòng nhập mã SKU cho linh kiện.');
      return;
    }
    const editingId = form.dataset.id;
    const duplicate = state.parts.find((p) => p.id !== editingId && norm(p.sku) === norm(sku));
    if (duplicate) {
      markInvalid(form, 'sku', 'Mã SKU này đã tồn tại ở linh kiện ' + duplicate.name + '.');
      return;
    }
    const payload = {
      sku,
      name,
      category: fieldValue(fd, 'category') || PART_CATEGORIES[0],
      supplier: fieldValue(fd, 'supplier'),
      stock: Math.max(0, Number(fd.get('stock')) || 0),
      minStock: Math.max(0, Number(fd.get('minStock')) || 0),
      unit: fieldValue(fd, 'unit') || 'cái',
      cost: numberValue(fd, 'cost')
    };
    if (editingId) {
      const part = Store.partById(editingId);
      if (!part) {
        toast('Không tìm thấy linh kiện cần chỉnh sửa.', 'error');
        closeModal(true);
        return;
      }
      const before = Number(part.stock) || 0;
      Object.assign(part, payload);
      const after = Number(part.stock) || 0;
      if (after !== before) {
        recordMovement(part, after > before ? 'in' : 'out', after - before, before, after, 'Cập nhật tồn kho từ biểu mẫu linh kiện');
      }
      logActivity('update', 'part', part.id, 'Cập nhật linh kiện ' + part.name + ' (' + part.sku + ').');
    } else {
      const part = Object.assign({ id: Store.nextId('part') }, payload);
      state.parts.push(part);
      const stock = Number(part.stock) || 0;
      if (stock > 0) {
        recordMovement(part, 'in', stock, 0, stock, 'Khởi tạo tồn kho ban đầu');
      }
      logActivity('create', 'part', part.id, 'Thêm linh kiện ' + part.name + ' (' + part.sku + ').');
    }
    Store.save();
    closeModal(true);
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    toast(editingId ? 'Đã cập nhật linh kiện ' + name + '.' : 'Đã thêm linh kiện ' + name + ' vào kho.', 'success', editingId ? 'Lưu thành công' : 'Thêm linh kiện thành công');
  }

  function saveSettingsForm(form) {
    const fd = new FormData(form);
    const shopName = fieldValue(fd, 'shopName');
    if (!shopName) {
      markInvalid(form, 'shopName', 'Vui lòng nhập tên trung tâm.');
      return;
    }
    state.settings.shopName = shopName;
    state.settings.phone = fieldValue(fd, 'phone');
    state.settings.email = fieldValue(fd, 'email');
    state.settings.address = fieldValue(fd, 'address');
    state.settings.defaultWarrantyMonths = Math.max(0, Number(fd.get('defaultWarrantyMonths')) || 0);
    state.settings.lowStockThreshold = Math.max(0, Number(fd.get('lowStockThreshold')) || 0);
    logActivity('settings', 'settings', '', 'Cập nhật thông tin trung tâm và cấu hình mặc định.');
    Store.save();
    renderPage({ focus: false, scroll: false, animate: false });
    toast('Đã lưu thông tin trung tâm.', 'success', 'Lưu thành công');
  }

  function saveStatusForm(form) {
    const ticket = Store.ticketById(form.dataset.id);
    if (!ticket) {
      toast('Không tìm thấy phiếu cần cập nhật.', 'error');
      return;
    }
    const fd = new FormData(form);
    const status = fieldValue(fd, 'status');
    if (!STATUS[status]) {
      toast('Trạng thái không hợp lệ.', 'error');
      return;
    }
    const note = fieldValue(fd, 'note');
    let cost = Math.max(0, Number(fd.get('cost')) || 0);
    const previousStatus = ticket.status;
    if (status === previousStatus && !note && cost === (Number(ticket.finalCost) || 0)) {
      toast('Không có thay đổi nào để cập nhật.', 'info');
      return;
    }
    ticket.status = status;
    if (status === 'completed' || status === 'delivered') {
      if (!ticket.completedAt) ticket.completedAt = new Date().toISOString();
      if (!cost && Number(ticket.estimatedCost) > 0) cost = Number(ticket.estimatedCost);
    } else {
      ticket.completedAt = null;
    }
    ticket.finalCost = cost;
    if (previousStatus !== status || note) {
      if (!Array.isArray(ticket.timeline)) ticket.timeline = [];
      ticket.timeline.push({
        status,
        at: new Date().toISOString(),
        note: note || 'Cập nhật trạng thái: ' + STATUS[status].label,
        by: ticket.technician || STAFF[0]
      });
    }
    logActivity('status', 'ticket', ticket.id, 'Cập nhật ' + ticket.id + ' sang ' + STATUS[status].label + '.');
    Store.save();
    renderPage({ focus: false, scroll: false, animate: false });
    refreshChrome();
    openTicketDetail(ticket.id);
    toast('Đã cập nhật phiếu ' + ticket.id + ' sang trạng thái “' + STATUS[status].label + '”.', 'success', 'Cập nhật thành công');
  }

  /* ------------------------------------------------------------
     Input / change / keyboard
     ------------------------------------------------------------ */
  function refreshTicketDevices(form) {
    if (!form || !form.elements.customerId || !form.elements.deviceId) return;
    const customerId = form.elements.customerId.value;
    const select = form.elements.deviceId;
    const previous = select.value;
    const devices = state.devices.filter((d) => d.customerId === customerId);
    const selected = devices.length === 1 ? devices[0].id : previous;
    select.innerHTML = ticketDeviceOptions(customerId, selected);
    const hint = $('[data-role="ticket-device-hint"]', form);
    if (hint) hint.textContent = devices.length ? 'Chọn thiết bị cần sửa chữa.' : 'Khách hàng chưa có thiết bị trong hệ thống.';
  }

  function applyFilter(el) {
    const path = el.dataset.filter;
    if (!path) return;
    const parts = path.split('.');
    const scope = parts[0];
    const key = parts[1];
    if (!UI[scope]) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    UI[scope][key] = el.value;
    if (UI.pg[scope]) UI.pg[scope].page = 1;
    renderPage({ focus: false, scroll: false, animate: false });
    const next = $('[data-filter="' + path + '"]');
    if (next) {
      try { next.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      if (start != null && typeof next.setSelectionRange === 'function') {
        try { next.setSelectionRange(start, end); } catch (err) { /* noop */ }
      }
    }
  }

  function applyMovementFilter(el) {
    const key = el.getAttribute('data-mfilter');
    if (!key) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    UI.movement[key] = el.value;
    openStockHistory(UI.movement.partId);
    const next = $('[data-mfilter="' + key + '"]');
    if (next) {
      try { next.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      if (start != null && typeof next.setSelectionRange === 'function') {
        try { next.setSelectionRange(start, end); } catch (err) { /* noop */ }
      }
    }
  }

  function onInput(event) {
    const el = event.target;
    if (!el) return;
    if (el.id === 'palette-input') {
      UI.paletteIndex = 0;
      renderPaletteResults();
      return;
    }
    if (el.id === 'csv-text') {
      if (UI.csvImport) UI.csvImport.text = el.value;
      renderCsvPreview();
      return;
    }
    if (el.matches && el.matches('[data-purchase-cost], [name="itemQty"], [name="itemCost"]')) {
      recalcPurchaseTotal();
      return;
    }
    if (el.matches && el.matches('#invoice-form [name="subtotal"], #invoice-form [name="discount"], #invoice-form [name="taxPercent"]')) {
      recalcInvoicePreview();
      return;
    }
    if (el.matches && el.matches('[data-mfilter]')) {
      if (el.tagName !== 'SELECT') applyMovementFilter(el);
      return;
    }
    if (el.matches && el.matches('[data-filter]')) {
      if (el.tagName !== 'SELECT') applyFilter(el);
      return;
    }
    if (el.getAttribute && el.getAttribute('aria-invalid') === 'true') el.removeAttribute('aria-invalid');
  }

  function onChange(event) {
    const el = event.target;
    if (!el) return;
    if (el.id === 'restore-input') {
      handleRestoreFile(el);
      return;
    }
    if (el.id === 'csv-file') {
      handleCsvFile(el);
      return;
    }
    if (el.id === 'csv-type') {
      if (UI.csvImport) UI.csvImport.type = el.value;
      const hint = $('#csv-hint');
      if (hint && CSV_IMPORT_TYPES[el.value]) hint.textContent = CSV_IMPORT_TYPES[el.value].hint;
      renderCsvPreview();
      return;
    }
    if (el.matches && el.matches('[data-purchase-part]')) {
      const row = el.closest('.purchase-row');
      const part = Store.partById(el.value);
      const cost = row ? $('[name="itemCost"]', row) : null;
      if (cost && part) cost.value = Number(part.cost) || 0;
      recalcPurchaseTotal();
      return;
    }
    if (el.matches && el.matches('[data-role="invoice-ticket"]')) {
      const form = el.closest('form');
      const ticket = Store.ticketById(el.value);
      const subtotal = form ? form.elements.subtotal : null;
      if (subtotal && ticket) subtotal.value = invoiceBase(ticket);
      recalcInvoicePreview();
      return;
    }
    if (el.matches && el.matches('[data-role="cert-ticket"]')) {
      const form = el.closest('form');
      const ticket = Store.ticketById(el.value);
      if (form && ticket) {
        if (form.elements.customerId) form.elements.customerId.value = ticket.customerId;
        refreshCertificateDevices(form);
        if (form.elements.startAt && !form.elements.startAt.value) form.elements.startAt.value = U.toISODate(new Date());
      }
      recalcCertificateEnd();
      return;
    }
    if (el.matches && el.matches('[data-role="cert-customer"]')) {
      refreshCertificateDevices(el.closest('form'));
      recalcCertificateEnd();
      return;
    }
    if (el.matches && el.matches('[data-role="cert-device"]')) {
      const form = el.closest('form');
      const device = Store.deviceById(el.value);
      if (form && form.elements.serial) form.elements.serial.value = device ? device.serial || '' : '';
      return;
    }
    if (el.matches && el.matches('[data-role="cert-months"], [data-role="cert-start"]')) {
      recalcCertificateEnd();
      return;
    }
    if (el.matches && el.matches('[data-role="appt-ticket"]')) {
      const form = el.closest('form');
      const ticket = Store.ticketById(el.value);
      if (form && ticket) {
        if (form.elements.customerId) form.elements.customerId.value = ticket.customerId;
        if (form.elements.title && !form.elements.title.value.trim()) form.elements.title.value = 'Trao đổi về phiếu ' + ticket.id;
      }
      return;
    }
    if (el.matches && el.matches('[data-role="ticket-service-select"]')) {
      const form = el.closest('form');
      const opt = el.options[el.selectedIndex];
      const price = form ? form.elements.unitPrice : null;
      if (price && opt) price.value = Number(opt.getAttribute('data-price')) || 0;
      return;
    }
    if (el.matches && el.matches('[data-mfilter]')) {
      applyMovementFilter(el);
      return;
    }
    if (el.matches && el.matches('[data-page-size]')) {
      const scope = el.getAttribute('data-page-size');
      if (UI.pg[scope]) {
        UI.pg[scope].size = Number(el.value) || 10;
        UI.pg[scope].page = 1;
        renderPage({ focus: false, scroll: false, animate: false });
        const next = $('[data-page-size="' + scope + '"]');
        if (next) {
          try { next.focus({ preventScroll: true }); } catch (err) { /* noop */ }
        }
      }
      return;
    }
    if (el.matches && el.matches('[data-filter]')) {
      applyFilter(el);
      return;
    }
    if (el.name === 'theme' && el.type === 'radio') {
      state.settings.theme = el.value;
      Store.save();
      applyTheme();
      toast('Đã chuyển giao diện sang chế độ ' + (el.value === 'system' ? 'theo hệ thống' : el.value === 'dark' ? 'tối' : 'sáng') + '.', 'info');
      return;
    }
    if (el.matches && el.matches('[data-role="ticket-customer"]')) {
      refreshTicketDevices(el.closest('form'));
    }
  }

  function trapPaletteFocus(event) {
    const panel = $('.palette');
    if (!panel) return;
    const focusables = $$('input, button, [tabindex]:not([tabindex="-1"])', panel).filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!panel.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeydown(event) {
    if (UI.paletteOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePalette(true);
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        paletteActive(UI.paletteIndex + 1);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        paletteActive(UI.paletteIndex - 1);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        selectPaletteItem(UI.paletteIndex);
        return;
      }
      if (event.key === 'Tab') {
        trapPaletteFocus(event);
        return;
      }
      return;
    }

    if ((event.ctrlKey || event.metaKey) && (event.key === 'k' || event.key === 'K')) {
      event.preventDefault();
      if (!UI.modalOpen) openPalette();
      return;
    }

    if (event.key === 'Escape') {
      if (UI.modalOpen) {
        event.preventDefault();
        closeModal(false);
        return;
      }
      closeDropdowns();
      closeSidebar();
      return;
    }

    if (event.key === 'Tab' && UI.modalOpen) trapFocus(event);
  }

  /* ------------------------------------------------------------
     CSV exports
     ------------------------------------------------------------ */
  function csvCell(value) {
    return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
  }

  function makeCSV(headers, rows) {
    return '\uFEFF' + [headers].concat(rows).map((row) => row.map(csvCell).join(',')).join('\r\n');
  }

  function downloadCSV(filename, headers, rows) {
    U.download(filename, makeCSV(headers, rows), 'text/csv;charset=utf-8');
    toast('Đã xuất tệp ' + filename + '.', 'success', 'Xuất dữ liệu thành công');
  }

  function exportTickets() {
    const list = filteredTickets();
    const headers = ['Mã phiếu', 'Khách hàng', 'Điện thoại', 'Thiết bị', 'Serial', 'Mô tả lỗi', 'Chẩn đoán', 'Trạng thái', 'Ưu tiên', 'Kỹ thuật viên', 'Ngày tiếp nhận', 'Hạn trả', 'Ngày hoàn thành', 'Tạm tính', 'Thực tế', 'Bảo hành', 'Ghi chú', 'Linh kiện sử dụng', 'Chi phí linh kiện'];
    const rows = list.map((t) => {
      const customer = customerOf(t.customerId);
      const device = deviceOf(t.deviceId);
      return [
        t.id, customer ? customer.name : '', customer ? customer.phone : '', device ? deviceLabel(device) : '', device ? device.serial : '',
        t.issue, t.diagnosis, STATUS[t.status] ? STATUS[t.status].label : t.status, PRIORITY[t.priority] ? PRIORITY[t.priority].label : t.priority,
        t.technician, U.fmtDate(t.receivedAt), U.fmtDate(t.dueAt), t.completedAt ? U.fmtDate(t.completedAt) : '',
        Number(t.estimatedCost) || 0, Number(t.finalCost) || 0, t.warranty ? 'Có' : 'Không', t.notes,
        (t.parts || []).map((p) => `${p.name} x${p.qty}`).join('; '), partsCost(t)
      ];
    });
    downloadCSV('baohanhpro-phieu-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportCustomers() {
    const list = filteredCustomers();
    const headers = ['Mã khách hàng', 'Họ tên', 'Điện thoại', 'Email', 'Địa chỉ', 'Số thiết bị', 'Số phiếu', 'Tổng chi tiêu', 'Ngày tham gia', 'Ghi chú'];
    const rows = list.map((c) => [
      c.id, c.name, c.phone, c.email, c.address, Store.devicesOf(c.id).length, Store.ticketsOf(c.id).length,
      totalSpent(c.id), U.fmtDate(c.createdAt), c.note
    ]);
    downloadCSV('baohanhpro-khach-hang-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportDevices() {
    const list = filteredDevices();
    const headers = ['Mã thiết bị', 'Khách hàng', 'Loại', 'Hãng', 'Model', 'Serial', 'Ngày mua', 'Bảo hành (tháng)', 'Hết hạn', 'Trạng thái bảo hành', 'Ghi chú'];
    const rows = list.map((d) => {
      const warranty = Store.warrantyOf(d);
      return [
        d.id, customerName(d.customerId), d.category, d.brand, d.model, d.serial, U.fmtDate(d.purchaseDate),
        Number(d.warrantyMonths) || 0, U.fmtDate(warranty.end), warranty.label, d.note
      ];
    });
    downloadCSV('baohanhpro-thiet-bi-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportParts() {
    const list = filteredParts();
    const headers = ['Mã linh kiện', 'SKU', 'Tên linh kiện', 'Nhóm', 'Nhà cung cấp', 'Tồn kho', 'Mức tối thiểu', 'Đơn vị', 'Đơn giá', 'Giá trị tồn'];
    const rows = list.map((p) => [
      p.id, p.sku, p.name, p.category, p.supplier, Number(p.stock) || 0, Number(p.minStock) || 0, p.unit,
      Number(p.cost) || 0, (Number(p.stock) || 0) * (Number(p.cost) || 0)
    ]);
    downloadCSV('baohanhpro-kho-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportMovements() {
    const list = filteredMovements(UI.movement.partId);
    const headers = ['Mã biến động', 'Thời gian', 'Mã linh kiện', 'SKU', 'Tên linh kiện', 'Loại', 'Thay đổi', 'Tồn trước', 'Tồn sau', 'Phiếu liên quan', 'Ghi chú'];
    const rows = list.map((m) => [
      m.id, U.fmtDateTime(m.at), m.partId, m.sku, m.partName,
      MOVEMENT_TYPES[m.type] ? MOVEMENT_TYPES[m.type].label : m.type,
      Number(m.qty) || 0, Number(m.before) || 0, Number(m.after) || 0, m.ticketId, m.note
    ]);
    downloadCSV('baohanhpro-lich-su-kho-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportInvoices() {
    const list = filteredInvoices();
    const headers = ['Mã hóa đơn', 'Phiếu sửa chữa', 'Khách hàng', 'Điện thoại', 'Ngày lập', 'Hạn thanh toán', 'Tạm tính', 'Giảm giá', 'Thuế (%)', 'Tiền thuế', 'Tổng tiền', 'Đã thu', 'Còn lại', 'Trạng thái', 'Quá hạn', 'Ghi chú'];
    const rows = list.map((inv) => {
      const t = Store.invoiceTotals(inv);
      const ticket = Store.ticketById(inv.ticketId);
      const customer = ticket ? customerOf(ticket.customerId) : null;
      return [
        inv.id, inv.ticketId, customer ? customer.name : '', customer ? customer.phone : '',
        U.fmtDate(inv.issuedAt), U.fmtDate(inv.dueAt),
        t.subtotal, t.discount, Number(inv.taxPercent) || 0, t.tax, t.total, t.paid, t.balance,
        invoiceLabel(inv), invoiceOverdue(inv) ? 'Có' : 'Không', inv.note
      ];
    });
    downloadCSV('baohanhpro-hoa-don-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportCertificates() {
    const list = filteredCertificates();
    const headers = ['Mã phiếu', 'Phiếu sửa chữa', 'Khách hàng', 'Điện thoại', 'Thiết bị', 'Serial', 'Thời hạn (tháng)', 'Bắt đầu', 'Hết hạn', 'Trạng thái', 'Còn lại (ngày)', 'Điều khoản', 'Ghi chú'];
    const rows = list.map((cert) => {
      const st = Store.certificateStatus(cert);
      const customer = customerOf(cert.customerId);
      const device = deviceOf(cert.deviceId);
      return [
        cert.id, cert.ticketId, customer ? customer.name : '', customer ? customer.phone : '',
        device ? deviceLabel(device) : '', cert.serial, Number(cert.months) || 0,
        U.fmtDate(cert.startAt), U.fmtDate(cert.endAt), st.label, st.days, cert.terms, cert.note
      ];
    });
    downloadCSV('baohanhpro-bao-hanh-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  function exportActivity() {
    const list = filteredActivity();
    const headers = ['Mã bản ghi', 'Thời gian', 'Người thao tác', 'Thao tác', 'Đối tượng', 'Mã đối tượng', 'Nội dung'];
    const rows = list.map((a) => [
      a.id, U.fmtDateTime(a.at), a.actor,
      ACTIVITY_META[a.action] ? ACTIVITY_META[a.action].label : a.action,
      ENTITY_LABELS[a.entity] || a.entity, a.entityId, a.summary
    ]);
    downloadCSV('baohanhpro-nhat-ky-' + U.toISODate(new Date()) + '.csv', headers, rows);
  }

  /* ------------------------------------------------------------
     Backup / restore / reset
     ------------------------------------------------------------ */
  function exportBackup() {
    logActivity('backup', 'system', '', 'Sao lưu toàn bộ dữ liệu ra tệp JSON.');
    Store.save();
    U.download('baohanhpro-backup-' + U.toISODate(new Date()) + '.json', JSON.stringify(state, null, 2), 'application/json;charset=utf-8');
    toast('Đã tải tệp sao lưu toàn bộ dữ liệu.', 'success', 'Sao lưu thành công');
  }

  function triggerRestore() {
    const input = $('#restore-input');
    if (!input) return;
    input.value = '';
    input.click();
  }

  function handleRestoreFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try {
        data = JSON.parse(String(reader.result));
      } catch (err) {
        toast('Tệp JSON không hợp lệ. Vui lòng chọn tệp sao lưu do BảoHành Pro tạo ra.', 'error', 'Khôi phục thất bại');
        input.value = '';
        return;
      }
      if (!data || !Array.isArray(data.customers) || !Array.isArray(data.devices) || !Array.isArray(data.tickets) || !Array.isArray(data.parts)) {
        toast('Tệp sao lưu không đúng định dạng hoặc thiếu dữ liệu bắt buộc.', 'error', 'Khôi phục thất bại');
        input.value = '';
        return;
      }
      input.value = '';
      confirmDialog({
        title: 'Khôi phục dữ liệu',
        text: `Dữ liệu hiện tại (<strong>${state.customers.length} khách hàng</strong>, <strong>${state.tickets.length} phiếu</strong>) sẽ được thay thế bằng bản sao lưu. Hãy chắc chắn bạn đã sao lưu dữ liệu hiện tại trước khi tiếp tục.`,
        tone: 'danger',
        confirmLabel: 'Khôi phục dữ liệu',
        onConfirm: () => {
          state = Store.replace(data);
          logActivity('restore', 'system', '', 'Khôi phục dữ liệu từ tệp sao lưu JSON.');
          Store.save();
          applyTheme();
          renderPage({ focus: false, scroll: false, animate: false });
          refreshChrome();
          toast('Đã khôi phục dữ liệu từ tệp sao lưu.', 'success', 'Khôi phục thành công');
        }
      });
    };
    reader.onerror = () => {
      toast('Không đọc được tệp đã chọn. Vui lòng thử lại.', 'error', 'Khôi phục thất bại');
      input.value = '';
    };
    reader.readAsText(file, 'utf-8');
  }

  function confirmResetData() {
    confirmDialog({
      title: 'Đặt lại dữ liệu mẫu',
      text: 'Toàn bộ khách hàng, thiết bị, phiếu sửa chữa và linh kiện hiện tại sẽ bị xóa và thay bằng bộ dữ liệu demo. Hành động này không thể hoàn tác.',
      tone: 'danger',
      confirmLabel: 'Đặt lại dữ liệu',
      onConfirm: () => {
        state = Store.reset();
        logActivity('reset', 'system', '', 'Đặt lại toàn bộ hệ thống về bộ dữ liệu mẫu.');
        Store.save();
        applyTheme();
        renderPage({ focus: false, scroll: false, animate: false });
        refreshChrome();
        toast('Đã đặt lại hệ thống về bộ dữ liệu mẫu.', 'success', 'Đặt lại thành công');
      }
    });
  }
})();

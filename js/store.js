/* ============================================================
   BảoHành Pro — Store, seed data & utilities
   Không phụ thuộc thư viện. Dữ liệu lưu trong localStorage.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'baohanhpro.v3';
  const SESSION_KEY = 'baohanhpro.session';

  const STATUS = {
    received: { label: 'Đã tiếp nhận', tone: 'blue', step: 0 },
    diagnosing: { label: 'Đang chẩn đoán', tone: 'amber', step: 1 },
    repairing: { label: 'Đang sửa chữa', tone: 'violet', step: 2 },
    waiting_parts: { label: 'Chờ linh kiện', tone: 'orange', step: 3 },
    completed: { label: 'Hoàn thành', tone: 'green', step: 4 },
    delivered: { label: 'Đã giao máy', tone: 'slate', step: 5 },
    cancelled: { label: 'Đã hủy', tone: 'red', step: -1 }
  };

  const PRIORITY = {
    low: { label: 'Thấp', tone: 'slate' },
    normal: { label: 'Bình thường', tone: 'blue' },
    high: { label: 'Cao', tone: 'amber' },
    urgent: { label: 'Khẩn cấp', tone: 'red' }
  };

  const CATEGORIES = ['Điện thoại', 'Laptop', 'Máy tính bảng', 'Đồng hồ thông minh', 'Tai nghe', 'Phụ kiện', 'Khác'];
  const PART_CATEGORIES = ['Màn hình', 'Pin', 'Bàn phím', 'Camera', 'Tản nhiệt', 'Phụ kiện', 'Vật tư', 'Khác'];
  const SERVICE_CATEGORIES = ['Chẩn đoán', 'Vệ sinh', 'Sửa chữa', 'Thay thế', 'Nâng cấp', 'Khác'];
  const STAFF = ['Nguyễn Văn Hùng', 'Trần Minh Tuấn', 'Lê Hoàng Nam', 'Phạm Thu Hà'];

  const PAYMENT_METHODS = {
    cash: { label: 'Tiền mặt', tone: 'green' },
    transfer: { label: 'Chuyển khoản', tone: 'blue' },
    card: { label: 'Thẻ', tone: 'violet' },
    wallet: { label: 'Ví điện tử', tone: 'amber' }
  };

  const APPOINTMENT_TYPES = {
    dropoff: { label: 'Nhận máy', tone: 'blue' },
    pickup: { label: 'Trả máy', tone: 'green' },
    consult: { label: 'Tư vấn', tone: 'violet' },
    repair: { label: 'Kiểm tra / sửa', tone: 'amber' }
  };

  const APPOINTMENT_STATUS = {
    scheduled: { label: 'Đã hẹn', tone: 'blue' },
    done: { label: 'Hoàn tất', tone: 'green' },
    cancelled: { label: 'Đã hủy', tone: 'red' }
  };

  const PURCHASE_STATUS = {
    draft: { label: 'Phiếu tạm', tone: 'amber' },
    received: { label: 'Đã nhập kho', tone: 'green' }
  };

  /* ------------------------------------------------------------
     Utilities
     ------------------------------------------------------------ */
  const pad2 = (n) => String(n).padStart(2, '0');

  function parseDate(value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    const s = String(value);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function toISODate(value) {
    const d = parseDate(value) || new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function startOfDay(value) {
    const d = parseDate(value) || new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function fmtDate(value) {
    const d = parseDate(value);
    return d ? `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}` : '—';
  }

  function fmtTime(value) {
    const d = parseDate(value);
    return d ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}` : '—';
  }

  function fmtDateTime(value) {
    const d = parseDate(value);
    return d ? `${fmtDate(d)} · ${fmtTime(d)}` : '—';
  }

  function daysUntil(value) {
    const d = parseDate(value);
    if (!d) return 0;
    return Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  }

  function addMonths(value, months) {
    const d = parseDate(value);
    if (!d) return null;
    const out = new Date(d.getTime());
    out.setMonth(out.getMonth() + Number(months || 0));
    return out;
  }

  function relativeDay(value) {
    const diff = daysUntil(value);
    if (diff === 0) return 'Hôm nay';
    if (diff === 1) return 'Ngày mai';
    if (diff === -1) return 'Hôm qua';
    if (diff > 1 && diff <= 7) return `${diff} ngày nữa`;
    if (diff < -1 && diff >= -7) return `${Math.abs(diff)} ngày trước`;
    return fmtDate(value);
  }

  function monthKey(value) {
    const d = parseDate(value);
    return d ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}` : '';
  }

  function monthLabel(value) {
    const d = parseDate(value);
    return d ? `Thg ${d.getMonth() + 1}` : '';
  }

  const numberFmt = new Intl.NumberFormat('vi-VN');
  function fmtNumber(n) {
    const v = Number(n);
    return numberFmt.format(Number.isFinite(v) ? Math.round(v) : 0);
  }
  function fmtMoney(n) {
    return `${fmtNumber(n)} ₫`;
  }
  function fmtCompact(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    const trim = (x) => String(x).replace('.', ',');
    if (abs >= 1000000000) return `${trim((v / 1000000000).toFixed(abs % 1000000000 === 0 ? 0 : 1))} tỷ`;
    if (abs >= 1000000) return `${trim((v / 1000000).toFixed(abs % 1000000 === 0 ? 0 : 1))} tr`;
    if (abs >= 1000) return `${fmtNumber(v / 1000)} nghìn`;
    return fmtNumber(v);
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function hashCode(str) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i += 1) h = ((h * 31) + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  function avatarClass(name) {
    return `avatar--c${(hashCode(name) % 6) + 1}`;
  }

  function debounce(fn, wait) {
    let t = 0;
    return function debounced() {
      const args = arguments;
      const ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), wait);
    };
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const Utils = {
    pad2, parseDate, toISODate, startOfDay, fmtDate, fmtTime, fmtDateTime,
    daysUntil, addMonths, relativeDay, monthKey, monthLabel,
    fmtNumber, fmtMoney, fmtCompact, esc, initials, avatarClass,
    hashCode, debounce, download
  };

  /* ------------------------------------------------------------
     Seed data — ngày tháng tương đối so với hôm nay
     ------------------------------------------------------------ */
  function isoDays(days, hours) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    d.setHours(hours == null ? 10 : hours, 0, 0, 0);
    return d.toISOString();
  }

  function isoMonths(monthsAgo, day, hours) {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - Number(monthsAgo || 0), 1, hours == null ? 10 : hours, 0, 0, 0);
    const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day || 15, max));
    return d.toISOString();
  }

  function dateMonths(monthsAgo, day) {
    return toISODate(isoMonths(monthsAgo, day));
  }

  const FLOW = ['received', 'diagnosing', 'repairing', 'waiting_parts', 'completed', 'delivered'];
  const NOTE = {
    received: 'Tiếp nhận thiết bị tại quầy',
    diagnosing: 'Bắt đầu kiểm tra, chẩn đoán lỗi',
    repairing: 'Đã xác định lỗi, tiến hành sửa chữa',
    waiting_parts: 'Đang chờ linh kiện từ nhà cung cấp',
    completed: 'Sửa chữa hoàn tất, kiểm tra chất lượng',
    delivered: 'Đã giao máy cho khách hàng'
  };

  function buildTimeline(ticket, cancelledAt) {
    const by = ticket.technician || STAFF[0];
    if (ticket.status === 'cancelled') {
      return [
        { status: 'received', at: ticket.receivedAt, note: NOTE.received, by },
        { status: 'cancelled', at: cancelledAt || ticket.receivedAt, note: 'Khách hàng yêu cầu hủy phiếu', by }
      ];
    }
    const idx = FLOW.indexOf(ticket.status);
    const steps = FLOW.slice(0, Math.max(0, idx) + 1);
    const start = parseDate(ticket.receivedAt) ? parseDate(ticket.receivedAt).getTime() : Date.now();
    const end = parseDate(ticket.completedAt) ? parseDate(ticket.completedAt).getTime() : Date.now();
    const span = Math.max(end - start, 3600000);
    return steps.map((status, i) => ({
      status,
      at: new Date(start + (span * (i / Math.max(steps.length - 1, 1)))).toISOString(),
      note: NOTE[status],
      by
    }));
  }

  function mkTicket(o) {
    const ticket = {
      id: o.id,
      customerId: o.customerId,
      deviceId: o.deviceId,
      issue: o.issue,
      diagnosis: o.diagnosis || '',
      status: o.status,
      priority: o.priority || 'normal',
      technician: o.technician || STAFF[0],
      receivedAt: o.receivedAt,
      dueAt: o.dueAt,
      completedAt: o.completedAt || null,
      estimatedCost: o.estimatedCost || 0,
      finalCost: o.finalCost || 0,
      warranty: !!o.warranty,
      notes: o.notes || '',
      parts: Array.isArray(o.parts) ? o.parts.map((p) => Object.assign({}, p)) : [],
      services: Array.isArray(o.services) ? o.services.map((p) => Object.assign({}, p)) : [],
      timeline: []
    };
    ticket.timeline = buildTimeline(ticket, o.cancelledAt);
    return ticket;
  }

  function mkService(o) {
    return {
      id: o.id,
      sku: o.sku || '',
      name: o.name || '',
      category: o.category || SERVICE_CATEGORIES[0],
      price: Math.max(0, Number(o.price) || 0),
      duration: Math.max(0, Number(o.duration) || 0),
      description: o.description || '',
      active: o.active !== false
    };
  }

  function mkSupplier(o) {
    return {
      id: o.id,
      name: o.name || '',
      phone: o.phone || '',
      email: o.email || '',
      address: o.address || '',
      note: o.note || ''
    };
  }

  function mkPurchaseItem(o) {
    return {
      partId: o.partId || '',
      name: o.name || '',
      sku: o.sku || '',
      qty: Math.max(1, Number(o.qty) || 1),
      unitCost: Math.max(0, Number(o.unitCost) || 0)
    };
  }

  function mkPurchase(o) {
    const items = Array.isArray(o.items) ? o.items.filter(Boolean).map(mkPurchaseItem) : [];
    return {
      id: o.id,
      supplierId: o.supplierId || '',
      at: o.at || new Date().toISOString(),
      status: o.status === 'received' ? 'received' : 'draft',
      note: o.note || '',
      items,
      total: items.reduce((sum, item) => sum + item.qty * item.unitCost, 0)
    };
  }

  function mkPayment(o) {
    return {
      id: o.id || '',
      amount: Math.max(0, Number(o.amount) || 0),
      method: PAYMENT_METHODS[o.method] ? o.method : 'cash',
      at: o.at || new Date().toISOString(),
      note: o.note || ''
    };
  }

  function mkInvoice(o) {
    return {
      id: o.id,
      ticketId: o.ticketId || '',
      issuedAt: o.issuedAt || new Date().toISOString(),
      dueAt: o.dueAt || o.issuedAt || new Date().toISOString(),
      subtotal: Math.max(0, Number(o.subtotal) || 0),
      discount: Math.max(0, Number(o.discount) || 0),
      taxPercent: Math.max(0, Number(o.taxPercent) || 0),
      note: o.note || '',
      payments: Array.isArray(o.payments) ? o.payments.filter(Boolean).map(mkPayment) : []
    };
  }

  function mkCertificate(o) {
    return {
      id: o.id,
      ticketId: o.ticketId || '',
      customerId: o.customerId || '',
      deviceId: o.deviceId || '',
      serial: o.serial || '',
      months: Math.max(0, Number(o.months) || 0),
      startAt: o.startAt || toISODate(new Date()),
      endAt: o.endAt || toISODate(new Date()),
      terms: o.terms || '',
      note: o.note || '',
      createdAt: o.createdAt || new Date().toISOString()
    };
  }

  function mkAppointment(o) {
    return {
      id: o.id,
      title: o.title || '',
      type: APPOINTMENT_TYPES[o.type] ? o.type : 'consult',
      customerId: o.customerId || '',
      ticketId: o.ticketId || '',
      at: o.at || new Date().toISOString(),
      duration: Math.max(15, Number(o.duration) || 30),
      status: APPOINTMENT_STATUS[o.status] ? o.status : 'scheduled',
      note: o.note || ''
    };
  }

  function mkActivity(o) {
    return {
      id: o.id,
      at: o.at || new Date().toISOString(),
      actor: o.actor || 'Quản trị viên',
      action: o.action || 'update',
      entity: o.entity || 'system',
      entityId: o.entityId || '',
      summary: o.summary || ''
    };
  }

  function invoiceTotals(invoice) {
    const subtotal = Math.max(0, Number(invoice && invoice.subtotal) || 0);
    const discount = Math.min(subtotal, Math.max(0, Number(invoice && invoice.discount) || 0));
    const taxPercent = Math.max(0, Number(invoice && invoice.taxPercent) || 0);
    const tax = Math.round((subtotal - discount) * taxPercent / 100);
    const total = Math.max(0, subtotal - discount + tax);
    const paid = (Array.isArray(invoice && invoice.payments) ? invoice.payments : [])
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const balance = Math.max(0, total - paid);
    let status = 'unpaid';
    if (total > 0 && paid >= total) status = 'paid';
    else if (paid > 0) status = 'partial';
    return { subtotal, discount, tax, total, paid, balance, status };
  }

  function certificateStatus(cert) {
    const days = daysUntil(cert && cert.endAt);
    if (days < 0) return { status: 'expired', label: 'Hết hạn', tone: 'red', days };
    if (days <= 30) return { status: 'expiring', label: 'Sắp hết hạn', tone: 'amber', days };
    return { status: 'active', label: 'Đang hiệu lực', tone: 'green', days };
  }

  function mkMovement(o) {
    return {
      id: o.id,
      partId: o.partId || '',
      partName: o.partName || '',
      sku: o.sku || '',
      type: o.type || 'adjust',
      qty: Number(o.qty) || 0,
      before: Number(o.before) || 0,
      after: Number(o.after) || 0,
      note: o.note || '',
      ticketId: o.ticketId || '',
      at: o.at || new Date().toISOString()
    };
  }

  function createSeed() {
    const customers = [
      { id: 'KH-0001', name: 'Nguyễn Thu Hà', phone: '0903 214 568', email: 'thu.ha@email.com', address: '12 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP.HCM', createdAt: isoMonths(8, 12), note: 'Khách quen, ưu tiên liên hệ qua Zalo.' },
      { id: 'KH-0002', name: 'Trần Quốc Bảo', phone: '0912 887 245', email: 'quocbao.tran@email.com', address: '45 Lê Lợi, Phường 4, Quận 3, TP.HCM', createdAt: isoMonths(7, 20), note: '' },
      { id: 'KH-0003', name: 'Lê Minh Anh', phone: '0987 334 112', email: 'minhanh.le@email.com', address: '88 Cách Mạng Tháng 8, Quận 10, TP.HCM', createdAt: isoMonths(6, 8), note: '' },
      { id: 'KH-0004', name: 'Phạm Hoàng Nam', phone: '0909 552 871', email: 'hoangnam.pham@email.com', address: '21 Phan Xích Long, Phú Nhuận, TP.HCM', createdAt: isoMonths(5, 17), note: '' },
      { id: 'KH-0005', name: 'Võ Thị Mai', phone: '0938 112 904', email: 'thimai.vo@email.com', address: '156 Hai Bà Trưng, Quận 1, TP.HCM', createdAt: isoMonths(4, 3), note: 'Thích nhận thông báo qua email.' },
      { id: 'KH-0006', name: 'Đặng Tuấn Kiệt', phone: '0977 640 238', email: 'tuankiet.dang@email.com', address: '9 Nguyễn Văn Linh, Quận 7, TP.HCM', createdAt: isoMonths(4, 22), note: '' },
      { id: 'KH-0007', name: 'Bùi Thanh Trúc', phone: '0902 765 431', email: 'thanhtruc.bui@email.com', address: '302 Võ Văn Ngân, Thủ Đức, TP.HCM', createdAt: isoMonths(3, 9), note: '' },
      { id: 'KH-0008', name: 'Hoàng Gia Hân', phone: '0968 201 773', email: 'giahan.hoang@email.com', address: '17 Trường Sa, Bình Thạnh, TP.HCM', createdAt: isoMonths(2, 14), note: '' },
      { id: 'KH-0009', name: 'Ngô Đức Thịnh', phone: '0918 447 902', email: 'ducthinh.ngo@email.com', address: '74 Lý Thường Kiệt, Quận 5, TP.HCM', createdAt: isoMonths(2, 26), note: '' },
      { id: 'KH-0010', name: 'Trịnh Khánh Linh', phone: '0932 558 610', email: 'khanhlinh.trinh@email.com', address: '230 Nguyễn Thị Minh Khai, Quận 1, TP.HCM', createdAt: isoMonths(1, 6), note: '' }
    ];

    const devices = [
      { id: 'TB-0001', customerId: 'KH-0001', category: 'Điện thoại', brand: 'Apple', model: 'iPhone 15 Pro Max', serial: 'F2LX9A1Q7H', purchaseDate: dateMonths(11, 5), warrantyMonths: 12, note: 'Màu Titan tự nhiên, 256GB.' },
      { id: 'TB-0002', customerId: 'KH-0001', category: 'Laptop', brand: 'Apple', model: 'MacBook Air M2', serial: 'C02XK1J8Q6L', purchaseDate: dateMonths(30, 18), warrantyMonths: 24, note: '' },
      { id: 'TB-0003', customerId: 'KH-0002', category: 'Điện thoại', brand: 'Samsung', model: 'Galaxy S24 Ultra', serial: 'R5CX30A8VNM', purchaseDate: dateMonths(6, 11), warrantyMonths: 12, note: '' },
      { id: 'TB-0004', customerId: 'KH-0003', category: 'Laptop', brand: 'Dell', model: 'XPS 13 9340', serial: 'DXPS9340VN12', purchaseDate: dateMonths(8, 7), warrantyMonths: 24, note: 'Bản i7, 16GB RAM.' },
      { id: 'TB-0005', customerId: 'KH-0004', category: 'Máy tính bảng', brand: 'Apple', model: 'iPad Air 5', serial: 'DMPX2A9K7F', purchaseDate: dateMonths(3, 21), warrantyMonths: 12, note: '' },
      { id: 'TB-0006', customerId: 'KH-0005', category: 'Đồng hồ thông minh', brand: 'Apple', model: 'Apple Watch Series 9', serial: 'AW9VN22K8P', purchaseDate: dateMonths(10, 9), warrantyMonths: 12, note: 'Bản GPS 41mm.' },
      { id: 'TB-0007', customerId: 'KH-0006', category: 'Laptop', brand: 'ASUS', model: 'ROG Strix G16', serial: 'ROG16VN88A1', purchaseDate: dateMonths(14, 15), warrantyMonths: 24, note: '' },
      { id: 'TB-0008', customerId: 'KH-0007', category: 'Điện thoại', brand: 'Xiaomi', model: 'Xiaomi 14', serial: 'MI14VN2024X', purchaseDate: dateMonths(2, 12), warrantyMonths: 12, note: '' },
      { id: 'TB-0009', customerId: 'KH-0008', category: 'Tai nghe', brand: 'Apple', model: 'AirPods Pro 2', serial: 'AP2VN7781H', purchaseDate: dateMonths(9, 24), warrantyMonths: 12, note: 'Bản USB-C.' },
      { id: 'TB-0010', customerId: 'KH-0009', category: 'Laptop', brand: 'HP', model: 'Pavilion 15', serial: 'HPPAV15VN3K', purchaseDate: dateMonths(28, 4), warrantyMonths: 12, note: '' },
      { id: 'TB-0011', customerId: 'KH-0010', category: 'Máy tính bảng', brand: 'Samsung', model: 'Galaxy Tab S9', serial: 'TABS9VN55R', purchaseDate: dateMonths(4, 16), warrantyMonths: 12, note: '' },
      { id: 'TB-0012', customerId: 'KH-0002', category: 'Tai nghe', brand: 'Sony', model: 'WH-1000XM5', serial: 'SNY1000XM5V', purchaseDate: dateMonths(7, 19), warrantyMonths: 12, note: '' }
    ];

    const tickets = [
      mkTicket({
        id: 'BH-1049', customerId: 'KH-0009', deviceId: 'TB-0010',
        issue: 'Máy không sạc được, đèn nguồn nháy liên tục khi cắm adapter.',
        status: 'received', priority: 'normal', technician: 'Trần Minh Tuấn',
        receivedAt: isoDays(-1), dueAt: isoDays(5, 17), estimatedCost: 550000,
        parts: [{ partId: 'LK-008', name: 'Cáp sạc USB-C 100W', sku: 'CBL-USBC100', qty: 1, unitCost: 180000 }]
      }),
      mkTicket({
        id: 'BH-1048', customerId: 'KH-0004', deviceId: 'TB-0005',
        issue: 'Không kết nối được Wi-Fi, danh sách mạng trống dù đã khởi động lại.',
        status: 'received', priority: 'high', technician: 'Phạm Thu Hà',
        receivedAt: isoDays(0, 9), dueAt: isoDays(2, 17), estimatedCost: 600000
      }),
      mkTicket({
        id: 'BH-1047', customerId: 'KH-0002', deviceId: 'TB-0003',
        issue: 'Pin tụt nhanh, máy nóng khi sạc và sạc rất chậm.',
        diagnosis: 'Kiểm tra phần mềm bình thường, nghi ngờ chai pin và cáp sạc.',
        status: 'diagnosing', priority: 'normal', technician: 'Trần Minh Tuấn',
        receivedAt: isoDays(-1, 8), dueAt: isoDays(3, 17), estimatedCost: 850000,
        parts: [{ partId: 'LK-008', name: 'Cáp sạc USB-C 100W', sku: 'CBL-USBC100', qty: 1, unitCost: 180000 }]
      }),
      mkTicket({
        id: 'BH-1046', customerId: 'KH-0006', deviceId: 'TB-0007',
        issue: 'Quạt tản nhiệt kêu to, máy tự tắt khi chơi game khoảng 20 phút.',
        diagnosis: 'Nhiệt độ CPU vượt ngưỡng, cần vệ sinh và thay keo tản nhiệt.',
        status: 'diagnosing', priority: 'urgent', technician: 'Trần Minh Tuấn',
        receivedAt: isoDays(-2, 11), dueAt: isoDays(-1, 17), estimatedCost: 1450000,
        parts: [
          { partId: 'LK-005', name: 'Quạt tản nhiệt ASUS ROG G16', sku: 'FAN-ASUS16', qty: 1, unitCost: 320000 },
          { partId: 'LK-009', name: 'Keo tản nhiệt Arctic MX-4', sku: 'PSU-MX4', qty: 1, unitCost: 95000 }
        ]
      }),
      mkTicket({
        id: 'BH-1045', customerId: 'KH-0001', deviceId: 'TB-0001',
        issue: 'Màn hình chập chờn, đôi khi không lên dù máy vẫn rung.',
        diagnosis: 'Cáp màn hình tiếp xúc kém, đã đặt linh kiện thay thế.',
        status: 'repairing', priority: 'high', technician: 'Nguyễn Văn Hùng',
        receivedAt: isoDays(-2, 9), dueAt: isoDays(1, 17), estimatedCost: 2850000, warranty: true,
        parts: [{ partId: 'LK-001', name: 'Màn hình iPhone 15 Pro Max', sku: 'LCD-IP15PM', qty: 1, unitCost: 4850000 }]
      }),
      mkTicket({
        id: 'BH-1044', customerId: 'KH-0005', deviceId: 'TB-0006',
        issue: 'Mặt kính trầy nhiều, cảm biến nhịp tim đo sai sau khi va đập.',
        diagnosis: 'Cụm cảm biến bị lệch, cần thay cụm mặt kính và hiệu chuẩn.',
        status: 'repairing', priority: 'urgent', technician: 'Nguyễn Văn Hùng',
        receivedAt: isoDays(-3, 10), dueAt: isoDays(0, 17), estimatedCost: 1900000,
        parts: [{ partId: 'LK-006', name: 'Pin Apple Watch Series 9', sku: 'PIN-AWS9', qty: 1, unitCost: 890000 }]
      }),
      mkTicket({
        id: 'BH-1043', customerId: 'KH-0008', deviceId: 'TB-0009',
        issue: 'Tai nghe trái không phát tiếng, kết nối vẫn ổn định.',
        diagnosis: 'Driver tai trái hỏng, thay cụm loa trong.',
        status: 'repairing', priority: 'normal', technician: 'Phạm Thu Hà',
        receivedAt: isoDays(-1, 14), dueAt: isoDays(4, 17), estimatedCost: 450000
      }),
      mkTicket({
        id: 'BH-1042', customerId: 'KH-0003', deviceId: 'TB-0004',
        issue: 'Bàn phím không nhận phím cách, thỉnh thoảng bị kẹt phím.',
        diagnosis: 'Cụm bàn phím hỏng, đang chờ linh kiện chính hãng.',
        status: 'waiting_parts', priority: 'normal', technician: 'Lê Hoàng Nam',
        receivedAt: isoDays(-5, 9), dueAt: isoDays(-1, 17), estimatedCost: 1200000,
        parts: [{ partId: 'LK-003', name: 'Bàn phím Dell XPS 13 9340', sku: 'KB-DELLXPS', qty: 1, unitCost: 1680000 }]
      }),
      mkTicket({
        id: 'BH-1041', customerId: 'KH-0007', deviceId: 'TB-0008',
        issue: 'Sọc màn hình sau khi rơi, cảm ứng vẫn hoạt động.',
        diagnosis: 'Hỏng tấm nền, cần thay nguyên cụm màn hình.',
        status: 'waiting_parts', priority: 'high', technician: 'Lê Hoàng Nam',
        receivedAt: isoDays(-6, 15), dueAt: isoDays(2, 17), estimatedCost: 2200000,
        parts: [{ partId: 'LK-004', name: 'Màn hình Xiaomi 14', sku: 'LCD-MI14', qty: 1, unitCost: 2350000 }]
      }),
      mkTicket({
        id: 'BH-1040', customerId: 'KH-0004', deviceId: 'TB-0005',
        issue: 'Máy nóng và chậm sau một thời gian sử dụng.',
        diagnosis: 'Vệ sinh máy, thay keo tản nhiệt và cập nhật phần mềm.',
        status: 'completed', priority: 'normal', technician: 'Trần Minh Tuấn',
        receivedAt: isoMonths(1, 10), dueAt: isoMonths(1, 14), completedAt: isoMonths(1, 16),
        estimatedCost: 800000, finalCost: 780000,
        parts: [{ partId: 'LK-009', name: 'Keo tản nhiệt Arctic MX-4', sku: 'PSU-MX4', qty: 1, unitCost: 95000 }]
      }),
      mkTicket({
        id: 'BH-1039', customerId: 'KH-0010', deviceId: 'TB-0011',
        issue: 'Màn hình bị sọc và loạn cảm ứng sau khi va đập.',
        status: 'delivered', priority: 'normal', technician: 'Lê Hoàng Nam',
        receivedAt: isoDays(-8), dueAt: isoDays(-4), completedAt: isoDays(-5, 16),
        estimatedCost: 3200000, finalCost: 3150000,
        parts: [{ partId: 'LK-011', name: 'Màn hình Galaxy Tab S9', sku: 'LCD-TABS9', qty: 1, unitCost: 2780000 }]
      }),
      mkTicket({
        id: 'BH-1038', customerId: 'KH-0002', deviceId: 'TB-0012',
        issue: 'Đệm tai nghe bị bong tróc, cách âm kém.',
        status: 'delivered', priority: 'low', technician: 'Phạm Thu Hà',
        receivedAt: isoDays(-20), dueAt: isoDays(-16), completedAt: isoDays(-15, 11),
        estimatedCost: 650000, finalCost: 650000
      }),
      mkTicket({
        id: 'BH-1037', customerId: 'KH-0003', deviceId: 'TB-0004',
        issue: 'Màn hình laptop bị nứt góc phải, hiển thị chớp tắt.',
        status: 'delivered', priority: 'high', technician: 'Nguyễn Văn Hùng',
        receivedAt: isoDays(-7), dueAt: isoDays(-3), completedAt: isoDays(-3, 15),
        estimatedCost: 3500000, finalCost: 3450000
      }),
      mkTicket({
        id: 'BH-1036', customerId: 'KH-0007', deviceId: 'TB-0008',
        issue: 'Camera sau bị mờ, không lấy nét được.',
        status: 'delivered', priority: 'normal', technician: 'Lê Hoàng Nam',
        receivedAt: isoDays(-14), dueAt: isoDays(-9), completedAt: isoDays(-10, 10),
        estimatedCost: 1300000, finalCost: 1250000
      }),
      mkTicket({
        id: 'BH-1035', customerId: 'KH-0010', deviceId: 'TB-0011',
        issue: 'Pin tụt nhanh, máy tự tắt khi còn 20%.',
        status: 'delivered', priority: 'normal', technician: 'Trần Minh Tuấn',
        receivedAt: isoDays(-21), dueAt: isoDays(-17), completedAt: isoDays(-18, 14),
        estimatedCost: 900000, finalCost: 890000
      }),
      mkTicket({
        id: 'BH-1034', customerId: 'KH-0006', deviceId: 'TB-0007',
        issue: 'Dung lượng ổ cứng đầy, cần nâng cấp SSD.',
        status: 'delivered', priority: 'normal', technician: 'Lê Hoàng Nam',
        receivedAt: isoMonths(2, 3), dueAt: isoMonths(2, 7), completedAt: isoMonths(2, 9),
        estimatedCost: 2500000, finalCost: 2450000
      }),
      mkTicket({
        id: 'BH-1033', customerId: 'KH-0003', deviceId: 'TB-0004',
        issue: 'Bàn phím bị liệt một số phím.',
        status: 'delivered', priority: 'normal', technician: 'Nguyễn Văn Hùng',
        receivedAt: isoMonths(3, 5), dueAt: isoMonths(3, 9), completedAt: isoMonths(3, 12),
        estimatedCost: 1900000, finalCost: 1850000,
        parts: [{ partId: 'LK-003', name: 'Bàn phím Dell XPS 13 9340', sku: 'KB-DELLXPS', qty: 1, unitCost: 1680000 }]
      }),
      mkTicket({
        id: 'BH-1032', customerId: 'KH-0008', deviceId: 'TB-0009',
        issue: 'Pin tai nghe giữ được rất ít, hộp sạc chai.',
        status: 'delivered', priority: 'low', technician: 'Phạm Thu Hà',
        receivedAt: isoMonths(4, 4), dueAt: isoMonths(4, 8), completedAt: isoMonths(4, 9),
        estimatedCost: 550000, finalCost: 520000
      }),
      mkTicket({
        id: 'BH-1031', customerId: 'KH-0009', deviceId: 'TB-0010',
        issue: 'Máy bụi nhiều, quạt kêu và nóng.',
        status: 'delivered', priority: 'low', technician: 'Phạm Thu Hà',
        receivedAt: isoMonths(4, 18), dueAt: isoMonths(4, 20), completedAt: isoMonths(4, 21),
        estimatedCost: 300000, finalCost: 300000
      }),
      mkTicket({
        id: 'BH-1030', customerId: 'KH-0001', deviceId: 'TB-0002',
        issue: 'Pin MacBook chai, không giữ được điện quá 2 giờ.',
        status: 'delivered', priority: 'normal', technician: 'Trần Minh Tuấn',
        receivedAt: isoMonths(5, 3), dueAt: isoMonths(5, 8), completedAt: isoMonths(5, 10),
        estimatedCost: 3000000, finalCost: 2900000
      }),
      mkTicket({
        id: 'BH-1029', customerId: 'KH-0005', deviceId: 'TB-0006',
        issue: 'Dây đeo bị đứt, cần thay dây chính hãng.',
        status: 'delivered', priority: 'low', technician: 'Lê Hoàng Nam',
        receivedAt: isoMonths(5, 12), dueAt: isoMonths(5, 15), completedAt: isoMonths(5, 17),
        estimatedCost: 400000, finalCost: 390000
      }),
      mkTicket({
        id: 'BH-1028', customerId: 'KH-0010', deviceId: 'TB-0011',
        issue: 'Khách muốn thay kính cảm ứng nhưng sau đó đổi ý.',
        status: 'cancelled', priority: 'normal', technician: 'Lê Hoàng Nam',
        receivedAt: isoDays(-6, 13), dueAt: isoDays(-2, 17), cancelledAt: isoDays(-5, 9),
        estimatedCost: 1600000
      })
    ];

    const parts = [
      { id: 'LK-001', sku: 'LCD-IP15PM', name: 'Màn hình iPhone 15 Pro Max', category: 'Màn hình', supplier: 'Linh Kiện Sài Gòn', stock: 4, minStock: 5, unit: 'cái', cost: 4850000 },
      { id: 'LK-002', sku: 'PIN-SS24U', name: 'Pin Samsung Galaxy S24 Ultra', category: 'Pin', supplier: 'Phụ Tùng 24h', stock: 12, minStock: 5, unit: 'cái', cost: 1250000 },
      { id: 'LK-003', sku: 'KB-DELLXPS', name: 'Bàn phím Dell XPS 13 9340', category: 'Bàn phím', supplier: 'TechParts VN', stock: 2, minStock: 3, unit: 'cái', cost: 1680000 },
      { id: 'LK-004', sku: 'LCD-MI14', name: 'Màn hình Xiaomi 14', category: 'Màn hình', supplier: 'Linh Kiện Sài Gòn', stock: 0, minStock: 2, unit: 'cái', cost: 2350000 },
      { id: 'LK-005', sku: 'FAN-ASUS16', name: 'Quạt tản nhiệt ASUS ROG G16', category: 'Tản nhiệt', supplier: 'TechParts VN', stock: 7, minStock: 4, unit: 'bộ', cost: 320000 },
      { id: 'LK-006', sku: 'PIN-AWS9', name: 'Pin Apple Watch Series 9', category: 'Pin', supplier: 'Phụ Tùng 24h', stock: 3, minStock: 3, unit: 'cái', cost: 890000 },
      { id: 'LK-007', sku: 'LCD-IPADA5', name: 'Màn hình iPad Air 5', category: 'Màn hình', supplier: 'Linh Kiện Sài Gòn', stock: 5, minStock: 2, unit: 'cái', cost: 3950000 },
      { id: 'LK-008', sku: 'CBL-USBC100', name: 'Cáp sạc USB-C 100W', category: 'Phụ kiện', supplier: 'Phụ Tùng 24h', stock: 24, minStock: 10, unit: 'sợi', cost: 180000 },
      { id: 'LK-009', sku: 'PSU-MX4', name: 'Keo tản nhiệt Arctic MX-4', category: 'Vật tư', supplier: 'TechParts VN', stock: 18, minStock: 8, unit: 'tuýp', cost: 95000 },
      { id: 'LK-010', sku: 'CAM-IP15', name: 'Camera sau iPhone 15', category: 'Camera', supplier: 'Linh Kiện Sài Gòn', stock: 1, minStock: 2, unit: 'cụm', cost: 2150000 },
      { id: 'LK-011', sku: 'LCD-TABS9', name: 'Màn hình Galaxy Tab S9', category: 'Màn hình', supplier: 'TechParts VN', stock: 4, minStock: 3, unit: 'cái', cost: 2780000 },
      { id: 'LK-012', sku: 'DOCK-WL15', name: 'Đế sạc không dây 15W', category: 'Phụ kiện', supplier: 'Phụ Tùng 24h', stock: 0, minStock: 3, unit: 'cái', cost: 450000 }
    ];

    const movements = [
      mkMovement({ id: 'MV-0001', partId: 'LK-004', partName: 'Màn hình Xiaomi 14', sku: 'LCD-MI14', type: 'in', qty: 2, before: 0, after: 2, note: 'Nhập hàng từ Linh Kiện Sài Gòn', at: isoDays(-20, 9) }),
      mkMovement({ id: 'MV-0002', partId: 'LK-008', partName: 'Cáp sạc USB-C 100W', sku: 'CBL-USBC100', type: 'in', qty: 20, before: 4, after: 24, note: 'Nhập hàng từ Phụ Tùng 24h', at: isoDays(-14, 10) }),
      mkMovement({ id: 'MV-0003', partId: 'LK-001', partName: 'Màn hình iPhone 15 Pro Max', sku: 'LCD-IP15PM', type: 'in', qty: 3, before: 2, after: 5, note: 'Nhập hàng từ Linh Kiện Sài Gòn', at: isoDays(-12, 9) }),
      mkMovement({ id: 'MV-0004', partId: 'LK-010', partName: 'Camera sau iPhone 15', sku: 'CAM-IP15', type: 'in', qty: 1, before: 0, after: 1, note: 'Nhập hàng từ Linh Kiện Sài Gòn', at: isoDays(-11, 14) }),
      mkMovement({ id: 'MV-0005', partId: 'LK-002', partName: 'Pin Samsung Galaxy S24 Ultra', sku: 'PIN-SS24U', type: 'in', qty: 10, before: 2, after: 12, note: 'Nhập hàng từ Phụ Tùng 24h', at: isoDays(-10, 8) }),
      mkMovement({ id: 'MV-0006', partId: 'LK-012', partName: 'Đế sạc không dây 15W', sku: 'DOCK-WL15', type: 'out', qty: -1, before: 1, after: 0, note: 'Xuất kho cho khách lẻ', at: isoDays(-9, 16) }),
      mkMovement({ id: 'MV-0007', partId: 'LK-004', partName: 'Màn hình Xiaomi 14', sku: 'LCD-MI14', type: 'out', qty: -1, before: 1, after: 0, note: 'Sử dụng cho phiếu BH-1041', ticketId: 'BH-1041', at: isoDays(-6, 10) }),
      mkMovement({ id: 'MV-0008', partId: 'LK-011', partName: 'Màn hình Galaxy Tab S9', sku: 'LCD-TABS9', type: 'out', qty: -1, before: 5, after: 4, note: 'Sử dụng cho phiếu BH-1039', ticketId: 'BH-1039', at: isoDays(-5, 15) }),
      mkMovement({ id: 'MV-0009', partId: 'LK-003', partName: 'Bàn phím Dell XPS 13 9340', sku: 'KB-DELLXPS', type: 'out', qty: -1, before: 3, after: 2, note: 'Sử dụng cho phiếu BH-1042', ticketId: 'BH-1042', at: isoDays(-5, 9) }),
      mkMovement({ id: 'MV-0010', partId: 'LK-006', partName: 'Pin Apple Watch Series 9', sku: 'PIN-AWS9', type: 'out', qty: -1, before: 4, after: 3, note: 'Sử dụng cho phiếu BH-1044', ticketId: 'BH-1044', at: isoDays(-3, 10) }),
      mkMovement({ id: 'MV-0011', partId: 'LK-001', partName: 'Màn hình iPhone 15 Pro Max', sku: 'LCD-IP15PM', type: 'out', qty: -1, before: 5, after: 4, note: 'Sử dụng cho phiếu BH-1045', ticketId: 'BH-1045', at: isoDays(-3, 9) }),
      mkMovement({ id: 'MV-0012', partId: 'LK-005', partName: 'Quạt tản nhiệt ASUS ROG G16', sku: 'FAN-ASUS16', type: 'out', qty: -1, before: 8, after: 7, note: 'Sử dụng cho phiếu BH-1046', ticketId: 'BH-1046', at: isoDays(-2, 11) }),
      mkMovement({ id: 'MV-0013', partId: 'LK-009', partName: 'Keo tản nhiệt Arctic MX-4', sku: 'PSU-MX4', type: 'out', qty: -1, before: 19, after: 18, note: 'Sử dụng cho phiếu BH-1046', ticketId: 'BH-1046', at: isoDays(-2, 11) })
    ];

    const services = [
      mkService({ id: 'DV-001', sku: 'DV-CHANDOAN', name: 'Chẩn đoán phần cứng', category: 'Chẩn đoán', price: 150000, duration: 30, description: 'Kiểm tra tổng quát, xác định nguyên nhân lỗi và báo giá.' }),
      mkService({ id: 'DV-002', sku: 'DV-VESINH', name: 'Vệ sinh máy & thay keo tản nhiệt', category: 'Vệ sinh', price: 350000, duration: 60, description: 'Tháo vệ sinh bụi, tra keo tản nhiệt và kiểm tra nhiệt độ.' }),
      mkService({ id: 'DV-003', sku: 'DV-THAY-LCD', name: 'Thay màn hình', category: 'Thay thế', price: 450000, duration: 90, description: 'Công thay cụm màn hình, chưa gồm giá linh kiện.' }),
      mkService({ id: 'DV-004', sku: 'DV-THAY-PIN', name: 'Thay pin', category: 'Thay thế', price: 300000, duration: 45, description: 'Công thay pin và kiểm tra chu kỳ sạc sau thay.' }),
      mkService({ id: 'DV-005', sku: 'DV-CAI-DAT', name: 'Cài đặt & khôi phục hệ điều hành', category: 'Nâng cấp', price: 250000, duration: 60, description: 'Cài mới, khôi phục dữ liệu và tối ưu máy.' }),
      mkService({ id: 'DV-006', sku: 'DV-NANG-CAP', name: 'Nâng cấp SSD / RAM', category: 'Nâng cấp', price: 400000, duration: 90, description: 'Công nâng cấp bộ nhớ, chưa gồm giá linh kiện.' }),
      mkService({ id: 'DV-007', sku: 'DV-MAINBOARD', name: 'Sửa chữa mainboard', category: 'Sửa chữa', price: 1200000, duration: 180, description: 'Kiểm tra mạch, hàn sửa linh kiện SMD theo ca.' }),
      mkService({ id: 'DV-008', sku: 'DV-TAI-NGHE', name: 'Kiểm tra & vệ sinh tai nghe', category: 'Vệ sinh', price: 150000, duration: 30, description: 'Vệ sinh lưới loa, kiểm tra pin và kết nối.', active: false })
    ];

    const suppliers = [
      mkSupplier({ id: 'NCC-001', name: 'Linh Kiện Sài Gòn', phone: '028 3822 1144', email: 'sales@linhkienSaigon.vn', address: '56 Trần Hưng Đạo, Quận 1, TP.HCM', note: 'Nhà cung cấp màn hình và camera chính hãng.' }),
      mkSupplier({ id: 'NCC-002', name: 'Phụ Tùng 24h', phone: '028 6688 2244', email: 'donhang@phutung24h.vn', address: '118 Nguyễn Văn Cừ, Quận 5, TP.HCM', note: 'Giao hàng trong ngày, hỗ trợ đổi trả 7 ngày.' }),
      mkSupplier({ id: 'NCC-003', name: 'TechParts VN', phone: '024 3777 8899', email: 'order@techparts.vn', address: '27 Duy Tân, Cầu Giấy, Hà Nội', note: 'Linh kiện laptop và tản nhiệt.' }),
      mkSupplier({ id: 'NCC-004', name: 'Apple Authorized VN', phone: '1900 6464', email: 'b2b@appleauth.vn', address: '72 Lê Lợi, Quận 1, TP.HCM', note: 'Linh kiện chính hãng, thời gian đặt 3–5 ngày.' })
    ];

    const purchases = [
      mkPurchase({
        id: 'PN-0001', supplierId: 'NCC-001', at: isoDays(-20, 9), status: 'received',
        note: 'Nhập bổ sung màn hình Xiaomi và iPhone.',
        items: [
          { partId: 'LK-004', name: 'Màn hình Xiaomi 14', sku: 'LCD-MI14', qty: 2, unitCost: 2350000 },
          { partId: 'LK-001', name: 'Màn hình iPhone 15 Pro Max', sku: 'LCD-IP15PM', qty: 3, unitCost: 4850000 }
        ]
      }),
      mkPurchase({
        id: 'PN-0002', supplierId: 'NCC-002', at: isoDays(-14, 10), status: 'received',
        note: 'Nhập cáp sạc và pin Samsung.',
        items: [
          { partId: 'LK-008', name: 'Cáp sạc USB-C 100W', sku: 'CBL-USBC100', qty: 20, unitCost: 180000 },
          { partId: 'LK-002', name: 'Pin Samsung Galaxy S24 Ultra', sku: 'PIN-SS24U', qty: 10, unitCost: 1250000 }
        ]
      }),
      mkPurchase({
        id: 'PN-0003', supplierId: 'NCC-003', at: isoDays(-2, 15), status: 'draft',
        note: 'Đặt thêm quạt tản nhiệt cho ROG, chờ xác nhận giá.',
        items: [
          { partId: 'LK-005', name: 'Quạt tản nhiệt ASUS ROG G16', sku: 'FAN-ASUS16', qty: 4, unitCost: 320000 },
          { partId: 'LK-009', name: 'Keo tản nhiệt Arctic MX-4', sku: 'PSU-MX4', qty: 10, unitCost: 95000 }
        ]
      })
    ];

    const invoices = [
      mkInvoice({
        id: 'HD-0001', ticketId: 'BH-1039', issuedAt: isoDays(-5, 16), dueAt: isoDays(-5, 16),
        subtotal: 3150000, discount: 50000, taxPercent: 8, note: 'Đã thu đủ khi giao máy.',
        payments: [{ id: 'TT-0001', amount: 3346000, method: 'transfer', at: isoDays(-5, 16), note: 'Chuyển khoản tại quầy' }]
      }),
      mkInvoice({
        id: 'HD-0002', ticketId: 'BH-1037', issuedAt: isoDays(-10, 15), dueAt: isoDays(4, 17),
        subtotal: 3450000, discount: 0, taxPercent: 8, note: 'Khách cọc trước 2 triệu.',
        payments: [{ id: 'TT-0002', amount: 2000000, method: 'cash', at: isoDays(-10, 15), note: 'Tiền cọc' }]
      }),
      mkInvoice({
        id: 'HD-0003', ticketId: 'BH-1036', issuedAt: isoDays(-9, 10), dueAt: isoDays(-9, 10),
        subtotal: 1250000, discount: 0, taxPercent: 0, note: '',
        payments: [{ id: 'TT-0003', amount: 1250000, method: 'card', at: isoDays(-9, 10), note: 'Thanh toán thẻ' }]
      }),
      mkInvoice({
        id: 'HD-0004', ticketId: 'BH-1040', issuedAt: isoMonths(1, 16), dueAt: isoDays(7, 17),
        subtotal: 780000, discount: 0, taxPercent: 8, note: 'Chờ khách thanh toán khi nhận máy.',
        payments: []
      }),
      mkInvoice({
        id: 'HD-0005', ticketId: 'BH-1035', issuedAt: isoDays(-18, 14), dueAt: isoDays(-11, 17),
        subtotal: 890000, discount: 0, taxPercent: 0, note: 'Quá hạn thanh toán.',
        payments: [{ id: 'TT-0004', amount: 400000, method: 'wallet', at: isoDays(-18, 14), note: 'Ví điện tử' }]
      })
    ];

    const certStart = (ticketId, monthsAgo, months) => {
      const start = isoDays(-monthsAgo, 12);
      return {
        id: '', ticketId, months,
        startAt: toISODate(start),
        endAt: toISODate(addMonths(start, months))
      };
    };
    const certBase1 = certStart('BH-1039', 5, 6);
    const certBase2 = certStart('BH-1037', 10, 12);
    const certBase3 = certStart('BH-1036', 9, 12);
    const certBase4 = certStart('BH-1035', 80, 3);
    const certBase5 = certStart('BH-1034', 420, 12);
    const certificates = [
      mkCertificate(Object.assign({}, certBase1, { id: 'GT-0001', customerId: 'KH-0010', deviceId: 'TB-0011', serial: 'TABS9VN55R', terms: 'Bảo hành phần cứng đã thay thế, không áp dụng cho rơi vỡ hay vào nước.', note: '', createdAt: isoDays(-5, 16) })),
      mkCertificate(Object.assign({}, certBase2, { id: 'GT-0002', customerId: 'KH-0003', deviceId: 'TB-0004', serial: 'DXPS9340VN12', terms: 'Bảo hành 12 tháng cho màn hình đã thay.', note: '', createdAt: isoDays(-10, 15) })),
      mkCertificate(Object.assign({}, certBase3, { id: 'GT-0003', customerId: 'KH-0007', deviceId: 'TB-0008', serial: 'MI14VN2024X', terms: 'Bảo hành camera sau 12 tháng.', note: '', createdAt: isoDays(-9, 10) })),
      mkCertificate(Object.assign({}, certBase4, { id: 'GT-0004', customerId: 'KH-0010', deviceId: 'TB-0011', serial: 'TABS9VN55R', terms: 'Bảo hành pin 3 tháng.', note: 'Sắp hết hạn, nên nhắc khách gia hạn.', createdAt: isoDays(-80, 12) })),
      mkCertificate(Object.assign({}, certBase5, { id: 'GT-0005', customerId: 'KH-0006', deviceId: 'TB-0007', serial: 'ROG16VN88A1', terms: 'Bảo hành nâng cấp SSD 12 tháng.', note: 'Đã hết hạn.', createdAt: isoMonths(14, 15) }))
    ];

    const appointments = [
      mkAppointment({ id: 'LH-0001', title: 'Khách nhận lại iPhone 15 Pro Max', type: 'pickup', customerId: 'KH-0001', ticketId: 'BH-1045', at: isoDays(1, 17), duration: 30, status: 'scheduled', note: 'Gọi xác nhận trước 1 giờ.' }),
      mkAppointment({ id: 'LH-0002', title: 'Tư vấn thay màn hình Dell XPS', type: 'consult', customerId: 'KH-0003', ticketId: 'BH-1042', at: isoDays(0, 15), duration: 30, status: 'scheduled', note: 'Khách muốn báo giá chính hãng.' }),
      mkAppointment({ id: 'LH-0003', title: 'Nhận máy ROG Strix G16', type: 'dropoff', customerId: 'KH-0006', ticketId: 'BH-1046', at: isoDays(2, 9), duration: 45, status: 'scheduled', note: '' }),
      mkAppointment({ id: 'LH-0004', title: 'Kiểm tra lại Apple Watch sau sửa', type: 'repair', customerId: 'KH-0005', ticketId: 'BH-1044', at: isoDays(-1, 14), duration: 30, status: 'done', note: 'Đã kiểm tra, cảm biến hoạt động ổn.' }),
      mkAppointment({ id: 'LH-0005', title: 'Trả tai nghe Sony WH-1000XM5', type: 'pickup', customerId: 'KH-0002', ticketId: 'BH-1038', at: isoDays(3, 10), duration: 30, status: 'cancelled', note: 'Khách đã nhận máy trước hẹn.' })
    ];

    const activity = [
      mkActivity({ id: 'NK-00001', at: isoDays(-1, 9), actor: 'Trần Minh Tuấn', action: 'create', entity: 'ticket', entityId: 'BH-1049', summary: 'Tạo phiếu tiếp nhận BH-1049 cho khách Ngô Đức Thịnh.' }),
      mkActivity({ id: 'NK-00002', at: isoDays(-1, 10), actor: 'Trần Minh Tuấn', action: 'status', entity: 'ticket', entityId: 'BH-1047', summary: 'Chuyển BH-1047 sang Đang chẩn đoán.' }),
      mkActivity({ id: 'NK-00003', at: isoDays(-2, 15), actor: 'Nguyễn Minh Quân', action: 'create', entity: 'purchase', entityId: 'PN-0003', summary: 'Tạo phiếu nhập tạm PN-0003 từ TechParts VN.' }),
      mkActivity({ id: 'NK-00004', at: isoDays(-5, 16), actor: 'Nguyễn Minh Quân', action: 'payment', entity: 'invoice', entityId: 'HD-0001', summary: 'Ghi nhận thanh toán 3.346.000 ₫ cho hóa đơn HD-0001.' }),
      mkActivity({ id: 'NK-00005', at: isoDays(-5, 16), actor: 'Lê Hoàng Nam', action: 'create', entity: 'certificate', entityId: 'GT-0001', summary: 'Cấp phiếu bảo hành GT-0001 cho Galaxy Tab S9.' }),
      mkActivity({ id: 'NK-00006', at: isoDays(-6, 8), actor: 'Nguyễn Minh Quân', action: 'import', entity: 'system', entityId: '', summary: 'Nhập 12 linh kiện từ tệp CSV vào kho.' }),
      mkActivity({ id: 'NK-00007', at: isoDays(-7, 17), actor: 'Phạm Thu Hà', action: 'update', entity: 'appointment', entityId: 'LH-0004', summary: 'Cập nhật lịch hẹn LH-0004 sang Hoàn tất.' }),
      mkActivity({ id: 'NK-00008', at: isoMonths(1, 16), actor: 'Nguyễn Minh Quân', action: 'update', entity: 'settings', entityId: '', summary: 'Cập nhật thông tin trung tâm và mức cảnh báo tồn kho.' })
    ];

    return {
      settings: {
        shopName: 'Trung tâm Bảo hành Minh Phát',
        phone: '028 3822 6688',
        email: 'hotro@minhphat.vn',
        address: '128 Nguyễn Văn Cừ, Phường 4, Quận 5, TP.HCM',
        defaultWarrantyMonths: 12,
        lowStockThreshold: 5,
        theme: 'system',
        currency: '₫'
      },
      customers,
      devices,
      tickets,
      parts,
      movements,
      services,
      suppliers,
      purchases,
      invoices,
      certificates,
      appointments,
      activity,
      meta: { version: 5, createdAt: new Date().toISOString() }
    };
  }

  /* ------------------------------------------------------------
     Store
     ------------------------------------------------------------ */
  let state = null;

  function normalize(raw) {
    const seed = createSeed();
    if (!raw || typeof raw !== 'object') return seed;
    const out = {
      settings: Object.assign({}, seed.settings, (raw.settings && typeof raw.settings === 'object') ? raw.settings : {}),
      customers: Array.isArray(raw.customers) ? raw.customers.filter(Boolean) : seed.customers,
      devices: Array.isArray(raw.devices) ? raw.devices.filter(Boolean) : seed.devices,
      tickets: Array.isArray(raw.tickets) ? raw.tickets.filter(Boolean) : seed.tickets,
      parts: Array.isArray(raw.parts) ? raw.parts.filter(Boolean) : seed.parts,
      movements: Array.isArray(raw.movements) ? raw.movements.filter(Boolean).map((m) => mkMovement(m)) : [],
      services: Array.isArray(raw.services) ? raw.services.filter(Boolean).map((s) => mkService(s)) : seed.services,
      suppliers: Array.isArray(raw.suppliers) ? raw.suppliers.filter(Boolean).map((s) => mkSupplier(s)) : seed.suppliers,
      purchases: Array.isArray(raw.purchases) ? raw.purchases.filter(Boolean).map((p) => mkPurchase(p)) : seed.purchases,
      invoices: Array.isArray(raw.invoices) ? raw.invoices.filter(Boolean).map((i) => mkInvoice(i)) : seed.invoices,
      certificates: Array.isArray(raw.certificates) ? raw.certificates.filter(Boolean).map((c) => mkCertificate(c)) : seed.certificates,
      appointments: Array.isArray(raw.appointments) ? raw.appointments.filter(Boolean).map((a) => mkAppointment(a)) : seed.appointments,
      activity: Array.isArray(raw.activity) ? raw.activity.filter(Boolean).map((a) => mkActivity(a)) : seed.activity,
      meta: Object.assign({}, seed.meta, (raw.meta && typeof raw.meta === 'object') ? raw.meta : {}, { version: 5 })
    };
    out.tickets = out.tickets.map((t) => {
      const ticket = Object.assign({}, t);
      if (!Array.isArray(ticket.timeline) || !ticket.timeline.length) {
        ticket.timeline = buildTimeline(ticket, ticket.cancelledAt);
      }
      const list = Array.isArray(ticket.parts) ? ticket.parts : [];
      ticket.parts = list.filter(Boolean).map((p) => {
        const part = out.parts.find((x) => x.id === p.partId) || null;
        return {
          partId: p.partId || '',
          name: p.name || (part ? part.name : 'Linh kiện đã xóa'),
          sku: p.sku || (part ? part.sku : ''),
          qty: Math.max(1, Number(p.qty) || 1),
          unitCost: Math.max(0, Number(p.unitCost) || (part ? Number(part.cost) || 0 : 0))
        };
      });
      const serviceList = Array.isArray(ticket.services) ? ticket.services : [];
      ticket.services = serviceList.filter(Boolean).map((s) => {
        const service = out.services.find((x) => x.id === s.serviceId) || null;
        return {
          serviceId: s.serviceId || '',
          name: s.name || (service ? service.name : 'Dịch vụ đã xóa'),
          qty: Math.max(1, Number(s.qty) || 1),
          unitPrice: Math.max(0, Number(s.unitPrice) || (service ? Number(service.price) || 0 : 0))
        };
      });
      return ticket;
    });
    return out;
  }

  function load() {
    if (state) return state;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        state = normalize(JSON.parse(raw));
        return state;
      }
    } catch (err) {
      console.warn('BảoHành Pro: không đọc được dữ liệu lưu.', err);
    }
    state = createSeed();
    save();
    return state;
  }

  function save() {
    if (!state) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('BảoHành Pro: không lưu được dữ liệu.', err);
    }
  }

  function get() {
    return state || load();
  }

  function reset() {
    state = createSeed();
    save();
    return state;
  }

  function replace(data) {
    state = normalize(data);
    save();
    return state;
  }

  function lastNumber(id) {
    const m = String(id || '').match(/(\d+)\s*$/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function nextId(kind) {
    const s = get();
    if (kind === 'ticket') {
      const max = s.tickets.reduce((m, t) => Math.max(m, lastNumber(t.id)), 1000);
      return `BH-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'customer') {
      const max = s.customers.reduce((m, c) => Math.max(m, lastNumber(c.id)), 0);
      return `KH-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'device') {
      const max = s.devices.reduce((m, d) => Math.max(m, lastNumber(d.id)), 0);
      return `TB-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'part') {
      const max = s.parts.reduce((m, p) => Math.max(m, lastNumber(p.id)), 0);
      return `LK-${String(max + 1).padStart(3, '0')}`;
    }
    if (kind === 'movement') {
      const max = (s.movements || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `MV-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'service') {
      const max = (s.services || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `DV-${String(max + 1).padStart(3, '0')}`;
    }
    if (kind === 'supplier') {
      const max = (s.suppliers || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `NCC-${String(max + 1).padStart(3, '0')}`;
    }
    if (kind === 'purchase') {
      const max = (s.purchases || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `PN-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'invoice') {
      const max = (s.invoices || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `HD-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'payment') {
      const max = (s.invoices || []).reduce((m, inv) => (inv.payments || []).reduce((n, p) => Math.max(n, lastNumber(p.id)), m), 0);
      return `TT-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'certificate') {
      const max = (s.certificates || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `GT-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'appointment') {
      const max = (s.appointments || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `LH-${String(max + 1).padStart(4, '0')}`;
    }
    if (kind === 'activity') {
      const max = (s.activity || []).reduce((m, x) => Math.max(m, lastNumber(x.id)), 0);
      return `NK-${String(max + 1).padStart(5, '0')}`;
    }
    return String(Date.now());
  }

  function customerById(id) {
    return get().customers.find((c) => c.id === id) || null;
  }
  function deviceById(id) {
    return get().devices.find((d) => d.id === id) || null;
  }
  function ticketById(id) {
    return get().tickets.find((t) => t.id === id) || null;
  }
  function partById(id) {
    return get().parts.find((p) => p.id === id) || null;
  }
  function devicesOf(customerId) {
    return get().devices.filter((d) => d.customerId === customerId);
  }
  function ticketsOf(customerId) {
    return get().tickets.filter((t) => t.customerId === customerId);
  }
  function movementsOf(partId) {
    return (get().movements || []).filter((m) => !partId || m.partId === partId);
  }
  function serviceById(id) {
    return (get().services || []).find((s) => s.id === id) || null;
  }
  function supplierById(id) {
    return (get().suppliers || []).find((s) => s.id === id) || null;
  }
  function purchaseById(id) {
    return (get().purchases || []).find((p) => p.id === id) || null;
  }
  function invoiceById(id) {
    return (get().invoices || []).find((i) => i.id === id) || null;
  }
  function invoiceOfTicket(ticketId) {
    return (get().invoices || []).find((i) => i.ticketId === ticketId) || null;
  }
  function certificateById(id) {
    return (get().certificates || []).find((c) => c.id === id) || null;
  }
  function certificatesOfTicket(ticketId) {
    return (get().certificates || []).filter((c) => c.ticketId === ticketId);
  }
  function appointmentById(id) {
    return (get().appointments || []).find((a) => a.id === id) || null;
  }
  function purchasesOfSupplier(supplierId) {
    return (get().purchases || []).filter((p) => !supplierId || p.supplierId === supplierId);
  }

  function warrantyOf(device) {
    if (!device) return { status: 'unknown', end: null, days: 0, label: '—' };
    const end = addMonths(device.purchaseDate, device.warrantyMonths);
    const days = end ? daysUntil(end) : 0;
    let status = 'active';
    let label = 'Còn bảo hành';
    if (days < 0) {
      status = 'expired';
      label = 'Hết bảo hành';
    } else if (days <= 30) {
      status = 'expiring';
      label = 'Sắp hết hạn';
    }
    return { status, end, days, label };
  }

  const Store = {
    KEY,
    STATUS,
    PRIORITY,
    CATEGORIES,
    PART_CATEGORIES,
    SERVICE_CATEGORIES,
    PAYMENT_METHODS,
    APPOINTMENT_TYPES,
    APPOINTMENT_STATUS,
    PURCHASE_STATUS,
    STAFF,
    load,
    save,
    get,
    reset,
    replace,
    nextId,
    customerById,
    deviceById,
    ticketById,
    partById,
    serviceById,
    supplierById,
    purchaseById,
    invoiceById,
    invoiceOfTicket,
    certificateById,
    certificatesOfTicket,
    appointmentById,
    purchasesOfSupplier,
    devicesOf,
    ticketsOf,
    movementsOf,
    warrantyOf,
    invoiceTotals,
    certificateStatus,
    createSeed,
    normalize,
    buildTimeline,
    mkMovement,
    mkService,
    mkSupplier,
    mkPurchaseItem,
    mkPurchase,
    mkPayment,
    mkInvoice,
    mkCertificate,
    mkAppointment,
    mkActivity
  };

  /* ------------------------------------------------------------
     Demo authentication
     ------------------------------------------------------------ */
  const DEMO = {
    username: 'admin',
    password: 'admin123',
    name: 'Nguyễn Minh Quân',
    role: 'Quản trị viên',
    initials: 'MQ'
  };

  const Auth = {
    DEMO,
    login(username, password, remember) {
      if (String(username || '').trim() !== DEMO.username || String(password || '') !== DEMO.password) {
        return null;
      }
      const session = { name: DEMO.name, role: DEMO.role, initials: DEMO.initials, at: Date.now() };
      try {
        if (remember) {
          localStorage.setItem(SESSION_KEY, JSON.stringify(session));
          sessionStorage.removeItem(SESSION_KEY);
        } else {
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
          localStorage.removeItem(SESSION_KEY);
        }
      } catch (err) {
        console.warn('BảoHành Pro: không lưu được phiên đăng nhập.', err);
      }
      return session;
    },
    current() {
      try {
        const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        return null;
      }
    },
    logout() {
      try {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
      } catch (err) {
        console.warn('BảoHành Pro: không xóa được phiên đăng nhập.', err);
      }
    }
  };

  window.BH = {
    Store,
    Utils,
    Auth,
    STATUS,
    PRIORITY,
    CATEGORIES,
    PART_CATEGORIES,
    SERVICE_CATEGORIES,
    PAYMENT_METHODS,
    APPOINTMENT_TYPES,
    APPOINTMENT_STATUS,
    PURCHASE_STATUS,
    STAFF
  };
})();

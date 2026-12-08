/* ============================================================
   BảoHành Pro — biểu đồ SVG tự dựng (không cần thư viện)
   ============================================================ */
(function () {
  'use strict';

  const U = window.BH.Utils;

  function niceMax(max) {
    if (!(max > 0)) return 10;
    const exp = Math.floor(Math.log10(max));
    const base = Math.pow(10, exp);
    const n = max / base;
    const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const step = steps.find((s) => n <= s) || 10;
    return step * base;
  }

  function barChart(el, opts) {
    if (!el) return;
    const o = opts || {};
    const labels = o.labels || [];
    const values = (o.values || []).map((v) => Number(v) || 0);
    const format = o.format || U.fmtCompact;
    const height = o.height || 240;
    const width = 720;
    const pad = { top: 26, right: 12, bottom: 34, left: 56 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const max = niceMax(Math.max.apply(null, values.concat([1])));
    const band = plotW / Math.max(labels.length, 1);
    const barW = Math.min(48, band * 0.52);
    const gridCount = 4;
    const parts = [];

    for (let i = 0; i <= gridCount; i += 1) {
      const y = pad.top + (plotH * i / gridCount);
      const val = max * (1 - i / gridCount);
      parts.push(`<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" ${i === gridCount ? '' : 'stroke-dasharray="3 4"'} />`);
      parts.push(`<text x="${pad.left - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--faint)" font-family="var(--font-sans)">${U.esc(format(val))}</text>`);
    }

    values.forEach((value, i) => {
      const h = value > 0 ? Math.max(4, (value / max) * plotH) : 0;
      const x = pad.left + (band * i) + ((band - barW) / 2);
      const y = pad.top + plotH - h;
      const cx = x + (barW / 2);
      const current = i === values.length - 1;
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="${current ? 'var(--chart-1)' : 'var(--chart-2)'}" opacity="${current ? '1' : '.82'}"><title>${U.esc(labels[i])}: ${U.esc(format(value))}</title></rect>`);
      if (h > 0) {
        parts.push(`<text x="${cx.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--muted)" font-family="var(--font-sans)">${U.esc(format(value))}</text>`);
      }
      parts.push(`<text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10.5" fill="var(--faint)" font-family="var(--font-sans)">${U.esc(labels[i])}</text>`);
    });

    const label = o.ariaLabel || 'Biểu đồ cột';
    el.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${U.esc(label)}" preserveAspectRatio="xMidYMid meet">${parts.join('')}</svg>`;
  }

  function donutChart(el, opts) {
    if (!el) return;
    const o = opts || {};
    const segments = (o.segments || []).map((s) => ({
      label: s.label,
      value: Number(s.value) || 0,
      color: s.color || 'var(--chart-1)'
    }));
    const size = o.size || 180;
    const thickness = o.thickness || 22;
    const total = segments.reduce((sum, s) => sum + s.value, 0);
    const radius = (size - thickness) / 2 - 4;
    const circumference = 2 * Math.PI * radius;
    const gap = segments.filter((s) => s.value > 0).length > 1 ? 3 : 0;
    let offset = 0;
    const rings = segments.map((segment) => {
      if (!segment.value || !total) return '';
      const len = (segment.value / total) * circumference;
      const dash = Math.max(len - gap, 0);
      const ring = `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="${segment.color}" stroke-width="${thickness}" stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${U.esc(segment.label)}: ${segment.value}</title></circle>`;
      offset += len;
      return ring;
    }).join('');

    const centerValue = o.centerValue != null ? o.centerValue : total;
    const centerLabel = o.centerLabel || 'Tổng';
    const center = total
      ? `<text x="${size / 2}" y="${(size / 2) - 4}" text-anchor="middle" dominant-baseline="middle" font-size="26" font-weight="700" fill="var(--ink)" font-family="var(--font-sans)">${U.esc(centerValue)}</text>
         <text x="${size / 2}" y="${(size / 2) + 19}" text-anchor="middle" font-size="9.5" letter-spacing=".08em" fill="var(--faint)" font-family="var(--font-sans)">${U.esc(String(centerLabel).toUpperCase())}</text>`
      : `<text x="${size / 2}" y="${size / 2}" text-anchor="middle" dominant-baseline="middle" font-size="12" fill="var(--faint)" font-family="var(--font-sans)">Chưa có dữ liệu</text>`;

    el.innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${U.esc(o.ariaLabel || 'Biểu đồ tròn')}">${rings}${center}</svg>`;
  }

  function hbar(el, opts) {
    if (!el) return;
    const o = opts || {};
    const items = o.items || [];
    const format = o.format || U.fmtNumber;
    const max = Math.max.apply(null, items.map((i) => Number(i.value) || 0).concat([1]));
    el.innerHTML = items.map((item) => {
      const value = Number(item.value) || 0;
      const pct = Math.max(value > 0 ? 3 : 0, Math.round((value / max) * 100));
      return `<div class="hbar">
        <div class="hbar__top"><span>${U.esc(item.label)}</span><strong>${U.esc(format(value))}</strong></div>
        <div class="hbar__track"><div class="hbar__fill" style="width:${pct}%;background:${item.color || 'var(--chart-1)'}"></div></div>
      </div>`;
    }).join('');
  }

  function sparkline(values, opts) {
    const o = opts || {};
    const vals = (values || []).map((v) => Number(v) || 0);
    if (vals.length < 2) return '';
    const width = o.width || 104;
    const height = o.height || 34;
    const color = o.color || 'var(--chart-1)';
    const max = Math.max.apply(null, vals);
    const min = Math.min.apply(null, vals.concat([0]));
    const range = (max - min) || 1;
    const step = width / (vals.length - 1);
    const points = vals.map((v, i) => {
      const x = i * step;
      const y = height - 4 - (((v - min) / range) * (height - 8));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const line = `M${points.join(' L')}`;
    const area = `${line} L${width},${height} L0,${height} Z`;
    return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">
      <path d="${area}" fill="${color}" opacity=".08" />
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>`;
  }

  window.BH.Charts = { barChart, donutChart, hbar, sparkline, niceMax };
})();

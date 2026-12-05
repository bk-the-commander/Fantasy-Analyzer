/* MFFL charts: small, dependency-free SVG builders.
   Design rules (from the dataviz method): one highlighted team in the accent (orange), every
   other team in recessive gray; thin marks; hairline grid; values never only
   in a tooltip (each chart card also has a table view). */
(function (root) {
  'use strict';

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
  const f2 = (x) => x.toFixed(2);
  const sign = (x, f = f1) => (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));

  function niceTicks(min, max, count = 4) {
    const span = max - min || 1;
    const step0 = span / count;
    const mag = 10 ** Math.floor(Math.log10(step0));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 0.5) || 10 * mag;
    const lo = Math.floor(min / step) * step;
    const hi = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return { lo, hi, ticks };
  }

  // A bar that is rounded (4px) at its data end and square at the baseline.
  function hbarPath(x0, x1, y, h, r = 4) {
    const w = x1 - x0;
    if (Math.abs(w) < 0.5) return '';
    const dir = w > 0 ? 1 : -1;
    const rr = Math.min(r, Math.abs(w), h / 2);
    const xe = x1;
    return `M${x0},${y}H${xe - dir * rr}Q${xe},${y} ${xe},${y + rr}V${y + h - rr}Q${xe},${y + h} ${xe - dir * rr},${y + h}H${x0}Z`;
  }

  // Relative luminance of a #rrggbb colour, 0..1.
  const lum = (hex) => {
    const n = parseInt(String(hex).replace('#', ''), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };

  const tip = (html) => `data-tip="${esc(html)}"`;

  /* Horizontal bars, one row per team. items: {id,label,emoji,value,text,tipHtml}
     opts: {highlight, diverging, width, fmt} */
  function hbars(items, opts) {
    const W = opts.width;
    const rowH = 30;
    const barH = 16;
    const labelW = Math.min(124, W * 0.36);
    const valueW = 52;
    const H = items.length * rowH + 8;
    const vals = items.map((d) => d.value);
    const min = opts.diverging ? Math.min(0, ...vals) : 0;
    const max = Math.max(0, ...vals);
    const plotL = labelW + 8;
    const plotR = W - valueW;
    const sx = (v) => plotL + ((v - min) / (max - min || 1)) * (plotR - plotL);
    const zero = sx(0);
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">`;
    s += `<line class="axis" x1="${zero}" x2="${zero}" y1="2" y2="${H - 4}"/>`;
    items.forEach((d, i) => {
      const y = i * rowH + 4;
      const by = y + (rowH - barH) / 2;
      const hl = opts.highlight === d.id;
      const cls = hl ? 'mark-hl' : opts.muted ? 'mark-mute' : 'mark';
      const p = hbarPath(zero, sx(d.value), by, barH);
      const neg = d.value < 0;
      const tx = neg ? sx(d.value) - 6 : sx(d.value) + 6;
      s += `<g class="row${hl ? ' is-hl' : ''}" ${tip(d.tipHtml || `<b>${esc(d.label)}</b> ${esc(d.text)}`)} tabindex="0">`;
      s += `<rect class="hit" x="0" y="${y}" width="${W}" height="${rowH}"/>`;
      s += `<text class="lbl${hl ? ' lbl-hl' : ''}" x="${labelW}" y="${y + rowH / 2}" text-anchor="end" dominant-baseline="central">${esc(d.emoji || '')} ${esc(d.label)}</text>`;
      if (p) s += `<path class="${cls}" d="${p}"/>`;
      if (opts.diverging && neg) {
        // Negative values: number goes to the left of the bar end if there is room, else inside the plot right of zero.
        const room = sx(d.value) - plotL;
        if (room > 44) s += `<text class="val" x="${tx}" y="${y + rowH / 2}" text-anchor="end" dominant-baseline="central">${esc(d.text)}</text>`;
        else s += `<text class="val" x="${zero + 6}" y="${y + rowH / 2}" dominant-baseline="central">${esc(d.text)}</text>`;
      } else {
        s += `<text class="val" x="${tx}" y="${y + rowH / 2}" dominant-baseline="central">${esc(d.text)}</text>`;
      }
      s += `</g>`;
    });
    return s + `</svg>`;
  }

  /* Multi-line chart over weeks. series: {id,label,values[]} ; ref: {label, values[]} */
  function lines(series, opts) {
    const W = opts.width;
    const H = opts.height || 240;
    const m = { t: 14, r: 14, b: 28, l: 38 };
    const weeks = opts.weeks;
    const all = series.flatMap((s) => s.values).concat(opts.ref ? opts.ref.values : []);
    const { lo, hi, ticks } = niceTicks(Math.min(...all), Math.max(...all), 4);
    const x = (i) => m.l + (i / (weeks.length - 1 || 1)) * (W - m.l - m.r);
    const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">`;
    ticks.forEach((t) => {
      s += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/>`;
      s += `<text class="tick" x="${m.l - 6}" y="${y(t)}" text-anchor="end" dominant-baseline="central">${opts.invert ? '' : t}</text>`;
    });
    weeks.forEach((w, i) => {
      if (weeks.length <= 14 || i % 2 === 0)
        s += `<text class="tick" x="${x(i)}" y="${H - 8}" text-anchor="middle">${opts.xPrefix || ''}${w}</text>`;
    });
    const path = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const hlId = opts.highlight;
    series.filter((d) => d.id !== hlId).forEach((d) => (s += `<path class="line-mute" d="${path(d.values)}"/>`));
    if (opts.ref) s += `<path class="line-ref" d="${path(opts.ref.values)}"/>`;
    const hl = series.find((d) => d.id === hlId);
    if (hl) {
      s += `<path class="line-hl" d="${path(hl.values)}"/>`;
      hl.values.forEach((v, i) => (s += `<circle class="dot-hl" cx="${x(i)}" cy="${y(v)}" r="4"/>`));
    }
    // Hover bands: one per week.
    const bw = (W - m.l - m.r) / Math.max(1, weeks.length - 1);
    weeks.forEach((w, i) => {
      s += `<rect class="band" x="${x(i) - bw / 2}" y="${m.t}" width="${bw}" height="${H - m.t - m.b}" ${tip(opts.bandTip(i))} tabindex="-1"/>`;
    });
    return s + `</svg>`;
  }

  /* Heatmap: rows = teams, cols = weeks. cells[r][c] = {v, tipHtml} ; colour from the accent ramp. */
  function heatmap(rows, weeks, opts) {
    const W = opts.width;
    const labelW = Math.min(104, W * 0.3);
    const cw = (W - labelW - 4) / weeks.length;
    const ch = 24;
    const H = rows.length * ch + 22;
    const vals = rows.flatMap((r) => r.cells.map((c) => c.v));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const ramp = opts.ramp; // array of hex, light->dark (light mode) or dark->light (dark mode)
    const color = (v) => {
      const t = (v - min) / (max - min || 1);
      const i = Math.min(ramp.length - 1, Math.floor(t * ramp.length));
      return { fill: ramp[i], i };
    };
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">`;
    rows.forEach((r, ri) => {
      const y = ri * ch;
      const hl = opts.highlight === r.id;
      s += `<text class="lbl${hl ? ' lbl-hl' : ''}" x="${labelW - 6}" y="${y + ch / 2}" text-anchor="end" dominant-baseline="central">${esc(r.emoji)} ${esc(r.label)}</text>`;
      r.cells.forEach((c, ci) => {
        const x = labelW + ci * cw;
        const { fill } = color(c.v);
        s += `<rect class="cell${c.win ? '' : ' cell-l'}" x="${x + 1}" y="${y + 1}" width="${cw - 2}" height="${ch - 2}" rx="3" fill="${fill}" ${tip(c.tipHtml)}/>`;
        if (!c.win) s += `<circle class="loss-dot" cx="${x + cw / 2}" cy="${y + ch / 2}" r="2.4" fill="${lum(fill) > 0.45 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.85)'}"/>`;
      });
      if (hl) s += `<rect class="row-ring" x="${labelW}" y="${y}" width="${W - labelW - 4}" height="${ch}" rx="4"/>`;
    });
    weeks.forEach((w, ci) => {
      s += `<text class="tick" x="${labelW + ci * cw + cw / 2}" y="${H - 6}" text-anchor="middle">${w}</text>`;
    });
    return s + `</svg>`;
  }

  /* Scatter with direct labels: points {id,label,x,y,tipHtml} */
  function scatter(points, opts) {
    const W = opts.width;
    const H = opts.height || 300;
    const m = { t: 16, r: 18, b: 40, l: 60 };
    const xs = niceTicks(Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x)), 4);
    const ys = niceTicks(Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y)), 4);
    const sx = (v) => m.l + ((v - xs.lo) / (xs.hi - xs.lo)) * (W - m.l - m.r);
    const sy = (v) => m.t + (1 - (v - ys.lo) / (ys.hi - ys.lo)) * (H - m.t - m.b);
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">`;
    ys.ticks.forEach((t) => {
      s += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${sy(t)}" y2="${sy(t)}"/>`;
      s += `<text class="tick" x="${m.l - 6}" y="${sy(t)}" text-anchor="end" dominant-baseline="central">${t.toLocaleString()}</text>`;
    });
    xs.ticks.forEach((t) => {
      s += `<line class="grid" x1="${sx(t)}" x2="${sx(t)}" y1="${m.t}" y2="${H - m.b}"/>`;
      s += `<text class="tick" x="${sx(t)}" y="${H - m.b + 14}" text-anchor="middle">${t.toLocaleString()}</text>`;
    });
    if (opts.meanX) s += `<line class="axis" x1="${sx(opts.meanX)}" x2="${sx(opts.meanX)}" y1="${m.t}" y2="${H - m.b}"/>`;
    if (opts.meanY) s += `<line class="axis" x1="${m.l}" x2="${W - m.r}" y1="${sy(opts.meanY)}" y2="${sy(opts.meanY)}"/>`;
    s += `<text class="axis-title" x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle">${esc(opts.xTitle)}</text>`;
    s += `<text class="axis-title" transform="translate(10 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">${esc(opts.yTitle)}</text>`;
    if (opts.quadrants)
      opts.quadrants.forEach((q) => {
        const qx = q.x === 'r' ? W - m.r - 4 : m.l + 4;
        const qy = q.y === 't' ? m.t + 10 : H - m.b - 6;
        s += `<text class="quad" x="${qx}" y="${qy}" text-anchor="${q.x === 'r' ? 'end' : 'start'}">${esc(q.text)}</text>`;
      });
    // Labels: place right of dot; nudge to avoid vertical collisions.
    const placed = [];
    const sorted = [...points].sort((a, b) => sy(a.y) - sy(b.y));
    sorted.forEach((p) => {
      const px = sx(p.x);
      let py = sy(p.y);
      const right = px < W - 90;
      let ly = py;
      for (let k = 0; k < 6; k++) {
        const clash = placed.find((q) => Math.abs(q.y - ly) < 12 && Math.abs(q.x - px) < 80 && q.right === right);
        if (!clash) break;
        ly = clash.y + 12;
      }
      placed.push({ x: px, y: ly, right });
      p._lx = right ? px + 8 : px - 8;
      p._ly = ly;
      p._anchor = right ? 'start' : 'end';
    });
    points.forEach((p) => {
      const hl = p.id === opts.highlight;
      s += `<g ${tip(p.tipHtml)} tabindex="0" class="pt${hl ? ' is-hl' : ''}">`;
      s += `<circle class="hit" cx="${sx(p.x)}" cy="${sy(p.y)}" r="14"/>`;
      s += `<circle class="${hl ? 'dot-hl' : 'dot'}" cx="${sx(p.x)}" cy="${sy(p.y)}" r="${hl ? 6 : 5}"/>`;
      s += `<text class="lbl-sm${hl ? ' lbl-hl' : ''}" x="${p._lx}" y="${p._ly}" text-anchor="${p._anchor}" dominant-baseline="central">${esc(p.label)}</text>`;
      s += `</g>`;
    });
    return s + `</svg>`;
  }

  /* Range strip: each row min..max with a dot at the average. */
  function ranges(items, opts) {
    const W = opts.width;
    const rowH = 28;
    const labelW = Math.min(124, W * 0.36);
    const H = items.length * rowH + 26;
    const { lo, hi, ticks } = niceTicks(Math.min(...items.map((d) => d.min)), Math.max(...items.map((d) => d.max)), 4);
    const sx = (v) => labelW + 8 + ((v - lo) / (hi - lo)) * (W - labelW - 22);
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">`;
    ticks.forEach((t) => {
      s += `<line class="grid" x1="${sx(t)}" x2="${sx(t)}" y1="0" y2="${H - 22}"/>`;
      s += `<text class="tick" x="${sx(t)}" y="${H - 6}" text-anchor="middle">${t}</text>`;
    });
    items.forEach((d, i) => {
      const y = i * rowH + rowH / 2;
      const hl = d.id === opts.highlight;
      s += `<g ${tip(d.tipHtml)} tabindex="0" class="row${hl ? ' is-hl' : ''}">`;
      s += `<rect class="hit" x="0" y="${y - rowH / 2}" width="${W}" height="${rowH}"/>`;
      s += `<text class="lbl${hl ? ' lbl-hl' : ''}" x="${labelW}" y="${y}" text-anchor="end" dominant-baseline="central">${esc(d.emoji)} ${esc(d.label)}</text>`;
      s += `<line class="${hl ? 'range-hl' : 'range'}" x1="${sx(d.min)}" x2="${sx(d.max)}" y1="${y}" y2="${y}"/>`;
      s += `<circle class="${hl ? 'dot-hl' : 'dot'}" cx="${sx(d.avg)}" cy="${y}" r="5"/>`;
      s += `</g>`;
    });
    return s + `</svg>`;
  }

  /* Slope chart: left rank -> right rank. */
  function slope(items, opts) {
    const W = opts.width;
    const rowH = 26;
    const H = items.length * rowH + 30;
    const colW = Math.min(120, W * 0.34);
    const xl = colW;
    const xr = W - colW;
    const y = (r) => 26 + (r - 1) * rowH + rowH / 2;
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">`;
    s += `<text class="axis-title" x="${xl - 8}" y="12" text-anchor="end">${esc(opts.leftTitle)}</text>`;
    s += `<text class="axis-title" x="${xr + 8}" y="12">${esc(opts.rightTitle)}</text>`;
    const ordered = [...items].sort((a, b) => (a.id === opts.highlight) - (b.id === opts.highlight));
    ordered.forEach((d) => {
      const hl = d.id === opts.highlight;
      const big = Math.abs(d.left - d.right) >= 4;
      s += `<g ${tip(d.tipHtml)} tabindex="0" class="row${hl ? ' is-hl' : ''}">`;
      s += `<line class="${hl ? 'slope-hl' : big ? 'slope-big' : 'slope'}" x1="${xl}" y1="${y(d.left)}" x2="${xr}" y2="${y(d.right)}"/>`;
      s += `<circle class="${hl ? 'dot-hl' : 'dot'}" cx="${xl}" cy="${y(d.left)}" r="4"/><circle class="${hl ? 'dot-hl' : 'dot'}" cx="${xr}" cy="${y(d.right)}" r="4"/>`;
      s += `<text class="lbl-sm${hl ? ' lbl-hl' : ''}" x="${xl - 8}" y="${y(d.left)}" text-anchor="end" dominant-baseline="central">${d.left}. ${esc(d.label)}</text>`;
      s += `<text class="lbl-sm${hl ? ' lbl-hl' : ''}" x="${xr + 8}" y="${y(d.right)}" dominant-baseline="central">${d.right}. ${esc(d.label)}</text>`;
      s += `</g>`;
    });
    return s + `</svg>`;
  }

  /* Tiny sparkline for cards. */
  function spark(values, opts = {}) {
    const W = opts.width || 96;
    const H = opts.height || 28;
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const x = (i) => 2 + (i / (values.length - 1)) * (W - 6);
    const y = (v) => 3 + (1 - (v - lo) / (hi - lo || 1)) * (H - 6);
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const n = values.length - 1;
    return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="spark-line" d="${d}"/><circle class="dot-hl" cx="${x(n)}" cy="${y(values[n])}" r="3"/></svg>`;
  }

  root.MFFLCharts = { hbars, lines, heatmap, scatter, ranges, slope, spark, esc, f1, f2, sign };
})(window);

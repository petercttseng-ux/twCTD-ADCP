/* 水平分布圖：Leaflet + 自繪 canvas 格網與流向箭矢 */
(function (global) {
  'use strict';
  const C = global.Core;
  const CELL = 0.25, HALF = CELL / 2;

  const M = {
    map: null, layer: null, legendCtl: null, marker: null,
    state: {
      kind: 'ctd',            // ctd | adcp | idx_ctd | idx_adcp
      variable: 't',
      period: 0,
      level: 0,
      ramp: 'thermal',
      auto: true, vmin: null, vmax: null,
      arrows: true,
      base: 0,
      selected: null
    },
    cells: []                 // 目前繪製的 {lon,lat,val,u,v,rowIdx}
  };

  /* --------- 自繪格網圖層 --------- */
  const BASEMAPS = [
    { zh: '衛星影像', urls: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], attr: 'Esri World Imagery © Esri, Earthstar Geographics, TerraColor, GIS User Community' },
    { zh: 'Esri 海洋底圖', urls: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
      'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}'],
      attr: 'Esri Ocean Basemap' },
    { zh: 'OpenStreetMap', urls: ['https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attr: '&copy; OpenStreetMap 貢獻者' },
    { zh: '無底圖（純資料）', urls: [], attr: '' }
  ];

  function setBasemap(i) {
    (M.baseLayers || []).forEach(l => M.map.removeLayer(l));
    M.baseLayers = BASEMAPS[i].urls.map((u, k) =>
      L.tileLayer(u, { attribution: k === 0 ? BASEMAPS[i].attr : '', maxZoom: 11, opacity: k === 0 ? .95 : .8 })
        .addTo(M.map));
    (M.baseLayers || []).forEach(l => l.bringToBack());
  }

  const GridCanvas = L.Layer.extend({
    onAdd(map) {
      this._map = map;
      const c = this._canvas = L.DomUtil.create('canvas');
      c.style.position = 'absolute';
      c.style.pointerEvents = 'none';
      map.getPanes().overlayPane.appendChild(c);
      map.on('move zoom viewreset resize zoomend moveend', this._reset, this);
      this._reset();
    },
    onRemove(map) {
      map.off('move zoom viewreset resize zoomend moveend', this._reset, this);
      L.DomUtil.remove(this._canvas);
    },
    _reset() {
      const map = this._map, size = map.getSize(), c = this._canvas;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== size.x * dpr || c.height !== size.y * dpr) {
        c.width = size.x * dpr; c.height = size.y * dpr;
        c.style.width = size.x + 'px'; c.style.height = size.y + 'px';
      }
      L.DomUtil.setPosition(c, map.containerPointToLayerPoint([0, 0]));
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);
      draw(ctx, map);
    },
    redraw() { if (this._map) this._reset(); }
  });

  function draw(ctx, map) {
    const st = M.state, cells = M.cells;
    if (!cells.length) return;
    const [vmin, vmax] = currentRange();
    const span = (vmax - vmin) || 1;
    const p0 = map.latLngToContainerPoint([0 + HALF, 0]);
    const p1 = map.latLngToContainerPoint([0 - HALF, CELL]);
    const w = Math.max(1.2, Math.abs(p1.x - p0.x)), h = Math.max(1.2, Math.abs(p1.y - p0.y));
    const bounds = map.getBounds();

    for (const cl of cells) {
      if (!isFinite(cl.val)) continue;
      if (cl.lat < bounds.getSouth() - CELL || cl.lat > bounds.getNorth() + CELL ||
        cl.lon < bounds.getWest() - CELL || cl.lon > bounds.getEast() + CELL) continue;
      const p = map.latLngToContainerPoint([cl.lat, cl.lon]);
      const rgb = C.rampColor(st.ramp, (cl.val - vmin) / span);
      if (!rgb) continue;
      ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.88)';
      ctx.fillRect(p.x - w / 2, p.y - h / 2, w + .6, h + .6);
    }

    if (st.arrows && (st.kind === 'adcp')) {
      const scale = 32; // CSS pixels per m/s
      const step = w < 7 ? 2 : 1;
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = C.isDark() ? 'rgba(255,255,255,.82)' : 'rgba(15,25,35,.78)';
      let k = 0;
      for (const cl of cells) {
        if (!isFinite(cl.u) || !isFinite(cl.v)) continue;
        if (step > 1 && (Math.round(cl.lon / CELL) + Math.round(cl.lat / CELL)) % step) continue;
        if (!bounds.contains([cl.lat, cl.lon])) continue;
        const sp = Math.hypot(cl.u, cl.v);
        const p = map.latLngToContainerPoint([cl.lat, cl.lon]);
        if (!sp) { ctx.beginPath(); ctx.arc(p.x,p.y,1.2,0,2*Math.PI); ctx.stroke(); continue; }
        const len = scale * sp;
        const dx = cl.u / sp * len, dy = -cl.v / sp * len;
        arrow(ctx, p.x - dx / 2, p.y - dy / 2, p.x + dx / 2, p.y + dy / 2);
        k++;
      }
    }

    if (M.state.selected) {
      const s = M.state.selected;
      const p = map.latLngToContainerPoint([s.lat, s.lon]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = C.isDark() ? '#ffffff' : '#0e1b26';
      ctx.strokeRect(p.x - w / 2 - 1, p.y - h / 2 - 1, w + 2, h + 2);
    }
  }

  function arrow(ctx, x0, y0, x1, y1) {
    const a = Math.atan2(y1 - y0, x1 - x0), hl = Math.min(5.2, Math.hypot(x1-x0,y1-y0)*0.55);
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - hl * Math.cos(a - .31), y1 - hl * Math.sin(a - .31));
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - hl * Math.cos(a + .31), y1 - hl * Math.sin(a + .31));
    ctx.stroke();
  }

  /* --------- 變數定義 --------- */
  function varList() {
    const st = M.state;
    if (st.kind === 'ctd') return [
      { v: 't', zh: '水溫', unit: '°C', ramp: 'thermal' },
      { v: 's', zh: '鹽度', unit: 'psu', ramp: 'haline' },
      { v: 'sig', zh: '密度 σt', unit: 'kg/m³', ramp: 'dense' },
      { v: 't_sd', zh: '水溫變異度（標準差）', unit: '°C', ramp: 'amp' },
      { v: 's_sd', zh: '鹽度變異度（標準差）', unit: 'psu', ramp: 'amp' },
      { v: 'sig_sd', zh: 'σt 變異度（標準差）', unit: 'kg/m³', ramp: 'amp' }
    ];
    if (st.kind === 'adcp') return [
      { v: 'spd', zh: '流速大小', unit: 'm/s', ramp: 'speed' },
      { v: 'u', zh: '東向流速 u', unit: 'm/s', ramp: 'diverge' },
      { v: 'v', zh: '北向流速 v', unit: 'm/s', ramp: 'diverge' },
      { v: 'ekei', zh: '瞬時渦動能 ½(u′²+v′²)', unit: 'cm²/s²', ramp: 'turbo' },
      { v: 'u_sd', zh: 'u 標準差', unit: 'm/s', ramp: 'amp' },
      { v: 'v_sd', zh: 'v 標準差', unit: 'm/s', ramp: 'amp' }
    ];
    const src = st.kind === 'idx_ctd' ? C.S.derived.ctd : C.S.derived.adcp;
    const RAMP = {
      sst: 'thermal', sss: 'haline', mld: 'amp', ild: 'amp', blt: 'diverge',
      thermo_d: 'amp', thermo_g: 'turbo', d20: 'amp', d26: 'amp',
      ohc100: 'thermal', tchp: 'thermal', smax_v: 'haline', smin_v: 'haline',
      smax_d: 'amp', smin_d: 'amp', n2max: 'turbo', bottom_p: 'amp',
      spd20: 'speed', spd100: 'speed', spd500: 'speed', dir20: 'turbo',
      u100: 'diverge', v100: 'diverge', eke: 'turbo', persist: 'speed',
      shear: 'turbo', zmax: 'amp'
    };
    return src.fields.map(f => ({ v: f.name, zh: f.zh, unit: f.unit, ramp: RAMP[f.name] || 'turbo' }));
  }
  const varInfo = () => varList().find(x => x.v === M.state.variable) || varList()[0];

  /* --------- 取值 --------- */
  function rawValue(t, i, v) {
    if (v === 'spd') return Math.hypot(t.cols.u[i], t.cols.v[i]);
    if (v === 'ekei') return 0.5 * (t.cols.u_sd[i] ** 2 + t.cols.v_sd[i] ** 2) * 1e4;
    return t.cols[v][i];
  }

  async function buildCells() {
    const st = M.state;
    M.cells = [];
    if (st.kind === 'ctd' || st.kind === 'adcp') {
      const t = await C.loadTile(st.kind, st.period);
      st.level = C.nearestLevel(t.levels, st.level);
      const idx = t.byLevel.get(st.level) || [];
      for (const i of idx) {
        M.cells.push({
          lon: t.cols.lon[i], lat: t.cols.lat[i], row: i,
          val: rawValue(t, i, st.variable),
          u: st.kind === 'adcp' ? t.cols.u[i] : NaN,
          v: st.kind === 'adcp' ? t.cols.v[i] : NaN
        });
      }
    } else {
      const src = st.kind === 'idx_ctd' ? C.S.derived.ctd : C.S.derived.adcp;
      const d = src.data, n = src.n, col = d[st.variable];
      for (let i = 0; i < n; i++) {
        if (d.period[i] !== st.period) continue;
        const val = col ? col[i] : null;
        if (val == null) continue;
        M.cells.push({ lon: d.lon[i], lat: d.lat[i], row: i, val, u: NaN, v: NaN });
      }
    }
  }

  function currentRange() {
    const st = M.state;
    if (!st.auto && isFinite(st.vmin) && isFinite(st.vmax) && st.vmax > st.vmin) return [st.vmin, st.vmax];
    const vals = M.cells.map(c => c.val);
    let [a, b] = C.robustRange(vals);
    if (varInfo().ramp === 'diverge') { const m = Math.max(Math.abs(a), Math.abs(b)); a = -m; b = m; }
    return [a, b];
  }

  /* --------- 介面 --------- */
  function toolbarHTML() {
    const st = M.state;
    const periods = C.S.manifest.periods;
    const vl = varList();
    const kinds = [['ctd', 'CTD 溫鹽密度'], ['adcp', 'SADCP 流場'], ['idx_ctd', '衍生指標（水文）'], ['idx_adcp', '衍生指標（流場）']];
    const levels = levelOptions();
    return `
    <div class="toolbar">
      <label class="fld">圖層類別
        <select id="m-kind">${kinds.map(k => `<option value="${k[0]}"${st.kind === k[0] ? ' selected' : ''}>${k[1]}</option>`).join('')}</select>
      </label>
      <label class="fld">變數
        <select id="m-var">${vl.map(v => `<option value="${v.v}"${st.variable === v.v ? ' selected' : ''}>${v.zh}${v.unit && v.unit !== '—' ? '（' + v.unit + '）' : ''}</option>`).join('')}</select>
      </label>
      <label class="fld">時段
        <select id="m-per">${periods.map(p => `<option value="${p.id}"${st.period === p.id ? ' selected' : ''}>${p.zh}</option>`).join('')}</select>
      </label>
      ${levels ? `<label class="fld">深度層
        <select id="m-lev">${levels}</select></label>` : ''}
      <div class="sep"></div>
      <label class="fld">色階
        <select id="m-ramp">${Object.keys(C.RAMPS).map(r => `<option value="${r}"${st.ramp === r ? ' selected' : ''}>${C.RAMP_LABEL[r]}</option>`).join('')}</select>
      </label>
      <label class="fld">數值範圍
        <span style="display:flex;gap:4px;align-items:center">
          <input type="number" id="m-min" step="any" style="width:82px" placeholder="自動" value="${st.auto ? '' : st.vmin}">
          <span class="muted">–</span>
          <input type="number" id="m-max" step="any" style="width:82px" placeholder="自動" value="${st.auto ? '' : st.vmax}">
          <button class="btn" id="m-auto" title="回到自動範圍">自動</button>
        </span>
      </label>
      ${st.kind === 'adcp' ? `<label class="fld">流向箭矢
        <span><button class="chip" id="m-arrow" aria-pressed="${st.arrows}">${st.arrows ? '顯示中' : '已隱藏'}</button></span></label>` : ''}
      <div class="sep"></div>
      <label class="fld">底圖
        <select id="m-base">${BASEMAPS.map((b, i) => `<option value="${i}"${st.base === i ? ' selected' : ''}>${b.zh}</option>`).join('')}</select></label>
      <label class="fld">&nbsp;<button class="btn" id="m-csv">匯出目前圖層 CSV</button></label>
    </div>`;
  }

  function levelOptions() {
    const st = M.state;
    if (st.kind !== 'ctd' && st.kind !== 'adcp') return '';
    const t = C.S.tiles[st.kind + ':' + st.period];
    const levels = t ? t.levels : (C.S.manifest.datasets[st.kind].levels);
    const unit = st.kind === 'ctd' ? 'db' : 'm';
    return levels.map(l => `<option value="${l}"${l === st.level ? ' selected' : ''}>${l} ${unit}</option>`).join('');
  }

  function legendHTML() {
    const vi = varInfo(), [a, b] = currentRange();
    const mid = (a + b) / 2;
    const nd = Math.abs(b - a) < 2 ? 3 : (Math.abs(b - a) < 20 ? 2 : 0);
    return `<div class="legend">
      <div style="font-weight:700">${vi.zh}${vi.unit && vi.unit !== '—' ? '（' + vi.unit + '）' : ''}</div>
      <div class="bar" style="background:${C.rampCSS(M.state.ramp)}"></div>
      <div class="ticks"><span>${C.fmt(a, nd)}</span><span>${C.fmt(mid, nd)}</span><span>${C.fmt(b, nd)}</span></div>
      ${M.state.kind==="adcp" && M.state.arrows ? `<div><svg width="36" height="12" style="display:inline-block;width:36px;vertical-align:middle"><path d="M2 6H34l-5 -1.6M34 6l-5 1.6" fill="none" stroke="currentColor"/></svg> 1.0 m/s · 箭長與流速成正比</div>` : ""}
      <div class="muted" style="margin-top:3px">格點數 ${M.cells.filter(c => isFinite(c.val)).length.toLocaleString()}　解析度 0.25°</div>
    </div>`;
  }

  /* --------- 側欄：點選格點資訊 --------- */
  async function selectCell(lat, lon) {
    const glon = Math.round(lon / CELL) * CELL, glat = Math.round(lat / CELL) * CELL;
    let best = null, bd = Infinity;
    for (const c of M.cells) {
      const d = Math.abs(c.lon - glon) + Math.abs(c.lat - glat);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best || bd > CELL * 1.6) return;
    M.state.selected = { lon: best.lon, lat: best.lat };
    M.layer.redraw();
    await renderSide();
  }

  async function renderSide() {
    const el = document.getElementById('m-side');
    const sel = M.state.selected;
    if (!sel) {
      el.innerHTML = `<div class="card"><h3>格點資訊</h3><p class="muted small">在地圖上點選任一 0.25° 格點，即可檢視該點的完整垂直剖面與衍生指標。</p></div>`;
      return;
    }
    const key = C.cellKey(sel.lon, sel.lat);
    const [ct, at] = await Promise.all([
      C.loadTile('ctd', M.state.period).catch(() => null),
      C.loadTile('adcp', M.state.period).catch(() => null)
    ]);
    const cRows = ct && ct.byCell.get(key) || [];
    const aRows = at && at.byCell.get(key) || [];
    const di = derivedAt(sel.lon, sel.lat, M.state.period);

    let html = `<div class="card"><h3 style="margin-bottom:2px">格點 ${sel.lat.toFixed(2)}°N, ${sel.lon.toFixed(2)}°E</h3>
      <div class="muted small" style="margin-bottom:10px">${C.S.manifest.periods.find(p => p.id === M.state.period).zh}
      ${di.region ? '・' + regionName(di.region) : ''}</div>`;

    if (cRows.length) {
      const i0 = cRows[0];
      html += `<h4>水文（CTD，${cRows.length} 層，最深 ${ct.cols.p[cRows[cRows.length - 1]]} db）</h4>
      <dl class="kv">
        <dt>表層水溫</dt><dd>${C.fmt(ct.cols.t[i0], 2)} °C</dd>
        <dt>表層鹽度</dt><dd>${C.fmt(ct.cols.s[i0], 3)} psu</dd>
        <dt>表層 σt</dt><dd>${C.fmt(ct.cols.sig[i0], 3)}</dd>
        ${idxRow(di, 'mld', '混合層深度', 'm', 1)}
        ${idxRow(di, 'thermo_d', '溫躍層深度', 'm', 1)}
        ${idxRow(di, 'thermo_g', '溫躍層強度', '°C/m', 4)}
        ${idxRow(di, 'd20', 'D20', 'm', 1)}
        ${idxRow(di, 'ohc100', '0–100 m 熱含量', '10⁹ J/m²', 2)}
      </dl>
      <div id="m-mini-ctd" class="chart short" style="height:230px;margin-top:6px"></div>`;
    }
    if (aRows.length) {
      const i0 = aRows[0];
      const sp = Math.hypot(at.cols.u[i0], at.cols.v[i0]);
      const dir = (Math.atan2(at.cols.u[i0], at.cols.v[i0]) * 180 / Math.PI + 360) % 360;
      html += `<h4 style="margin-top:12px">流場（SADCP，${aRows.length} 層，最深 ${at.cols.z[aRows[aRows.length - 1]]} m）</h4>
      <dl class="kv">
        <dt>${at.cols.z[i0]} m 流速</dt><dd>${C.fmt(sp, 3)} m/s</dd>
        <dt>${at.cols.z[i0]} m 流向</dt><dd>${C.fmt(dir, 1)}° (往)</dd>
        ${idxRow(di, 'spd100', '0–100 m 平均流速', 'm/s', 3)}
        ${idxRow(di, 'v100', '0–100 m 北向流', 'm/s', 3)}
        ${idxRow(di, 'eke', 'EKE', 'cm²/s²', 1)}
        ${idxRow(di, 'persist', '流向恆定度', '', 3)}
      </dl>
      <div id="m-mini-adcp" class="chart short" style="height:230px;margin-top:6px"></div>`;
    }
    if (!cRows.length && !aRows.length) html += `<p class="muted small">此格點於本時段無剖面資料。</p>`;
    html += `<div style="display:flex;gap:8px;margin-top:12px">
      <button class="btn primary" id="m-goprof">在垂直剖面分析</button>
      <button class="btn" id="m-copy">複製座標</button></div></div>`;
    el.innerHTML = html;

    if (cRows.length) miniProfile('m-mini-ctd', ct.cols.p, cRows, [
      { arr: ct.cols.t, name: '水溫 (°C)', color: C.seriesColor(1) },
      { arr: ct.cols.s, name: '鹽度 (psu)', color: C.seriesColor(0), axis: 1 }
    ]);
    if (aRows.length) miniProfile('m-mini-adcp', at.cols.z, aRows, [
      { arr: aRows.map(i => Math.hypot(at.cols.u[i], at.cols.v[i])), name: '流速 (m/s)', color: C.seriesColor(2), direct: true }
    ]);

    document.getElementById('m-goprof').onclick = () => {
      global.Profile.setPoint(sel.lon, sel.lat);
      global.App.go('profile');
    };
    document.getElementById('m-copy').onclick = e => {
      navigator.clipboard.writeText(`${sel.lat.toFixed(2)}, ${sel.lon.toFixed(2)}`);
      e.target.textContent = '已複製';
      setTimeout(() => e.target.textContent = '複製座標', 1400);
    };
  }

  function miniProfile(id, zArr, rows, series) {
    const c = C.chart(id); if (!c) return;
    const B = C.chartBase();
    const zs = rows.map(i => zArr[i]);
    const multi = series.length > 1;
    c.setOption({
      ...B, grid: { left: 50, right: 16, top: multi ? 30 : 14, bottom: 42 },
      legend: multi
        ? { ...B.legend, top: 0, itemGap: 12, textStyle: { ...B.legend.textStyle, fontSize: 11 } }
        : { show: false },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'cross' } },
      xAxis: [
        { ...B.axisCommon, type: 'value', scale: true, position: 'bottom', name: series[0].name, nameLocation: 'middle', nameGap: 24 },
        { ...B.axisCommon, type: 'value', scale: true, position: 'top', splitLine: { show: false }, name: multi ? series[1].name : '', nameLocation: 'middle', nameGap: 22 }
      ],
      yAxis: { ...B.axisCommon, type: 'value', inverse: true, name: '深度 (m)', nameLocation: 'middle', nameGap: 36 },
      series: series.map((s, k) => ({
        name: s.name, type: 'line', symbol: 'none', smooth: false,
        lineStyle: { width: 2, color: s.color }, itemStyle: { color: s.color },
        xAxisIndex: s.axis || 0,
        data: rows.map((i, j) => [Array.isArray(s.arr) ? s.arr[j] : s.arr[i], zs[j]])
      }))
    }, true);
  }

  function idxRow(di, key, label, unit, nd) {
    if (!di || di[key] == null) return '';
    return `<dt>${label}</dt><dd>${C.fmt(di[key], nd)}${unit ? ' ' + unit : ''}</dd>`;
  }

  function derivedAt(lon, lat, period) {
    const out = {};
    for (const src of [C.S.derived.ctd, C.S.derived.adcp]) {
      if (!src) continue;
      const d = src.data;
      for (let i = 0; i < src.n; i++) {
        if (d.period[i] !== period) continue;
        if (Math.abs(d.lon[i] - lon) > 0.01 || Math.abs(d.lat[i] - lat) > 0.01) continue;
        out.region = out.region || d.region[i];
        for (const f of src.fields) out[f.name] = d[f.name][i];
        break;
      }
    }
    return out;
  }
  const regionName = code => {
    const r = (C.S.stats.meta.regions || []).find(x => x.code === code);
    return r ? r.zh : code;
  };

  /* --------- 主渲染 --------- */
  async function render() {
    const host = document.getElementById('view-map');
    if (!host.dataset.built) {
      host.innerHTML = `<div id="m-tools"></div>
        <div class="map-layout"><div><div id="map"></div>
          <div class="small muted" style="margin-top:6px">底圖 © OpenStreetMap 貢獻者／Esri Ocean Basemap。色塊為 0.25° 網格氣候平均值；點選格點檢視剖面。</div>
        </div><div id="m-side" class="side-panel"></div></div>`;
      host.dataset.built = '1';
      M.map = L.map('map', { preferCanvas: true, worldCopyJump: false, minZoom: 3, maxZoom: 11 })
        .setView([21.5, 121.5], 5);
      setBasemap(M.state.base);
      M.layer = new GridCanvas().addTo(M.map);
      M.map.on('click', e => selectCell(e.latlng.lat, e.latlng.lng));
      M.legendCtl = L.control({ position: 'bottomright' });
      M.legendCtl.onAdd = () => { const d = L.DomUtil.create('div'); d.id = 'm-legend'; return d; };
      M.legendCtl.addTo(M.map);
      L.control.scale({ imperial: false }).addTo(M.map);
    }
    document.getElementById('m-tools').innerHTML = toolbarHTML();
    bindTools();
    await refresh();
    setTimeout(() => M.map.invalidateSize(), 60);
  }

  async function refresh() {
    await buildCells();
    document.getElementById('m-tools').innerHTML = toolbarHTML();
    bindTools();
    M.layer.redraw();
    document.getElementById('m-legend').innerHTML = legendHTML();
    await renderSide();
  }

  function bindTools() {
    const st = M.state, $ = id => document.getElementById(id);
    $('m-kind').onchange = async e => {
      st.kind = e.target.value;
      st.variable = varList()[0].v; st.ramp = varList()[0].ramp; st.auto = true;
      st.selected = null;
      await refresh();
    };
    $('m-var').onchange = async e => {
      st.variable = e.target.value; st.ramp = varInfo().ramp; st.auto = true;
      await refresh();
    };
    $('m-per').onchange = async e => { st.period = +e.target.value; await refresh(); };
    if ($('m-lev')) $('m-lev').onchange = async e => { st.level = +e.target.value; await refresh(); };
    $('m-ramp').onchange = async e => { st.ramp = e.target.value; await refresh(); };
    $('m-auto').onclick = async () => { st.auto = true; st.vmin = st.vmax = null; await refresh(); };
    const rng = async () => {
      const a = parseFloat($('m-min').value), b = parseFloat($('m-max').value);
      if (isFinite(a) && isFinite(b) && b > a) { st.auto = false; st.vmin = a; st.vmax = b; await refresh(); }
    };
    $('m-min').onchange = rng; $('m-max').onchange = rng;
    $('m-base').onchange = e => { st.base = +e.target.value; setBasemap(st.base); };
    if ($('m-arrow')) $('m-arrow').onclick = async () => { st.arrows = !st.arrows; await refresh(); };
    $('m-csv').onclick = () => {
      const vi = varInfo();
      const rows = M.cells.filter(c => isFinite(c.val))
        .map(c => [c.lon, c.lat, M.state.kind.startsWith('idx') ? '' : M.state.level, c.val,
        isFinite(c.u) ? c.u : '', isFinite(c.v) ? c.v : '']);
      C.download(`twCTD-ADCP_${M.state.kind}_${M.state.variable}_p${M.state.period}.csv`,
        C.toCSV(['lon', 'lat', 'level', vi.v + '(' + vi.unit + ')', 'u(m/s)', 'v(m/s)'], rows), 'text/csv');
    };
  }

  global.MapView = { render, state: M.state, setLevel: l => { M.state.level = l; } };
})(window);

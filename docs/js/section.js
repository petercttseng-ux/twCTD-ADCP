/* 斷面分析：沿固定緯度／經度切出深度—距離填色斷面 */
(function (global) {
  'use strict';
  const C = global.Core;

  const S = {
    axis: 'lat',        // lat = 沿緯度（東西向斷面）; lon = 沿經度（南北向斷面）
    value: 23.00,
    ds: 'ctd', variable: 't',
    period: 0, zmax: 500, nz: 51,
    x0: null, x1: null,
    ramp: 'thermal', auto: true, vmin: null, vmax: null
  };

  const PRESET = [
    ['花蓮外海 23.0°N（黑潮主軸）', 'lat', 23.00],
    ['宜蘭外海 24.0°N', 'lat', 24.00],
    ['臺灣東南 22.0°N', 'lat', 22.00],
    ['東海陸棚坡 25.0°N', 'lat', 25.00],
    ['呂宋海峽 20.5°N', 'lat', 20.50],
    ['臺灣海峽 24.0°N', 'lat', 24.00],
    ['黑潮上游 121.5°E（南北向）', 'lon', 121.50],
    ['南海北部 118.0°E（南北向）', 'lon', 118.00]
  ];

  const VARS = {
    ctd: [
      { v: 't', zh: '水溫', unit: '°C', ramp: 'thermal', nd: 2 },
      { v: 's', zh: '鹽度', unit: 'psu', ramp: 'haline', nd: 3 },
      { v: 'sig', zh: '密度 σt', unit: 'kg/m³', ramp: 'dense', nd: 3 },
      { v: 't_sd', zh: '水溫標準差', unit: '°C', ramp: 'amp', nd: 3 }
    ],
    adcp: [
      { v: 'normal', zh: '斷面法向流速', unit: 'm/s', ramp: 'diverge', nd: 3 },
      { v: 'spd', zh: '流速大小', unit: 'm/s', ramp: 'speed', nd: 3 },
      { v: 'u', zh: '東向流速 u', unit: 'm/s', ramp: 'diverge', nd: 3 },
      { v: 'v', zh: '北向流速 v', unit: 'm/s', ramp: 'diverge', nd: 3 }
    ]
  };
  const vinfo = () => VARS[S.ds].find(x => x.v === S.variable) || VARS[S.ds][0];

  function toolbar() {
    const periods = C.S.manifest.periods;
    return `<div class="toolbar">
      <label class="fld">預設斷面<select id="s-preset"><option value="">— 選擇 —</option>${PRESET.map((p, i) => `<option value="${i}">${p[0]}</option>`).join('')}</select></label>
      <label class="fld">切線方向<select id="s-axis">
        <option value="lat"${S.axis === 'lat' ? ' selected' : ''}>沿緯度（東西向斷面）</option>
        <option value="lon"${S.axis === 'lon' ? ' selected' : ''}>沿經度（南北向斷面）</option></select></label>
      <label class="fld">${S.axis === 'lat' ? '緯度 (°N)' : '經度 (°E)'}
        <input type="number" id="s-val" step="0.25" value="${S.value}" style="width:96px"></label>
      <div class="sep"></div>
      <label class="fld">資料集<select id="s-ds">
        <option value="ctd"${S.ds === 'ctd' ? ' selected' : ''}>CTD 溫鹽密度</option>
        <option value="adcp"${S.ds === 'adcp' ? ' selected' : ''}>SADCP 流場</option></select></label>
      <label class="fld">變數<select id="s-var">${VARS[S.ds].map(v => `<option value="${v.v}"${S.variable === v.v ? ' selected' : ''}>${v.zh}（${v.unit}）</option>`).join('')}</select></label>
      <label class="fld">時段<select id="s-per">${periods.map(p => `<option value="${p.id}"${S.period === p.id ? ' selected' : ''}>${p.zh}</option>`).join('')}</select></label>
      <label class="fld">${S.axis === 'lat' ? '經度範圍' : '緯度範圍'}<span style="display:flex;gap:4px;align-items:center">
        <input type="number" id="s-x0" step="0.25" placeholder="自動" value="${S.x0 == null ? '' : S.x0}" style="width:82px"><span class="muted">–</span>
        <input type="number" id="s-x1" step="0.25" placeholder="自動" value="${S.x1 == null ? '' : S.x1}" style="width:82px"></span></label>
      <label class="fld">深度上限<select id="s-zmax">${[200, 500, 1000, 2000].map(z => `<option value="${z}"${S.zmax === z ? ' selected' : ''}>${z} m</option>`).join('')}</select></label>
      <div class="sep"></div>
      <label class="fld">色階<select id="s-ramp">${Object.keys(C.RAMPS).map(r => `<option value="${r}"${S.ramp === r ? ' selected' : ''}>${C.RAMP_LABEL[r]}</option>`).join('')}</select></label>
      <label class="fld">&nbsp;<button class="btn" id="s-csv">匯出斷面 CSV</button></label>
    </div>`;
  }

  /** 線性內插至規則深度格 */
  function interp(zs, vs, grid) {
    const out = new Array(grid.length).fill(null);
    const pts = zs.map((z, i) => [z, vs[i]]).filter(p => isFinite(p[1])).sort((a, b) => a[0] - b[0]);
    if (pts.length < 2) return out;
    const zmaxProf = pts[pts.length - 1][0], zminProf = pts[0][0];
    let k = 0;
    for (let g = 0; g < grid.length; g++) {
      const z = grid[g];
      if (z < zminProf || z > zmaxProf) continue;
      while (k < pts.length - 2 && pts[k + 1][0] < z) k++;
      const [z0, v0] = pts[k], [z1, v1] = pts[k + 1];
      if (z1 === z0) { out[g] = v1; continue; }
      if (z >= z0 && z <= z1) out[g] = v0 + (v1 - v0) * (z - z0) / (z1 - z0);
    }
    return out;
  }

  async function buildSection() {
    const t = await C.loadTile(S.ds, S.period);
    const zc = t.meta.zcol;
    const along = S.axis === 'lat' ? 'lon' : 'lat';
    const fixed = S.axis === 'lat' ? 'lat' : 'lon';
    const cells = new Map();     // 沿線座標 -> 列索引陣列
    t.byCell.forEach((rows, key) => {
      const i0 = rows[0];
      if (Math.abs(t.cols[fixed][i0] - S.value) > 0.01) return;
      cells.set(t.cols[along][i0], rows);
    });
    const have = [...cells.keys()].sort((a, b) => a - b);
    if (!have.length) return { xs: [], grid: [], matrix: [], cols: [], along, vi: vinfo(), dz: 0 };
    const x0 = S.x0 == null ? have[0] : Math.min(S.x0, S.x1);
    const x1 = S.x1 == null ? have[have.length - 1] : Math.max(S.x0, S.x1);
    const xs = [];
    for (let x = Math.round(x0 / 0.25) * 0.25; x <= x1 + 1e-6; x += 0.25) xs.push(+x.toFixed(2));
    const dz = S.zmax / (S.nz - 1);
    const grid = [];
    for (let i = 0; i < S.nz; i++) grid.push(+(dz * i).toFixed(1));
    const vi = vinfo();
    const matrix = [];   // [xIdx, zIdx, value]
    const cols = [];
    xs.forEach((x, xi) => {
      const rows = cells.get(x);
      if (!rows) { cols.push(new Array(S.nz).fill(null)); return; }
      const zs = rows.map(i => t.cols[zc][i]);
      let vs;
      if (S.ds === 'adcp') {
        if (vi.v === 'spd') vs = rows.map(i => Math.hypot(t.cols.u[i], t.cols.v[i]));
        else if (vi.v === 'normal') vs = rows.map(i => S.axis === 'lat' ? t.cols.v[i] : t.cols.u[i]);
        else vs = rows.map(i => t.cols[vi.v][i]);
      } else vs = rows.map(i => t.cols[vi.v][i]);
      const col = interp(zs, vs, grid);
      cols.push(col);
      col.forEach((v, zi) => { if (v != null) matrix.push([xi, zi, v]); });
    });
    return { xs, grid, matrix, cols, along, vi, dz, have };
  }

  function heat(sec) {
    const c = C.chart('s-chart'); if (!c) return;
    const B = C.chartBase();
    let vals = sec.matrix.map(m => m[2]);
    let [vmin, vmax] = S.auto ? C.robustRange(vals, .01, .99) : [S.vmin, S.vmax];
    if (sec.vi.ramp === 'diverge') { const m = Math.max(Math.abs(vmin), Math.abs(vmax)); vmin = -m; vmax = m; }
    const stops = C.ramp(S.ramp);
    const unit = sec.along === 'lon' ? '°E' : '°N';
    c.setOption({
      ...B,
      tooltip: {
        ...B.tooltip, trigger: 'item',
        formatter: p => `${sec.xs[p.data[0]].toFixed(2)}${unit}　深度 ${sec.grid[p.data[1]]} m<br>${sec.vi.zh}：<b>${C.fmt(p.data[2], sec.vi.nd)}</b> ${sec.vi.unit}`
      },
      grid: { left: 74, right: 84, top: 18, bottom: 58 },
      xAxis: {
        ...B.axisCommon, type: 'category', data: sec.xs.map(x => x.toFixed(2)),
        name: sec.along === 'lon' ? '經度 (°E)' : '緯度 (°N)', nameLocation: 'middle', nameGap: 30,
        axisLabel: { ...B.axisCommon.axisLabel, interval: Math.max(0, Math.round(sec.xs.length / 14) - 1) },
        splitLine: { show: false }
      },
      yAxis: {
        ...B.axisCommon, type: 'category', data: sec.grid.map(String), inverse: true,
        name: '深度 (m)', nameLocation: 'middle', nameGap: 44, splitLine: { show: false },
        axisLabel: { ...B.axisCommon.axisLabel, interval: Math.max(0, Math.round(sec.grid.length / 10) - 1) }
      },
      visualMap: {
        min: vmin, max: vmax, calculable: true, orient: 'vertical', right: 6, top: 'middle',
        itemHeight: 200, precision: sec.vi.nd,
        text: [sec.vi.unit, ''], textStyle: { color: C.css('--ink-2'), fontSize: 11 },
        inRange: { color: stops }
      },
      series: [{
        type: 'heatmap', data: sec.matrix, progressive: 4000,
        emphasis: { itemStyle: { borderColor: C.css('--ink'), borderWidth: 1 } }
      }]
    }, true);
  }

  function statsHTML(sec) {
    const vals = sec.matrix.map(m => m[2]).filter(Number.isFinite).sort((a, b) => a - b);
    if (!vals.length) return '<div class="notice">此斷面於所選時段沒有資料，請改選其他緯度／經度或時段。</div>';
    const n = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1 || 1));
    let extra = '';
    if (S.ds === 'adcp' && (sec.vi.v === 'normal' || sec.vi.v === 'v' || sec.vi.v === 'u')) {
      // 體積輸送代理值（僅計有資料格點）
      const dz = sec.dz;
      const latRef = S.axis === 'lat' ? S.value : (sec.xs[0] + sec.xs[sec.xs.length - 1]) / 2;
      const dx = 0.25 * 111.195 * (S.axis === 'lat' ? Math.cos(latRef * Math.PI / 180) : 1) * 1000;
      let pos = 0, neg = 0;
      sec.matrix.forEach(m => { const q = m[2] * dx * dz / 1e6; if (q > 0) pos += q; else neg += q; });
      const r0 = sec.xs[0], r1 = sec.xs[sec.xs.length - 1];
      const un = S.axis === 'lat' ? '°E' : '°N';
      extra = `<div class="kpi"><div class="lab">法向體積輸送（正向）</div><div class="val">${C.fmt(pos, 1)}<small>Sv</small></div>
        <div class="note">負向 ${C.fmt(neg, 1)} Sv・淨 ${C.fmt(pos + neg, 1)} Sv<br>積分範圍 ${C.fmt(r0, 2)}–${C.fmt(r1, 2)}${un}，${C.fmt(sec.grid[1], 0)}–${S.zmax} m</div></div>`;
    }
    return `<div class="kpis">
      <div class="kpi"><div class="lab">有效格點</div><div class="val">${n.toLocaleString()}</div><div class="note">${sec.xs.length} 個水平站位 × ${S.nz} 深度格</div></div>
      <div class="kpi"><div class="lab">斷面平均</div><div class="val">${C.fmt(mean, sec.vi.nd)}<small>${sec.vi.unit}</small></div><div class="note">標準差 ${C.fmt(sd, sec.vi.nd)}</div></div>
      <div class="kpi"><div class="lab">極大 / 極小</div><div class="val">${C.fmt(vals[n - 1], sec.vi.nd)}</div><div class="note">最小 ${C.fmt(vals[0], sec.vi.nd)}　中位數 ${C.fmt(C.quantile(vals, .5), sec.vi.nd)}</div></div>
      ${extra}</div>`;
  }

  async function render() {
    const host = document.getElementById('view-section');
    host.innerHTML = `<div id="s-tools"></div>
      <div class="card"><h3 id="s-title">斷面</h3><div id="s-chart" class="chart" style="height:520px"></div>
        <p class="small muted" style="margin:10px 0 0">剖面資料以線性內插至等間距深度格（層距 ${(S.zmax / (S.nz - 1)).toFixed(0)} m）後填色，不做表層或底層外插；空白處代表該站位在此深度無觀測。水平軸為等間距 0.25° 網格，資料空缺處留白以保持真實的空間比例。
        「斷面法向流速」為垂直於斷面的分量（東西向斷面取 v，南北向斷面取 u），正值分別代表向北、向東。</p></div>
      <div class="card"><h3>斷面統計</h3><div id="s-stats"></div>
        <p class="small muted" style="margin:10px 0 0">體積輸送以有資料格點積分（Δx = 0.25° × cosφ、Δz = 內插層距），未覆蓋區域不補值，因此為保守下限估計。</p></div>`;
    document.getElementById('s-tools').innerHTML = toolbar();
    bind();
    await refresh();
  }

  async function refresh() {
    const sec = await buildSection();
    S._sec = sec;
    document.getElementById('s-title').textContent =
      `${S.axis === 'lat' ? S.value.toFixed(2) + '°N 東西向斷面' : S.value.toFixed(2) + '°E 南北向斷面'}　—　${sec.vi.zh}（${sec.vi.unit}）　${C.S.manifest.periods.find(p => p.id === S.period).zh}`;
    heat(sec);
    document.getElementById('s-stats').innerHTML = statsHTML(sec);
  }

  function bind() {
    const $ = id => document.getElementById(id);
    $('s-preset').onchange = async e => {
      if (e.target.value === '') return;
      const p = PRESET[+e.target.value];
      S.axis = p[1]; S.value = p[2]; S.x0 = S.x1 = null;
      document.getElementById('s-tools').innerHTML = toolbar(); bind(); await refresh();
    };
    $('s-axis').onchange = async e => {
      S.axis = e.target.value; S.value = S.axis === 'lat' ? 23 : 121.5; S.x0 = S.x1 = null;
      document.getElementById('s-tools').innerHTML = toolbar(); bind(); await refresh();
    };
    $('s-val').onchange = async e => {
      S.value = Math.round(parseFloat(e.target.value) / 0.25) * 0.25; e.target.value = S.value; await refresh();
    };
    $('s-ds').onchange = async e => {
      S.ds = e.target.value; S.variable = VARS[S.ds][0].v; S.ramp = VARS[S.ds][0].ramp;
      if (S.ds === 'adcp' && S.zmax > 500) S.zmax = 500;
      document.getElementById('s-tools').innerHTML = toolbar(); bind(); await refresh();
    };
    $('s-var').onchange = async e => {
      S.variable = e.target.value; S.ramp = vinfo().ramp;
      document.getElementById('s-tools').innerHTML = toolbar(); bind(); await refresh();
    };
    const rng = async () => {
      const a = parseFloat($('s-x0').value), b = parseFloat($('s-x1').value);
      S.x0 = isFinite(a) ? a : null; S.x1 = isFinite(b) ? b : null;
      if (S.x0 == null || S.x1 == null) { S.x0 = S.x1 = null; }
      await refresh();
    };
    $('s-x0').onchange = rng; $('s-x1').onchange = rng;
    $('s-per').onchange = async e => { S.period = +e.target.value; await refresh(); };
    $('s-zmax').onchange = async e => { S.zmax = +e.target.value; await refresh(); };
    $('s-ramp').onchange = async e => { S.ramp = e.target.value; await refresh(); };
    $('s-csv').onclick = () => {
      const sec = S._sec; if (!sec) return;
      const rows = [];
      sec.matrix.forEach(m => rows.push([
        S.axis === 'lat' ? sec.xs[m[0]] : S.value,
        S.axis === 'lat' ? S.value : sec.xs[m[0]],
        sec.grid[m[1]], m[2]]));
      C.download(`twCTD-ADCP_section_${S.axis}${S.value}_${S.variable}_p${S.period}.csv`,
        C.toCSV(['lon', 'lat', 'depth_m', sec.vi.v + '(' + sec.vi.unit + ')'], rows), 'text/csv');
    };
  }

  global.Section = { render };
})(window);

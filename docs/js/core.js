/* 核心：資料載入、Int16 切片解碼、索引、色階與共用工具 */
(function (global) {
  'use strict';

  const BASE = new URL('.', document.baseURI).href.replace(/js\/$/, '');
  const NA = -32768;

  const S = {
    manifest: null,
    stats: null,
    derived: { ctd: null, adcp: null },
    tiles: {},           // key `${ds}:${period}` -> 解碼後資料集
    loading: 0
  };

  /* ---------- 載入指示 ---------- */
  function busy(on) {
    S.loading += on ? 1 : -1;
    const el = document.getElementById('spinner');
    if (el) el.classList.toggle('on', S.loading > 0);
  }

  async function getJSON(path) {
    const r = await fetch(BASE + path+'?v=ctd20261217');
    if (!r.ok) throw new Error(path + ' 載入失敗 (' + r.status + ')');
    return r.json();
  }

  /* ---------- 切片解碼 ----------
     檔案為欄優先 Int16：第 i 欄佔用 [i*rows, (i+1)*rows)
     真值 = (int16 - offset) / scale；int16 === -32768 表示缺值 */
  async function loadTile(ds, period) {
    const key = ds + ':' + period;
    if (S.tiles[key]) return S.tiles[key];
    const meta = S.manifest.datasets[ds];
    const fmeta = meta.files[String(period)];
    if (!fmeta) throw new Error('無此時段資料');
    busy(true);
    try {
      const r = await fetch(BASE + fmeta.file+'?v=ctd20261217');
      if (!r.ok) throw new Error(fmeta.file + ' 載入失敗');
      const raw = new Int16Array(await r.arrayBuffer());
      const rows = fmeta.rows;
      if(raw.byteLength!==fmeta.bytes || raw.length!==rows*meta.columns.length) throw Error('資料版本不符，請重新整理');
      const cols = {};
      meta.columns.forEach((c, i) => {
        const q = raw.subarray(i * rows, (i + 1) * rows);
        const out = new Float32Array(rows);
        for (let j = 0; j < rows; j++) out[j] = q[j] === NA ? NaN : (q[j] - c.offset) / c.scale;
        cols[c.name] = out;
      });
      const t = { ds, period, rows, cols, meta };
      buildIndex(t);
      S.tiles[key] = t;
      return t;
    } finally { busy(false); }
  }

  function buildIndex(t) {
    const zname = t.meta.zcol;
    const lon = t.cols.lon, lat = t.cols.lat, z = t.cols[zname];
    const byLevel = new Map();     // z -> [列索引]
    const byCell = new Map();      // "lon|lat" -> [列索引]（依深度排序）
    for (let i = 0; i < t.rows; i++) {
      const lv = z[i];
      let a = byLevel.get(lv); if (!a) byLevel.set(lv, a = []); a.push(i);
      const k = lon[i].toFixed(2) + '|' + lat[i].toFixed(2);
      let b = byCell.get(k); if (!b) byCell.set(k, b = []); b.push(i);
    }
    byCell.forEach(a => a.sort((p, q) => z[p] - z[q]));
    t.byLevel = byLevel;
    t.byCell = byCell;
    t.levels = [...byLevel.keys()].sort((a, b) => a - b);
  }

  const cellKey = (lo, la) => lo.toFixed(2) + '|' + la.toFixed(2);

  /** 取最接近 target 的可用層 */
  function nearestLevel(levels, target) {
    let best = levels[0], bd = Infinity;
    for (const l of levels) { const d = Math.abs(l - target); if (d < bd) { bd = d; best = l; } }
    return best;
  }

  /* ---------- 色階（感知均勻，明度單調；非彩虹） ---------- */
  const RAMPS = {
    thermal: ['#042333', '#2c3395', '#744992', '#b15a82', '#eb7958', '#fbb43d', '#e8fa5b'],
    haline: ['#2a186c', '#14439c', '#0a6e9e', '#2f9384', '#7fb265', '#cfcb54', '#fdef9a'],
    dense: ['#e6f1f1', '#a2cfd9', '#6fa8c7', '#6c7fb1', '#6c5691', '#5c3163', '#360e24'],
    speed: ['#fffdcd', '#d5e0a6', '#96c789', '#4faa7f', '#20867a', '#1c6068', '#1b3948'],
    amp: ['#f4f6f8', '#cfe3ef', '#8fc0dd', '#4f98c4', '#2a6f9e', '#1d4a70', '#123047'],
    diverge: ['#0d366b', '#256abf', '#86b6ef', '#e9e9e6', '#f0a08e', '#d9534a', '#8c1a15'],
    turbo: ['#30123b', '#4145ab', '#4675ed', '#39a2fc', '#1bcfd4', '#62fc6b', '#c4e639', '#f9c31e', '#f56918', '#cb2a04', '#7a0403']
  };
  const RAMP_LABEL = {
    thermal: '溫度（thermal）', haline: '鹽度（haline）', dense: '密度（dense）',
    speed: '流速（speed）', amp: '深度（單色藍）', diverge: '差異（藍—紅發散）', turbo: '通用（turbo）'
  };

  /** 依目前佈景回傳色階陣列（發散色階的中性中點需隨明暗調整） */
  function ramp(name) {
    const c = (RAMPS[name] || RAMPS.turbo).slice();
    if (name === 'diverge') c[3] = isDark() ? '#3a3a37' : '#f0efec';
    return c;
  }

  function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rampColor(name, f) {
    const c = ramp(name);
    if (!isFinite(f)) return null;
    f = Math.min(1, Math.max(0, f));
    const x = f * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)), t = x - i;
    const a = hex2rgb(c[i]), b = hex2rgb(c[i + 1]);
    return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
  }
  const rampCSS = name => 'linear-gradient(to right,' + ramp(name).join(',') + ')';

  /* ---------- 統計工具 ---------- */
  function quantile(sorted, q) {
    if (!sorted.length) return NaN;
    const p = (sorted.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (p - lo);
  }
  function robustRange(values, lo = 0.02, hi = 0.98) {
    const v = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (!v.length) return [0, 1];
    let a = quantile(v, lo), b = quantile(v, hi);
    if (!(b > a)) { a = v[0]; b = v[v.length - 1] || a + 1; }
    return [a, b];
  }
  const fmt = (v, d = 2) => (v == null || !isFinite(v)) ? '—' : Number(v).toFixed(d);
  const fmtP = p => p == null ? '—' : (p < 1e-4 ? p.toExponential(1) : p.toFixed(4));

  function pBadge(p) {
    if (p == null) return '<span class="badge neutral">—</span>';
    if (p < 0.001) return '<span class="badge good">p &lt; 0.001</span>';
    if (p < 0.05) return '<span class="badge good">p = ' + p.toFixed(3) + '</span>';
    return '<span class="badge neutral">n.s.（p = ' + p.toFixed(3) + '）</span>';
  }

  /* ---------- ECharts 主題 ---------- */
  function isDark() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t) return t === 'dark';
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function chartBase() {
    const ink = css('--ink'), ink2 = css('--ink-2'), border = css('--border');
    return {
      textStyle: { fontFamily: '"Noto Sans TC","PingFang TC",system-ui,sans-serif', color: ink },
      legend: { textStyle: { color: ink2 }, itemWidth: 14, itemHeight: 2, icon: 'roundRect', top: 0 },
      tooltip: {
        backgroundColor: css('--surface-1'), borderColor: border,
        textStyle: { color: ink, fontSize: 12 }, extraCssText: 'box-shadow:0 4px 16px rgba(0,0,0,.18);border-radius:8px'
      },
      grid: { left: 56, right: 22, top: 36, bottom: 42, containLabel: true },
      axisCommon: {
        axisLine: { lineStyle: { color: border } },
        axisTick: { show: false },
        axisLabel: { color: ink2, fontSize: 11 },
        splitLine: { lineStyle: { color: border, opacity: .55 } },
        nameTextStyle: { color: ink2, fontSize: 11.5, fontWeight: 600 }
      }
    };
  }
  const SERIES = ['--series-1', '--series-2', '--series-3', '--series-4', '--series-5', '--series-6', '--series-7', '--series-8'];
  const seriesColor = i => css(SERIES[i % SERIES.length]);

  const charts = new Map();
  function chart(id) {
    let c = charts.get(id);
    const el = document.getElementById(id);
    if (!el) return null;
    if (c && !c.isDisposed() && c.getDom() === el) return c;
    if (c) c.dispose();
    c = echarts.init(el, null, { renderer: 'canvas' });
    charts.set(id, c);
    return c;
  }
  function resizeAll() { charts.forEach(c => { try { c.resize(); } catch (e) { } }); }
  function redrawAll() { charts.forEach(c => c.dispose()); charts.clear(); global.App.render(); }

  /* ---------- 匯出 ---------- */
  function download(name, text, mime) {
    const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function toCSV(headers, rows) {
    const esc = v => (v == null || (typeof v === 'number' && !isFinite(v))) ? ''
      : (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
    return '﻿' + [headers.join(',')].concat(rows.map(r => r.map(esc).join(','))).join('\n');
  }

  global.Core = {
    S, BASE, NA, busy, getJSON, loadTile, cellKey, nearestLevel,
    RAMPS, RAMP_LABEL, ramp, rampColor, rampCSS,
    robustRange, quantile, fmt, fmtP, pBadge,
    isDark, css, chartBase, seriesColor, chart, resizeAll, redrawAll,
    download, toCSV
  };
})(window);

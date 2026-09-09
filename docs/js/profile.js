/* 垂直剖面：單點多時段疊圖、標準差帶、流速剖面、T-S 圖 */
(function (global) {
  'use strict';
  const C = global.Core;

  const P = {
    lon: 122.00, lat: 23.00,
    periods: [0, 13, 15],
    zmax: 1000,
    built: false
  };

  const PRESETS = [
    ['花蓮外海（黑潮主軸）', 121.75, 23.75],
    ['蘇澳外海', 122.25, 24.50],
    ['臺灣海峽中部', 119.50, 24.00],
    ['澎湖水道', 119.50, 23.50],
    ['巴士海峽', 121.00, 21.50],
    ['南海北部陸坡', 117.50, 20.50],
    ['東海陸棚', 123.00, 28.00],
    ['西菲律賓海', 127.00, 20.00]
  ];

  function toolbar() {
    const periods = C.S.manifest.periods;
    return `<div class="toolbar">
      <label class="fld">經度 (°E)<input type="number" id="p-lon" step="0.25" min="109" max="135" value="${P.lon}" style="width:96px"></label>
      <label class="fld">緯度 (°N)<input type="number" id="p-lat" step="0.25" min="10" max="32" value="${P.lat}" style="width:96px"></label>
      <label class="fld">常用測點<select id="p-preset"><option value="">— 選擇 —</option>${PRESETS.map((p, i) => `<option value="${i}">${p[0]}</option>`).join('')}</select></label>
      <div class="sep"></div>
      <label class="fld">比較時段（可複選）
        <span class="chips" id="p-chips">${periods.map(p => `<button class="chip" data-p="${p.id}" aria-pressed="${P.periods.includes(p.id)}">${p.zh.replace(/\s*\(.*\)/, '')}</button>`).join('')}</span>
      </label>
      <div class="sep"></div>
      <label class="fld">深度上限
        <select id="p-zmax">${[200, 500, 1000, 2000, 5600].map(z => `<option value="${z}"${P.zmax === z ? ' selected' : ''}>${z} m</option>`).join('')}</select></label>
      <label class="fld">&nbsp;<button class="btn" id="p-csv">匯出本點剖面 CSV</button></label>
    </div>`;
  }

  async function gather() {
    const key = C.cellKey(P.lon, P.lat);
    const out = { ctd: {}, adcp: {} };
    for (const p of P.periods) {
      for (const ds of ['ctd', 'adcp']) {
        let t; try { t = await C.loadTile(ds, p); } catch (e) { continue; }
        const rows = t.byCell.get(key);
        if (!rows || !rows.length) continue;
        const zc = t.meta.zcol;
        const rec = { z: rows.map(i => t.cols[zc][i]) };
        for (const c of t.meta.columns) if (c.name !== 'lon' && c.name !== 'lat' && c.name !== zc)
          rec[c.name] = rows.map(i => t.cols[c.name][i]);
        if (ds === 'adcp') rec.spd = rows.map(i => Math.hypot(t.cols.u[i], t.cols.v[i]));
        out[ds][p] = rec;
      }
    }
    return out;
  }

  const pname = id => (C.S.manifest.periods.find(p => p.id === id) || {}).zh || id;
  const pshort = id => String(pname(id)).replace(/\s*\(.*\)/, '');

  /** 以多邊形繪製 ±1σ 區間帶（沿深度左右包絡） */
  function bandSeries(rec, key, sdKey, color) {
    const pts = [];
    for (let i = 0; i < rec.z.length; i++) {
      const v = rec[key][i], sd = rec[sdKey] ? rec[sdKey][i] : NaN;
      if (isFinite(v) && isFinite(sd)) pts.push([v - sd, v + sd, rec.z[i]]);
    }
    if (pts.length < 2) return null;
    // data 同時帶入上下包絡值，讓座標軸範圍涵蓋整條區間帶
    const data = pts.map(p => [p[0], p[2]]).concat(pts.map(p => [p[1], p[2]]));
    return {
      type: 'custom', silent: true, z: 1, data, legendHoverLink: false,
      tooltip: { show: false }, clip: true,
      renderItem: (params, api) => {
        if (params.dataIndex !== 0) return null;
        const poly = [];
        for (let i = 0; i < pts.length; i++) poly.push(api.coord([pts[i][0], pts[i][2]]));
        for (let i = pts.length - 1; i >= 0; i--) poly.push(api.coord([pts[i][1], pts[i][2]]));
        return { type: 'polygon', shape: { points: poly }, style: { fill: color, opacity: 0.14 } };
      }
    };
  }

  function profileChart(id, data, key, sdKey, axisName, opts) {
    const c = C.chart(id); if (!c) return;
    const B = C.chartBase();
    const series = [];
    const ps = P.periods.filter(p => data[p]);
    ps.forEach((p, k) => {
      const rec = data[p];
      const col = C.seriesColor(k);
      if (sdKey && rec[sdKey] && ps.length <= 3) {
        const bs = bandSeries(rec, key, sdKey, col);
        if (bs) series.push(bs);
      }
      series.push({
        name: pshort(p), type: 'line', symbol: 'circle', symbolSize: 4, showSymbol: rec.z.length < 40,
        lineStyle: { width: 2, color: col }, itemStyle: { color: col }, z: 3,
        data: rec.z.map((z, i) => [rec[key][i], z]).filter(d => isFinite(d[0]))
      });
    });
    c.setOption({
      ...B,
      legend: { ...B.legend, data: ps.map(pshort) },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'cross' },
        formatter: ps2 => {
          const z = ps2[0].data[1];
          const lines = ps2.filter(s => !s.seriesName.startsWith('±')).map(s =>
            `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:5px"></span>${s.seriesName}：<b>${C.fmt(s.data[0], opts && opts.nd || 3)}</b>`);
          return `深度 <b>${z}</b> m<br>` + lines.join('<br>');
        } },
      grid: { left: 66, right: 24, top: 34, bottom: 46 },
      xAxis: { ...B.axisCommon, type: 'value', scale: true, name: axisName, nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...B.axisCommon, type: 'value', inverse: true, min: 0, max: (opts && opts.zmax) || P.zmax, name: '深度 (m)', nameLocation: 'middle', nameGap: 44 },
      series
    }, true);
  }

  function tsChart(data) {
    const c = C.chart('p-ts'); if (!c) return;
    const B = C.chartBase();
    const series = [];
    const ps = P.periods.filter(p => data[p]);
    ps.forEach((p, k) => {
      const rec = data[p];
      series.push({
        name: pshort(p), type: 'line', symbol: 'circle', symbolSize: 6,
        lineStyle: { width: 1.6, color: C.seriesColor(k) }, itemStyle: { color: C.seriesColor(k) },
        data: rec.z.map((z, i) => [rec.s[i], rec.t[i], z]).filter(d => isFinite(d[0]) && isFinite(d[1]))
      });
    });
    c.setOption({
      ...B,
      legend: { ...B.legend, data: ps.map(pshort) },
      tooltip: {
        ...B.tooltip, trigger: 'item',
        formatter: s => `${s.seriesName}<br>深度 <b>${s.data[2]}</b> m<br>鹽度 <b>${C.fmt(s.data[0], 3)}</b> psu<br>水溫 <b>${C.fmt(s.data[1], 2)}</b> °C`
      },
      grid: { left: 66, right: 24, top: 34, bottom: 46 },
      xAxis: { ...B.axisCommon, type: 'value', scale: true, name: '鹽度 (psu)', nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...B.axisCommon, type: 'value', scale: true, name: '水溫 (°C)', nameLocation: 'middle', nameGap: 42 },
      series
    }, true);
  }

  function summaryHTML(data) {
    const rows = [];
    for (const p of P.periods) {
      const d = derived(P.lon, P.lat, p);
      if (!d) continue;
      rows.push(`<tr><td>${pname(p)}</td>
        <td class="num">${C.fmt(d.sst, 2)}</td><td class="num">${C.fmt(d.sss, 3)}</td>
        <td class="num">${C.fmt(d.mld, 1)}</td><td class="num">${C.fmt(d.thermo_d, 1)}</td>
        <td class="num">${C.fmt(d.thermo_g, 4)}</td><td class="num">${C.fmt(d.d20, 1)}</td>
        <td class="num">${C.fmt(d.ohc100, 2)}</td>
        <td class="num">${C.fmt(d.spd20, 3)}</td><td class="num">${C.fmt(d.spd100, 3)}</td>
        <td class="num">${C.fmt(d.eke, 0)}</td><td class="num">${C.fmt(d.persist, 3)}</td></tr>`);
    }
    if (!rows.length) return '<p class="muted small">此格點無衍生指標。</p>';
    return `<div class="scrollx"><table class="tbl">
      <thead><tr><th>時段</th><th>SST<br>(°C)</th><th>SSS<br>(psu)</th><th>混合層<br>(m)</th>
      <th>溫躍層深<br>(m)</th><th>溫躍層強度<br>(°C/m)</th><th>D20<br>(m)</th><th>0–100m 熱含量<br>(10⁹ J/m²)</th>
      <th>20m 流速<br>(m/s)</th><th>0–100m 流速<br>(m/s)</th><th>EKE<br>(cm²/s²)</th><th>恆定度</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>`;
  }

  function derived(lon, lat, period) {
    const out = {}; let hit = false;
    for (const src of [C.S.derived.ctd, C.S.derived.adcp]) {
      const d = src.data;
      for (let i = 0; i < src.n; i++) {
        if (d.period[i] !== period) continue;
        if (Math.abs(d.lon[i] - lon) > 0.01 || Math.abs(d.lat[i] - lat) > 0.01) continue;
        hit = true;
        for (const f of src.fields) out[f.name] = d[f.name][i];
        break;
      }
    }
    return hit ? out : null;
  }

  async function render() {
    const host = document.getElementById('view-profile');
    host.innerHTML = `<div id="p-tools"></div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(330px,1fr))">
        <div class="card"><h3>水溫剖面</h3><div id="p-t" class="chart tall"></div></div>
        <div class="card"><h3>鹽度剖面</h3><div id="p-s" class="chart tall"></div></div>
        <div class="card"><h3>密度 σt 剖面</h3><div id="p-sig" class="chart tall"></div></div>
        <div class="card"><h3>流速剖面（SADCP，10–500 m）</h3><div id="p-spd" class="chart tall"></div></div>
        <div class="card"><h3>東向 / 北向流速分量</h3><div id="p-uv" class="chart tall"></div></div>
        <div class="card"><h3>T–S 圖</h3><div id="p-ts" class="chart tall"></div>
          <p class="small muted" style="margin:8px 0 0">曲線由淺至深；次表層鹽度極大對應北太平洋熱帶水（NPTW），中層鹽度極小對應北太平洋中層水（NPIW）。</p></div>
      </div>
      <div class="card" style="margin-top:14px"><h3>本格點衍生指標彙整</h3><div id="p-sum"></div>
        <p class="small muted" style="margin:8px 0 0">陰影帶為該時段各航次觀測的 ±1 標準差，反映短期變異與空間內部變異，並非平均值的不確定度。</p></div>`;
    document.getElementById('p-tools').innerHTML = toolbar();
    bind();
    await refresh();
  }

  async function refresh() {
    const d = await gather();
    const nC = Object.keys(d.ctd).length, nA = Object.keys(d.adcp).length;
    profileChart('p-t', d.ctd, 't', 't_sd', '水溫 (°C)', { nd: 2 });
    profileChart('p-s', d.ctd, 's', 's_sd', '鹽度 (psu)', { nd: 3 });
    profileChart('p-sig', d.ctd, 'sig', 'sig_sd', 'σt (kg/m³)', { nd: 3 });
    profileChart('p-spd', d.adcp, 'spd', null, '流速 (m/s)', { nd: 3, zmax: Math.min(P.zmax, 500) });
    uvChart(d.adcp);
    tsChart(d.ctd);
    document.getElementById('p-sum').innerHTML = summaryHTML(d);
    if (!nC && !nA) {
      document.getElementById('p-sum').innerHTML =
        `<div class="notice">格點 ${P.lat.toFixed(2)}°N, ${P.lon.toFixed(2)}°E 在所選時段沒有資料。請改用「常用測點」或於水平分布圖點選有色格點。</div>`;
    }
    P._data = d;
  }

  function uvChart(data) {
    const c = C.chart('p-uv'); if (!c) return;
    const B = C.chartBase();
    const ps = P.periods.filter(p => data[p]);
    const series = [];
    ps.forEach((p, k) => {
      const rec = data[p], col = C.seriesColor(k);
      series.push({ name: pshort(p) + ' u', type: 'line', symbol: 'none', lineStyle: { width: 2, color: col }, itemStyle: { color: col }, data: rec.z.map((z, i) => [rec.u[i], z]) });
      series.push({ name: pshort(p) + ' v', type: 'line', symbol: 'none', lineStyle: { width: 2, color: col, type: 'dashed' }, itemStyle: { color: col }, data: rec.z.map((z, i) => [rec.v[i], z]) });
    });
    c.setOption({
      ...B, legend: { ...B.legend, type: 'scroll' },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'cross' } },
      grid: { left: 66, right: 24, top: 34, bottom: 46 },
      xAxis: { ...B.axisCommon, type: 'value', scale: true, name: '流速分量 (m/s)', nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...B.axisCommon, type: 'value', inverse: true, min: 0, max: Math.min(P.zmax, 500), name: '深度 (m)', nameLocation: 'middle', nameGap: 44 },
      series: series.concat([{ name: '零線', type: 'line', silent: true, symbol: 'none', markLine: { silent: true, symbol: 'none', lineStyle: { color: C.css('--border-strong'), width: 1 }, data: [{ xAxis: 0 }] } }])
    }, true);
  }

  function bind() {
    const $ = id => document.getElementById(id);
    const upd = async () => {
      P.lon = Math.round(parseFloat($('p-lon').value) / 0.25) * 0.25;
      P.lat = Math.round(parseFloat($('p-lat').value) / 0.25) * 0.25;
      $('p-lon').value = P.lon; $('p-lat').value = P.lat;
      await refresh();
    };
    $('p-lon').onchange = upd; $('p-lat').onchange = upd;
    $('p-preset').onchange = async e => {
      if (e.target.value === '') return;
      const pr = PRESETS[+e.target.value];
      P.lon = pr[1]; P.lat = pr[2];
      $('p-lon').value = P.lon; $('p-lat').value = P.lat;
      await refresh();
    };
    $('p-zmax').onchange = async e => { P.zmax = +e.target.value; await refresh(); };
    $('p-chips').querySelectorAll('.chip').forEach(b => b.onclick = async () => {
      const id = +b.dataset.p;
      const i = P.periods.indexOf(id);
      if (i >= 0) { if (P.periods.length > 1) P.periods.splice(i, 1); }
      else { if (P.periods.length >= 5) P.periods.shift(); P.periods.push(id); }
      P.periods.sort((a, b2) => a - b2);
      document.getElementById('p-tools').innerHTML = toolbar();
      bind();
      await refresh();
    });
    $('p-csv').onclick = () => {
      const d = P._data || {};
      const rows = [];
      for (const p of P.periods) {
        const c = d.ctd[p];
        if (c) c.z.forEach((z, i) => rows.push(['CTD', p, pname(p), P.lon, P.lat, z, c.t[i], c.t_sd[i], c.s[i], c.s_sd[i], c.sig[i], c.sig_sd[i], '', '', '']));
        const a = d.adcp[p];
        if (a) a.z.forEach((z, i) => rows.push(['SADCP', p, pname(p), P.lon, P.lat, z, '', '', '', '', '', '', a.u[i], a.v[i], a.spd[i]]));
      }
      C.download(`twCTD-ADCP_profile_${P.lat}N_${P.lon}E.csv`, C.toCSV(
        ['dataset', 'period_id', 'period', 'lon', 'lat', 'depth_m', 'temp_C', 'temp_sd', 'sal_psu', 'sal_sd', 'sigmat', 'sigmat_sd', 'u_ms', 'v_ms', 'speed_ms'], rows), 'text/csv');
    };
  }

  global.Profile = {
    render,
    setPoint(lon, lat) { P.lon = lon; P.lat = lat; }
  };
})(window);

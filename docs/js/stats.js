/* 統計分析報表：分區季節統計、顯著性檢定、輸送量、水團與相關分析 */
(function (global) {
  'use strict';
  const C = global.Core;

  const V = { group: 'ctd', variable: 'sst', stat: 'mean', pair: '夏−冬', region: 'KUR', ramp: 'diverge' };

  const LABEL = {
    sst: ['表層水溫', '°C'], sss: ['表層鹽度', 'psu'], mld: ['混合層深度', 'm'],
    ild: ['等溫層深度', 'm'], blt: ['障壁層厚度', 'm'], thermo_d: ['溫躍層深度', 'm'],
    thermo_g: ['溫躍層強度', '°C/m'], d20: ['20°C 等溫面深度', 'm'], d26: ['26°C 等溫面深度', 'm'],
    ohc100: ['0–100 m 熱含量', '10⁹ J/m²'], tchp: ['颱風熱潛勢', 'kJ/cm²'],
    smax_d: ['次表層鹽度極大深度', 'm'], smax_v: ['次表層鹽度極大值', 'psu'],
    smin_d: ['中層鹽度極小深度', 'm'], smin_v: ['中層鹽度極小值', 'psu'],
    n2max: ['最大浮力頻率 N²', '10⁻⁴ s⁻²'],
    spd20: ['20 m 流速', 'm/s'], spd100: ['0–100 m 平均流速', 'm/s'], spd500: ['10–500 m 平均流速', 'm/s'],
    u100: ['0–100 m 東向流', 'm/s'], v100: ['0–100 m 北向流', 'm/s'],
    eke: ['渦動能 EKE', 'cm²/s²'], persist: ['流向恆定度', ''], shear: ['20–200 m 垂直剪切', '10⁻³ s⁻¹']
  };
  const lab = v => (LABEL[v] || [v, ''])[0];
  const unit = v => (LABEL[v] || [v, ''])[1];
  const rname = code => code === 'ALLR' ? '全海域'
    : ((C.S.stats.meta.regions.find(r => r.code === code) || {}).zh || code);
  const pname = id => (C.S.manifest.periods.find(p => p.id === +id) || {}).zh || id;

  function statsTable() {
    const st = C.S.stats;
    const src = V.group === 'ctd' ? st.ctd_stats : st.adcp_stats;
    const tbl = src[V.variable] || {};
    const periods = C.S.manifest.periods;
    const regions = Object.keys(tbl);
    const head = `<tr><th>海域分區</th>${periods.map(p => `<th>${p.zh.replace(/\s*\(.*\)/, '')}</th>`).join('')}</tr>`;
    const body = regions.map(rc => {
      const cells = periods.map(p => {
        const d = (tbl[rc] || {})[String(p.id)];
        if (!d) return '<td class="num muted">—</td>';
        const v = d[V.stat];
        const nd = Math.abs(v) < 1 ? 3 : (Math.abs(v) < 100 ? 2 : 1);
        return `<td class="num" title="n=${d.n}｜平均 ${C.fmt(d.mean, 3)}｜中位 ${C.fmt(d.median, 3)}｜標準差 ${C.fmt(d.sd, 3)}｜P10–P90 ${C.fmt(d.p10, 2)}–${C.fmt(d.p90, 2)}">${C.fmt(v, nd)}<span class="muted small"> (${d.n})</span></td>`;
      }).join('');
      return `<tr><td>${rname(rc)}</td>${cells}</tr>`;
    }).join('');
    return `<div class="tblwrap"><table class="tbl"><thead>${head}</thead><tbody>${body}</tbody></table></div>
      <p class="small muted" style="margin:8px 0 0">數值為各時段所有 0.25° 格點的${{ mean: '平均', median: '中位數', sd: '標準差', p10: '第 10 百分位', p90: '第 90 百分位', min: '最小值', max: '最大值' }[V.stat]}；括號為格點數 n。滑鼠停留可看完整分布摘要。</p>`;
  }

  function seasonChart() {
    const c = C.chart('st-season'); if (!c) return;
    const B = C.chartBase();
    const st = C.S.stats;
    const src = V.group === 'ctd' ? st.ctd_stats : st.adcp_stats;
    const tbl = src[V.variable] || {};
    const regions = Object.keys(tbl).filter(r => r !== 'ALLR');
    const periods = C.S.manifest.periods.filter(p => p.id !== 0);
    c.setOption({
      ...B,
      legend: { ...B.legend, data: periods.map(p => p.zh.replace(/\s*\(.*\)/, '')), type: 'scroll' },
      tooltip: {
        ...B.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' },
        valueFormatter: v => v == null ? '—' : Number(v).toFixed(3) + ' ' + unit(V.variable)
      },
      grid: { left: 60, right: 20, top: 40, bottom: 60 },
      xAxis: { ...B.axisCommon, type: 'category', data: regions.map(rname), axisLabel: { ...B.axisCommon.axisLabel, interval: 0, rotate: 18 } },
      yAxis: { ...B.axisCommon, type: 'value', scale: true, name: lab(V.variable) + (unit(V.variable) ? ' (' + unit(V.variable) + ')' : '') },
      series: periods.map((p, k) => ({
        name: p.zh.replace(/\s*\(.*\)/, ''), type: 'bar', barMaxWidth: 16,
        itemStyle: { color: C.seriesColor(k), borderRadius: [3, 3, 0, 0] },
        data: regions.map(rc => { const d = (tbl[rc] || {})[String(p.id)]; return d ? +d[V.stat].toFixed(4) : null; })
      }))
    }, true);
  }

  function testsTable() {
    const rows = C.S.stats.tests.filter(t => t.pair === V.pair);
    const byVar = {};
    rows.forEach(r => { (byVar[r.var] = byVar[r.var] || []).push(r); });
    const vars = Object.keys(byVar);
    const regions = ['ALLR'].concat(C.S.stats.meta.regions.map(r => r.code));
    const head = `<tr><th>指標</th>${regions.map(r => `<th>${rname(r)}</th>`).join('')}</tr>`;
    const body = vars.map(v => {
      const cells = regions.map(rc => {
        const t = byVar[v].find(x => x.region === rc);
        if (!t) return '<td class="num muted">—</td>';
        const sig = t.p_t < 0.05;
        const col = sig ? (t.diff_mean > 0 ? 'var(--bad)' : 'var(--series-1)') : 'var(--ink-3)';
        const nd = Math.abs(t.diff_mean) < 1 ? 3 : 2;
        return `<td class="num" style="color:${col}" title="n=${t.n}｜95% CI ${C.fmt(t.ci95[0], 3)} ~ ${C.fmt(t.ci95[1], 3)}｜Cohen's d=${t.cohen_d}｜t=${t.t}｜p=${C.fmtP(t.p_t)}｜Wilcoxon p=${C.fmtP(t.p_wilcoxon)}">
          ${t.diff_mean > 0 ? '+' : ''}${C.fmt(t.diff_mean, nd)}${sig ? '' : '<sup class="muted"> n.s.</sup>'}</td>`;
      }).join('');
      return `<tr><td>${lab(v)}<span class="muted small"> ${unit(v) ? '(' + unit(v) + ')' : ''}</span></td>${cells}</tr>`;
    }).join('');
    return `<div class="tblwrap"><table class="tbl"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }

  function transportTable() {
    const k = C.S.stats.kuroshio;
    const periods = C.S.manifest.periods;
    const head = `<tr><th>斷面</th><th>項目</th>${periods.map(p => `<th>${p.zh.replace(/\s*\(.*\)/, '')}</th>`).join('')}</tr>`;
    const rows = [];
    for (const sid in k) {
      const s = k[sid];
      const get = (p, f) => (s.periods[String(p.id)] || {})[f];
      const q = p => { const e = s.periods[String(p.id)]; if (!e) return ''; return e.quality === 'good' ? '' : `<span class="badge ${e.quality === 'fair' ? 'warn' : 'bad'}" title="格點覆蓋率 ${(e.cov_cells * 100).toFixed(0)}%">${e.quality === 'fair' ? '中' : '低'}</span>`; };
      rows.push(`<tr><td rowspan="3"><b>${s.name}</b></td><td>流軸經度 (°E)</td>${periods.map(p => `<td class="num">${C.fmt(get(p, 'axis_lon'), 2)}</td>`).join('')}</tr>
        <tr><td>核心流速 (m/s)</td>${periods.map(p => `<td class="num">${C.fmt(get(p, 'core_speed'), 3)}</td>`).join('')}</tr>
        <tr><td>法向輸送 (Sv)</td>${periods.map(p => `<td class="num">${C.fmt(get(p, 'transport_Sv'), 2)} ${q(p)}</td>`).join('')}</tr>`);
    }
    return `<div class="tblwrap"><table class="tbl"><thead>${head}</thead><tbody>${rows.join('')}</tbody></table></div>
      <p class="small muted" style="margin:8px 0 0">輸送量 = Σ v·Δx·Δz（10–500 m，僅計有觀測格點），為下限估計。標記「中／低」者格點覆蓋率不足 60%／35%，數值僅供參考。</p>`;
  }

  function transportChart() {
    const c = C.chart('st-transport'); if (!c) return;
    const B = C.chartBase();
    const k = C.S.stats.kuroshio;
    const periods = C.S.manifest.periods;
    const sids = Object.keys(k);
    c.setOption({
      ...B,
      legend: { ...B.legend, data: sids.map(s => k[s].name), type: 'scroll' },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => v == null ? '—' : v + ' Sv' },
      grid: { left: 60, right: 20, top: 40, bottom: 56 },
      xAxis: { ...B.axisCommon, type: 'category', data: periods.map(p => p.zh.replace(/\s*\(.*\)/, '')), axisLabel: { ...B.axisCommon.axisLabel, interval: 0, rotate: 16 } },
      yAxis: { ...B.axisCommon, type: 'value', name: '法向體積輸送 (Sv)' },
      series: sids.map((sid, i) => ({
        name: k[sid].name, type: 'bar', barMaxWidth: 15,
        itemStyle: { color: C.seriesColor(i), borderRadius: [3, 3, 0, 0] },
        data: periods.map(p => { const e = k[sid].periods[String(p.id)]; return e ? e.transport_Sv : null; })
      }))
    }, true);
  }

  function axisChart() {
    const c = C.chart('st-axis'); if (!c) return;
    const B = C.chartBase();
    const k = C.S.stats.kuroshio;
    const sid = ['K23', 'K24', 'K22', 'K25'].find(s => k[s]) || Object.keys(k)[0];
    const s = k[sid];
    const ps = C.S.manifest.periods.filter(p => s.periods[String(p.id)]);
    c.setOption({
      ...B,
      legend: { ...B.legend, data: ps.map(p => p.zh.replace(/\s*\(.*\)/, '')), type: 'scroll' },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'cross' }, valueFormatter: v => v == null ? '—' : v + ' m/s' },
      grid: { left: 58, right: 20, top: 40, bottom: 46 },
      xAxis: { ...B.axisCommon, type: 'value', scale: true, name: '經度 (°E)', nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...B.axisCommon, type: 'value', name: '0–50 m 平均流速 (m/s)', nameLocation: 'middle', nameGap: 46 },
      series: ps.map((p, i) => {
        const e = s.periods[String(p.id)];
        return {
          name: p.zh.replace(/\s*\(.*\)/, ''), type: 'line', symbol: 'circle', symbolSize: 5,
          lineStyle: { width: 2, color: C.seriesColor(i) }, itemStyle: { color: C.seriesColor(i) },
          data: e.profile_lon.map((x, j) => [x, e.profile_spd[j]])
        };
      })
    }, true);
    document.getElementById('st-axis-title').textContent = `流速橫向結構：${s.name}`;
  }

  function regionProfileChart() {
    const c = C.chart('st-prof'); if (!c) return;
    const B = C.chartBase();
    const pr = C.S.stats.profiles.ctd[V.region] || {};
    const ps = C.S.manifest.periods.filter(p => pr[String(p.id)]);
    c.setOption({
      ...B,
      legend: { ...B.legend, data: ps.map(p => p.zh.replace(/\s*\(.*\)/, '')) },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'cross' } },
      grid: { left: 66, right: 20, top: 36, bottom: 46 },
      xAxis: { ...B.axisCommon, type: 'value', scale: true, name: '水溫 (°C)', nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...B.axisCommon, type: 'value', inverse: true, min: 0, max: 1000, name: '深度 (m)', nameLocation: 'middle', nameGap: 42 },
      series: ps.map((p, i) => {
        const d = pr[String(p.id)];
        return {
          name: p.zh.replace(/\s*\(.*\)/, ''), type: 'line', symbol: 'none',
          lineStyle: { width: 2, color: C.seriesColor(i) }, itemStyle: { color: C.seriesColor(i) },
          data: d.z.map((z, j) => [d.t[j], z])
        };
      })
    }, true);
  }

  function tsChart() {
    const c = C.chart('st-ts'); if (!c) return;
    const B = C.chartBase();
    const wm = C.S.stats.water_masses;
    const codes = Object.keys(wm);
    c.setOption({
      ...B,
      legend: { ...B.legend, data: codes.map(rname), type: 'scroll' },
      tooltip: {
        ...B.tooltip, trigger: 'item',
        formatter: s => `${s.seriesName}<br>σt ≈ ${C.fmt(s.data[3], 2)}　平均深度 ${C.fmt(s.data[2], 0)} m<br>鹽度 <b>${C.fmt(s.data[0], 3)}</b> psu　水溫 <b>${C.fmt(s.data[1], 2)}</b> °C`
      },
      grid: { left: 66, right: 20, top: 36, bottom: 46 },
      xAxis: { ...B.axisCommon, type: 'value', scale: true, name: '鹽度 (psu)', nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...B.axisCommon, type: 'value', scale: true, name: '水溫 (°C)', nameLocation: 'middle', nameGap: 42 },
      series: codes.map((rc, i) => ({
        name: rname(rc), type: 'line', symbol: 'circle', symbolSize: 5,
        lineStyle: { width: 2, color: C.seriesColor(i) }, itemStyle: { color: C.seriesColor(i) },
        data: wm[rc].s.map((s, j) => [s, wm[rc].t[j], wm[rc].z[j], wm[rc].sigma[j]])
      }))
    }, true);
  }

  function corrChart() {
    const c = C.chart('st-corr'); if (!c) return;
    const B = C.chartBase();
    const cr = C.S.stats.correlations;
    const vars = cr.vars;
    const data = [];
    vars.forEach((x, i) => vars.forEach((y, j) => {
      const v = (cr.matrix[x] || {})[y];
      if (v != null) data.push([i, j, +v.toFixed(3)]);
    }));
    c.setOption({
      ...B,
      tooltip: { ...B.tooltip, trigger: 'item', formatter: p => `${lab(vars[p.data[0]])} × ${lab(vars[p.data[1]])}<br>Spearman ρ = <b>${p.data[2]}</b>` },
      grid: { left: 118, right: 78, top: 12, bottom: 96 },
      xAxis: { ...B.axisCommon, type: 'category', data: vars.map(lab), splitLine: { show: false }, axisLabel: { ...B.axisCommon.axisLabel, rotate: 40, interval: 0 } },
      yAxis: { ...B.axisCommon, type: 'category', data: vars.map(lab), splitLine: { show: false }, axisLabel: { ...B.axisCommon.axisLabel, interval: 0 } },
      visualMap: {
        min: -1, max: 1, calculable: true, orient: 'vertical', right: 4, top: 'middle', itemHeight: 170,
        inRange: { color: C.ramp('diverge') }, textStyle: { color: C.css('--ink-2'), fontSize: 11 }
      },
      series: [{
        type: 'heatmap', data,
        itemStyle: { borderColor: C.css('--surface-1'), borderWidth: 1 },
        label: { show: true, fontSize: 10, color: C.css('--ink'), formatter: p => Math.abs(p.data[2]) >= 0.35 ? p.data[2] : '' }
      }]
    }, true);
  }

  function keyFindings() {
    const t = C.S.stats.tests;
    const f = (pair, v, r) => t.find(x => x.pair === pair && x.var === v && x.region === r);
    const kk = C.S.stats.kuroshio;
    const k23 = kk.K23 && kk.K23.periods['0'];
    const tws = kk.TWS24 && kk.TWS24.periods;
    const sstD = f('夏−冬', 'sst', 'ALLR'), mldD = f('夏−冬', 'mld', 'ALLR');
    const items = [];
    if (sstD) items.push(`<div class="kpi"><div class="lab">夏—冬表層水溫差</div><div class="val">+${C.fmt(sstD.diff_mean, 2)}<small>°C</small></div>
      <div class="note">n=${sstD.n} 配對格點・95% CI ${C.fmt(sstD.ci95[0], 2)}–${C.fmt(sstD.ci95[1], 2)}・${C.pBadge(sstD.p_t)}</div></div>`);
    if (mldD) items.push(`<div class="kpi"><div class="lab">夏—冬混合層深度差</div><div class="val">${C.fmt(mldD.diff_mean, 1)}<small>m</small></div>
      <div class="note">夏季顯著變淺・Cohen's d = ${mldD.cohen_d}・${C.pBadge(mldD.p_t)}</div></div>`);
    if (k23) items.push(`<div class="kpi"><div class="lab">黑潮核心流速（23°N）</div><div class="val">${C.fmt(k23.core_speed, 2)}<small>m/s</small></div>
      <div class="note">流軸位於 ${C.fmt(k23.axis_lon, 2)}°E・全年平均輸送 ${C.fmt(k23.transport_Sv, 1)} Sv</div></div>`);
    if (tws && tws['15'] && tws['13']) items.push(`<div class="kpi"><div class="lab">臺灣海峽輸送（24°N）</div><div class="val">${C.fmt(tws['15'].transport_Sv, 2)}<small>Sv 夏</small></div>
      <div class="note">冬季 ${C.fmt(tws['13'].transport_Sv, 2)} Sv・全年 ${C.fmt(tws['0'].transport_Sv, 2)} Sv</div></div>`);
    return items.join('');
  }

  function render() {
    const host = document.getElementById('view-stats');
    const groupVars = V.group === 'ctd'
      ? Object.keys(C.S.stats.ctd_stats) : Object.keys(C.S.stats.adcp_stats);
    if (!groupVars.includes(V.variable)) V.variable = groupVars[0];
    host.innerHTML = `
      <div class="kpis" style="margin-bottom:14px">${keyFindings()}</div>

      <div class="card"><h3>分區 × 時段統計</h3>
        <div class="toolbar" style="box-shadow:none;margin-bottom:12px">
          <label class="fld">指標群<select id="st-group">
            <option value="ctd"${V.group === 'ctd' ? ' selected' : ''}>水文指標（CTD）</option>
            <option value="adcp"${V.group === 'adcp' ? ' selected' : ''}>流場指標（SADCP）</option></select></label>
          <label class="fld">指標<select id="st-var">${groupVars.map(v => `<option value="${v}"${V.variable === v ? ' selected' : ''}>${lab(v)}${unit(v) ? '（' + unit(v) + '）' : ''}</option>`).join('')}</select></label>
          <label class="fld">統計量<select id="st-stat">${[['mean', '平均'], ['median', '中位數'], ['sd', '標準差'], ['p10', 'P10'], ['p90', 'P90'], ['min', '最小'], ['max', '最大']].map(s => `<option value="${s[0]}"${V.stat === s[0] ? ' selected' : ''}>${s[1]}</option>`).join('')}</select></label>
          <label class="fld">&nbsp;<button class="btn" id="st-csv">匯出本表 CSV</button></label>
        </div>
        <div id="st-table"></div>
        <div id="st-season" class="chart" style="height:330px;margin-top:14px"></div>
      </div>

      <div class="card"><h3>季節差異顯著性檢定</h3>
        <div class="chips" style="margin-bottom:10px">
          ${['夏−冬', '西南季風−東北季風'].map(p => `<button class="chip" data-pair="${p}" aria-pressed="${V.pair === p}">${p}</button>`).join('')}
        </div>
        <div id="st-tests"></div>
        <p class="small muted" style="margin:10px 0 0">同一格點配對比較（paired t 檢定，並以 Wilcoxon 符號檢定佐證）。數值為兩時段差值平均；
        紅色代表顯著增加、藍色代表顯著減少，標示 n.s. 者未達 α = 0.05。滑鼠停留可看 n、95% 信賴區間、Cohen's d 與 p 值。
        注意：格點在時間上非獨立重複觀測，p 值宜視為空間一致性的強度指標。</p>
      </div>

      <div class="card"><h3>黑潮與海峽流量分析</h3>
        <div id="st-transport-tbl"></div>
        <div id="st-transport" class="chart" style="height:330px;margin-top:14px"></div>
        <h4 id="st-axis-title" style="margin-top:16px">流速橫向結構</h4>
        <div id="st-axis" class="chart" style="height:320px"></div>
      </div>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(360px,1fr));margin-top:14px">
        <div class="card"><h3>分區平均溫度垂直結構</h3>
          <label class="fld" style="margin-bottom:8px">海域分區<select id="st-region" style="max-width:230px">
            ${C.S.stats.meta.regions.map(r => `<option value="${r.code}"${V.region === r.code ? ' selected' : ''}>${r.zh}</option>`).join('')}</select></label>
          <div id="st-prof" class="chart" style="height:400px"></div></div>
        <div class="card"><h3>分區 T–S 水團特徵（全年平均）</h3>
          <div id="st-ts" class="chart" style="height:400px"></div>
          <p class="small muted" style="margin:8px 0 0">以 σt 每 0.25 kg/m³ 分層平均後連線。西菲律賓海與黑潮流域可見 σt≈24.5 的次表層高鹽核（NPTW）與 σt≈26.8 的低鹽核（NPIW）。</p></div>
      </div>

      <div class="card" style="margin-top:14px"><h3>指標間空間相關矩陣（Spearman ρ，全年平均場）</h3>
        <div id="st-corr" class="chart" style="height:520px"></div>
        <p class="small muted" style="margin:8px 0 0">以同一 0.25° 格點上 CTD 與 SADCP 指標配對計算（n = ${C.S.stats.correlations.n_joint} 格點）。僅顯示 |ρ| ≥ 0.35 的數值標籤。</p>
      </div>`;

    document.getElementById('st-table').innerHTML = statsTable();
    document.getElementById('st-tests').innerHTML = testsTable();
    document.getElementById('st-transport-tbl').innerHTML = transportTable();
    seasonChart(); transportChart(); axisChart(); regionProfileChart(); tsChart(); corrChart();
    bind();
  }

  function bind() {
    const $ = id => document.getElementById(id);
    $('st-group').onchange = e => { V.group = e.target.value; V.variable = Object.keys(V.group === 'ctd' ? C.S.stats.ctd_stats : C.S.stats.adcp_stats)[0]; render(); };
    $('st-var').onchange = e => { V.variable = e.target.value; $('st-table').innerHTML = statsTable(); seasonChart(); };
    $('st-stat').onchange = e => { V.stat = e.target.value; $('st-table').innerHTML = statsTable(); seasonChart(); };
    $('st-region').onchange = e => { V.region = e.target.value; regionProfileChart(); };
    document.querySelectorAll('[data-pair]').forEach(b => b.onclick = () => {
      V.pair = b.dataset.pair;
      document.querySelectorAll('[data-pair]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pair === V.pair));
      $('st-tests').innerHTML = testsTable();
    });
    $('st-csv').onclick = () => {
      const src = V.group === 'ctd' ? C.S.stats.ctd_stats : C.S.stats.adcp_stats;
      const tbl = src[V.variable] || {};
      const rows = [];
      for (const rc in tbl) for (const p in tbl[rc]) {
        const d = tbl[rc][p];
        rows.push([rc, rname(rc), p, pname(p), V.variable, unit(V.variable), d.n, d.mean, d.sd, d.min, d.p10, d.median, d.p90, d.max]);
      }
      C.download(`twCTD-ADCP_stats_${V.variable}.csv`,
        C.toCSV(['region_code', 'region', 'period_id', 'period', 'variable', 'unit', 'n', 'mean', 'sd', 'min', 'p10', 'median', 'p90', 'max'], rows), 'text/csv');
    };
  }

  global.Stats = { render };
})(window);

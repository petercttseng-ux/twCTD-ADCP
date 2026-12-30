/* 總覽、資料下載／API、資料說明 三個頁面 */
(function (global) {
  'use strict';
  const C = global.Core;
  const pname = id => (C.S.manifest.periods.find(p => p.id === +id) || {}).zh || id;

  /* ===================== 總覽 ===================== */
  function overview() {
    const m = C.S.stats.meta, cov = C.S.stats.coverage, k = C.S.stats.kuroshio;
    const t = C.S.stats.tests;
    const f = (pair, v, r) => t.find(x => x.pair === pair && x.var === v && x.region === r);
    const sstD = f('夏−冬', 'sst', 'ALLR'), mldD = f('夏−冬', 'mld', 'ALLR'),
      ohcD = f('夏−冬', 'ohc100', 'ALLR'), tws = k.TWS24 && k.TWS24.periods,
      k23 = k.K23 && k.K23.periods['0'];
    const ekeTop = topEKE();

    document.getElementById('view-overview').innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <h2 style="margin-bottom:6px">臺灣周邊海域 CTD 與 SADCP 觀測展示系統</h2>
        <p class="muted" style="margin-bottom:12px">資料來源：臺灣海洋學門資料庫（ODB）15 分網格氣候平均場 — 提供西北太平洋、臺灣海峽、東海與南海海域的水文與流場結構。
        本系統將 ${(m.ctd_rows + m.adcp_rows).toLocaleString()} 筆網格觀測整理為可即時查詢的水平分布、垂直剖面、斷面與統計分析模組。</p>
        <div class="kpis">
          <div class="kpi"><div class="lab">CTD 溫鹽密度觀測</div><div class="val">${m.ctd_rows.toLocaleString()}<small>筆</small></div>
            <div class="note">${m.ctd_profiles.toLocaleString()} 條剖面・最深 5,600 db</div></div>
          <div class="kpi"><div class="lab">SADCP 流速觀測</div><div class="val">${m.adcp_rows.toLocaleString()}<small>筆</small></div>
            <div class="note">${m.adcp_profiles.toLocaleString()} 條剖面・10–500 m</div></div>
          <div class="kpi"><div class="lab">空間解析度</div><div class="val">0.25<small>°</small></div>
            <div class="note">109.25–156.25°E　5–32°N</div></div>
          <div class="kpi"><div class="lab">時段分層</div><div class="val">7<small>類</small></div>
            <div class="note">全年・四季・雙季風期</div></div>
        </div>
      </div>

      <div class="card">
        <h3>統計分析重點發現</h3>
        <div class="kpis" style="margin:10px 0 14px">
          ${sstD ? kpi('表層水溫季節振幅', '+' + C.fmt(sstD.diff_mean, 2), '°C', `夏季高於冬季，n=${sstD.n} 配對格點，${sigTxt(sstD)}`) : ''}
          ${mldD ? kpi('混合層季節變化', C.fmt(mldD.diff_mean, 1), 'm', `夏季顯著變淺（Cohen's d = ${mldD.cohen_d}），${sigTxt(mldD)}`) : ''}
          ${ohcD ? kpi('0–100 m 熱含量季節差', '+' + C.fmt(ohcD.diff_mean, 2), '10⁹ J/m²', `夏季熱含量增加約 ${(ohcD.diff_mean / 9.5 * 100).toFixed(0)}%，${sigTxt(ohcD)}`) : ''}
          ${k23 ? kpi('黑潮核心流速（23°N）', C.fmt(k23.core_speed, 2), 'm/s', `流軸在 ${C.fmt(k23.axis_lon, 2)}°E，全年輸送 ${C.fmt(k23.transport_Sv, 1)} Sv`) : ''}
          ${tws ? kpi('臺灣海峽夏季輸送', C.fmt(tws['15'].transport_Sv, 2), 'Sv', `冬季僅 ${C.fmt(tws['13'].transport_Sv, 2)} Sv，呈明顯季節調制`) : ''}
          ${ekeTop ? kpi('流速變異能量最強', ekeTop.name, '', `中位數 ${C.fmt(ekeTop.eke, 0)} cm²/s²，居各分區之首`) : ''}
        </div>
        <ul class="small" style="margin:0;padding-left:20px;line-height:1.9">
          <li><b>層化的季節循環清楚可辨。</b>夏季表層增溫使混合層由冬季平均 ${C.fmt(mldSeason(13), 1)} m 淺化至 ${C.fmt(mldSeason(15), 1)} m，同時溫躍層上抬並增強，兩者皆通過配對檢定（p &lt; 0.001）。</li>
          <li><b>黑潮訊號在 121.5–122.0°E 之間高度穩定。</b>四個緯度斷面（22–25°N）偵測到的流軸位置全年變動不超過 0.25–0.5°，核心流速 0.85–1.16 m/s，輸送量 15–23 Sv，與文獻報告的黑潮流量量級一致。</li>
          <li><b>臺灣海峽為季節反轉的通道。</b>24°N 斷面北向輸送夏季 ${C.fmt(tws ? tws['15'].transport_Sv : NaN, 2)} Sv、冬季 ${C.fmt(tws ? tws['13'].transport_Sv : NaN, 2)} Sv，反映西南季風增強與東北季風期中國沿岸流南下的抵消作用。</li>
          <li><b>水團結構分明。</b>T–S 分析在黑潮流域與西菲律賓海可辨識 σt≈24.5 的北太平洋熱帶水高鹽核（次表層鹽度極大平均 ${C.fmt(idxMean('smax_v'), 3)} psu，深度約 ${C.fmt(idxMean('smax_d'), 0)} m），以及約 ${C.fmt(idxMean('smin_d'), 0)} m 的北太平洋中層水低鹽核。</li>
          <li><b>流場恆定度區分「流」與「渦」。</b>黑潮主軸的流向恆定度可達 0.8 以上，南海與東海陸棚多在 0.3–0.5，顯示該處平均流弱而變異大，屬渦動與潮流主導。
          臺灣海峽的變異動能（EKE 欄位）最高，主因是強潮流造成的往復變異而非中尺度渦，判讀時應與恆定度合看。</li>
        </ul>
      </div>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr));margin-top:14px">
        <div class="card"><h3>各時段資料量</h3><div id="ov-cov" class="chart"></div>
          <p class="small muted" style="margin:8px 0 0">網格氣候平均場依季節分層，各時段的可用格點數不同；「全年」為所有航次的合成，覆蓋最完整。</p></div>
        <div class="card"><h3>使用指引</h3>
          <ol class="small" style="padding-left:20px;line-height:1.9;margin:0">
            <li><b>水平分布圖</b>：挑選資料集、變數、時段與深度層，觀察某一層的水平結構；SADCP 圖層可疊加流向箭矢。點選任一格點即展開該點剖面。</li>
            <li><b>垂直剖面</b>：輸入或由地圖帶入座標，疊比多個時段的溫、鹽、密度與流速剖面，陰影帶為 ±1 標準差。</li>
            <li><b>斷面分析</b>：沿固定緯度或經度切出深度—距離填色圖，內建黑潮與海峽等常用斷面，並即時估算法向體積輸送。</li>
            <li><b>統計報表</b>：分區 × 時段的完整統計摘要、季節差異檢定、流量分析、水團 T–S 與指標相關矩陣。</li>
            <li><b>資料下載</b>：依條件篩選後匯出 CSV／JSON，或直接以靜態 API 端點在自己的程式中取用。</li>
          </ol></div>
      </div>`;
    covChart(cov);
  }

  const kpi = (lab, val, unit, note) =>
    `<div class="kpi"><div class="lab">${lab}</div><div class="val">${val}${unit ? `<small>${unit}</small>` : ''}</div><div class="note">${note}</div></div>`;
  const sigTxt = t => t.p_t < 0.001 ? '配對 t 檢定 p &lt; 0.001' : 'p = ' + t.p_t.toFixed(3);

  function mldSeason(p) {
    const d = ((C.S.stats.ctd_stats.mld || {}).ALLR || {})[String(p)];
    return d ? d.mean : NaN;
  }
  function idxMean(v) {
    const d = ((C.S.stats.ctd_stats[v] || {}).ALLR || {})['0'];
    return d ? d.mean : NaN;
  }
  function topEKE() {
    const tbl = (C.S.stats.adcp_stats.eke || {});
    let best = null;
    for (const rc in tbl) {
      if (rc === 'ALLR') continue;
      const d = tbl[rc]['0']; if (!d) continue;
      if (!best || d.median > best.eke) best = { code: rc, eke: d.median };
    }
    if (!best) return null;
    const r = C.S.stats.meta.regions.find(x => x.code === best.code);
    return { name: r ? r.zh : best.code, eke: best.eke };
  }

  function covChart(cov) {
    const c = C.chart('ov-cov'); if (!c) return;
    const B = C.chartBase();
    const ps = C.S.manifest.periods;
    c.setOption({
      ...B,
      legend: { ...B.legend, data: ['CTD 觀測筆數', 'SADCP 觀測筆數'] },
      tooltip: { ...B.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => Number(v).toLocaleString() + ' 筆' },
      grid: { left: 66, right: 18, top: 36, bottom: 58 },
      xAxis: { ...B.axisCommon, type: 'category', data: ps.map(p => p.zh.replace(/\s*\(.*\)/, '')), axisLabel: { ...B.axisCommon.axisLabel, interval: 0, rotate: 20 } },
      yAxis: { ...B.axisCommon, type: 'value', name: '觀測筆數', nameLocation: 'middle', nameGap: 50 },
      series: [
        { name: 'CTD 觀測筆數', type: 'bar', barMaxWidth: 20, itemStyle: { color: C.seriesColor(0), borderRadius: [3, 3, 0, 0] }, data: ps.map(p => (cov.ctd[String(p.id)] || {}).rows || 0) },
        { name: 'SADCP 觀測筆數', type: 'bar', barMaxWidth: 20, itemStyle: { color: C.seriesColor(1), borderRadius: [3, 3, 0, 0] }, data: ps.map(p => (cov.adcp[String(p.id)] || {}).rows || 0) }
      ]
    }, true);
  }

  /* ===================== 資料下載 / API ===================== */
  const Q = { ds: 'ctd', period: 0, w: 118, e: 126, s: 20, n: 26, zmin: 0, zmax: 500, rows: null };

  function dataPage() {
    const ps = C.S.manifest.periods;
    const base = location.href.replace(/[^/]*$/, '');
    document.getElementById('view-data').innerHTML = `
      <div class="card"><h3>條件篩選與匯出</h3>
        <div class="toolbar" style="box-shadow:none">
          <label class="fld">資料集<select id="d-ds">
            <option value="ctd">CTD 溫鹽密度</option><option value="adcp">SADCP 流場</option></select></label>
          <label class="fld">時段<select id="d-per">${ps.map(p => `<option value="${p.id}">${p.zh}</option>`).join('')}</select></label>
          <div class="sep"></div>
          <label class="fld">經度範圍<span style="display:flex;gap:4px;align-items:center">
            <input type="number" id="d-w" step="0.25" value="${Q.w}" style="width:84px"><span class="muted">–</span>
            <input type="number" id="d-e" step="0.25" value="${Q.e}" style="width:84px"></span></label>
          <label class="fld">緯度範圍<span style="display:flex;gap:4px;align-items:center">
            <input type="number" id="d-s" step="0.25" value="${Q.s}" style="width:84px"><span class="muted">–</span>
            <input type="number" id="d-n" step="0.25" value="${Q.n}" style="width:84px"></span></label>
          <label class="fld">深度範圍 (m/db)<span style="display:flex;gap:4px;align-items:center">
            <input type="number" id="d-zmin" step="10" value="${Q.zmin}" style="width:84px"><span class="muted">–</span>
            <input type="number" id="d-zmax" step="10" value="${Q.zmax}" style="width:84px"></span></label>
          <div class="sep"></div>
          <label class="fld">&nbsp;<button class="btn primary" id="d-run">查詢</button></label>
          <label class="fld">&nbsp;<button class="btn" id="d-csv">匯出 CSV</button></label>
          <label class="fld">&nbsp;<button class="btn" id="d-json">匯出 JSON</button></label>
        </div>
        <div id="d-result"><p class="muted small">設定條件後按「查詢」。查詢完全在瀏覽器端完成，不會將任何資料送往伺服器。</p></div>
      </div>

      <div class="card"><h3>預先產製的下載檔</h3>
        <table class="tbl"><thead><tr><th>檔案</th><th style="text-align:left">說明</th><th>格式</th></tr></thead><tbody>
          <tr><td style="text-align:left"><a href="data/download/ctd_derived_indices.csv?v=20261217" download>ctd_derived_indices.csv</a></td>
            <td style="text-align:left">每格點每時段的水文衍生指標（混合層、溫躍層、D20、熱含量、水團核等 17 項）</td><td>CSV</td></tr>
          <tr><td style="text-align:left"><a href="data/download/adcp_derived_indices.csv" download>adcp_derived_indices.csv</a></td>
            <td style="text-align:left">每格點每時段的流場衍生指標（分層平均流、EKE、恆定度、垂直剪切等 10 項）</td><td>CSV</td></tr>
          <tr><td style="text-align:left"><a href="data/stats.json" download>stats.json</a></td>
            <td style="text-align:left">完整統計分析結果：分區統計、檢定、剖面、黑潮流量、水團、相關矩陣</td><td>JSON</td></tr>
          <tr><td style="text-align:left"><a href="data/manifest.json" download>manifest.json</a></td>
            <td style="text-align:left">資料清單與二進位切片解碼參數</td><td>JSON</td></tr>
        </tbody></table>
      </div>

      <div class="card"><h3>靜態 JSON / 二進位 API</h3>
        <p class="small">所有端點皆為靜態檔案，可直接以 <code>fetch</code>、<code>requests</code> 或 <code>curl</code> 取用，支援跨來源請求。基底位址：<code>${base}</code></p>
        <div class="scrollx"><table class="tbl"><thead><tr><th style="text-align:left">端點</th><th style="text-align:left">內容</th></tr></thead><tbody>
          <tr><td style="text-align:left"><code>data/manifest.json</code></td><td style="text-align:left">欄位定義、量化參數、各時段檔案與筆數</td></tr>
          <tr><td style="text-align:left"><code>data/stats.json</code></td><td style="text-align:left">統計分析成果</td></tr>
          <tr><td style="text-align:left"><code>data/derived_ctd.json</code></td><td style="text-align:left">水文衍生指標（欄式陣列）</td></tr>
          <tr><td style="text-align:left"><code>data/derived_adcp.json</code></td><td style="text-align:left">流場衍生指標（欄式陣列）</td></tr>
          <tr><td style="text-align:left"><code>data/ctd/p{時段}.bin</code></td><td style="text-align:left">CTD 觀測切片（Int16 欄優先）</td></tr>
          <tr><td style="text-align:left"><code>data/adcp/p{時段}.bin</code></td><td style="text-align:left">SADCP 觀測切片（Int16 欄優先）</td></tr>
        </tbody></table></div>
        <h4 style="margin-top:14px">二進位格式</h4>
        <p class="small">每個 <code>.bin</code> 為 little-endian <code>Int16Array</code>，以「欄優先」排列：第 <i>i</i> 欄佔用索引 <code>[i×rows, (i+1)×rows)</code>。
        還原真值：<code>value = (int16 − offset) / scale</code>；<code>int16 === −32768</code> 表示缺值。欄序、<code>scale</code>、<code>offset</code> 與 <code>rows</code> 皆記於 manifest。</p>
        <h4 style="margin-top:12px">Python 範例</h4>
        <pre class="small" style="background:var(--surface-2);padding:12px;border-radius:8px;overflow:auto"><code>import requests, numpy as np, pandas as pd

BASE = "${base}"
man  = requests.get(BASE + "data/manifest.json").json()
spec = man["datasets"]["adcp"]
info = spec["files"]["15"]                    # 夏季

raw  = np.frombuffer(requests.get(BASE + info["file"]).content, dtype="&lt;i2")
rows = info["rows"]
df   = pd.DataFrame({
    c["name"]: np.where(raw[i*rows:(i+1)*rows] == man["na"], np.nan,
                        (raw[i*rows:(i+1)*rows] - c["offset"]) / c["scale"])
    for i, c in enumerate(spec["columns"])})

df["speed"] = np.hypot(df.u, df.v)
print(df.query("z == 20").speed.describe())</code></pre>
        <h4 style="margin-top:12px">JavaScript 範例</h4>
        <pre class="small" style="background:var(--surface-2);padding:12px;border-radius:8px;overflow:auto"><code>const man  = await (await fetch("${base}data/manifest.json")).json();
const spec = man.datasets.ctd, info = spec.files["0"];
const raw  = new Int16Array(await (await fetch("${base}" + info.file)).arrayBuffer());
const col  = name =&gt; {
  const i = spec.columns.findIndex(c =&gt; c.name === name), c = spec.columns[i];
  return Array.from(raw.subarray(i*info.rows, (i+1)*info.rows),
                    q =&gt; q === man.na ? NaN : (q - c.offset) / c.scale);
};
console.log(col("t").slice(0, 5));   // 前 5 筆水溫</code></pre>
      </div>`;
    bindData();
  }

  async function runQuery() {
    const t = await C.loadTile(Q.ds, Q.period);
    const zc = t.meta.zcol;
    const out = [];
    for (let i = 0; i < t.rows; i++) {
      const lo = t.cols.lon[i], la = t.cols.lat[i], z = t.cols[zc][i];
      if (lo < Q.w || lo > Q.e || la < Q.s || la > Q.n || z < Q.zmin || z > Q.zmax) continue;
      const r = { lon: lo, lat: la }; r[zc] = z;
      for (const c of t.meta.columns) if (!['lon', 'lat', zc].includes(c.name)) r[c.name] = round(t.cols[c.name][i]);
      if (Q.ds === 'adcp') { r.speed = round(Math.hypot(t.cols.u[i], t.cols.v[i])); r.direction = round((Math.atan2(t.cols.u[i], t.cols.v[i]) * 180 / Math.PI + 360) % 360, 1); }
      out.push(r);
    }
    Q.rows = out;
    const cols = out.length ? Object.keys(out[0]) : [];
    document.getElementById('d-result').innerHTML = out.length
      ? `<div class="small" style="margin-bottom:8px"><b>${out.length.toLocaleString()}</b> 筆符合條件（顯示前 200 筆）</div>
         <div class="tblwrap"><table class="tbl"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead>
         <tbody>${out.slice(0, 200).map(r => `<tr>${cols.map(c => `<td class="num">${r[c] == null || Number.isNaN(r[c]) ? '' : r[c]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : `<div class="notice">沒有符合條件的資料，請放寬經緯度或深度範圍。</div>`;
  }
  const round = (v, d = 4) => (v == null || !isFinite(v)) ? null : +v.toFixed(d);

  function bindData() {
    const $ = id => document.getElementById(id);
    $('d-ds').value = Q.ds; $('d-per').value = Q.period;
    const read = () => {
      Q.ds = $('d-ds').value; Q.period = +$('d-per').value;
      Q.w = +$('d-w').value; Q.e = +$('d-e').value; Q.s = +$('d-s').value; Q.n = +$('d-n').value;
      Q.zmin = +$('d-zmin').value; Q.zmax = +$('d-zmax').value;
    };
    $('d-run').onclick = async () => { read(); await runQuery(); };
    $('d-csv').onclick = async () => {
      read(); if (!Q.rows) await runQuery();
      if (!Q.rows || !Q.rows.length) return;
      const cols = Object.keys(Q.rows[0]);
      C.download(`twCTD-ADCP_${Q.ds}_p${Q.period}_query.csv`,
        C.toCSV(cols, Q.rows.map(r => cols.map(c => r[c]))), 'text/csv');
    };
    $('d-json').onclick = async () => {
      read(); if (!Q.rows) await runQuery();
      if (!Q.rows) return;
      C.download(`twCTD-ADCP_${Q.ds}_p${Q.period}_query.json`,
        JSON.stringify({ dataset: Q.ds, period: Q.period, period_label: pname(Q.period), bbox: [Q.w, Q.s, Q.e, Q.n], depth: [Q.zmin, Q.zmax], n: Q.rows.length, rows: Q.rows }, null, 1), 'application/json');
    };
  }

  /* ===================== 資料說明 ===================== */
  function docPage() {
    const m = C.S.stats.meta;
    const defs = [
      ['混合層深度 MLD', '自表層（≤10 db）起，密度較表層增加 0.125 kg/m³ 的深度，以線性內插求得（Levitus 判準）。', 'm'],
      ['等溫層深度 ILD', '水溫較表層低 0.5 °C 的深度。', 'm'],
      ['障壁層厚度 BLT', 'ILD − MLD。正值代表鹽度層化在溫躍層之上另形成障壁，抑制垂直混合。', 'm'],
      ['溫躍層深度／強度', '0–500 m 內垂直溫度梯度 dT/dz 最負處的深度，及其梯度絕對值。', 'm／°C·m⁻¹'],
      ['D20、D26', '20 °C、26 °C 等溫面深度（線性內插）。D20 常作為溫躍層代表面，D26 與颱風能量供給有關。', 'm'],
      ['0–100 m 熱含量', 'ρ·c<sub>p</sub>·∫T dz（0–100 m），取 ρ = 1025 kg/m³、c<sub>p</sub> = 3989 J·kg⁻¹·K⁻¹。', '10⁹ J/m²'],
      ['颱風熱潛勢 TCHP', 'ρ·c<sub>p</sub>·∫(T − 26) dz，自表層積分至 D26。', 'kJ/cm²'],
      ['次表層鹽度極大 / 中層鹽度極小', '50–350 m 內鹽度最大值（對應北太平洋熱帶水 NPTW）與 300–1200 m 內鹽度最小值（對應北太平洋中層水 NPIW）及其深度。', 'psu／m'],
      ['最大浮力頻率 N²', 'N² = (g/ρ)·∂σt/∂z 的剖面最大值，衡量層化強度。', '10⁻⁴ s⁻²'],
      ['渦動能 EKE', '½(u′² + v′²)，以各深度層的 u、v 標準差代入後取剖面平均。嚴格說是「平均場以外的變異動能」，在潮流強盛的臺灣海峽與陸棚區主要反映潮流變異，並非中尺度渦動能，宜與流向恆定度合併判讀。', 'cm²/s²'],
      ['流向恆定度', '|V̄| / √(|V̄|² + u′² + v′²)。趨近 1 代表流向穩定（如黑潮主軸），趨近 0 代表以往復流或渦動為主。', '—'],
      ['垂直剪切', '|V(20 m) − V(200 m)| / 180 m。', '10⁻³ s⁻¹'],
      ['法向體積輸送', 'Σ v·Δx·Δz（東西向斷面取 v、南北向取 u），Δx = 0.25° × cos φ。僅累加有觀測的格點，故為保守下限。', 'Sv (10⁶ m³/s)']
    ];
    document.getElementById('view-doc').innerHTML = `
      <div class="card"><h3>資料來源與結構</h3>
        <p class="small">${m.source}。空間解析度 ${m.grid}，CTD 範圍 109.25–156.25°E、5–31.75°N，ADCP 109.25–135°E、10–32°N。
        CTD 採用 2026/12/17 版，東北季風 10–4 月、西南季風 5–9 月。data_no 表示該格、壓力層與時段的總筆數，個別變數有效筆數可能不同。CTD 檔提供各標準壓力層的水溫、鹽度、σt 密度之平均值與標準差；SADCP 檔提供 10–500 m 每 10 m 一層的 u、v 分量平均值與標準差、合成流速與流向。
        資料為<b>氣候平均場</b>（多航次合成），並非單一時間的即時觀測，不含年際變化資訊。</p>
        <h4 style="margin-top:12px">時段代碼</h4>
        <div class="scrollx"><table class="tbl"><thead><tr><th>代碼</th><th style="text-align:left">時段</th><th style="text-align:left">說明</th><th>CTD 筆數</th><th>SADCP 筆數</th></tr></thead><tbody>
          ${C.S.manifest.periods.map(p => `<tr><td class="num">${p.id}</td><td style="text-align:left">${p.zh}</td>
            <td style="text-align:left" class="muted">${p.en}</td>
            <td class="num">${((C.S.stats.coverage.ctd[String(p.id)] || {}).rows || 0).toLocaleString()}</td>
            <td class="num">${((C.S.stats.coverage.adcp[String(p.id)] || {}).rows || 0).toLocaleString()}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="small muted" style="margin-top:8px">時段對應關係由資料本身推得：13 的表層水溫最低、17 與 13/14 高度相關（r = 0.95／0.92），18 與 15 高度相關（r = 0.95），符合冬季／東北季風期與夏季／西南季風期的分層邏輯。</p>
      </div>

      <div class="card"><h3>海域分區定義</h3>
        <div class="scrollx"><table class="tbl"><thead><tr><th>代碼</th><th style="text-align:left">分區</th><th style="text-align:left">經度範圍</th><th style="text-align:left">緯度範圍</th></tr></thead><tbody>
          ${m.regions.map(r => `<tr><td>${r.code}</td><td style="text-align:left">${r.zh}</td>
            <td style="text-align:left">${r.bbox[0]}–${r.bbox[1]}°E</td><td style="text-align:left">${r.bbox[2]}–${r.bbox[3]}°N</td></tr>`).join('')}
        </tbody></table></div>
        <p class="small muted" style="margin-top:8px">分區為矩形方塊，依序判定、不重疊；未落入任何方塊的格點不列入分區統計，但仍納入「全海域」。</p>
      </div>

      <div class="card"><h3>衍生指標定義</h3>
        <div class="scrollx"><table class="tbl"><thead><tr><th style="text-align:left">指標</th><th style="text-align:left">定義</th><th>單位</th></tr></thead><tbody>
          ${defs.map(d => `<tr><td style="text-align:left"><b>${d[0]}</b></td><td style="text-align:left" class="small">${d[1]}</td><td>${d[2]}</td></tr>`).join('')}
        </tbody></table></div>
      </div>

      <div class="card"><h3>品管規則與使用限制</h3>
        <ul class="small" style="padding-left:20px;line-height:1.9;margin:0">
          <li><b>D20／D26 品管</b>：僅在剖面最深壓力 ≥ 250 db（D26 為 150 db）且表層水溫 ≥ 22 °C（D26 為 26.5 °C）時採計。淺水陸棚上溫躍層概念不適用，若不篩除會產生數公尺的假性等溫面深度。</li>
          <li><b>標準差的意義</b>：資料中的標準差來自「同一格點不同航次／不同時間的觀測散布」，包含真實的短期變異與觀測誤差，並非平均值的標準誤，不可直接當作不確定度。</li>
          <li><b>輸送量為下限</b>：氣候平均場在深水區並非每個格點都有觀測，斷面積分僅累加有值格點。系統以格點覆蓋率標示可信度（≥ 60% 為良好、35–60% 為中等、&lt; 35% 為偏低）。</li>
          <li><b>統計檢定的獨立性</b>：配對檢定以「同一格點的兩個時段」為配對單位，但相鄰格點在空間上相關，有效自由度低於格點數，p 值宜視為空間一致性的強度指標而非嚴格推論。</li>
          <li><b>切片量化誤差</b>：前端二進位切片以 int16 儲存，溫、鹽、密度、流速的解析度為 0.001，深度為 1 m/db，對展示與統計用途影響可忽略；如需完整精度請使用原始 CSV。</li>
          <li><b>非即時資料</b>：本系統呈現氣候平均狀態，不適用於即時海況研判或單一事件分析。</li>
        </ul>
      </div>

      <div class="card"><h3>引用與致謝</h3>
        <p class="small">資料版權屬臺灣海洋學門資料庫（Ocean Data Bank, ODB）／國家科學及技術委員會。使用本系統之分析成果時，請一併引用原始資料來源。
        本展示系統由農業部水產試驗所建置，程式碼與資料處理流程公開於 GitHub。</p>
      </div>`;
  }

  global.Pages = { overview, dataPage, docPage };
})(window);

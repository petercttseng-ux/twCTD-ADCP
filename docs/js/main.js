/* 應用進入點：載入資料、分頁路由、佈景切換 */
(function (global) {
  'use strict';
  const C = global.Core;

  const VIEWS = [
    { id: 'overview', label: '總覽', render: () => global.Pages.overview() },
    { id: 'map', label: '水平分布圖', render: () => global.MapView.render() },
    { id: 'profile', label: '垂直剖面', render: () => global.Profile.render() },
    { id: 'section', label: '斷面分析', render: () => global.Section.render() },
    { id: 'stats', label: '統計報表', render: () => global.Stats.render() },
    { id: 'data', label: '資料下載與 API', render: () => global.Pages.dataPage() },
    { id: 'doc', label: '資料說明', render: () => global.Pages.docPage() }
  ];
  let current = 'overview';
  let booted = false;

  async function go(id, force) {
    if (!VIEWS.some(v => v.id === id)) id = 'overview';
    if (id === current && !force && document.getElementById('view-' + id).dataset.done) {
      return;
    }
    current = id;
    document.querySelectorAll('nav.tabs button').forEach(b =>
      b.setAttribute('aria-selected', b.dataset.view === id));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + id));
    if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
    const v = VIEWS.find(x => x.id === id);
    C.busy(true);
    try { await v.render(); document.getElementById('view-' + id).dataset.done = '1'; }
    catch (e) {
      console.error(e);
      document.getElementById('view-' + id).innerHTML =
        `<div class="card"><h3>載入失敗</h3><p class="small">${e.message}</p></div>`;
    }
    finally { C.busy(false); setTimeout(C.resizeAll, 50); }
  }

  function render() {
    document.querySelectorAll('.view').forEach(v => delete v.dataset.done);
    go(current, true);
  }

  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('twctd-theme', t); } catch (e) { }
    document.getElementById('theme-btn').textContent = t === 'dark' ? '☾' : (t === 'light' ? '☀' : '◐');
    document.getElementById('theme-btn').title = '佈景：' + ({ auto: '跟隨系統', light: '淺色', dark: '深色' })[t];
    if (booted) C.redrawAll();
  }

  async function boot() {
    C.busy(true);
    try {
      const [man, st, dc, da] = await Promise.all([
        C.getJSON('data/manifest.json'),
        C.getJSON('data/stats.json'),
        C.getJSON('data/derived_ctd.json'),
        C.getJSON('data/derived_adcp.json')
      ]);
      C.S.manifest = man; C.S.stats = st;
      C.S.derived.ctd = dc; C.S.derived.adcp = da;
    } catch (e) {
      document.getElementById('app').innerHTML =
        `<div class="card"><h3>資料載入失敗</h3><p>${e.message}</p>
         <p class="small muted">請確認 <code>data/</code> 目錄下的檔案已一併部署。</p></div>`;
      C.busy(false); return;
    } finally { C.busy(false); }

    const nav = document.getElementById('tabs');
    nav.innerHTML = VIEWS.map(v => `<button data-view="${v.id}" role="tab" aria-selected="false">${v.label}</button>`).join('');
    nav.querySelectorAll('button').forEach(b => b.onclick = () => go(b.dataset.view));
    document.getElementById('app').innerHTML =
      VIEWS.map(v => `<section class="view" id="view-${v.id}" role="tabpanel"></section>`).join('');

    let theme = 'auto';
    try { theme = localStorage.getItem('twctd-theme') || 'auto'; } catch (e) { }
    applyTheme(theme);
    document.getElementById('theme-btn').onclick = () => {
      const order = ['auto', 'light', 'dark'];
      const cur = (localStorage.getItem('twctd-theme') || 'auto');
      applyTheme(order[(order.indexOf(cur) + 1) % 3]);
    };
    window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'overview'));
    window.addEventListener('resize', () => { clearTimeout(boot._t); boot._t = setTimeout(C.resizeAll, 180); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (booted && !document.documentElement.getAttribute('data-theme')) C.redrawAll();
    });
    document.getElementById('gen-time').textContent = (C.S.manifest.generated || '').replace('T', ' ').replace('Z', ' UTC');

    await go(location.hash.slice(1) || 'overview', true);
    booted = true;
  }

  global.App = { go, render, boot };
  document.addEventListener('DOMContentLoaded', boot);
})(window);

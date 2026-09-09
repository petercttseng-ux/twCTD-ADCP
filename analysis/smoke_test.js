/* 網站煙霧測試：逐頁截圖並收集 console/network 錯誤 */
const { chromium } = require('playwright');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:8099/';
const OUT = process.env.SHOT || '/tmp/shots';
const TABS = ['overview', 'map', 'profile', 'section', 'stats', 'data', 'doc'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('requestfailed', r => errs.push('REQFAIL ' + r.url() + ' ' + (r.failure() || {}).errorText));
  page.on('response', r => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  for (const t of TABS) {
    await page.click(`nav.tabs button[data-view="${t}"]`);
    await page.waitForTimeout(t === 'map' ? 3500 : 2200);
    await page.screenshot({ path: `${OUT}/${t}.png`, fullPage: t !== 'map' });
  }

  // 互動測試：地圖切換至 SADCP，並點選黑潮格點
  await page.click('nav.tabs button[data-view="map"]');
  await page.waitForTimeout(1200);
  await page.selectOption('#m-kind', 'adcp');
  await page.waitForTimeout(2500);
  await page.selectOption('#m-per', '15');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/map-adcp.png` });
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.42);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/map-click.png` });

  // 斷面：切換為 SADCP 法向流速
  await page.click('nav.tabs button[data-view="section"]');
  await page.waitForTimeout(1500);
  await page.selectOption('#s-ds', 'adcp');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/section-adcp.png`, fullPage: true });

  // 資料查詢
  await page.click('nav.tabs button[data-view="data"]');
  await page.waitForTimeout(900);
  await page.click('#d-run');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/data-query.png`, fullPage: true });
  const nres = await page.locator('#d-result').innerText();

  // 深色模式
  await page.click('#theme-btn'); await page.click('#theme-btn');
  await page.click('nav.tabs button[data-view="stats"]');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/stats-dark.png`, fullPage: true });

  console.log('查詢結果首行:', nres.split('\n')[0]);
  console.log(errs.length ? '=== 錯誤 ===\n' + [...new Set(errs)].join('\n') : '無 console / network 錯誤');
  await browser.close();
})();

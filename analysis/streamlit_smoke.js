/* Streamlit 應用煙霧測試：逐頁點擊並截圖，抓取例外訊息 */
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/stshots';
const PAGES = ['概覽與資料清單', '水平分布', '垂直剖面', '斷面分析', '自訂區域統計與檢定', '指標關聯分析', '資料匯出'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await page.goto('http://localhost:8501/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(12000);

  for (const label of PAGES) {
    try {
      await page.getByText(label, { exact: true }).first().click({ timeout: 15000 });
    } catch (e) { errs.push('CLICK ' + label + ': ' + e.message.split('\n')[0]); continue; }
    await page.waitForTimeout(9000);
    const body = await page.locator('body').innerText();
    if (/Traceback|Error|Exception/i.test(body)) {
      errs.push('APP ERROR on ' + label + ': ' + body.split('\n').filter(l => /Error|Exception|line \d+/.test(l)).slice(0, 6).join(' | '));
    }
    await page.screenshot({ path: `${OUT}/${PAGES.indexOf(label)}_${label}.png`, fullPage: true });
  }
  console.log(errs.length ? errs.join('\n') : '所有頁面正常');
  await browser.close();
})();

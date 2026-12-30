# 臺灣周邊海域 CTD 及 ADCP 展示平台

以臺灣海洋學門資料庫（ODB）15 分（0.25°）網格氣候平均場為基礎，將 **604,936 筆**水文與流場觀測，
整理為可即時互動查詢的展示系統與統計分析成果。

**線上展示** → https://petercttseng-ux.github.io/twCTD-ADCP/

| 資料集 | 內容 | 筆數 | 剖面數 | 垂直範圍 |
|---|---|---:|---:|---|
| `ctd_grid15moa` | 水溫、鹽度、σt 密度（平均值與標準差） | 131,526 | 3,977 | 0–5,600 db |
| `sadcp_grid15moa` | 船載 ADCP 流速 u / v（平均值與標準差） | 473,410 | 14,665 | 10–500 m |

範圍 109.25–156.25°E、5–32°N；時段分層 7 類：全年、四季、東北季風期、西南季風期。

---

## CTD 版本

採用 [Ocean Data Bank, National Science and Technology Council](https://www.odb.ntu.edu.tw/ctd/ctd15moa/) 2026-12-17 網格統計，10 欄切片末欄 data_no 為觀測總筆數。CTD 東北季風 10–4 月、西南季風 5–9 月。統計量按新版重新計算，ADCP 保留原版。

## 系統組成

```
twCTD-ADCP/
├── docs/                     ← GitHub Pages 靜態展示網站（無需伺服器）
│   ├── index.html
│   ├── css/app.css
│   ├── js/{core,map,profile,section,stats,pages,main}.js
│   ├── vendor/               ← Leaflet 1.9.4、ECharts 5.5.1（本地化，不依賴外部 CDN）
│   └── data/                 ← Int16 切片、統計成果、衍生指標、可下載檔
├── analysis/                 ← 資料處理與統計分析流程（Python）
│   ├── common.py             ← 欄位、時段碼、海域分區定義
│   ├── derive.py             ← 逐剖面計算海洋學衍生指標
│   ├── stats.py              ← 分區統計、顯著性檢定、水團、黑潮流量
│   ├── build_tiles.py        ← 產製前端 Int16 二進位切片
│   ├── export_web.py         ← 輸出網站所需 JSON／CSV
│   └── smoke_test.js         ← 網站端對端測試（Playwright）
└── streamlit_app/            ← 所內深入分析用的 Python 互動應用
    ├── app.py
    └── loader.py
```

## 展示網站的七個模組

| 模組 | 功能 |
|---|---|
| **總覽** | 資料清單、統計重點發現、使用指引 |
| **水平分布圖** | 任選資料集／變數／時段／深度層的 0.25° 格網填色圖，SADCP 可疊加流向箭矢；點選格點展開該點剖面 |
| **垂直剖面** | 單點多時段疊比溫、鹽、密度、流速剖面（含 ±1σ 區間帶）與 T–S 圖 |
| **斷面分析** | 沿固定緯度／經度切出深度—距離填色斷面，內建黑潮與海峽常用斷面，即時估算法向體積輸送 |
| **統計報表** | 分區 × 時段統計、季節差異配對檢定、黑潮／海峽流量、分區 T–S 水團、指標相關矩陣 |
| **資料下載與 API** | 條件篩選匯出 CSV／JSON；靜態 JSON／二進位 API 與 Python、JavaScript 範例 |
| **資料說明** | 資料結構、時段碼、分區、指標定義公式、品管規則與使用限制 |

網站為**純靜態**：所有查詢、切層、內插、統計與匯出都在瀏覽器端完成，不需要後端服務。

## 統計分析摘要

分析涵蓋 27 項衍生指標與 160 組配對檢定，主要結果：

- **層化季節循環**：夏—冬表層水溫差 **+5.82 °C**（n = 232 配對格點，配對 t 檢定 p < 0.001）；
  混合層由冬季平均 45.7 m 淺化至夏季 14.4 m（**−31.1 m**，Cohen's d = −1.14）。
- **黑潮結構穩定**：22–25°N 四個斷面偵測到的流軸位置全年變動 ≤ 0.5°，核心流速 0.85–1.16 m/s；
  23°N 斷面全年法向輸送 **22.9 Sv**，與文獻報告的黑潮流量量級相符。
- **臺灣海峽季節反轉**：24°N 斷面北向輸送夏季 **2.18 Sv**、冬季 **1.16 Sv**、全年 1.79 Sv。
- **水團辨識**：次表層鹽度極大（NPTW）平均 34.63 psu、深度約 128 m；中層鹽度極小（NPIW）約 509 m。
- **流與渦的區分**：黑潮主軸流向恆定度 > 0.8；臺灣海峽變異動能最高，但主要來自潮流往復而非中尺度渦。

完整結果見 `docs/data/stats.json` 與網站「統計報表」頁。

## 重新產製資料

```bash
pip install pandas numpy scipy
export TWCTD_SRC=/path/to/twCTD1150909      # 內含 ctd_grid15moa/ 與 sadcp_grid15moa/
cd analysis
python stats.py          # → analysis/out/stats.json、衍生指標 CSV
python build_tiles.py    # → docs/data/{ctd,adcp}/p*.bin、manifest.json
python export_web.py     # → docs/data/stats.json、derived_*.json、download/*.csv
```

本機預覽網站：

```bash
cd docs && python -m http.server 8099   # 開啟 http://localhost:8099
```

端對端測試（需 Node.js 與 Playwright）：

```bash
node analysis/smoke_test.js             # 逐頁截圖並檢查 console／network 錯誤
```

## Streamlit 分析工作台

```bash
pip install -r streamlit_app/requirements.txt
streamlit run streamlit_app/app.py
```

提供自訂矩形海域統計、任意兩時段配對檢定與差值空間分布圖、指標相關與迴歸、批次匯出。
與網站共用 `docs/data/` 的同一份切片，不需要原始 CSV。

## 靜態 API

所有端點皆為靜態檔案，可直接以 `fetch` / `requests` / `curl` 取用：

| 端點 | 內容 |
|---|---|
| `data/manifest.json` | 欄位定義、量化參數（scale／offset）、各時段檔案與筆數 |
| `data/stats.json` | 統計分析成果 |
| `data/derived_ctd.json`、`data/derived_adcp.json` | 逐格點衍生指標（欄式陣列） |
| `data/ctd/p{時段}.bin`、`data/adcp/p{時段}.bin` | 觀測切片（Int16，欄優先） |

切片為 little-endian `Int16Array`，第 *i* 欄佔用索引 `[i×rows, (i+1)×rows)`；
還原真值 `value = (int16 − offset) / scale`，`int16 === −32768` 表示缺值。
完整範例見網站「資料下載與 API」頁。

## 使用限制

- 資料為**氣候平均場**（多航次合成），不含年際變化，不適用於即時海況研判或單一事件分析。
- 資料中的標準差是「同格點不同航次觀測的散布」，包含真實短期變異與觀測誤差，並非平均值的標準誤。
- 斷面體積輸送僅累加有觀測的格點，未覆蓋處不補值，為**保守下限估計**；系統以格點覆蓋率標示可信度。
- 配對檢定以同一格點的兩時段為配對單位，相鄰格點空間相關，有效自由度低於格點數，
  p 值宜視為空間一致性的強度指標而非嚴格統計推論。
- D20／D26 已施加品管（需剖面夠深且表層夠暖），避免淺水陸棚產生假性等溫面深度。

## 資料來源與授權

觀測資料版權屬**臺灣海洋學門資料庫（Ocean Data Bank, ODB）／國家科學及技術委員會**，
使用分析成果時請一併引用原始資料來源。本儲存庫的程式碼以 MIT 授權釋出。

建置：農業部水產試驗所

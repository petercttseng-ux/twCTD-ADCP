"""共用設定：欄位、時段碼、分區定義與資料載入。

資料來源：臺灣海洋學門資料庫（ODB）15 分（0.25°）網格氣候平均場
  - ctd_grid15moa : CTD 溫、鹽、密度（sigma-t）
  - sadcp_grid15moa : 船載都卜勒流剖儀（SADCP）u/v 流速
"""
from __future__ import annotations
import os
import numpy as np
import pandas as pd

UPLOAD = os.environ.get("TWCTD_SRC", "/mnt/user-data/uploads/twCTD1150909")
CTD_CSV = f"{UPLOAD}/ctd_grid15moa/ctd_grid15moa.csv"
ADCP_CSV = f"{UPLOAD}/sadcp_grid15moa/sadcp_grid15moa.csv"

# ODB 時段碼
PERIODS = {
    0: {"code": "ALL", "zh": "全年平均", "en": "Annual", "group": "annual"},
    13: {"code": "DJF", "zh": "冬季 (12–2月)", "en": "Winter", "group": "season"},
    14: {"code": "MAM", "zh": "春季 (3–5月)", "en": "Spring", "group": "season"},
    15: {"code": "JJA", "zh": "夏季 (6–8月)", "en": "Summer", "group": "season"},
    16: {"code": "SON", "zh": "秋季 (9–11月)", "en": "Autumn", "group": "season"},
    17: {"code": "NEM", "zh": "東北季風期", "en": "NE monsoon", "group": "monsoon"},
    18: {"code": "SWM", "zh": "西南季風期", "en": "SW monsoon", "group": "monsoon"},
}
PERIOD_ORDER = [0, 13, 14, 15, 16, 17, 18]

CTD_COLS = {
    "longitude(deg.)": "lon", "latitude(deg.)": "lat", "pressure(db)": "p",
    "temp_avg(deg.c)": "t", "temp_std(deg.c)": "t_sd",
    "sal_avg(psu)": "s", "sal_std(psu)": "s_sd",
    "sigma-t_avg(kg/m3)": "sig", "sigma-t_std(kg/m3)": "sig_sd",
    "time_period": "period", "data_no": "data_no",
}
ADCP_COLS = {
    "longitude(deg.)": "lon", "latitude(deg.)": "lat", "depth(m)": "z",
    "u_avg(m/s)": "u", "u_std(m/s)": "u_sd",
    "v_avg(m/s)": "v", "v_std(m/s)": "v_sd",
    "direction(deg.)": "dir", "speed(m/s)": "spd",
    "time_period": "period",
}

# 海域分區（經度下界, 經度上界, 緯度下界, 緯度上界）
REGIONS = [
    ("TWS", "臺灣海峽", 118.5, 121.0, 23.0, 25.5),
    ("ECS", "東海陸棚", 120.0, 126.5, 26.0, 32.0),
    ("KUR", "臺灣東方黑潮", 121.5, 124.5, 21.5, 25.5),
    ("LUZ", "呂宋海峽／巴士海峽", 120.0, 122.5, 18.5, 22.0),
    ("NSC", "南海北部", 111.0, 120.0, 15.0, 22.5),
    ("SSC", "南海中南部", 109.0, 118.0, 10.0, 15.0),
    ("WPS", "西菲律賓海", 124.5, 135.0, 14.0, 26.0),
]
REGION_INDEX = {r[0]: r for r in REGIONS}


def load_ctd() -> pd.DataFrame:
    df = pd.read_csv(CTD_CSV, encoding="utf-8-sig").rename(columns=CTD_COLS)
    return df[list(CTD_COLS.values())]


def load_adcp() -> pd.DataFrame:
    df = pd.read_csv(ADCP_CSV, encoding="utf-8-sig").rename(columns=ADCP_COLS)
    df = df[list(ADCP_COLS.values())]
    # direction 由 u,v 重建，補回 12 筆缺值（u=v=0 者留白）
    d = (np.degrees(np.arctan2(df["u"], df["v"])) + 360.0) % 360.0
    df["dir"] = np.where(df["dir"].isna() & (df["spd"] > 0), d, df["dir"])
    return df


def region_of(lon, lat):
    """回傳每個點所屬分區代碼（字串陣列，未歸類者為 ''）。"""
    out = np.full(len(lon), "", dtype=object)
    for code, _zh, w, e, s, n in REGIONS:
        m = (lon >= w) & (lon <= e) & (lat >= s) & (lat <= n) & (out == "")
        out[m] = code
    return out

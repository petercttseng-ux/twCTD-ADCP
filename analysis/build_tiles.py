"""將 60 萬筆觀測壓成 Int16 二進位切片，供靜態網站在瀏覽器端即時切層／剖面／斷面。

每個時段一個檔，行方向為觀測列、以「欄優先（SoA）」排列以利 gzip 壓縮：
  CTD  : lon, lat, p, t, t_sd, s, s_sd, sig, sig_sd     (9 欄)
  SADCP: lon, lat, z, u, u_sd, v, v_sd                  (7 欄)

每欄以 value = round(raw * scale + offset) 量化為 int16（-32768 保留為 NaN）。
manifest.json 記錄欄位、scale/offset、筆數與檔案大小，前端據此解碼。
"""
from __future__ import annotations
import json, os
import numpy as np
import pandas as pd

from common import PERIODS, PERIOD_ORDER, load_ctd, load_adcp

HERE = os.path.dirname(__file__)
DATA = os.path.abspath(os.path.join(HERE, "..", "docs", "data"))
NA = -32768

# 欄位: (名稱, scale, offset, 單位, 中文)
CTD_SPEC = [
    ("lon", 100, 0, "°E", "經度"), ("lat", 100, 0, "°N", "緯度"),
    ("p", 1, 0, "db", "壓力／深度"),
    ("t", 1000, 0, "°C", "水溫"), ("t_sd", 1000, 0, "°C", "水溫標準差"),
    ("s", 1000, -20000, "psu", "鹽度"), ("s_sd", 1000, 0, "psu", "鹽度標準差"),
    ("sig", 1000, 0, "kg/m³", "密度 σt"), ("sig_sd", 1000, 0, "kg/m³", "σt 標準差"),
]
CTD_SPEC.append(("data_no", 1, 0, "筆", "觀測總筆數"))
ADCP_SPEC = [
    ("lon", 100, 0, "°E", "經度"), ("lat", 100, 0, "°N", "緯度"),
    ("z", 1, 0, "m", "深度"),
    ("u", 1000, 0, "m/s", "東向流速"), ("u_sd", 1000, 0, "m/s", "東向流速標準差"),
    ("v", 1000, 0, "m/s", "北向流速"), ("v_sd", 1000, 0, "m/s", "北向流速標準差"),
]


def encode(df: pd.DataFrame, spec, path: str) -> int:
    cols = []
    for name, scale, offset, *_ in spec:
        x = pd.to_numeric(df[name], errors="coerce").to_numpy(float)
        q = np.where(np.isfinite(x), np.round(x * scale + offset), NA)
        if np.nanmax(np.abs(np.where(q == NA, 0, q))) > 32767:
            raise ValueError(f"{name} 超出 int16 範圍")
        cols.append(q.astype(np.int16))
    arr = np.concatenate(cols)  # 欄優先
    arr.tofile(path)
    return arr.nbytes


def main():
    os.makedirs(f"{DATA}/ctd", exist_ok=True)
    os.makedirs(f"{DATA}/adcp", exist_ok=True)
    ctd, adcp = load_ctd(), load_adcp()

    man = {
        "generated": pd.Timestamp.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "na": NA,
        "periods": [{"id": p, **PERIODS[p]} for p in PERIOD_ORDER],
        "datasets": {},
    }
    for key, df, spec, sub in (("ctd", ctd, CTD_SPEC, "ctd"), ("adcp", adcp, ADCP_SPEC, "adcp")):
        files = {}
        for p in PERIOD_ORDER:
            g = df[df["period"] == p].sort_values(["lon", "lat", spec[2][0]])
            if g.empty:
                continue
            fp = f"{DATA}/{sub}/p{p}.bin"
            nbytes = encode(g, spec, fp)
            files[str(p)] = {"file": f"data/{sub}/p{p}.bin", "rows": int(len(g)), "bytes": nbytes}
        num = [s for s in spec if s[0] not in ("lon", "lat", spec[2][0])]
        man["datasets"][key] = {
            "columns": [{"name": n, "scale": sc, "offset": of, "unit": u, "zh": z}
                        for n, sc, of, u, z in spec],
            "zcol": spec[2][0],
            "levels": sorted(int(v) for v in df[spec[2][0]].unique()),
            "vars": [{"name": n, "unit": u, "zh": z} for n, sc, of, u, z in num],
            "files": files,
            "rows": int(len(df)),
            "bbox": [float(df["lon"].min()), float(df["lat"].min()),
                     float(df["lon"].max()), float(df["lat"].max())],
        }
    with open(f"{DATA}/manifest.json", "w", encoding="utf-8") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
    tot = sum(v["bytes"] for d in man["datasets"].values() for v in d["files"].values())
    print(f"切片完成，共 {tot/1e6:.2f} MB")
    for k, d in man["datasets"].items():
        print(" ", k, {p: f"{v['bytes']/1e6:.2f}MB/{v['rows']}列" for p, v in d["files"].items()})


if __name__ == "__main__":
    main()

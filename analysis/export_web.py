"""輸出網站所需的統計與衍生指標檔案（docs/data/）。"""
from __future__ import annotations
import json, os, shutil
import numpy as np
import pandas as pd

HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, "out")
DATA = os.path.abspath(os.path.join(HERE, "..", "docs", "data"))

CTD_IDX = [
    ("sst", "表層水溫", "°C", 2), ("sss", "表層鹽度", "psu", 3),
    ("mld", "混合層深度", "m", 1), ("ild", "等溫層深度", "m", 1),
    ("blt", "障壁層厚度", "m", 1),
    ("thermo_d", "溫躍層深度", "m", 1), ("thermo_g", "溫躍層強度", "°C/m", 4),
    ("d20", "20°C 等溫面深度", "m", 1), ("d26", "26°C 等溫面深度", "m", 1),
    ("ohc100", "0–100 m 熱含量", "10⁹ J/m²", 3), ("tchp", "颱風熱潛勢", "kJ/cm²", 1),
    ("smax_d", "次表層鹽度極大深度", "m", 0), ("smax_v", "次表層鹽度極大值", "psu", 3),
    ("smin_d", "中層鹽度極小深度", "m", 0), ("smin_v", "中層鹽度極小值", "psu", 3),
    ("n2max", "最大浮力頻率 N²", "10⁻⁴ s⁻²", 3),
    ("bottom_p", "剖面最深壓力", "db", 0),
]
ADCP_IDX = [
    ("spd20", "20 m 流速", "m/s", 3), ("dir20", "20 m 流向", "°", 1),
    ("spd100", "0–100 m 平均流速", "m/s", 3),
    ("u100", "0–100 m 東向流", "m/s", 3), ("v100", "0–100 m 北向流", "m/s", 3),
    ("spd500", "10–500 m 平均流速", "m/s", 3),
    ("eke", "渦動能 EKE", "cm²/s²", 1), ("persist", "流向恆定度", "—", 3),
    ("shear", "20–200 m 垂直剪切", "10⁻³ s⁻¹", 3), ("zmax", "剖面最深層", "m", 0),
]


def columnar(df: pd.DataFrame, idx) -> dict:
    d = {"lon": df["lon"].round(2).tolist(), "lat": df["lat"].round(2).tolist(),
         "period": df["period"].astype(int).tolist(),
         "region": df["region"].fillna("").tolist()}
    for name, zh, unit, nd in idx:
        if name not in df.columns:
            continue
        s = pd.to_numeric(df[name], errors="coerce").round(nd)
        d[name] = [None if not np.isfinite(v) else float(v) for v in s]
    return {"fields": [{"name": n, "zh": z, "unit": u} for n, z, u, _ in idx if n in df.columns],
            "n": int(len(df)), "data": d}


def main():
    shutil.copy(f"{OUT}/stats.json", f"{DATA}/stats.json")
    cdz = pd.read_csv(f"{OUT}/ctd_derived.csv")
    adz = pd.read_csv(f"{OUT}/adcp_derived.csv")
    for fn, df, idx in (("derived_ctd.json", cdz, CTD_IDX), ("derived_adcp.json", adz, ADCP_IDX)):
        with open(f"{DATA}/{fn}", "w", encoding="utf-8") as f:
            json.dump(columnar(df, idx), f, ensure_ascii=False, separators=(",", ":"))
        print(fn, os.path.getsize(f"{DATA}/{fn}") / 1e6, "MB")
    os.makedirs(f"{DATA}/download", exist_ok=True)
    cdz.round(4).to_csv(f"{DATA}/download/ctd_derived_indices.csv", index=False)
    adz.round(4).to_csv(f"{DATA}/download/adcp_derived_indices.csv", index=False)
    print("stats.json", os.path.getsize(f"{DATA}/stats.json") / 1e6, "MB")


if __name__ == "__main__":
    main()

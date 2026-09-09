"""統計分析：分區季節統計、顯著性檢定、水團辨識、黑潮流軸與流量代理指標。

輸出 analysis/out/stats.json（供靜態網站與 Streamlit 共用）。
"""
from __future__ import annotations
import json, os
import numpy as np
import pandas as pd
from scipy import stats as sps

from common import PERIODS, PERIOD_ORDER, REGIONS, load_ctd, load_adcp, region_of
from derive import build

OUT = os.path.join(os.path.dirname(__file__), "out")
R_EARTH_DEG_KM = 111.195

# D20/D26 品管：淺水陸棚與冷水域不具溫躍層意義
def qc_d20(df):
    ok = (df["bottom_p"] >= 250) & (df["sst"] >= 22)
    return df["d20"].where(ok)


def qc_d26(df):
    ok = (df["bottom_p"] >= 150) & (df["sst"] >= 26.5)
    return df["d26"].where(ok)


def _describe(x: pd.Series) -> dict | None:
    x = pd.to_numeric(x, errors="coerce").dropna()
    if len(x) == 0:
        return None
    return {
        "n": int(len(x)),
        "mean": round(float(x.mean()), 4),
        "sd": round(float(x.std(ddof=1)), 4) if len(x) > 1 else None,
        "min": round(float(x.min()), 4),
        "p10": round(float(x.quantile(0.10)), 4),
        "median": round(float(x.median()), 4),
        "p90": round(float(x.quantile(0.90)), 4),
        "max": round(float(x.max()), 4),
    }


def regional_table(df: pd.DataFrame, variables: list[str]) -> dict:
    """{變數: {分區: {時段: 統計摘要}}}，另含 ALLR 全域。"""
    res = {}
    for v in variables:
        res[v] = {}
        for rcode in [r[0] for r in REGIONS] + ["ALLR"]:
            sub = df if rcode == "ALLR" else df[df["region"] == rcode]
            per = {}
            for p in PERIOD_ORDER:
                d = _describe(sub.loc[sub["period"] == p, v])
                if d:
                    per[str(p)] = d
            if per:
                res[v][rcode] = per
    return res


def paired_tests(df: pd.DataFrame, variables: list[str], pairs) -> list[dict]:
    """同網格點配對比較（夏−冬、西南季風−東北季風）。"""
    rows = []
    for pa, pb, label in pairs:
        A = df[df["period"] == pa].set_index(["lon", "lat"])
        B = df[df["period"] == pb].set_index(["lon", "lat"])
        common = A.index.intersection(B.index)
        for rcode, rzh, *_ in [(r[0], r[1]) for r in REGIONS] + [("ALLR", "全海域")]:
            for v in variables:
                a = pd.to_numeric(A.loc[common, v], errors="coerce")
                b = pd.to_numeric(B.loc[common, v], errors="coerce")
                reg = A.loc[common, "region"]
                m = a.notna() & b.notna() & ((reg == rcode) if rcode != "ALLR" else True)
                if m.sum() < 8:
                    continue
                d = (a[m] - b[m]).to_numpy(float)
                t, pt = sps.ttest_rel(a[m], b[m])
                try:
                    w, pw = sps.wilcoxon(d)
                except ValueError:
                    pw = np.nan
                rows.append({
                    "pair": label, "region": rcode, "var": v, "n": int(m.sum()),
                    "diff_mean": round(float(np.mean(d)), 4),
                    "diff_sd": round(float(np.std(d, ddof=1)), 4),
                    "ci95": [round(float(np.mean(d) - 1.96 * np.std(d, ddof=1) / np.sqrt(m.sum())), 4),
                             round(float(np.mean(d) + 1.96 * np.std(d, ddof=1) / np.sqrt(m.sum())), 4)],
                    "cohen_d": round(float(np.mean(d) / np.std(d, ddof=1)), 3) if np.std(d, ddof=1) > 0 else None,
                    "t": round(float(t), 3), "p_t": float(pt),
                    "p_wilcoxon": None if not np.isfinite(pw) else float(pw),
                })
    return rows


def region_profiles(ctd: pd.DataFrame, adcp: pd.DataFrame) -> dict:
    """分區平均垂直結構（標準層），供剖面圖與水團分析。"""
    ctd = ctd.copy(); ctd["region"] = region_of(ctd["lon"].to_numpy(), ctd["lat"].to_numpy())
    adcp = adcp.copy(); adcp["region"] = region_of(adcp["lon"].to_numpy(), adcp["lat"].to_numpy())
    out = {"ctd": {}, "adcp": {}}
    for rcode, *_ in REGIONS:
        sub = ctd[ctd["region"] == rcode]
        out["ctd"][rcode] = {}
        for p in PERIOD_ORDER:
            g = sub[sub["period"] == p].groupby("p").agg(
                t=("t", "mean"), s=("s", "mean"), sig=("sig", "mean"),
                t_sd=("t", "std"), s_sd=("s", "std"), n=("t", "size")).reset_index()
            g = g[(g["n"] >= 3) & (g["p"] <= 2000)]
            if len(g) >= 3:
                out["ctd"][rcode][str(p)] = {
                    "z": g["p"].round(1).tolist(),
                    "t": g["t"].round(3).tolist(), "s": g["s"].round(3).tolist(),
                    "sig": g["sig"].round(3).tolist(),
                    "t_sd": g["t_sd"].round(3).fillna(0).tolist(),
                    "s_sd": g["s_sd"].round(3).fillna(0).tolist(),
                    "n": g["n"].tolist()}
        sub = adcp[adcp["region"] == rcode]
        out["adcp"][rcode] = {}
        for p in PERIOD_ORDER:
            g = sub[sub["period"] == p].groupby("z").agg(
                u=("u", "mean"), v=("v", "mean"), n=("u", "size")).reset_index()
            g = g[g["n"] >= 3]
            if len(g) >= 3:
                out["adcp"][rcode][str(p)] = {
                    "z": g["z"].tolist(), "u": g["u"].round(4).tolist(),
                    "v": g["v"].round(4).tolist(),
                    "spd": np.hypot(g["u"], g["v"]).round(4).tolist(),
                    "n": g["n"].tolist()}
    return out


KURO_SECTIONS = [
    ("K22", "臺灣東南（22.0°N）", 22.00, 121.0, 124.0),
    ("K23", "花蓮外海（23.0°N）", 23.00, 121.5, 124.5),
    ("K24", "宜蘭外海（24.0°N）", 24.00, 121.5, 124.5),
    ("K25", "東海陸棚坡（25.0°N）", 25.00, 121.5, 125.0),
    ("K205", "呂宋海峽（20.5°N）", 20.50, 120.0, 122.5),
    ("TWS24", "臺灣海峽中線（24.0°N）", 24.00, 118.75, 120.75),
    ("TWS25", "臺灣海峽北口（25.0°N）", 25.00, 119.25, 121.25),
]
N_STD_LEVELS = 50  # SADCP 10–500 m，10 m 一層


def kuroshio(adcp: pd.DataFrame) -> dict:
    """沿固定緯度斷面偵測流軸位置、核心流速與 10–500 m 北向體積輸送代理值。

    網格氣候場在深水區並非全格點皆有資料，輸送量為「有資料格點的積分」，
    因此為下限估計；以 cov_cells（實得格點/理論格點）標示可信度。
    """
    res = {}
    for sid, name, lat, w, e in KURO_SECTIONS:
        sec = adcp[(np.isclose(adcp["lat"], lat)) & (adcp["lon"] >= w) & (adcp["lon"] <= e)]
        if sec.empty:
            continue
        n_lon_total = int(round((e - w) / 0.25)) + 1
        # 理論格點數依各經度的實際最大取樣深度（近似水深）計，避免淺水陸棚被低估
        zmax_by_lon = sec.groupby("lon")["z"].max()
        n_cells_full = float((zmax_by_lon / 10.0).sum())
        entry = {"name": name, "lat": lat, "lon_range": [w, e],
                 "n_lon_total": n_lon_total, "n_cells_full": int(n_cells_full),
                 "periods": {}}
        for p in PERIOD_ORDER:
            s = sec[sec["period"] == p]
            if s.empty:
                continue
            surf = s[s["z"] <= 50].groupby("lon").agg(u=("u", "mean"), v=("v", "mean")).reset_index()
            if surf.empty:
                continue
            surf["spd"] = np.hypot(surf["u"], surf["v"])
            k = int(surf["spd"].idxmax())
            dx = 0.25 * R_EARTH_DEG_KM * np.cos(np.radians(lat)) * 1000.0  # m
            cell = s.groupby(["lon", "z"])["v"].mean().reset_index()
            tr = float((cell["v"] * dx * 10.0).sum()) / 1e6  # Sv
            trp = float((cell.loc[cell["v"] > 0, "v"] * dx * 10.0).sum()) / 1e6
            cov = len(cell) / max(n_cells_full, 1.0)
            entry["periods"][str(p)] = {
                "axis_lon": float(surf.loc[k, "lon"]),
                "core_speed": round(float(surf.loc[k, "spd"]), 3),
                "core_dir": round(float((np.degrees(np.arctan2(surf.loc[k, "u"], surf.loc[k, "v"])) + 360) % 360), 1),
                "transport_Sv": round(tr, 2),
                "transport_pos_Sv": round(trp, 2),
                "n_cells": int(len(cell)),
                "cov_lon": round(len(surf) / n_lon_total, 3),
                "cov_cells": round(cov, 3),
                "quality": "good" if cov >= 0.6 else ("fair" if cov >= 0.35 else "poor"),
                "profile_lon": surf["lon"].round(2).tolist(),
                "profile_spd": surf["spd"].round(3).tolist(),
                "profile_v": surf["v"].round(3).tolist(),
            }
        if entry["periods"]:
            res[sid] = entry
    return res


def water_masses(ctd: pd.DataFrame) -> dict:
    """分區 T-S 特徵與指標水團（NPTW 次表層鹽度極大、NPIW 中層鹽度極小）。"""
    ctd = ctd.copy(); ctd["region"] = region_of(ctd["lon"].to_numpy(), ctd["lat"].to_numpy())
    ann = ctd[ctd["period"] == 0]
    out = {}
    for rcode, *_ in REGIONS:
        s = ann[ann["region"] == rcode]
        if len(s) < 30:
            continue
        # 以 sigma-t 分層平均，得代表性 T-S 曲線
        bins = np.arange(19.0, 28.01, 0.25)
        s = s.assign(sb=pd.cut(s["sig"], bins))
        g = s.groupby("sb", observed=True).agg(t=("t", "mean"), sal=("s", "mean"),
                                               z=("p", "mean"), n=("t", "size")).reset_index()
        g = g[g["n"] >= 5]
        out[rcode] = {
            "sigma": [round(float(i.mid), 3) for i in g["sb"]],
            "t": g["t"].round(3).tolist(), "s": g["sal"].round(3).tolist(),
            "z": g["z"].round(1).tolist(), "n": g["n"].tolist(),
            "ts_scatter": s.sample(min(len(s), 1200), random_state=1)[["s", "t", "p"]]
                           .round(3).to_numpy().tolist(),
        }
    return out


def coverage(ctd: pd.DataFrame, adcp: pd.DataFrame) -> dict:
    def cov(df, zcol):
        g = df.groupby("period").agg(rows=(zcol, "size"),
                                     cells=("lon", lambda x: len(set(zip(x, df.loc[x.index, "lat"])))),
                                     zmax=(zcol, "max")).reset_index()
        return {str(int(r.period)): {"rows": int(r.rows), "cells": int(r.cells), "zmax": float(r.zmax)}
                for r in g.itertuples()}
    return {"ctd": cov(ctd, "p"), "adcp": cov(adcp, "z")}


def correlations(cdz: pd.DataFrame, adz: pd.DataFrame) -> dict:
    """CTD 層化指標與 SADCP 動力指標的空間相關（全年平均場，同網格點配對）。"""
    a = cdz[cdz["period"] == 0].set_index(["lon", "lat"])
    b = adz[adz["period"] == 0].set_index(["lon", "lat"])
    j = a.join(b, how="inner", rsuffix="_a")
    cols = ["sst", "sss", "mld", "thermo_d", "thermo_g", "d20", "n2max",
            "spd20", "spd100", "eke", "persist", "shear"]
    cols = [c for c in cols if c in j.columns]
    sub = j[cols].apply(pd.to_numeric, errors="coerce")
    cm = sub.corr(method="spearman").round(3)
    pairs = []
    for i, x in enumerate(cols):
        for y in cols[i + 1:]:
            m = sub[x].notna() & sub[y].notna()
            if m.sum() >= 30:
                r, p = sps.spearmanr(sub.loc[m, x], sub.loc[m, y])
                pairs.append({"x": x, "y": y, "n": int(m.sum()),
                              "rho": round(float(r), 3), "p": float(p)})
    return {"vars": cols, "matrix": cm.where(cm.notna(), None).to_dict(), "pairs": pairs,
            "n_joint": int(len(j))}


def main():
    os.makedirs(OUT, exist_ok=True)
    ctd, adcp, cdz, adz = build()
    cdz["d20"] = qc_d20(cdz)
    cdz["d26"] = qc_d26(cdz)
    cdz["tchp"] = cdz["tchp"].where(cdz["d26"].notna())

    ctd_vars = ["sst", "sss", "mld", "ild", "blt", "thermo_d", "thermo_g",
                "d20", "d26", "ohc100", "tchp", "smax_d", "smax_v", "smin_d", "smin_v", "n2max"]
    adcp_vars = ["spd20", "spd100", "spd500", "u100", "v100", "eke", "persist", "shear"]

    doc = {
        "meta": {
            "title": "臺灣周邊海域 CTD 與 SADCP 氣候平均場統計分析",
            "source": "臺灣海洋學門資料庫（ODB）15 分網格氣候平均場 ctd_grid15moa / sadcp_grid15moa",
            "grid": "0.25° × 0.25°",
            "periods": {str(k): v for k, v in PERIODS.items()},
            "regions": [{"code": r[0], "zh": r[1], "bbox": [r[2], r[3], r[4], r[5]]} for r in REGIONS],
            "ctd_rows": int(len(ctd)), "adcp_rows": int(len(adcp)),
            "ctd_profiles": int(len(cdz)), "adcp_profiles": int(len(adz)),
        },
        "coverage": coverage(ctd, adcp),
        "ctd_stats": regional_table(cdz, ctd_vars),
        "adcp_stats": regional_table(adz, adcp_vars),
        "tests": paired_tests(cdz, ["sst", "sss", "mld", "thermo_d", "thermo_g", "d20", "ohc100"],
                              [(15, 13, "夏−冬"), (18, 17, "西南季風−東北季風")])
                 + paired_tests(adz, ["spd20", "spd100", "v100", "eke", "persist"],
                                [(15, 13, "夏−冬"), (18, 17, "西南季風−東北季風")]),
        "profiles": region_profiles(ctd, adcp),
        "kuroshio": kuroshio(adcp),
        "water_masses": water_masses(ctd),
        "correlations": correlations(cdz, adz),
    }
    with open(f"{OUT}/stats.json", "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    cdz.to_csv(f"{OUT}/ctd_derived.csv", index=False)
    adz.to_csv(f"{OUT}/adcp_derived.csv", index=False)
    print("stats.json bytes:", os.path.getsize(f"{OUT}/stats.json"))
    print("檢定數:", len(doc["tests"]))


if __name__ == "__main__":
    main()

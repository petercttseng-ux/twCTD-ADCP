"""由 CTD/SADCP 網格剖面計算海洋學衍生指標（每網格點、每時段一列）。

CTD 指標
  sst, sss            表層（≤10 db）溫度、鹽度
  mld                 混合層深度，密度判準 Δσt = 0.125 kg/m3（Levitus, 1982）
  ild                 等溫層深度，ΔT = 0.5 °C
  blt                 障壁層厚度 = ild − mld
  thermo_d, thermo_g  溫躍層深度與最大溫度梯度 (°C/m)
  d20, d26            20 °C、26 °C 等溫面深度（線性內插）
  ohc100              0–100 m 熱含量 (10^9 J/m2)
  tchp                26 °C 以上颱風熱潛勢 (kJ/cm2)
  smax_d, smax_v      次表層鹽度極大（50–350 m）→ 北太平洋熱帶水 NPTW
  smin_d, smin_v      中層鹽度極小（300–1200 m）→ 北太平洋中層水 NPIW
  n2max               最大浮力頻率平方 (10^-4 s^-2)
  bottom_p            剖面最深壓力（測站涵蓋深度）

SADCP 指標
  spd20, dir20        20 m 流速、流向
  u100, v100, spd100  0–100 m 深度平均流
  u500, v500, spd500  10–500 m 深度平均流
  eke                 渦動能 0.5(u'^2+v'^2) (cm2/s2)
  persist             流向恆定度 |V̄| / sqrt(|V̄|^2 + u'^2 + v'^2)
  shear               20–200 m 垂直剪切 (10^-3 /s)
  zmax                剖面最深資料層
"""
from __future__ import annotations
import numpy as np
import pandas as pd
from common import load_ctd, load_adcp, region_of

RHO, CP = 1025.0, 3989.0
G = 9.81


def _interp_depth(z, v, target, decreasing=True):
    """在剖面上找 v 首次穿越 target 的深度（線性內插）。"""
    if len(z) < 2:
        return np.nan
    if decreasing:
        if v[0] < target:
            return np.nan  # 表層已低於門檻
        idx = np.where(v < target)[0]
    else:
        if v[0] > target:
            return np.nan
        idx = np.where(v > target)[0]
    if len(idx) == 0:
        return np.nan
    i = idx[0]
    if i == 0:
        return z[0]
    v0, v1, z0, z1 = v[i - 1], v[i], z[i - 1], z[i]
    if v1 == v0:
        return z1
    return z0 + (target - v0) * (z1 - z0) / (v1 - v0)


def ctd_profile_metrics(g: pd.DataFrame) -> dict:
    g = g.sort_values("p")
    z = g["p"].to_numpy(float)
    t = g["t"].to_numpy(float)
    s = g["s"].to_numpy(float)
    sig = g["sig"].to_numpy(float)
    out = {"nlev": len(z), "bottom_p": float(z[-1])}

    surf = z <= 10
    if not surf.any():
        return out
    out["sst"] = float(t[surf][0])
    out["sss"] = float(s[surf][0])
    sig0 = sig[surf][0]

    out["mld"] = _interp_depth(z, -(sig - sig0), -0.125, decreasing=True)
    out["ild"] = _interp_depth(z, t, out["sst"] - 0.5, decreasing=True)
    if np.isfinite(out.get("mld", np.nan)) and np.isfinite(out.get("ild", np.nan)):
        out["blt"] = out["ild"] - out["mld"]

    # 溫躍層：0–500 m 內最大負溫度梯度
    m = z <= 500
    if m.sum() >= 3:
        zz, tt = z[m], t[m]
        grad = np.diff(tt) / np.diff(zz)
        k = int(np.argmin(grad))
        out["thermo_g"] = float(-grad[k])
        out["thermo_d"] = float((zz[k] + zz[k + 1]) / 2)
        # 浮力頻率 N^2 = -g/rho * d(sigma)/dz
        sg = np.diff(sig[m]) / np.diff(zz)
        out["n2max"] = float(np.nanmax(G / (1000 + sig[m][:-1]) * sg) * 1e4)

    out["d20"] = _interp_depth(z, t, 20.0)
    out["d26"] = _interp_depth(z, t, 26.0)

    # 熱含量：0–100 m
    m = z <= 100
    if m.sum() >= 3 and z[m][-1] >= 75:
        out["ohc100"] = float(RHO * CP * np.trapezoid(t[m], zz := z[m]) / 1e9)
    # 颱風熱潛勢：表層至 D26，(T-26)
    d26 = out.get("d26", np.nan)
    if np.isfinite(d26) and d26 > 0:
        m = z <= d26
        if m.sum() >= 2:
            out["tchp"] = float(RHO * CP * np.trapezoid(t[m] - 26.0, z[m]) / 1e7)  # kJ/cm2

    m = (z >= 50) & (z <= 350)
    if m.sum() >= 3:
        k = int(np.nanargmax(s[m]))
        out["smax_d"] = float(z[m][k]); out["smax_v"] = float(s[m][k])
    m = (z >= 300) & (z <= 1200)
    if m.sum() >= 3:
        k = int(np.nanargmin(s[m]))
        out["smin_d"] = float(z[m][k]); out["smin_v"] = float(s[m][k])
    return out


def _at(z, arr, target):
    if len(z) == 0:
        return np.nan
    k = int(np.argmin(np.abs(z - target)))
    return float(arr[k]) if abs(z[k] - target) <= 20 else np.nan


def adcp_profile_metrics(g: pd.DataFrame) -> dict:
    g = g.sort_values("z")
    z = g["z"].to_numpy(float)
    u = g["u"].to_numpy(float); v = g["v"].to_numpy(float)
    usd = g["u_sd"].to_numpy(float); vsd = g["v_sd"].to_numpy(float)
    out = {"nlev": len(z), "zmax": float(z[-1])}
    out["spd20"] = np.hypot(_at(z, u, 20), _at(z, v, 20))
    u20, v20 = _at(z, u, 20), _at(z, v, 20)
    if np.isfinite(u20):
        out["dir20"] = float((np.degrees(np.arctan2(u20, v20)) + 360) % 360)
    for lim, tag in ((100, "100"), (500, "500")):
        m = z <= lim
        if m.sum() >= 2:
            um, vm = float(np.mean(u[m])), float(np.mean(v[m]))
            out[f"u{tag}"], out[f"v{tag}"] = um, vm
            out[f"spd{tag}"] = float(np.hypot(um, vm))
    out["eke"] = float(0.5 * np.mean(usd ** 2 + vsd ** 2) * 1e4)  # cm2/s2
    sp = float(np.hypot(np.mean(u), np.mean(v)))
    var = float(np.mean(usd ** 2 + vsd ** 2))
    out["persist"] = sp / np.sqrt(sp ** 2 + var) if (sp ** 2 + var) > 0 else np.nan
    u200, v200 = _at(z, u, 200), _at(z, v, 200)
    if np.isfinite(u20) and np.isfinite(u200):
        out["shear"] = float(np.hypot(u20 - u200, v20 - v200) / 180 * 1e3)
    return out


def build():
    ctd = load_ctd()
    adcp = load_adcp()

    rows = []
    for (per, lon, lat), g in ctd.groupby(["period", "lon", "lat"], sort=False):
        d = ctd_profile_metrics(g)
        d.update(period=per, lon=lon, lat=lat)
        rows.append(d)
    cdz = pd.DataFrame(rows)
    cdz["region"] = region_of(cdz["lon"].to_numpy(), cdz["lat"].to_numpy())

    rows = []
    for (per, lon, lat), g in adcp.groupby(["period", "lon", "lat"], sort=False):
        d = adcp_profile_metrics(g)
        d.update(period=per, lon=lon, lat=lat)
        rows.append(d)
    adz = pd.DataFrame(rows)
    adz["region"] = region_of(adz["lon"].to_numpy(), adz["lat"].to_numpy())
    return ctd, adcp, cdz, adz


if __name__ == "__main__":
    import os
    ctd, adcp, cdz, adz = build()
    os.makedirs("out", exist_ok=True)
    cdz.to_csv("out/ctd_derived.csv", index=False)
    adz.to_csv("out/adcp_derived.csv", index=False)
    print("CTD 剖面數", len(cdz), "SADCP 剖面數", len(adz))
    print(cdz.describe().T.to_string())
    print(adz.describe().T.to_string())

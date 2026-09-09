"""讀取 docs/data 下的 Int16 切片與統計檔，供 Streamlit 應用使用。

切片格式與網站前端完全相同（單一資料來源），因此本應用不需要原始 CSV。
"""
from __future__ import annotations
import json, os
import numpy as np
import pandas as pd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "docs", "data"))


def _p(*parts):
    return os.path.join(ROOT, *parts)


def load_manifest() -> dict:
    with open(_p("manifest.json"), encoding="utf-8") as f:
        return json.load(f)


def load_stats() -> dict:
    with open(_p("stats.json"), encoding="utf-8") as f:
        return json.load(f)


def load_tile(dataset: str, period: int) -> pd.DataFrame:
    """解碼單一時段切片為 DataFrame。"""
    man = load_manifest()
    spec = man["datasets"][dataset]
    info = spec["files"][str(period)]
    # info["file"] 形如 "data/ctd/p0.bin"，去掉最前面的 data/ 後接到 ROOT
    raw = np.fromfile(_p(*info["file"].split("/")[1:]), dtype="<i2")
    rows = info["rows"]
    out = {}
    for i, c in enumerate(spec["columns"]):
        q = raw[i * rows:(i + 1) * rows].astype(np.float64)
        q[raw[i * rows:(i + 1) * rows] == man["na"]] = np.nan
        out[c["name"]] = (q - c["offset"]) / c["scale"]
    df = pd.DataFrame(out)
    df["period"] = period
    if dataset == "adcp":
        df["speed"] = np.hypot(df["u"], df["v"])
        df["direction"] = (np.degrees(np.arctan2(df["u"], df["v"])) + 360) % 360
    return df


def load_all(dataset: str, periods=None) -> pd.DataFrame:
    man = load_manifest()
    ps = periods or [int(k) for k in man["datasets"][dataset]["files"]]
    return pd.concat([load_tile(dataset, p) for p in ps], ignore_index=True)


def load_derived(dataset: str) -> pd.DataFrame:
    with open(_p(f"derived_{dataset}.json"), encoding="utf-8") as f:
        d = json.load(f)
    df = pd.DataFrame(d["data"])
    df.attrs["fields"] = d["fields"]
    return df


PERIOD_LABEL = None


def period_labels() -> dict:
    global PERIOD_LABEL
    if PERIOD_LABEL is None:
        PERIOD_LABEL = {p["id"]: p["zh"] for p in load_manifest()["periods"]}
    return PERIOD_LABEL

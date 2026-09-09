"""臺灣周邊海域 CTD／SADCP 分析工作台（Streamlit 版）

供所內深入操作：自訂區域統計、任意兩時段比較檢定、剖面與斷面、迴歸與匯出。
執行： streamlit run streamlit_app/app.py
"""
from __future__ import annotations
import io
import numpy as np
import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
import streamlit as st
from scipy import stats as sps

from loader import (load_manifest, load_stats, load_tile, load_all,
                    load_derived, period_labels)

st.set_page_config(page_title="臺灣周邊海域 CTD／SADCP 分析工作台",
                   page_icon="🌊", layout="wide")

RAMPS = {"水溫": "Turbo", "鹽度": "Viridis", "密度": "Plasma", "流速": "Tealgrn", "通用": "Turbo"}


@st.cache_data(show_spinner="載入資料清單…")
def manifest():
    return load_manifest()


@st.cache_data(show_spinner="載入統計成果…")
def stats():
    return load_stats()


@st.cache_data(show_spinner="解碼觀測切片…")
def tile(ds: str, period: int) -> pd.DataFrame:
    return load_tile(ds, period)


@st.cache_data(show_spinner="解碼全部時段…")
def alltiles(ds: str) -> pd.DataFrame:
    return load_all(ds)


@st.cache_data
def derived(ds: str) -> pd.DataFrame:
    return load_derived(ds)


MAN = manifest()
ST = stats()
PL = {p["id"]: p["zh"] for p in MAN["periods"]}
REGIONS = {r["code"]: r for r in ST["meta"]["regions"]}
REGION_NAME = {c: r["zh"] for c, r in REGIONS.items()}


def download_button(df: pd.DataFrame, name: str, label="下載 CSV"):
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    st.download_button(label, buf.getvalue().encode("utf-8-sig"), name, "text/csv")


# ============================ 側邊欄 ============================
st.sidebar.title("🌊 CTD／SADCP 工作台")
page = st.sidebar.radio("功能模組", [
    "概覽與資料清單", "水平分布", "垂直剖面", "斷面分析",
    "自訂區域統計與檢定", "指標關聯分析", "資料匯出"])
st.sidebar.caption(
    f"資料：ODB 15 分網格氣候平均場\n\nCTD {ST['meta']['ctd_rows']:,} 筆／"
    f"SADCP {ST['meta']['adcp_rows']:,} 筆\n\n切片產製 {MAN['generated']}")

# ============================ 概覽 ============================
if page == "概覽與資料清單":
    st.title("臺灣周邊海域 CTD 與 SADCP 分析工作台")
    st.caption("與展示網站共用同一份資料切片與統計成果；本工作台提供更彈性的自訂分析。")

    c = st.columns(4)
    c[0].metric("CTD 觀測", f"{ST['meta']['ctd_rows']:,} 筆", f"{ST['meta']['ctd_profiles']:,} 條剖面")
    c[1].metric("SADCP 觀測", f"{ST['meta']['adcp_rows']:,} 筆", f"{ST['meta']['adcp_profiles']:,} 條剖面")
    c[2].metric("空間解析度", "0.25°", "109.25–135°E／10–32°N")
    c[3].metric("時段分層", "7 類", "全年・四季・雙季風期")

    st.subheader("各時段資料量")
    cov = pd.DataFrame([
        {"時段": PL[int(k)], "CTD 筆數": v["rows"], "CTD 格點": v["cells"]}
        for k, v in ST["coverage"]["ctd"].items()]).merge(
        pd.DataFrame([{"時段": PL[int(k)], "SADCP 筆數": v["rows"], "SADCP 格點": v["cells"]}
                      for k, v in ST["coverage"]["adcp"].items()]), on="時段")
    st.dataframe(cov, use_container_width=True, hide_index=True)
    fig = px.bar(cov.melt(id_vars="時段", value_vars=["CTD 筆數", "SADCP 筆數"]),
                 x="時段", y="value", color="variable", barmode="group",
                 labels={"value": "觀測筆數", "variable": ""})
    fig.update_layout(height=340, margin=dict(l=10, r=10, t=10, b=10))
    st.plotly_chart(fig, use_container_width=True)

    st.subheader("海域分區定義")
    st.dataframe(pd.DataFrame([
        {"代碼": r["code"], "分區": r["zh"],
         "經度": f'{r["bbox"][0]}–{r["bbox"][1]}°E', "緯度": f'{r["bbox"][2]}–{r["bbox"][3]}°N'}
        for r in ST["meta"]["regions"]]), use_container_width=True, hide_index=True)

# ============================ 水平分布 ============================
elif page == "水平分布":
    st.title("水平分布")
    c = st.columns(5)
    ds = c[0].selectbox("資料集", ["ctd", "adcp"], format_func=lambda x: "CTD 溫鹽密度" if x == "ctd" else "SADCP 流場")
    per = c[1].selectbox("時段", list(PL), format_func=lambda i: PL[i])
    df = tile(ds, per)
    zc = "p" if ds == "ctd" else "z"
    levels = sorted(df[zc].dropna().unique())
    lev = c[2].selectbox("深度層", levels, index=min(2, len(levels) - 1),
                         format_func=lambda z: f"{z:.0f} {'db' if ds == 'ctd' else 'm'}")
    varopts = (["t", "s", "sig", "t_sd", "s_sd"] if ds == "ctd"
               else ["speed", "u", "v", "u_sd", "v_sd"])
    var = c[3].selectbox("變數", varopts)
    cmap = c[4].selectbox("色階", list(px.colors.named_colorscales()),
                          index=px.colors.named_colorscales().index("turbo"))

    sub = df[np.isclose(df[zc], lev)].dropna(subset=[var])
    st.caption(f"{PL[per]}　{lev:.0f} {'db' if ds == 'ctd' else 'm'}　有效格點 {len(sub):,}")
    fig = px.scatter_map(sub, lat="lat", lon="lon", color=var, color_continuous_scale=cmap,
                         zoom=3.4, height=680, map_style="carto-positron",
                         hover_data={"lon": ":.2f", "lat": ":.2f", var: ":.3f"}) \
        if hasattr(px, "scatter_map") else \
        px.scatter_mapbox(sub, lat="lat", lon="lon", color=var, color_continuous_scale=cmap,
                          zoom=3.4, height=680, mapbox_style="carto-positron")
    fig.update_traces(marker=dict(size=7))
    fig.update_layout(margin=dict(l=0, r=0, t=0, b=0))
    st.plotly_chart(fig, use_container_width=True)

    if ds == "adcp":
        st.subheader("流速分布直方圖")
        fig2 = px.histogram(sub, x="speed", nbins=60, labels={"speed": "流速 (m/s)"})
        fig2.update_layout(height=280, margin=dict(l=10, r=10, t=10, b=10))
        st.plotly_chart(fig2, use_container_width=True)
    download_button(sub, f"twCTD-ADCP_{ds}_p{per}_{lev:.0f}.csv")

# ============================ 垂直剖面 ============================
elif page == "垂直剖面":
    st.title("垂直剖面")
    c = st.columns(4)
    lon = c[0].number_input("經度 (°E)", 109.0, 135.0, 121.75, 0.25)
    lat = c[1].number_input("緯度 (°N)", 10.0, 32.0, 23.75, 0.25)
    pers = c[2].multiselect("比較時段", list(PL), default=[0, 13, 15], format_func=lambda i: PL[i])
    zmax = c[3].select_slider("深度上限 (m)", [200, 500, 1000, 2000, 5600], value=1000)

    tabs = st.tabs(["水溫", "鹽度", "密度 σt", "流速", "T–S 圖", "數值表"])
    frames = {}
    for p in pers:
        ct = tile("ctd", p)
        at = tile("adcp", p)
        frames[p] = (
            ct[(np.isclose(ct.lon, lon)) & (np.isclose(ct.lat, lat))].sort_values("p"),
            at[(np.isclose(at.lon, lon)) & (np.isclose(at.lat, lat))].sort_values("z"))

    def prof_fig(key, xlab, sd=None, src=0, zlimit=None):
        fig = go.Figure()
        for i, p in enumerate(pers):
            d = frames[p][src]
            if d.empty or key not in d:
                continue
            zz = d["p"] if src == 0 else d["z"]
            if sd and sd in d:
                fig.add_trace(go.Scatter(
                    x=pd.concat([d[key] - d[sd], (d[key] + d[sd])[::-1]]),
                    y=pd.concat([zz, zz[::-1]]), fill="toself", mode="lines",
                    line=dict(width=0), opacity=.16, showlegend=False,
                    fillcolor=px.colors.qualitative.Plotly[i % 10], hoverinfo="skip"))
            fig.add_trace(go.Scatter(x=d[key], y=zz, mode="lines+markers", name=PL[p],
                                     line=dict(width=2)))
        fig.update_layout(height=560, xaxis_title=xlab, yaxis_title="深度 (m)",
                          yaxis=dict(autorange="reversed", range=[zlimit or zmax, 0]),
                          margin=dict(l=10, r=10, t=20, b=10), legend=dict(orientation="h"))
        fig.update_yaxes(range=[zlimit or zmax, 0])
        return fig

    tabs[0].plotly_chart(prof_fig("t", "水溫 (°C)", "t_sd"), use_container_width=True)
    tabs[1].plotly_chart(prof_fig("s", "鹽度 (psu)", "s_sd"), use_container_width=True)
    tabs[2].plotly_chart(prof_fig("sig", "σt (kg/m³)", "sig_sd"), use_container_width=True)
    tabs[3].plotly_chart(prof_fig("speed", "流速 (m/s)", None, 1, min(zmax, 500)), use_container_width=True)

    ts = go.Figure()
    for p in pers:
        d = frames[p][0]
        if d.empty:
            continue
        ts.add_trace(go.Scatter(x=d["s"], y=d["t"], mode="lines+markers", name=PL[p],
                                text=[f"{z:.0f} m" for z in d["p"]],
                                hovertemplate="鹽度 %{x:.3f} psu<br>水溫 %{y:.2f} °C<br>%{text}"))
    ts.update_layout(height=560, xaxis_title="鹽度 (psu)", yaxis_title="水溫 (°C)",
                     margin=dict(l=10, r=10, t=20, b=10), legend=dict(orientation="h"))
    tabs[4].plotly_chart(ts, use_container_width=True)

    tbl = pd.concat([f[0].assign(時段=PL[p]) for p, f in frames.items() if not f[0].empty]
                    ) if frames else pd.DataFrame()
    if not tbl.empty:
        tabs[5].dataframe(tbl, use_container_width=True, hide_index=True)
        with tabs[5]:
            download_button(tbl, f"profile_{lat}N_{lon}E.csv")
    else:
        tabs[5].info("此格點在所選時段沒有 CTD 資料。")

# ============================ 斷面分析 ============================
elif page == "斷面分析":
    st.title("斷面分析")
    c = st.columns(6)
    axis = c[0].selectbox("切線方向", ["lat", "lon"],
                          format_func=lambda a: "沿緯度（東西向）" if a == "lat" else "沿經度（南北向）")
    val = c[1].number_input("固定座標 (°)", 10.0, 135.0, 23.0, 0.25)
    ds = c[2].selectbox("資料集", ["ctd", "adcp"], format_func=lambda x: "CTD" if x == "ctd" else "SADCP")
    per = c[3].selectbox("時段", list(PL), format_func=lambda i: PL[i])
    var = c[4].selectbox("變數", ["t", "s", "sig"] if ds == "ctd" else ["normal", "speed", "u", "v"])
    zmax = c[5].select_slider("深度上限 (m)", [200, 500, 1000, 2000], value=500)

    df = tile(ds, per)
    zc = "p" if ds == "ctd" else "z"
    fixed, along = ("lat", "lon") if axis == "lat" else ("lon", "lat")
    sec = df[np.isclose(df[fixed], val)].copy()
    if var == "normal":
        sec["normal"] = sec["v"] if axis == "lat" else sec["u"]
    sec = sec.dropna(subset=[var])

    if sec.empty:
        st.warning("此斷面於所選時段沒有資料。")
    else:
        dz = 10 if zmax <= 500 else 20
        grid = np.arange(0, zmax + dz, dz)
        xs = np.round(np.arange(sec[along].min(), sec[along].max() + 0.25, 0.25), 2)
        M = np.full((len(grid), len(xs)), np.nan)
        for j, x in enumerate(xs):
            g = sec[np.isclose(sec[along], x)].sort_values(zc)
            if len(g) < 2:
                continue
            m = (grid >= g[zc].min()) & (grid <= g[zc].max())
            M[m, j] = np.interp(grid[m], g[zc], g[var])
        fig = go.Figure(go.Heatmap(
            z=M, x=xs, y=grid, colorscale="RdBu_r" if var in ("normal", "u", "v") else "Turbo",
            zmid=0 if var in ("normal", "u", "v") else None,
            colorbar=dict(title=var), hovertemplate="%{x:.2f}°　%{y} m<br>%{z:.3f}<extra></extra>"))
        fig.update_layout(height=560, yaxis=dict(autorange="reversed", title="深度 (m)"),
                          xaxis_title=f"{'經度 (°E)' if along == 'lon' else '緯度 (°N)'}",
                          margin=dict(l=10, r=10, t=20, b=10))
        st.plotly_chart(fig, use_container_width=True)

        if var in ("normal", "u", "v"):
            dx = 0.25 * 111195 * (np.cos(np.radians(val)) if axis == "lat" else 1.0)
            q = M * dx * dz / 1e6
            pos = np.nansum(np.where(q > 0, q, 0)); neg = np.nansum(np.where(q < 0, q, 0))
            k = st.columns(4)
            k[0].metric("正向輸送", f"{pos:.2f} Sv")
            k[1].metric("負向輸送", f"{neg:.2f} Sv")
            k[2].metric("淨輸送", f"{pos + neg:.2f} Sv")
            k[3].metric("有效格點", f"{int(np.isfinite(M).sum()):,}")
            st.caption("僅累加有觀測的格點，未覆蓋處不補值，因此為保守下限估計。")
        out = pd.DataFrame(M, index=grid, columns=xs).stack().reset_index()
        out.columns = ["depth_m", along, var]
        download_button(out, f"section_{axis}{val}_{var}_p{per}.csv")

# ============================ 自訂區域統計與檢定 ============================
elif page == "自訂區域統計與檢定":
    st.title("自訂區域統計與季節差異檢定")
    st.caption("自行框選矩形海域，比較任意兩個時段的衍生指標差異（同格點配對檢定）。")

    c = st.columns(4)
    lon0, lon1 = c[0].slider("經度範圍 (°E)", 109.0, 135.0, (119.0, 125.0), 0.25)
    lat0, lat1 = c[1].slider("緯度範圍 (°N)", 10.0, 32.0, (21.0, 26.0), 0.25)
    pa = c[2].selectbox("時段 A", list(PL), index=3, format_func=lambda i: PL[i])
    pb = c[3].selectbox("時段 B", list(PL), index=1, format_func=lambda i: PL[i])

    src = st.radio("指標群", ["ctd", "adcp"], horizontal=True,
                   format_func=lambda x: "水文指標（CTD）" if x == "ctd" else "流場指標（SADCP）")
    d = derived(src)
    fields = [f for f in d.attrs["fields"]]
    box = d[(d.lon.between(lon0, lon1)) & (d.lat.between(lat0, lat1))]

    A = box[box.period == pa].set_index(["lon", "lat"])
    B = box[box.period == pb].set_index(["lon", "lat"])
    common = A.index.intersection(B.index)
    st.info(f"框選範圍內共 {box.lon.nunique() * 0 + len(box):,} 筆指標紀錄；"
            f"{PL[pa]} 與 {PL[pb]} 共同格點 {len(common):,} 個。")

    rows = []
    for f in fields:
        k = f["name"]
        if k not in A.columns:
            continue
        a = pd.to_numeric(A.loc[common, k], errors="coerce")
        b = pd.to_numeric(B.loc[common, k], errors="coerce")
        m = a.notna() & b.notna()
        if m.sum() < 8:
            continue
        diff = (a[m] - b[m]).to_numpy(float)
        t, pt = sps.ttest_rel(a[m], b[m])
        try:
            _, pw = sps.wilcoxon(diff)
        except ValueError:
            pw = np.nan
        sd = diff.std(ddof=1)
        rows.append({
            "指標": f["zh"], "單位": f["unit"], "n": int(m.sum()),
            f"{PL[pa]} 平均": round(float(a[m].mean()), 4),
            f"{PL[pb]} 平均": round(float(b[m].mean()), 4),
            "差值": round(float(diff.mean()), 4),
            "95% CI 下限": round(float(diff.mean() - 1.96 * sd / np.sqrt(m.sum())), 4),
            "95% CI 上限": round(float(diff.mean() + 1.96 * sd / np.sqrt(m.sum())), 4),
            "Cohen's d": round(float(diff.mean() / sd), 3) if sd > 0 else None,
            "t": round(float(t), 3), "p (t 檢定)": float(pt),
            "p (Wilcoxon)": None if not np.isfinite(pw) else float(pw)})
    res = pd.DataFrame(rows)
    if res.empty:
        st.warning("共同格點過少，無法檢定。請放寬範圍或改選時段。")
    else:
        fmt = {c: "{:.4g}" for c in res.columns if res[c].dtype.kind == "f"}
        fmt.update({"p (t 檢定)": "{:.3g}", "p (Wilcoxon)": "{:.3g}"})
        st.dataframe(res.style.format(fmt), use_container_width=True, hide_index=True)
        download_button(res, f"region_test_{pa}_vs_{pb}.csv")
        st.caption("配對單位為同一 0.25° 格點；相鄰格點空間相關，有效自由度低於 n，p 值宜視為空間一致性的強度指標。")

        pick = st.selectbox("檢視單一指標的差值空間分布", [r["指標"] for r in rows])
        key = next(f["name"] for f in fields if f["zh"] == pick)
        dd = (A.loc[common, key] - B.loc[common, key]).reset_index()
        dd.columns = ["lon", "lat", "diff"]
        fig = px.scatter(dd.dropna(), x="lon", y="lat", color="diff",
                         color_continuous_scale="RdBu_r", color_continuous_midpoint=0,
                         labels={"diff": f"{pick} 差值"}, height=520)
        fig.update_traces(marker=dict(size=9, symbol="square"))
        fig.update_layout(margin=dict(l=10, r=10, t=20, b=10),
                          xaxis_title="經度 (°E)", yaxis_title="緯度 (°N)")
        st.plotly_chart(fig, use_container_width=True)

# ============================ 指標關聯分析 ============================
elif page == "指標關聯分析":
    st.title("指標關聯分析")
    dc, da = derived("ctd"), derived("adcp")
    per = st.selectbox("時段", list(PL), format_func=lambda i: PL[i])
    j = dc[dc.period == per].merge(da[da.period == per], on=["lon", "lat"], suffixes=("", "_a"))
    num = [c for c in j.columns if j[c].dtype.kind == "f" and c not in ("lon", "lat", "period", "period_a")]
    sel = st.multiselect("納入分析的指標", num,
                         default=[c for c in ["sst", "mld", "thermo_d", "d20", "spd100", "eke", "persist"] if c in num])
    if len(sel) >= 2:
        sub = j[sel].apply(pd.to_numeric, errors="coerce")
        cm = sub.corr(method="spearman")
        fig = px.imshow(cm, text_auto=".2f", color_continuous_scale="RdBu_r",
                        zmin=-1, zmax=1, height=560, aspect="auto")
        fig.update_layout(margin=dict(l=10, r=10, t=20, b=10))
        st.plotly_chart(fig, use_container_width=True)

        c = st.columns(2)
        x = c[0].selectbox("X 軸", sel, index=0)
        y = c[1].selectbox("Y 軸", sel, index=min(1, len(sel) - 1))
        m = sub[x].notna() & sub[y].notna()
        if m.sum() > 5:
            rho, p = sps.spearmanr(sub.loc[m, x], sub.loc[m, y])
            sl, ic, r, pp, se = sps.linregress(sub.loc[m, x], sub.loc[m, y])
            k = st.columns(4)
            k[0].metric("Spearman ρ", f"{rho:.3f}")
            k[1].metric("Pearson r", f"{r:.3f}")
            k[2].metric("線性斜率", f"{sl:.4g}")
            k[3].metric("樣本數", f"{int(m.sum()):,}")
            fig2 = px.scatter(j.loc[m], x=x, y=y, trendline="ols", opacity=.55, height=480,
                              hover_data=["lon", "lat"])
            fig2.update_layout(margin=dict(l=10, r=10, t=20, b=10))
            st.plotly_chart(fig2, use_container_width=True)
            st.caption(f"Spearman p = {p:.3g}；相關不等於因果，且格點間空間自相關會使 p 值偏樂觀。")
    else:
        st.info("請至少選擇兩個指標。")

# ============================ 資料匯出 ============================
else:
    st.title("資料匯出")
    c = st.columns(4)
    ds = c[0].selectbox("資料集", ["ctd", "adcp"], format_func=lambda x: "CTD 溫鹽密度" if x == "ctd" else "SADCP 流場")
    pers = c[1].multiselect("時段", list(PL), default=[0], format_func=lambda i: PL[i])
    lon0, lon1 = c[2].slider("經度範圍", 109.0, 135.0, (118.0, 126.0), 0.25)
    lat0, lat1 = c[3].slider("緯度範圍", 10.0, 32.0, (20.0, 27.0), 0.25)
    zmax = st.slider("深度上限", 0, 5600, 1000, 50)

    if pers:
        df = pd.concat([tile(ds, p) for p in pers], ignore_index=True)
        zc = "p" if ds == "ctd" else "z"
        out = df[(df.lon.between(lon0, lon1)) & (df.lat.between(lat0, lat1)) & (df[zc] <= zmax)]
        out = out.assign(period_label=out.period.map(PL))
        st.success(f"共 {len(out):,} 筆")
        st.dataframe(out.head(500), use_container_width=True, hide_index=True)
        download_button(out, f"twCTD-ADCP_{ds}_export.csv")
    else:
        st.info("請至少選擇一個時段。")

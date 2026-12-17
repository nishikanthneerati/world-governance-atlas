"""'Simple Trade' 5-min system, Apr 2021 - Dec 2026, Rs50,000 start, 1 lot per Rs50,000 of capital, every trade.
5-minute bars built from technovusin/nifty50-historical-data (1-minute NIFTY 50) by build_5m_github.py.
Usage: python3 run_yt_5y.py [intraday csv]"""
import sys, pandas as pd, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 250, "display.max_columns", 30, "display.max_rows", 100)
fn = sys.argv[1] if len(sys.argv) > 1 else "nifty_5m_5y.csv"
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday(fn), d)
START, END = "2021-04-01", "2026-12-17"
VARIANTS = {
    "His rules (calls only)": dict(sig=dict(), cfg=dict()),
    "His rules + skip VIX<13": dict(sig=dict(vix_min=13), cfg=dict()),
    "His rules + mirrored puts": dict(sig=dict(mirror=True), cfg=dict()),
    "Mirrored puts + skip VIX<13": dict(sig=dict(mirror=True, vix_min=13), cfg=dict()),
}
rows = []
for name, p in VARIANTS.items():
    cfg = E.Cfg(capital=50000, lot_capital=50000, stop=0.999, target=None, max_trades=20, day_loss=99,
                prem_pct=0.01, last_entry="15:00", trade_expiry_day=True, **p["cfg"])
    tr, dl = E.run(Y.make_yt(bar_min=5, **p["sig"]), x, d, v, START, END, cfg, bar_min=5)
    tag = name.split("(")[0].strip().replace(" ", "_").replace("+", "").replace("<", "lt").lower()
    tr.to_csv(f"results/yt5y_{tag}_trades.csv", index=False); dl.to_csv(f"results/yt5y_{tag}_daily.csv", index=False)
    s = E.stats(tr, dl, 50000)
    rows.append(dict(version=name, period="ALL", trades=s["trades"], win=s["win"], pf=s["pf"],
                     start_cap=50000, end=round(s["end"]), ret=s["ret"], maxdd=s["maxdd"], losing_months=None))
    dl["y"] = pd.to_datetime(dl.day).dt.year; tr["y"] = pd.to_datetime(tr.day).dt.year
    for y, g in dl.groupby("y"):
        cap0 = float(g.cap.iloc[0] - g.pnl.iloc[0]); t = tr[tr.y == y]
        eq = pd.concat([pd.Series([cap0]), g.cap])
        gp, gl = t.pnl[t.pnl > 0].sum(), -t.pnl[t.pnl < 0].sum()
        rows.append(dict(version=name, period=str(y), trades=len(t),
                         win=round(100 * (t.pnl > 0).mean(), 1) if len(t) else 0, pf=round(gp / gl, 2) if gl else None,
                         start_cap=round(cap0), end=round(float(g.cap.iloc[-1])),
                         ret=round((float(g.cap.iloc[-1]) / cap0 - 1) * 100, 1),
                         maxdd=round(100 * ((eq - eq.cummax()) / eq.cummax()).min(), 1),
                         losing_months=int((g.groupby(pd.to_datetime(g.day).dt.to_period("M")).pnl.sum() < 0).sum())))
out = pd.DataFrame(rows); out.to_csv("results/yt5y_summary.csv", index=False)
print(out.to_string(index=False))

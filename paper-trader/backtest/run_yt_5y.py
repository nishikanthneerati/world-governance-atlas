"""'Simple Trade' 5-min system on multi-year Upstox 5-minute Nifty data, Rs50,000 account.

Lot size and expiry rules follow the period (see engine2.lot_size / expiry_weekday).
Before Nov 2024 Nifty lots were 25-50 units; engine2 uses 25 before 20 Nov 2024 (Nifty was 50 until
mid-2021 - the data starts after that).
"""
import pandas as pd, engine2 as E, strategies_yt as Y

pd.set_option("display.width", 250, "display.max_columns", 30)
d = E.load_daily("nifty_1d_long.csv")
v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_upstox.csv"), d)
start = max(x.index.min() + pd.Timedelta(days=5), d.index.min() + pd.Timedelta(days=90))
print("data", x.index.min(), "->", x.index.max(), "| test from", start.date())

base = dict(stop=0.999, target=None, max_trades=20, day_loss=99, prem_pct=0.01,
            last_entry="15:00", trade_expiry_day=True)
rows = []
for side, mirror in [("calls only (as shown)", False), ("calls + mirrored puts", True)]:
    tr, dl = E.run(Y.make_yt(mirror), x, d, v, start, "2026-12-31",
                   E.Cfg(capital=50000, lot_capital=50000, **base), bar_min=5)
    tag = "mirror" if mirror else "calls"
    tr.to_csv(f"results/yt5y_{tag}_50k_trades.csv", index=False)
    dl.to_csv(f"results/yt5y_{tag}_50k_daily.csv", index=False)
    s = E.stats(tr, dl, 50000)
    rows.append(dict(side=side, period="ALL", **s))
    dl["y"] = pd.to_datetime(dl.day).dt.year
    tr["y"] = pd.to_datetime(tr.day).dt.year
    for y, g in dl.groupby("y"):
        cap0 = float(g.cap.iloc[0] - g.pnl.iloc[0])
        t = tr[tr.y == y]
        eq = pd.concat([pd.Series([cap0]), g.cap])
        rows.append(dict(side=side, period=str(y), trades=len(t),
                         win=round(100 * (t.pnl > 0).mean(), 1) if len(t) else 0,
                         net_pnl=round(t.pnl.sum()), start_cap=round(cap0), end=round(float(g.cap.iloc[-1])),
                         ret=round((float(g.cap.iloc[-1]) / cap0 - 1) * 100, 1),
                         maxdd=round(100 * ((eq - eq.cummax()) / eq.cummax()).min(), 1),
                         losing_months=int((g.groupby(pd.to_datetime(g.day).dt.to_period("M")).pnl.sum() < 0).sum())))
out = pd.DataFrame(rows)
out.to_csv("results/yt5y_summary.csv", index=False)
print(out.to_string(index=False))

"""Same signals, different position size: how sizing drives growth and drawdown. Apr 2021 - Dec 2026, Rs50,000 start."""
import pandas as pd, engine2 as E, strategies_yt as Y
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_5y.csv"), d)
rows = []
for name, mirror in [("His rules (calls only)", False), ("Calls + mirrored puts", True)]:
    for lc in [25000, 50000, 100000, 200000]:
        cfg = E.Cfg(capital=50000, lot_capital=lc, stop=0.999, target=None, max_trades=20, day_loss=99,
                    prem_pct=0.01, last_entry="15:00", trade_expiry_day=True)
        tr, dl = E.run(Y.make_yt(mirror=mirror, bar_min=5), x, d, v, "2021-04-01", "2026-12-17", cfg, bar_min=5)
        s = E.stats(tr, dl, 50000); yrs = 5.71
        rows.append(dict(version=name, one_lot_per=lc, end=round(s["end"]), ret=s["ret"],
                         cagr=round(((s["end"] / 50000) ** (1 / yrs) - 1) * 100, 1), maxdd=s["maxdd"], max_lots=int(tr.lots.max())))
        print(rows[-1], flush=True)
pd.DataFrame(rows).to_csv("results/yt_sizing.csv", index=False)
n0, n1 = d.Close[d.index >= "2021-04-01"].iloc[0], d.Close.iloc[-1]
print("Nifty buy & hold:", round((n1 / n0 - 1) * 100, 1), "% | CAGR", round(((n1 / n0) ** (1 / 5.71) - 1) * 100, 1))

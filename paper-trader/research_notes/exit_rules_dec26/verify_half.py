import sys, os
sys.path.insert(0, "/home/user/world-governance-atlas/paper-trader/backtest")
os.chdir("/home/user/world-governance-atlas/paper-trader/backtest")
import pandas as pd, engine2 as E, strategies_yt as Y
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_5y.csv"), d, 10, 3.0)
P = {"train": ("2022-03-01", "2024-12-31"), "test": ("2025-01-01", "2026-12-31")}
V = [("A 50k, 32%/trade, no half", 50000, 50000, None, True),
     ("B 50k, 32%/trade, half qty (old test)", 50000, 50000, 1.0, False),
     ("C 2L, 16%/trade, no half", 200000, 100000, None, True),
     ("D 2L, 16%/trade, half whole lots", 200000, 100000, 1.0, True),
     ("E 1L, 16%/trade, no half", 100000, 100000, None, True),
     ("F 1L, 16%/trade, half whole lots", 100000, 100000, 1.0, True)]
rows = []; win = {}
for name, c0, lc, h, hw in V:
    for pn, per in P.items():
        cfg = E.Cfg(capital=c0, lot_capital=lc, stop=0.999, target=None, max_trades=20, day_loss=99, prem_pct=0.01,
                    last_entry="15:00", trade_expiry_day=True, slip_pct=0.005, half_at=h, half_whole=hw)
        tr, dl = E.run(Y.make_yt(mirror=True, bar_min=5), x, d, v, *per, cfg, bar_min=5)
        s = E.stats(tr, dl, c0)
        nb = int((tr.get("half_t", pd.Series(dtype=str)).fillna("") != "").sum()) if len(tr) else 0
        rows.append(dict(rule=name, period=pn, trades=s["trades"], booked=nb, ret=s["ret"], maxdd=s["maxdd"], end=s["end"]))
        print(rows[-1], flush=True)
        if pn == "test":  # every 21-trading-day window: what Rs1 lakh became
            c = dl.cap.values; st = c - dl.pnl.values
            r = [c[i + 20] / st[i] for i in range(len(c) - 20)]
            r = pd.Series(r) * 100000
            win[name] = dict(median=round(r.median()), worst=round(r.min()), best=round(r.max()),
                             p10=round(r.quantile(.1)), losing_pct=round(100 * (r < 100000).mean(), 1))
            print(name, win[name], flush=True)
pd.DataFrame(rows).to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/verify_half.csv", index=False)
pd.DataFrame(win).T.to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/windows30.csv")
print("DONE")

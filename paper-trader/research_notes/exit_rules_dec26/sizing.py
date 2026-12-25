"""How much of the account to put on each trade (the pros' first lever). Rs10 lakh start so sizes are fine-grained.
lot_capital L = one Nifty lot per Rs L of equity. A lot costs ~Rs16k premium, so risk/trade ~ 16k/L of equity."""
import sys, os
sys.path.insert(0, "/home/user/world-governance-atlas/paper-trader/backtest"); os.chdir("/home/user/world-governance-atlas/paper-trader/backtest")
import pandas as pd, engine2 as E, strategies_yt as Y
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_5y.csv"), d, 10, 3.0)
rows = []
for L, lab in ((50000, "~32% per trade (today's setting)"), (100000, "~16% per trade"), (200000, "~8% per trade"), (400000, "~4% per trade"), (800000, "~2% per trade")):
    for pn, per in (("train", ("2022-03-01", "2024-12-31")), ("test", ("2025-01-01", "2026-12-31"))):
        cfg = E.Cfg(capital=1_000_000, lot_capital=L, stop=0.999, target=None, max_trades=20, day_loss=99,
                    prem_pct=0.01, last_entry="15:00", trade_expiry_day=True, slip_pct=0.005)
        tr, dl = E.run(Y.make_yt(mirror=True, bar_min=5), x, d, v, *per, cfg, bar_min=5)
        s = E.stats(tr, dl, 1_000_000)
        dl = dl.copy(); dl["m"] = pd.to_datetime(dl.day).dt.to_period("M")
        g = dl.groupby("m").agg(p=("pnl", "sum"), c=("cap", "last")); mo = 100 * g.p / (g.c - g.p)
        rows.append(dict(size=lab, period=pn, ret=s["ret"], maxdd=s["maxdd"], typical_month=round(mo.median(), 1),
                         worst_month=round(mo.min(), 1), losing_months=f"{int((mo<0).sum())}/{len(mo)}"))
        print(rows[-1], flush=True)
df = pd.DataFrame(rows); print(df.to_string(index=False)); df.to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/sizing.csv", index=False); print("DONE")

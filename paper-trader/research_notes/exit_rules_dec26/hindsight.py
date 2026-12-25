"""What could have been done differently? Look at every trade of 2022-24 (TRAIN): where did the losses come from
(time of entry, VIX, weekday, expiry day, call vs put, with/against the daily trend)? Pick the filters that
TRAIN says help, then check them ONCE on 2025-26 (TEST). Plus two account-level brakes."""
import sys, os, inspect
sys.path.insert(0, "/home/user/world-governance-atlas/paper-trader/backtest"); os.chdir("/home/user/world-governance-atlas/paper-trader/backtest")
import pandas as pd, numpy as np, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 220)
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_5y.csv"), d, 10, 3.0)
TR, TE = ("2022-03-01", "2024-12-31"), ("2025-01-01", "2026-12-31")
def cfg(): return E.Cfg(capital=1_000_000, lot_capital=100000, stop=0.999, target=None, max_trades=20, day_loss=99,
                        prem_pct=0.01, last_entry="15:00", trade_expiry_day=True, slip_pct=0.005)
def tag(tr):
    tr = tr.copy(); day = pd.to_datetime(tr.day)
    tr["hour"] = tr.t_in.str[:2]
    tr["vix"] = pd.cut([float(v[v.index < dd].iloc[-1]) for dd in day], [0, 12, 15, 20, 99], labels=["<12", "12-15", "15-20", ">20"])
    tr["weekday"] = day.dt.day_name().str[:3]
    sma = d.Close.rolling(20).mean()
    up = [float(d.Close[d.index < dd].iloc[-1]) > float(sma[sma.index < dd].iloc[-1]) for dd in day]
    tr["with_trend"] = np.where((tr.cp == "C") == np.array(up), "with 20d trend", "against")
    tr["n_today"] = tr.groupby("day").cumcount() + 1
    tr["nth_trade"] = tr.n_today.clip(upper=4).astype(str).replace("4", "4+")
    return tr
base_tr, base_dl = E.run(Y.make_yt(mirror=True, bar_min=5), x, d, v, *TR, cfg(), bar_min=5)
t = tag(base_tr); t["r"] = t.pnl / (t.cap - t.pnl) * 100
print("=== TRAIN 2022-24: where the money came from (sum of % account gained/lost per trade) ===")
for col in ("hour", "vix", "weekday", "cp", "with_trend", "nth_trade"):
    g = t.groupby(col, observed=True).agg(trades=("r", "size"), win=("pnl", lambda s: round(100 * (s > 0).mean())), total_pct=("r", "sum"), avg_pct=("r", "mean")).round(2)
    print(f"\n-- by {col} --\n{g.to_string()}")
t.to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/hindsight_train_trades.csv", index=False)
print("DONE_ANALYSIS", flush=True)

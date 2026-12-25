import sys, time
sys.path.insert(0, "/home/user/world-governance-atlas/paper-trader/backtest")
import os; os.chdir("/home/user/world-governance-atlas/paper-trader/backtest")
import pandas as pd, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 250, "display.max_columns", 30)
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
raw = E.load_intraday("nifty_5m_5y.csv")
TRAIN, TEST = ("2022-03-01", "2024-12-31"), ("2025-01-01", "2026-12-31")
ind = {}
def x(st):
    if st not in ind: ind[st] = Y.add_indicators(raw, d, *st)
    return ind[st]
VARS = {
 "current: no target, no stop": dict(stop=0.999, target=None, trail=None),
 "stop 25%": dict(stop=0.25, target=None, trail=None),
 "target 30%, stop 25%": dict(stop=0.25, target=0.30, trail=None),
 "target 50%, stop 25%": dict(stop=0.25, target=0.50, trail=None),
 "target 100%, stop 25%": dict(stop=0.25, target=1.00, trail=None),
 "trail 30%, stop 25%": dict(stop=0.25, target=None, trail=0.30),
 "trail 20%, stop 25%": dict(stop=0.25, target=None, trail=0.20),
 "trail 30%, no stop": dict(stop=0.999, target=None, trail=0.30),
}
rows = []
for name, p in VARS.items():
    for per_name, per in (("train", TRAIN), ("test", TEST)):
        sig = Y.make_yt(mirror=True, bar_min=5)
        cfg = E.Cfg(capital=50000, lot_capital=50000, max_trades=20, day_loss=99, prem_pct=0.01,
                    last_entry="15:00", trade_expiry_day=True, slip_pct=0.005, **p)
        t0 = time.time()
        tr, dl = E.run(sig, x((10, 3.0)), d, v, *per, cfg, bar_min=5)
        s = E.stats(tr, dl, 50000)
        rows.append(dict(rule=name, period=per_name, trades=s["trades"], win=s["win"], pf=s["pf"],
                         ret=s["ret"], maxdd=s["maxdd"], end=s["end"], secs=round(time.time()-t0)))
        print(rows[-1], flush=True)
df = pd.DataFrame(rows)
df.to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/exits.csv", index=False)
print(df.to_string(index=False))

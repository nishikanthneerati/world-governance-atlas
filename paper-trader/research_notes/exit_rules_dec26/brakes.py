"""Account-level brakes, the way funds run risk: (a) trade half size while the account is >10% below its peak,
(b) stop for the day after losing X% of the day's starting equity, (c) size down when VIX is high.
16%-per-trade sizing (1 lot per Rs1 lakh), Rs10 lakh start. TRAIN 2022-24, TEST 2025-26."""
import sys, os, inspect
sys.path.insert(0, "/home/user/world-governance-atlas/paper-trader/backtest"); os.chdir("/home/user/world-governance-atlas/paper-trader/backtest")
import pandas as pd, engine2 as E, strategies_yt as Y
src = inspect.getsource(E.run)
A = "        sod = cap; dpnl = 0.0; n = 0"
assert A in src
src = src.replace(A, A + "\n        PEAK[0] = max(PEAK[0], cap); SCALE[0] = (B['dd_scale'] if cap < (1 - B['dd']) * PEAK[0] else 1.0) * (B['vix_scale'] if vol * 100 / VOL_MULT[0] > B['vix_hi'] else 1.0)", 1)
L = "lots = 1 if cfg.one_lot else min(max(1, int(cap // cfg.lot_capital)), int(cap // (e * ls)))"
assert L in src
src = src.replace(L, "lots = 1 if cfg.one_lot else min(max(1, int(cap * SCALE[0] // cfg.lot_capital)), int(cap // (e * ls)))", 1)
ns = dict(vars(E)); PEAK = [0.0]; SCALE = [1.0]; B = {}
ns.update(PEAK=PEAK, SCALE=SCALE, B=B); exec(src, ns); run = ns["run"]
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_5y.csv"), d, 10, 3.0)
VARS = {
 "16% per trade, no brakes": dict(dd=1, dd_scale=1, vix_hi=999, vix_scale=1, day_loss=99),
 "half size when >10% below peak": dict(dd=0.10, dd_scale=0.5, vix_hi=999, vix_scale=1, day_loss=99),
 "half size when >20% below peak": dict(dd=0.20, dd_scale=0.5, vix_hi=999, vix_scale=1, day_loss=99),
 "stop for the day after -5%": dict(dd=1, dd_scale=1, vix_hi=999, vix_scale=1, day_loss=0.05),
 "half size when VIX > 18": dict(dd=1, dd_scale=1, vix_hi=18, vix_scale=0.5, day_loss=99),
 "1.5x size when VIX > 18": dict(dd=1, dd_scale=1, vix_hi=18, vix_scale=1.5, day_loss=99),
 "all three brakes": dict(dd=0.10, dd_scale=0.5, vix_hi=18, vix_scale=0.5, day_loss=0.05),
}
rows = []
for name, b in VARS.items():
    for pn, per in (("train", ("2022-03-01", "2024-12-31")), ("test", ("2025-01-01", "2026-12-31"))):
        B.clear(); B.update(b); PEAK[0] = 0.0
        cfg = E.Cfg(capital=1_000_000, lot_capital=100000, stop=0.999, target=None, max_trades=20, day_loss=b["day_loss"],
                    prem_pct=0.01, last_entry="15:00", trade_expiry_day=True, slip_pct=0.005)
        tr, dl = run(Y.make_yt(mirror=True, bar_min=5), x, d, v, *per, cfg, bar_min=5)
        s = E.stats(tr, dl, 1_000_000)
        dl = dl.copy(); dl["m"] = pd.to_datetime(dl.day).dt.to_period("M")
        g = dl.groupby("m").agg(p=("pnl", "sum"), c=("cap", "last")); mo = 100 * g.p / (g.c - g.p)
        rows.append(dict(rule=name, period=pn, ret=s["ret"], maxdd=s["maxdd"], typical_month=round(mo.median(), 1),
                         worst_month=round(mo.min(), 1), losing=f"{int((mo<0).sum())}/{len(mo)}", ret_per_dd=round(s["ret"] / -s["maxdd"], 1)))
        print(rows[-1], flush=True)
df = pd.DataFrame(rows); print(df.to_string(index=False)); df.to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/brakes.csv", index=False); print("DONE")

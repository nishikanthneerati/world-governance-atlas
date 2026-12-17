"""Tweaks to the 'Simple Trade' 5-min system. Choose on TRAIN (2022-2024), judge on TEST (2025-2026).
Each tweak is tested one at a time against the baseline (his rules + calls only), then the best
TRAIN combination is run once on TEST. Rs50,000 account, 1 lot per Rs50,000, full costs."""
import itertools, pandas as pd, engine2 as E, strategies_yt as Y

pd.set_option("display.width", 250, "display.max_columns", 30, "display.max_rows", 200)
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
raw = E.load_intraday("nifty_5m_upstox.csv")
TRAIN, TEST = ("2022-03-01", "2024-12-31"), ("2025-01-01", "2026-12-31")
ind = {}


def data(st):
    if st not in ind:
        ind[st] = Y.add_indicators(raw, d, *st)
    return ind[st]


def run(p, period):
    sig = Y.make_yt(mirror=p["puts"], last_entry=p["last"], daily_trend=p["dtrend"])
    cfg = E.Cfg(capital=50000, lot_capital=50000, stop=p["stop"], target=None, max_trades=20, day_loss=99,
                prem_pct=p["prem"], last_entry="15:00", trade_expiry_day=p["expiry"])
    tr, dl = E.run(sig, data(p["st"]), d, v, *period, cfg, bar_min=5)
    s = E.stats(tr, dl, 50000)
    return dict(trades=s["trades"], win=s["win"], pf=s["pf"], ret=s["ret"], maxdd=s["maxdd"], end=s["end"])


BASE = dict(puts=False, last=None, dtrend=False, stop=0.999, expiry=True, prem=0.01, st=(10, 3.0))
OPTIONS = dict(puts=[True], last=["14:00", "14:30"], dtrend=[True], stop=[0.30, 0.40], expiry=[False],
               prem=[0.0075, 0.015], st=[(10, 2.0), (14, 3.0)])
rows = [dict(tweak="baseline (his rules, calls only)", **{f"train_{k}": x for k, x in run(BASE, TRAIN).items()})]
for k, vals in OPTIONS.items():
    for val in vals:
        p = {**BASE, k: val}
        rows.append(dict(tweak=f"{k}={val}", **{f"train_{kk}": x for kk, x in run(p, TRAIN).items()}))
one = pd.DataFrame(rows); print("=== One tweak at a time, TRAIN 2022-2024 ===\n" + one.to_string(index=False))
base_ret = one.train_ret.iloc[0]
# keep tweaks that improved TRAIN return without a worse drawdown, combine them
keep = {}
for r in one.iloc[1:].itertuples():
    k, val = r.tweak.split("=", 1)
    if r.train_ret > base_ret and r.train_maxdd >= one.train_maxdd.iloc[0] - 5:
        cur = keep.get(k)
        if cur is None or r.train_ret > cur[1]:
            keep[k] = (OPTIONS[k][[str(x) for x in OPTIONS[k]].index(val)], r.train_ret)
best = {**BASE, **{k: val for k, (val, _) in keep.items()}}
print("\nChosen on TRAIN:", {k: val for k, (val, _) in keep.items()} or "no tweak beat the baseline")
res = []
for name, p in [("baseline", BASE), ("tweaked (chosen on TRAIN)", best)]:
    for per, rng in [("TRAIN 2022-24", TRAIN), ("TEST 2025-26", TEST)]:
        res.append(dict(version=name, period=per, **run(p, rng)))
fin = pd.DataFrame(res); print("\n=== Baseline vs tweaked ===\n" + fin.to_string(index=False))
one.to_csv("results/yt_tweaks_train.csv", index=False); fin.to_csv("results/yt_tweaks_final.csv", index=False)

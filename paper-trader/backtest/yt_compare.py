"""His 'Simple Trade' rules vs tweaks aimed at where it loses. Rs50,000 account, 1 lot per Rs50,000, full costs.
Each tweak is tried alone; tweaks that help on TRAIN (without a drawdown >5 pts worse) are combined,
and baseline vs combined is then judged on TEST, which played no part in the choice.
Usage: python3 yt_compare.py <intraday csv> <bar min> <train start> <train end> <test start> <test end> <tag>"""
import sys, pandas as pd, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 250, "display.max_columns", 30)
fn, bm, a, b, c, e, tag = sys.argv[1], int(sys.argv[2]), *sys.argv[3:8]
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
raw = E.load_intraday(fn); cache = {}


def bars(st):
    if st not in cache:
        cache[st] = Y.add_indicators(raw, d, *st)
    return cache[st]


BASE = dict(puts=False, last=None, dtrend=False, stop=0.999, trail=None, expiry=True, vmin=None, dayloss=99,
            st=(10, 3.0))
TWEAKS = [  # (label, change, which failure it targets)
    ("Hard stop -30% of premium", dict(stop=0.30), "big losers held to the close"),
    ("Hard stop -40% of premium", dict(stop=0.40), "big losers held to the close"),
    ("Trailing stop 25% from peak", dict(trail=0.25), "winners giving back gains"),
    ("No new entries after 14:00", dict(last="14:00"), "late entries with little time left"),
    ("Skip expiry day", dict(expiry=False), "expiry-day premium decay"),
    ("Skip days with VIX < 13", dict(vmin=13), "quiet days where breakouts fade"),
    ("Only with daily uptrend", dict(dtrend=True), "trading against the bigger trend"),
    ("Stop for the day after -2%", dict(dayloss=0.02), "repeat losses on choppy days"),
    ("Faster Supertrend (10,2)", dict(st=(10, 2.0)), "slow exit gives back too much"),
    ("Add mirrored puts", dict(puts=True), "missing down days entirely"),
]


def run(p, s0, s1):
    sig = Y.make_yt(mirror=p["puts"], last_entry=p["last"], daily_trend=p["dtrend"], bar_min=bm, vix_min=p["vmin"])
    cfg = E.Cfg(capital=50000, lot_capital=50000, stop=p["stop"], target=None, trail=p["trail"], max_trades=20,
                day_loss=p["dayloss"], prem_pct=0.01, last_entry="15:00", trade_expiry_day=p["expiry"])
    tr, dl = E.run(sig, bars(p["st"]), d, v, s0, s1, cfg, bar_min=bm)
    s = E.stats(tr, dl, 50000)
    return dict(trades=s["trades"], win=s["win"], pf=s["pf"], ret=s["ret"], maxdd=s["maxdd"], end=round(s["end"]))


rows = []
b_tr, b_te = run(BASE, a, b), run(BASE, c, e)
rows.append(dict(version="His rules (calls only)", fixes="-", **{f"train_{k}": x for k, x in b_tr.items()},
                 **{f"test_{k}": x for k, x in b_te.items()}))
chosen = {}
for lab, ch, why in TWEAKS:
    p = {**BASE, **ch}
    r_tr, r_te = run(p, a, b), run(p, c, e)
    rows.append(dict(version=lab, fixes=why, **{f"train_{k}": x for k, x in r_tr.items()},
                     **{f"test_{k}": x for k, x in r_te.items()}))
    if r_tr["ret"] > b_tr["ret"] and r_tr["maxdd"] >= b_tr["maxdd"] - 5:
        key = tuple(ch)[0]
        if key not in chosen or r_tr["ret"] > chosen[key][1]:
            chosen[key] = (ch, r_tr["ret"], lab)
combo = {**BASE}
for ch, _, _ in chosen.values():
    combo.update(ch)
labs = " + ".join(l for _, _, l in chosen.values()) or "none"
r_tr, r_te = run(combo, a, b), run(combo, c, e)
rows.append(dict(version="COMBINED (picked on train): " + labs, fixes="-", **{f"train_{k}": x for k, x in r_tr.items()},
                 **{f"test_{k}": x for k, x in r_te.items()}))
out = pd.DataFrame(rows)
out.to_csv(f"results/yt_compare_{tag}.csv", index=False)
print(f"data {fn} | train {a}..{b} | test {c}..{e}")
print(out.drop(columns=["fixes"]).to_string(index=False))

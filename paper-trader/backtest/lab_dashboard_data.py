"""Assemble the strategy-lab dashboard's data.json from the lab results, the walk-forward and the marketplace survey.
    python lab_dashboard_data.py <landscape.json> <out data.json>"""
import json, sys
import numpy as np, pandas as pd

land_fn, out_fn = sys.argv[1], sys.argv[2]
real = json.load(open("results/lab_real.json"))
model = {r["name"]: r for r in json.load(open("results/lab_model.json"))["rows"]}
wf = {r["name"]: r for r in json.load(open("results/lab_wf_real.json"))["rows"]}
days = pd.read_csv("results/lab_days_real.csv", parse_dates=["day"])
CAP = 100_000

rows = []
for r in real["rows"]:
    x = days[days.name == r["name"]].sort_values("day")
    if x.empty:
        continue
    eq = CAP * (1 + x.ret.cumsum().values)
    blown = None
    if (eq <= 0).any():                      # an account cannot go below zero: stop it the day it is wiped out
        k = int(np.argmax(eq <= 0)); blown = str(x.day.iloc[k].date()); eq = np.r_[eq[:k], np.zeros(len(eq) - k)]
    step = max(1, len(eq) // 90)
    curve = [[str(pd.Timestamp(d).date()), round(float(v))] for d, v in zip(x.day.values[::step], eq[::step])]
    curve.append([str(x.day.iloc[-1].date()), round(float(eq[-1]))])
    peak = np.maximum.accumulate(np.r_[CAP, eq])[1:]
    dd = float(((eq - peak) / np.where(peak > 0, peak, 1)).min() * 100)
    w = wf.get(r["name"], {})
    m = model.get(r["name"], {})
    rows.append(dict(name=r["name"], grp=r["grp"], kind=r["kind"], trades=r["trades"], days=r["days"],
                     end=round(float(eq[-1])), blown=blown, per_year=r["per_year"], maxdd=round(max(dd, -100), 1),
                     win=r["win"], pf=r["pf"], sharpe=r["sharpe"], worst_day=r["worst_day"], best_day=r["best_day"],
                     cap_lot=r["cap_lot"], fits=r["cap_lot"] <= CAP, by_year=r["by_year"], by_month=r["by_month"],
                     train=w.get("train"), test=w.get("test"), model_per_year=m.get("per_year"), curve=curve))
rows.sort(key=lambda r: -r["per_year"])

# Rs1 lakh in every strategy, all at once
tot0 = CAP * len(rows); tot1 = sum(r["end"] for r in rows)
land = json.load(open(land_fn))
R = {r["name"]: r for r in rows}
g = lambda n, k="per_year": R[n][k] if n in R else None
orig = [r for r in rows if r["grp"] != "Tweaks (lessons applied)"]
buy = [r for r in orig if r["kind"] == "long" and "Simple Trade" not in r["name"]]
sl_names = [f"9:20 short straddle, {s}% SL per leg" for s in (15, 20, 25, 30, 40, 50)]
sls = [g(n) for n in sl_names if n in R]
flies = [r for r in orig if r["grp"] == "Iron fly / condor"]
lessons = [
    ("Most marketplace-style strategies lose once real prices and costs are in",
     f"{sum(r['per_year'] < 0 for r in orig)} of the {len(orig)} standard strategies lost money over five years. A backtest that "
     "ignores slippage and brokerage, or uses a pricing model, flatters almost all of them."),
    ("Breakout and indicator option buying bleeds",
     f"All {len(buy)} breakout, crossover, gap and reversal buying systems lost (from {min(r['per_year'] for r in buy):+.0f}% to "
     f"{max(r['per_year'] for r in buy):+.0f}% a year). Win rates of 28-44% are not enough when each loss carries theta and costs."),
    ("Selling works on expiry day, not every day",
     f"The 9:20 straddle on expiry day only made {g('9:20 straddle, expiry day only'):+.0f}% a year with a "
     f"{g('9:20 straddle, expiry day only','maxdd'):.0f}% worst drawdown. The same trade on the other days returned "
     f"{g('9:20 straddle, non-expiry days'):+.0f}% a year. Intraday, most of the decay you are paid for happens on expiry day."),
    ("The stop-loss percentage barely matters",
     f"Moving the daily straddle's per-leg stop from 15% to 50% kept it between {min(sls):+.0f}% and {max(sls):+.0f}% a year. "
     "Which days you trade matters far more than how tight the stop is."),
    ("Four-leg intraday hedges die of costs",
     f"Every iron fly and condor lost heavily ({max(r['per_year'] for r in flies):+.0f}% a year at best). Eight orders a day of "
     "brokerage and spread eat a small intraday edge, and 1-2% wings do not stop a 1.5% trend day on expiry."),
    ("Puts made the trend system",
     f"Simple Trade with calls only: {g('Simple Trade, calls only','train'):+.0f}% a year in 2021-23, then {g('Simple Trade, calls only','test'):+.0f}% "
     f"in 2024-26. With mirrored puts: {g('Simple Trade, calls + puts','train'):+.0f}% then {g('Simple Trade, calls + puts','test'):+.0f}%. "
     "It held up on years it never saw, but expect drawdowns near 40%."),
    ("Pricing models give the wrong answer for selling",
     f"On modelled prices the expiry-day straddle looked like a loser ({g('9:20 straddle, expiry day only','model_per_year'):+.0f}% a year); "
     f"real prices say {g('9:20 straddle, expiry day only'):+.0f}%. Real expiry-day premiums are richer than India VIX implies. Rank selling strategies on real option prices only."),
    ("Leverage from hedges can be curve-fit",
     f"Adding 2% wings to the expiry straddle cut its margin to about a third and looked great on 2021-23 "
     f"({g('Expiry straddle + 2% wings','train'):+.0f}% a year), then {g('Expiry straddle + 2% wings','test'):+.0f}% a year after. Always check the unseen years."),
    ("Rs1 lakh cannot sell a naked Nifty straddle",
     "One lot needs roughly Rs1.4-2 lakh of margin today. With Rs1 lakh the choices are a hedged expiry straddle "
     f"(3% wings: {g('Expiry straddle + 3% wings (fits Rs1L)'):+.0f}% a year, {g('Expiry straddle + 3% wings (fits Rs1L)','maxdd'):.0f}% worst drawdown) or "
     "the trend-following buyer (Rs50,000 a lot)."),
]
fw = []
import os
FWD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab_forward.csv")
if os.path.exists(FWD):
    f = pd.read_csv(FWD)
    for name, x in f.groupby("name"):
        x = x.sort_values("day")
        fw.append(dict(name=name, grp=x.grp.iat[0], days=len(x), trades=int(x.trades.sum()), ret=round(float(x.ret.sum()), 2),
                       rs=round(float(x.ret.sum()) * 1000), last=round(float(x.ret.iat[-1]), 2), first=x.day.iat[0], to=x.day.iat[-1],
                       back=R[name]["per_year"] if name in R else None))
    fw.sort(key=lambda r: -r["ret"])
out = dict(start=real["start"], end=real["end"], rows=rows, portfolio=dict(n=len(rows), start=tot0, end=tot1,
           winners=sum(r["end"] > CAP for r in rows), blown=sum(r["blown"] is not None for r in rows)),
           picks=json.load(open("results/lab_wf_real.json"))["picks"], landscape=land, lessons=lessons, forward=fw)
json.dump(out, open(out_fn, "w"), separators=(",", ":"))
print(len(rows), tot0, tot1, out["portfolio"])

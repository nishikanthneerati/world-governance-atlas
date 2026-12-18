"""Walk-forward check for the strategy lab: pick each family's best variant on the TRAIN years only, then see how
that pick did on the TEST years it never saw. Also yearly returns per strategy, for the dashboard.
    python lab_walkforward.py <tag> <train_end> -> results/lab_wf_<tag>.json"""
import json, sys
import numpy as np, pandas as pd

tag, train_end = sys.argv[1], pd.Timestamp(sys.argv[2])
d = pd.read_csv(f"results/lab_days_{tag}.csv", parse_dates=["day"])
lab = json.load(open(f"results/lab_{tag}.json"))
meta = {r["name"]: r for r in lab["rows"]}


def score(x):          # annualised return on capital, % (no compounding)
    if len(x) == 0: return np.nan
    yrs = max((x.day.max() - x.day.min()).days / 365.25, 0.25)
    return x.ret.sum() * 100 / yrs


def maxdd(x):
    eq = 1 + x.sort_values("day").ret.cumsum()
    return float(((eq - np.maximum.accumulate(np.r_[1, eq.values])[1:]) / np.maximum.accumulate(np.r_[1, eq.values])[1:]).min() * 100) if len(x) else np.nan


rows = []
for name, x in d.groupby("name"):
    tr, te = x[x.day <= train_end], x[x.day > train_end]
    rows.append(dict(name=name, grp=meta[name]["grp"], train=round(score(tr), 1), test=round(score(te), 1),
                     train_dd=round(maxdd(tr), 1), test_dd=round(maxdd(te), 1)))
wf = pd.DataFrame(rows)
picks = []
for g, x in wf.groupby("grp"):
    best = x.sort_values("train", ascending=False).iloc[0]
    picks.append(dict(grp=g, pick=best["name"], train=best.train, test=best.test,
                      test_rank=int((x.test > best.test).sum()) + 1, n=len(x),
                      best_test=x.sort_values("test", ascending=False).iloc[0]["name"]))
out = dict(train_end=str(train_end.date()), rows=rows, picks=picks)
json.dump(out, open(f"results/lab_wf_{tag}.json", "w"), separators=(",", ":"), default=float)
print(wf.sort_values("test", ascending=False).to_string())
print(pd.DataFrame(picks).to_string())

"""Forward test (paper) for every Nifty strategy in the strategy lab: run one finished trading day on live Yahoo
5-minute bars and append each strategy's result to lab_forward.csv. Run after 15:30 IST.
Live option prices are not available for free, so the forward test prices options with the model (variance clock,
India VIX). The backtest showed the model misjudges selling strategies, so read the forward test for buying
strategies first and treat selling results as rough until real prices are added.
    python lab_forward.py              # today
    python lab_forward.py 2026-12-17   # a past day still inside Yahoo's 60-day 5-minute window
"""
import os, sys
from datetime import datetime, timedelta, timezone
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "backtest"))
import strategy_lab as L  # noqa: E402
import live_scan as S  # noqa: E402
import data, run_day as R  # noqa: E402

OUT = os.path.join(HERE, "lab_forward.csv")
IST = timezone(timedelta(hours=5, minutes=30))


def run(day):
    day = pd.Timestamp(day).normalize()
    vix = data.daily("^INDIAVIX").Close
    intra = S.intraday("^NSEI")
    intra = intra[intra.date <= day]
    dly = data.daily("^NSEI", period="1y")
    dly = dly[dly.index <= day]
    res, meta = L.run_all(day, day, intra_over={"NIFTY": (intra, dly), "VIX": vix}, holidays=R.load_holidays(),
                          only=[s["name"] for s in L.catalogue() if s["und"] == "NIFTY"])
    rows = [dict(day=str(day.date()), name=k, grp=meta[k]["grp"], pnl_lot=round(v.pnl_lot.iat[0], 1),
                 ret=round(v.ret.iat[0] * 100, 3), trades=int(v.n.iat[0])) for k, v in res.items() if len(v)]
    old = pd.read_csv(OUT) if os.path.exists(OUT) else pd.DataFrame()
    if len(old):
        old = old[old.day != str(day.date())]
    new = pd.concat([old, pd.DataFrame(rows)], ignore_index=True)
    new.to_csv(OUT, index=False)
    return pd.DataFrame(rows)


if __name__ == "__main__":
    d = sys.argv[1] if len(sys.argv) > 1 else str(datetime.now(IST).date())
    r = run(d)
    print(f"{d}: {len(r)} strategies traded, total Rs{r.pnl_lot.sum():+,.0f} per lot set" if len(r) else f"{d}: no trades")
    if len(r):
        print(r.sort_values("ret", ascending=False).head(8).to_string(index=False))

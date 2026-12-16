"""Walk-forward: choose rules on Sep-Dec 2025 only, then trade them unchanged from 1 Jan 2026 with Rs5,000.

Rules (fixed structure):
  * Trade direction only with the daily trend: Nifty close > EMA20 > EMA50 -> calls; mirror -> puts; else no trade.
  * Entry: first hourly close beyond the first hour's range (09:15-10:15) in the trend direction, entry by 14:15.
  * No trades on weekly-expiry day. One trade per day.
  * Strike: ATM, stepping out-of-the-money at most `max_otm` strikes (50 pts each) to fit the capital.
  * Size: as many lots as capital allows, but money lost at the stop must be <= `risk_cap` of capital.
    If even one lot breaks either limit -> no trade that day.
  * Exit: stop at -stop%, target at +rr*stop%, otherwise at 15:15.
Tunable (chosen on 2025 data only): stop, rr, max_otm, risk_cap.
"""
import itertools
import numpy as np, pandas as pd
import backtest as bt, bt5k

H1 = bt5k.H1
pct, fixed = bt5k.SLIP["realistic"]
buy = lambda p: p * (1 + pct) + fixed
sell = lambda p: max(0.05, p * (1 - pct) - fixed)


def run(stop, rr, max_otm, risk_cap, start, end, cap0=5000.0, log=False):
    cap = cap0
    rows = []
    for day, bars in H1.groupby("date"):
        if day < pd.Timestamp(start) or day > pd.Timestamp(end):
            continue
        rec = dict(day=day.date(), cap_open=round(cap))
        if bt.is_expiry_day(day):
            rows.append({**rec, "action": "skip: expiry day", "pnl": 0, "cap": cap}); continue
        t = bt.trend(day)
        if t == 0:
            rows.append({**rec, "action": "skip: no clear trend", "pnl": 0, "cap": cap}); continue
        cp = "C" if t == 1 else "P"
        fh = bars[bars.index < day + pd.Timedelta(hours=10, minutes=15)]
        rest = bars[bars.index >= day + pd.Timedelta(hours=10, minutes=15)]
        orh, orl = fh.High.max(), fh.Low.min()
        ei = None
        for i in range(len(rest)):
            if rest.index[i] + pd.Timedelta(hours=1) > day + pd.Timedelta(hours=14, minutes=15):
                break
            c = rest.iloc[i].Close
            if (cp == "C" and c > orh) or (cp == "P" and c < orl):
                ei = i; break
        if ei is None:
            rows.append({**rec, "action": "skip: no breakout", "pnl": 0, "cap": cap}); continue
        vol = float(bt.vix[bt.vix.index < day].iloc[-1]) / 100
        ts = rest.index[ei] + pd.Timedelta(hours=1)
        S = rest.iloc[ei].Close
        exp = bt.expiry_for(day); ls = bt.lot_size(exp)
        atm = round(S / 50) * 50
        chosen = None
        for k in range(max_otm + 1):
            K = atm + 50 * k if cp == "C" else atm - 50 * k
            e = buy(bt.bs(S, K, bt.T_years(ts, exp), vol, cp))
            rpl = (e - sell(e * (1 - stop))) * ls + bt.charges(e, e * (1 - stop), ls)
            lots = min(int(cap // (e * ls)), int(risk_cap * cap // rpl))
            if lots >= 1:
                chosen = (K, e, lots); break
        if chosen is None:
            rows.append({**rec, "action": f"skip: 1 lot too big for capital/risk ({'CALL' if cp=='C' else 'PUT'} signal)",
                         "pnl": 0, "cap": cap}); continue
        K, entry, lots = chosen
        qty = lots * ls
        stop_m, tgt_m = entry * (1 - stop), (entry * (1 + rr * stop) if rr else 1e9)
        exit_p = why = None
        for j in range(ei + 1, len(rest)):
            b = rest.iloc[j]; t0 = rest.index[j]; tm = t0 + pd.Timedelta(hours=1)
            po = bt.bs(b.Open, K, bt.T_years(t0, exp), vol, cp)
            if t0.hour == 15: exit_p, why = sell(po), "3:15 pm exit"; break
            if po <= stop_m: exit_p, why = sell(po), "stop-loss"; break
            if po >= tgt_m: exit_p, why = sell(po), "target"; break
            worst = b.Low if cp == "C" else b.High
            best = b.High if cp == "C" else b.Low
            if bt.bs(worst, K, bt.T_years(tm, exp), vol, cp) <= stop_m: exit_p, why = sell(stop_m), "stop-loss"; break
            if bt.bs(best, K, bt.T_years(tm, exp), vol, cp) >= tgt_m: exit_p, why = sell(tgt_m), "target"; break
        if exit_p is None:
            exit_p, why = sell(bt.bs(rest.iloc[-1].Close, K, bt.T_years(rest.index[-1], exp), vol, cp)), "3:15 pm exit"
        ch = bt.charges(entry, exit_p, qty)
        pnl = (exit_p - entry) * qty - ch
        cap += pnl
        rows.append({**rec, "action": f"BUY NIFTY {K} {'CE' if cp=='C' else 'PE'} exp {exp.date()}",
                     "entry_time": str(ts.time())[:5], "nifty": round(S), "lots": lots, "qty": qty,
                     "entry": round(entry, 2), "exit": round(exit_p, 2), "exit_reason": why,
                     "charges": round(ch), "pnl": round(pnl), "cap": round(cap)})
    return pd.DataFrame(rows)


def score(df, cap0=5000.0):
    tr = df[df.get("exit_reason").notna()] if "exit_reason" in df else df.iloc[0:0]
    end = float(df.cap.iloc[-1]) if len(df) else cap0
    eq = pd.concat([pd.Series([cap0]), df.cap.astype(float)])
    dd = ((eq - eq.cummax()) / eq.cummax()).min()
    return dict(trades=len(tr), win_rate=round(100 * (tr.pnl > 0).mean(), 1) if len(tr) else 0,
                end=round(end), ret_pct=round((end / cap0 - 1) * 100, 1), max_dd=round(dd * 100, 1))


if __name__ == "__main__":
    pd.set_option("display.width", 250, "display.max_columns", 30, "display.max_rows", 400)
    grid = list(itertools.product([0.25, 0.30, 0.40], [2, 0], [2, 4], [0.25, 0.40]))
    res = []
    for stop, rr, mo, rc in grid:
        s = score(run(stop, rr, mo, rc, "2025-09-01", "2025-12-31"))
        res.append(dict(stop=stop, rr=rr, max_otm=mo, risk_cap=rc, **s))
    res = pd.DataFrame(res)
    # selection rule fixed in advance: highest return, needing >= 5 trades and drawdown better than -50%
    ok = res[(res.trades >= 5) & (res.max_dd > -50)]
    pick = (ok if len(ok) else res).sort_values("ret_pct", ascending=False).iloc[0]
    print("=== Tuning window Sep-Dec 2025 (all combinations) ===")
    print(res.sort_values("ret_pct", ascending=False).to_string(index=False))
    print("\nPICKED:", pick.to_dict())
    P = dict(stop=pick.stop, rr=int(pick.rr), max_otm=int(pick.max_otm), risk_cap=pick.risk_cap)
    live = run(**P, start="2026-01-01", end="2026-12-31")
    live.to_csv(bt.OUT + "final_2026_journal.csv", index=False)
    print("\n=== 2026 out-of-sample, Rs5,000 from 1 Jan ===")
    print(score(live))
    t = live[live.get("exit_reason").notna()]
    print(t[["day", "action", "entry_time", "nifty", "lots", "entry", "exit", "exit_reason", "pnl", "cap"]].to_string(index=False))
    print(live.action.str.split(":").str[0].value_counts().to_dict())
    print(live[live.action.str.startswith("skip")].action.value_counts().to_dict())
    m = live.assign(month=pd.to_datetime(live.day).dt.to_period("M")).groupby("month").agg(
        trades=("exit_reason", "count"), pnl=("pnl", "sum"), month_end=("cap", "last"))
    print(m.to_string())
    # also: every combination on 2026, to show how much the choice matters
    allc = []
    for stop, rr, mo, rc in grid:
        allc.append(dict(stop=stop, rr=rr, max_otm=mo, risk_cap=rc, **score(run(stop, rr, mo, rc, "2026-01-01", "2026-12-31"))))
    allc = pd.DataFrame(allc)
    print("\n=== For reference: every combination on 2026 ===")
    print(allc.sort_values("ret_pct", ascending=False).to_string(index=False))

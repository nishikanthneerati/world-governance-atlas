"""Rs5,000 account, 5% (Rs250 net) daily target, stop-loss swept.
One trade per day: exit at +5% of start-of-day capital (net of charges), at the stop, or at 15:15.
Buys the nearest-to-ATM Nifty weekly option whose lot fits in capital (so usually OTM).
"""
import sys, math, itertools
import numpy as np, pandas as pd
import backtest as bt

D = bt.D
def load(fn):
    x = pd.read_csv(D + fn, index_col=0, parse_dates=True)
    x.index = pd.to_datetime(x.index, utc=True).tz_convert("Asia/Kolkata").tz_localize(None)
    x["date"] = x.index.normalize()
    return x

H1 = load("nifty_1h.csv")
M5 = load("nifty_5m.csv")

SLIP = {"realistic": (0.005, 0.25), "conservative": (0.01, 0.5)}


def run(bars_all, bar_min, strat, stop_frac, slip="realistic", start="2026-01-01", end="2026-12-31",
        cap0=5000.0, tgt_pct=0.05):
    pct, fixed = SLIP[slip]
    buy = lambda p: p * (1 + pct) + fixed
    sell = lambda p: max(0.05, p * (1 - pct) - fixed)
    cap = cap0
    rows = []
    for day, bars in bars_all.groupby("date"):
        if day < pd.Timestamp(start) or day > pd.Timestamp(end):
            continue
        if bt.is_expiry_day(day) or len(bars) < 3:
            continue
        t = bt.trend(day)
        if t == 0:
            rows.append(dict(day=day, res="no-trend", pnl=0, cap=cap)); continue
        cp = "C" if t == 1 else "P"
        first_hour = bars[bars.index < day + pd.Timedelta(hours=10, minutes=15)]
        rest = bars[bars.index >= day + pd.Timedelta(hours=10, minutes=15)]
        orh, orl = first_hour.High.max(), first_hour.Low.min()
        entry_i = None
        for i in range(len(rest)):
            b = rest.iloc[i]
            if rest.index[i] + pd.Timedelta(minutes=bar_min) > day + pd.Timedelta(hours=14, minutes=15):
                break
            if strat == "baseline" or (cp == "C" and b.Close > orh) or (cp == "P" and b.Close < orl):
                entry_i = i; break
        if entry_i is None:
            rows.append(dict(day=day, res="no-signal", pnl=0, cap=cap)); continue
        vol = float(bt.vix[bt.vix.index < day].iloc[-1]) / 100
        ts = rest.index[entry_i] + pd.Timedelta(minutes=bar_min)
        S = rest.iloc[entry_i].Close
        exp = bt.expiry_for(day); ls = bt.lot_size(exp)
        K = round(S / 50) * 50
        for _ in range(40):
            entry = buy(bt.bs(S, K, bt.T_years(ts, exp), vol, cp))
            if entry * ls <= cap: break
            K = K + 50 if cp == "C" else K - 50
        lots = int(cap // (entry * ls))
        if lots < 1:
            rows.append(dict(day=day, res="bust", pnl=0, cap=cap)); break
        qty = lots * ls
        need = tgt_pct * cap  # net rupees
        # model price at which a sale nets `need` after charges
        tgt_fill = entry + (need + bt.charges(entry, entry, qty)) / qty
        tgt_model = (tgt_fill + fixed) / (1 - pct)
        stop_model = entry * (1 - stop_frac) if stop_frac < 1 else -1
        exit_p = why = None
        for j in range(entry_i + 1, len(rest)):
            b = rest.iloc[j]; t0 = rest.index[j]
            if t0 >= day + pd.Timedelta(hours=15, minutes=15):
                exit_p, why = sell(bt.bs(b.Open, K, bt.T_years(t0, exp), vol, cp)), "time"; break
            tm = t0 + pd.Timedelta(minutes=bar_min)
            worst = b.Low if cp == "C" else b.High
            best = b.High if cp == "C" else b.Low
            # if the bar opens beyond a level, fill at the open price
            po = bt.bs(b.Open, K, bt.T_years(t0, exp), vol, cp)
            if po <= stop_model: exit_p, why = sell(po), "stop"; break
            if po >= tgt_model: exit_p, why = sell(po), "target"; break
            if bt.bs(worst, K, bt.T_years(tm, exp), vol, cp) <= stop_model:
                exit_p, why = sell(stop_model), "stop"; break   # stop assumed first
            if bt.bs(best, K, bt.T_years(tm, exp), vol, cp) >= tgt_model:
                exit_p, why = sell(tgt_model), "target"; break
        if exit_p is None:
            last = rest.iloc[-1]
            exit_p, why = sell(bt.bs(last.Close, K, bt.T_years(rest.index[-1], exp), vol, cp)), "time"
        pnl = (exit_p - entry) * qty - bt.charges(entry, exit_p, qty)
        cap += pnl
        rows.append(dict(day=day, res=why, cp=cp, K=K, S=round(S), entry=round(entry, 2), exit=round(exit_p, 2),
                         lots=lots, pnl=round(pnl, 1), cap=round(cap, 1)))
        if cap < 500:
            break
    return pd.DataFrame(rows)


def stats(df, cap0=5000.0):
    tr = df[df.res.isin(["target", "stop", "time"])]
    eq = pd.concat([pd.Series([cap0]), df.cap])
    dd = ((eq - eq.cummax()) / eq.cummax()).min()
    streak = max((len(list(g)) for k, g in itertools.groupby(tr.pnl <= 0) if k), default=0)
    return dict(days=len(df), trades=len(tr), hit_5pct=int((tr.res == "target").sum()),
                stopped=int((tr.res == "stop").sum()), time_exit=int((tr.res == "time").sum()),
                win_rate=round(100 * (tr.pnl > 0).mean(), 1) if len(tr) else 0,
                avg_win=round(tr[tr.pnl > 0].pnl.mean(), 0) if (tr.pnl > 0).any() else 0,
                avg_loss=round(tr[tr.pnl <= 0].pnl.mean(), 0) if (tr.pnl <= 0).any() else 0,
                end_cap=round(float(eq.iloc[-1]), 0), ret_pct=round((float(eq.iloc[-1]) / cap0 - 1) * 100, 1),
                max_dd=round(100 * dd, 1), lose_streak=streak)


if __name__ == "__main__":
    pd.set_option("display.width", 250, "display.max_columns", 30)
    STOPS = [0.10, 0.15, 0.20, 0.30, 0.40, 0.50, 1.0]
    for slip in ["realistic", "conservative"]:
        print(f"\n===== Hourly bars, slippage {slip} =====")
        for strat in ["orb", "baseline"]:
            out = []
            for sf in STOPS:
                tr_h1 = run(H1, 60, strat, sf, slip, "2026-01-01", "2026-06-30")
                tr_h2 = run(H1, 60, strat, sf, slip, "2026-07-01", "2026-12-31")
                full = run(H1, 60, strat, sf, slip)
                s1, s2, sf_ = stats(tr_h1), stats(tr_h2), stats(full)
                out.append(dict(strategy=strat, stop=("none" if sf >= 1 else f"{int(sf*100)}%"),
                                H1_ret=s1["ret_pct"], H2_ret=s2["ret_pct"], **{"FY_" + k: v for k, v in sf_.items()}))
                full.to_csv(bt.OUT + f"5k_{strat}_{slip}_stop{int(sf*100)}.csv", index=False)
            print(pd.DataFrame(out).to_string(index=False))
    print("\n===== 5-minute bars (last ~60 trading days: 18 Sep - 16 Dec 2026), realistic slippage =====")
    out = []
    for strat in ["orb", "baseline"]:
        for sf in STOPS:
            r = run(M5, 5, strat, sf, "realistic", "2026-09-18", "2026-12-31")
            rh = run(H1, 60, strat, sf, "realistic", "2026-09-18", "2026-12-31")
            out.append(dict(strategy=strat, stop=("none" if sf >= 1 else f"{int(sf*100)}%"),
                            hourly_ret=stats(rh)["ret_pct"], **{"m5_" + k: v for k, v in stats(r).items()}))
    print(pd.DataFrame(out).to_string(index=False))

"""Nifty weekly option-buying backtest, 1 Jan 2026 - 16 Dec 2026.

Underlying: real Nifty 50 hourly bars + real India VIX daily closes (Yahoo Finance).
Option prices: MODELLED with Black-Scholes (IV = previous day's India VIX), because
historical prices of expired Nifty options are not freely available.
Fills are made worse than the model (spread + slippage) and full Zerodha F&O charges apply.
"""
import math, sys, json
import numpy as np, pandas as pd
from scipy.stats import norm

import os
HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, "data") + "/"
OUT = os.path.join(HERE, "results") + "/"
h = pd.read_csv(D + "nifty_1h.csv", index_col=0, parse_dates=True)
h.index = pd.to_datetime(h.index, utc=True).tz_convert("Asia/Kolkata").tz_localize(None)
dly = pd.read_csv(D + "nifty_1d.csv", index_col=0, parse_dates=True)
vix = pd.read_csv(D + "vix_1d.csv", index_col=0, parse_dates=True)["Close"]

dly["ema20"] = dly.Close.ewm(span=20).mean()
dly["ema50"] = dly.Close.ewm(span=50).mean()
h["date"] = h.index.normalize()
h["ema20h"] = h.Close.ewm(span=20).mean()
days = sorted(h.date.unique())
trading_days = set(days)

START = pd.Timestamp("2026-01-01")
R = 0.065


# ---------- option model ----------
def bs(S, K, T, sig, cp):
    if T <= 1e-6:
        return max(0.0, S - K) if cp == "C" else max(0.0, K - S)
    d1 = (math.log(S / K) + (R + 0.5 * sig * sig) * T) / (sig * math.sqrt(T))
    d2 = d1 - sig * math.sqrt(T)
    if cp == "C":
        return S * norm.cdf(d1) - K * math.exp(-R * T) * norm.cdf(d2)
    return K * math.exp(-R * T) * norm.cdf(-d2) - S * norm.cdf(-d1)


def expiry_for(day):
    """Nearest Nifty weekly expiry (Tuesday; if holiday, previous trading day) strictly after `day`."""
    d = day + pd.Timedelta(days=1)
    while True:
        if d.weekday() == 1:  # Tuesday
            e = d
            while e not in trading_days and e > day and e <= days[-1]:
                e -= pd.Timedelta(days=1)
            if e > day:
                return e + pd.Timedelta(hours=15, minutes=30)
        d += pd.Timedelta(days=1)


def is_expiry_day(day):
    e = expiry_for(day - pd.Timedelta(days=1))
    return e.normalize() == day


def T_years(ts, exp):
    return max((exp - ts).total_seconds(), 0) / (365 * 24 * 3600)


def lot_size(exp):
    return 65 if exp >= pd.Timestamp("2026-01-06") else 75


def buy_fill(p):   # pay worse than model
    return p * 1.01 + 0.5


def sell_fill(p):  # receive worse than model
    return max(0.05, p * 0.99 - 0.5)


def charges(buy_prem, sell_prem, qty):
    bt, st = buy_prem * qty, sell_prem * qty
    brokerage = 40.0
    stt = 0.001 * st
    txn = 0.0003503 * (bt + st)
    sebi = 10 / 1e7 * (bt + st)
    stamp = 0.00003 * bt
    gst = 0.18 * (brokerage + txn + sebi)
    return brokerage + stt + txn + sebi + stamp + gst


# ---------- signals ----------
def trend(day):
    prev = dly[dly.index < day]
    if len(prev) < 50:
        return 0
    r = prev.iloc[-1]
    if r.Close > r.ema20 > r.ema50:
        return 1
    if r.Close < r.ema20 < r.ema50:
        return -1
    return 0


def signals_orb(day, bars):
    """Opening-range breakout with the daily trend (Crabel / Fisher ACD style)."""
    t = trend(day)
    if t == 0 or len(bars) < 3:
        return []
    orh, orl = bars.iloc[0].High, bars.iloc[0].Low
    for i in range(1, len(bars)):
        b = bars.iloc[i]
        if bars.index[i].hour > 13:
            break
        if t == 1 and b.Close > orh:
            return [(i, "C")]
        if t == -1 and b.Close < orl:
            return [(i, "P")]
    return []


def signals_pullback(day, bars):
    """Trend pullback: daily uptrend, hourly dips to 20-EMA and closes back above it (and mirror)."""
    t = trend(day)
    if t == 0:
        return []
    for i in range(1, len(bars)):
        b = bars.iloc[i]
        if bars.index[i].hour > 13:
            break
        if t == 1 and b.Low <= b.ema20h and b.Close > b.ema20h and b.Close > b.Open:
            return [(i, "C")]
        if t == -1 and b.High >= b.ema20h and b.Close < b.ema20h and b.Close < b.Open:
            return [(i, "P")]
    return []


def signals_baseline(day, bars):
    """Baseline: buy in the trend direction after the first hour, every day."""
    t = trend(day)
    if t == 0 or len(bars) < 2:
        return []
    return [(0, "C" if t == 1 else "P")]


STRATS = {"orb": signals_orb, "pullback": signals_pullback, "baseline": signals_baseline}


# ---------- simulation ----------
def run(strat, capital0, loss_pct, profit_pct, stop_frac=0.25, tgt_frac=0.50,
        halt_frac=0.70, fixed_one_lot=False, max_trades=3):
    cap = capital0
    trades, daily = [], []
    halted = None
    for day in days:
        if day < START:
            continue
        if halted:
            break
        bars = h[h.date == day]
        if len(bars) < 3 or is_expiry_day(day):
            daily.append((day, 0.0, cap, "no-trade"))
            continue
        sod = cap
        day_pnl = 0.0
        n = 0
        vol = float(vix[vix.index < day].iloc[-1]) / 100
        start_i = 0
        while n < max_trades:
            if day_pnl >= profit_pct * sod or day_pnl <= -loss_pct * sod:
                break
            sig = STRATS[strat](day, bars.iloc[start_i:]) if start_i < len(bars) - 1 else []
            if not sig:
                break
            i, cp = sig[0]
            i += start_i
            ts = bars.index[i] + pd.Timedelta(hours=1)  # bar close
            S = bars.iloc[i].Close
            exp = expiry_for(day)
            ls = lot_size(exp)
            # ATM, or step OTM until one lot is affordable
            step = 50
            K = round(S / step) * step
            for _ in range(20):
                p = buy_fill(bs(S, K, T_years(ts, exp), vol, cp))
                if fixed_one_lot or p * ls <= cap:
                    break
                K = K + step if cp == "C" else K - step
            else:
                break
            entry = p
            stop_p, tgt_p = entry * (1 - stop_frac), entry * (1 + tgt_frac)
            risk_per_lot = (entry - sell_fill(stop_p)) * ls + charges(entry, stop_p, ls)
            budget = loss_pct * sod + day_pnl
            if fixed_one_lot:
                lots = 1
            else:
                lots = min(int(budget // risk_per_lot), int(cap // (entry * ls)))
            if lots < 1:
                trades.append(dict(day=day, cp=cp, skipped="risk>budget", entry=entry,
                                   risk_per_lot=risk_per_lot, budget=budget))
                break
            qty = lots * ls
            exit_p, why, exit_i = None, None, None
            for j in range(i + 1, len(bars)):
                b = bars.iloc[j]
                t0 = bars.index[j]
                if t0.hour == 15:  # 15:15 bar: exit at its open
                    exit_p, why, exit_i = sell_fill(bs(b.Open, K, T_years(t0, exp), vol, cp)), "time", j
                    break
                tm = t0 + pd.Timedelta(hours=1)
                worst = b.Low if cp == "C" else b.High
                best = b.High if cp == "C" else b.Low
                pw = bs(worst, K, T_years(tm, exp), vol, cp)
                pb = bs(best, K, T_years(tm, exp), vol, cp)
                if pw <= stop_p:  # assume stop hit first (conservative)
                    exit_p, why, exit_i = sell_fill(stop_p), "stop", j
                    break
                if pb >= tgt_p:
                    exit_p, why, exit_i = sell_fill(tgt_p), "target", j
                    break
            if exit_p is None:
                last = bars.iloc[-1]
                exit_p, why, exit_i = sell_fill(bs(last.Close, K, T_years(bars.index[-1], exp), vol, cp)), "eod", len(bars) - 1
            ch = charges(entry, exit_p, qty)
            pnl = (exit_p - entry) * qty - ch
            day_pnl += pnl
            cap += pnl
            n += 1
            trades.append(dict(day=day, cp=cp, S=round(S, 1), K=K, entry=round(entry, 2), exit=round(exit_p, 2),
                               lots=lots, qty=qty, why=why, charges=round(ch, 1), pnl=round(pnl, 1),
                               cap=round(cap, 1)))
            start_i = exit_i + 1
            if strat == "baseline":
                break
        daily.append((day, day_pnl, cap, "traded" if n else "no-signal"))
        if cap <= halt_frac * capital0 and not fixed_one_lot:
            halted = day
    return pd.DataFrame(trades), pd.DataFrame(daily, columns=["day", "pnl", "cap", "status"]), halted


def summarize(name, capital0, tr, dl, halted, profit_pct):
    for c in ("pnl", "charges", "skipped"):
        if c not in tr:
            tr[c] = np.nan
    done = tr[tr.pnl.notna()]
    skipped = int(tr["skipped"].notna().sum()) if "skipped" in tr else 0
    wins = done[done.pnl > 0]
    losses = done[done.pnl <= 0]
    eq = dl.cap
    dd = ((eq - eq.cummax()) / eq.cummax()).min() if len(eq) else 0
    tdays = dl[dl.status == "traded"]
    hit5 = int(((dl.pnl > 0) & (dl.pnl >= profit_pct * (dl.cap - dl.pnl))).sum())
    pf = wins.pnl.sum() / -losses.pnl.sum() if len(losses) and losses.pnl.sum() < 0 else float("inf")
    return dict(
        scenario=name, start=capital0, end=round(float(eq.iloc[-1]), 0) if len(eq) else capital0,
        return_pct=round((float(eq.iloc[-1]) / capital0 - 1) * 100, 1) if len(eq) else 0,
        days_in_test=len(dl), days_traded=len(tdays), trades=len(done), skipped_no_size=skipped,
        win_rate=round(len(wins) / len(done) * 100, 1) if len(done) else 0,
        avg_win=round(wins.pnl.mean(), 0) if len(wins) else 0,
        avg_loss=round(losses.pnl.mean(), 0) if len(losses) else 0,
        profit_factor=round(pf, 2), total_charges=round(done.charges.sum(), 0) if len(done) else 0,
        days_hit_5pct=hit5, max_drawdown_pct=round(dd * 100, 1),
        halted_on=str(halted.date()) if halted is not None else "-",
    )


if __name__ == "__main__":
    rows, keep = [], {}
    scen = [
        ("A: Rs5,000, daily loss stop 5% (Rs250)", 5000, 0.05, 0.05, False),
        ("B: Rs5,000, daily loss stop 15%", 5000, 0.15, 0.05, False),
        ("C: Rs25,000, daily loss stop 5%", 25000, 0.05, 0.05, False),
        ("D: raw edge, 1 lot every signal, no limits", 10**7, 1.0, 10.0, True),
    ]
    for s in STRATS:
        for name, c0, lp, pp, one in scen:
            tr, dl, hal = run(s, c0, lp, pp, fixed_one_lot=one)
            r = summarize(name, c0, tr, dl, hal, pp)
            r = {"strategy": s, **r}
            rows.append(r)
            keep[(s, name[0])] = (tr, dl)
    out = pd.DataFrame(rows)
    pd.set_option("display.width", 250, "display.max_columns", 30)
    print(out.to_string(index=False))
    out.to_csv(OUT + "results_summary.csv", index=False)
    for (s, k), (tr, dl) in keep.items():
        tr.to_csv(OUT + f"trades_{s}_{k}.csv", index=False)
        dl.to_csv(OUT + f"daily_{s}_{k}.csv", index=False)

"""Nifty weekly option-buying rules (fixed, chosen on Sep-Dec 2025 data only).

Option prices are MODELLED with Black-Scholes using the previous day's India VIX as
volatility, because free real-time / historical option prices are not available.
"""
import math
from dataclasses import dataclass

import pandas as pd
from scipy.stats import norm

R = 0.065  # risk-free rate


@dataclass(frozen=True)
class Params:
    stop: float = 0.25        # stop-loss: -25% of premium
    rr: float = 2.0           # target: +rr*stop (= +50%)
    max_otm: int = 4          # strikes (50 pts each) we may step out of the money to fit capital
    risk_cap: float = 0.40    # max share of capital lost if the stop is hit
    slip_pct: float = 0.005   # fill 0.5% + Rs0.25 worse than model, each side
    slip_fixed: float = 0.25


# ---------- pricing / costs ----------
def bs(S, K, T, sig, cp):
    if T <= 1e-6:
        return max(0.0, S - K) if cp == "C" else max(0.0, K - S)
    d1 = (math.log(S / K) + (R + 0.5 * sig * sig) * T) / (sig * math.sqrt(T))
    d2 = d1 - sig * math.sqrt(T)
    if cp == "C":
        return S * norm.cdf(d1) - K * math.exp(-R * T) * norm.cdf(d2)
    return K * math.exp(-R * T) * norm.cdf(-d2) - S * norm.cdf(-d1)


def charges(buy_prem, sell_prem, qty):
    """Zerodha F&O option charges for one round trip (rates as of 2026)."""
    bt, st = buy_prem * qty, sell_prem * qty
    brokerage = 40.0
    stt = 0.001 * st
    txn = 0.0003503 * (bt + st)
    sebi = 10 / 1e7 * (bt + st)
    stamp = 0.00003 * bt
    gst = 0.18 * (brokerage + txn + sebi)
    return brokerage + stt + txn + sebi + stamp + gst


def T_years(ts, exp):
    return max((exp - ts).total_seconds(), 0) / (365 * 24 * 3600)


# ---------- calendar ----------
def expiry_for(day, holidays=frozenset()):
    """Nearest Nifty weekly expiry strictly after `day`: Tuesday, moved to the previous
    weekday if that Tuesday is a holiday. Returned as a 15:30 timestamp."""
    day = pd.Timestamp(day).normalize()
    d = day + pd.Timedelta(days=1)
    while True:
        if d.weekday() == 1:
            e = d
            while (e in holidays or e.weekday() >= 5) and e > day:
                e -= pd.Timedelta(days=1)
            if e > day:
                return e + pd.Timedelta(hours=15, minutes=30)
        d += pd.Timedelta(days=1)


def is_expiry_day(day, holidays=frozenset()):
    day = pd.Timestamp(day).normalize()
    return expiry_for(day - pd.Timedelta(days=1), holidays).normalize() == day


def lot_size(exp):
    return 65 if exp >= pd.Timestamp("2026-01-06") else 75


# ---------- signal ----------
def trend(day, daily):
    """+1 uptrend, -1 downtrend, 0 none, from daily closes strictly before `day`."""
    prev = daily[daily.index < pd.Timestamp(day)]
    if len(prev) < 50:
        return 0
    ema20 = prev.Close.ewm(span=20).mean().iloc[-1]
    ema50 = prev.Close.ewm(span=50).mean().iloc[-1]
    c = prev.Close.iloc[-1]
    if c > ema20 > ema50:
        return 1
    if c < ema20 < ema50:
        return -1
    return 0


def decide_day(day, bars, daily, vix, capital, p=Params(), holidays=frozenset()):
    """Run one trading day. `bars` = that day's hourly bars (index = bar start time, IST naive).
    Returns a journal row (dict) including the new capital."""
    day = pd.Timestamp(day).normalize()
    buy = lambda x: x * (1 + p.slip_pct) + p.slip_fixed
    sell = lambda x: max(0.05, x * (1 - p.slip_pct) - p.slip_fixed)
    rec = dict(day=str(day.date()), cap_open=round(capital, 2))
    skip = lambda why: {**rec, "action": "skip: " + why, "pnl": 0.0, "cap": round(capital, 2)}

    if is_expiry_day(day, holidays):
        return skip("expiry day")
    t = trend(day, daily)
    if t == 0:
        return skip("no clear trend")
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
            ei = i
            break
    if ei is None:
        return skip("no breakout")
    vol = float(vix[vix.index < day].iloc[-1]) / 100
    ts = rest.index[ei] + pd.Timedelta(hours=1)
    S = float(rest.iloc[ei].Close)
    exp = expiry_for(day, holidays)
    ls = lot_size(exp)
    atm = round(S / 50) * 50
    chosen = None
    for k in range(p.max_otm + 1):
        K = atm + 50 * k if cp == "C" else atm - 50 * k
        e = buy(bs(S, K, T_years(ts, exp), vol, cp))
        rpl = (e - sell(e * (1 - p.stop))) * ls + charges(e, e * (1 - p.stop), ls)
        lots = min(int(capital // (e * ls)), int(p.risk_cap * capital // rpl))
        if lots >= 1:
            chosen = (K, e, lots)
            break
    if chosen is None:
        return skip(f"1 lot too big for capital/risk ({'CALL' if cp == 'C' else 'PUT'} signal)")
    K, entry, lots = chosen
    qty = lots * ls
    stop_m = entry * (1 - p.stop)
    tgt_m = entry * (1 + p.rr * p.stop) if p.rr else 1e9
    exit_p = why = exit_time = None
    for j in range(ei + 1, len(rest)):
        b = rest.iloc[j]
        t0 = rest.index[j]
        tm = t0 + pd.Timedelta(hours=1)
        po = bs(b.Open, K, T_years(t0, exp), vol, cp)
        if t0.hour == 15:
            exit_p, why, exit_time = sell(po), "3:15 pm exit", t0; break
        if po <= stop_m:
            exit_p, why, exit_time = sell(po), "stop-loss", t0; break
        if po >= tgt_m:
            exit_p, why, exit_time = sell(po), "target", t0; break
        worst = b.Low if cp == "C" else b.High
        best = b.High if cp == "C" else b.Low
        if bs(worst, K, T_years(tm, exp), vol, cp) <= stop_m:   # stop assumed hit first
            exit_p, why, exit_time = sell(stop_m), "stop-loss", tm; break
        if bs(best, K, T_years(tm, exp), vol, cp) >= tgt_m:
            exit_p, why, exit_time = sell(tgt_m), "target", tm; break
    if exit_p is None:
        exit_time = rest.index[-1]
        exit_p, why = sell(bs(rest.iloc[-1].Close, K, T_years(exit_time, exp), vol, cp)), "3:15 pm exit"
    ch = charges(entry, exit_p, qty)
    pnl = (exit_p - entry) * qty - ch
    return {**rec, "action": f"BUY NIFTY {K} {'CE' if cp == 'C' else 'PE'} exp {exp.date()}",
            "entry_time": str(ts.time())[:5], "nifty": round(S, 1), "lots": lots, "qty": qty,
            "entry": round(entry, 2), "stop": round(stop_m, 2), "target": round(tgt_m, 2),
            "exit": round(exit_p, 2), "exit_time": str(pd.Timestamp(exit_time).time())[:5],
            "exit_reason": why, "charges": round(ch, 2), "pnl": round(pnl, 2),
            "cap": round(capital + pnl, 2)}

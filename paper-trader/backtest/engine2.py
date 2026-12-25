"""Multi-trade-per-day backtest engine for Nifty weekly option BUYING.

A strategy is a function  signal(ctx, i) -> None | "C" | "P" | "EXIT"
called at the close of every intraday bar i of a day (ctx holds the day's bars and history).
The engine holds at most one position, enforces risk rules, prices options with
Black-Scholes (IV = previous day's India VIX), applies slippage + full Zerodha charges,
and also records the same trade as an underlying (futures-equivalent) move in points,
so signal quality can be judged separately from option costs.
"""
import math, os, itertools
from dataclasses import dataclass, field
import numpy as np, pandas as pd
from scipy.stats import norm

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, "data")
R = 0.065


def load_intraday(fn):
    x = pd.read_csv(os.path.join(D, fn), index_col=0)
    x.index = pd.to_datetime(x.index, utc=True).tz_convert("Asia/Kolkata").tz_localize(None)
    x = x[["Open", "High", "Low", "Close"]].copy()
    x["date"] = x.index.normalize()
    return x


def load_daily(fn):
    x = pd.read_csv(os.path.join(D, fn), index_col=0)
    x.index = pd.to_datetime(x.index).normalize()
    return x


# ---------------- pricing / costs / calendar ----------------
def bs(S, K, T, sig, cp):
    if T <= 1e-6:
        return max(0.0, S - K) if cp == "C" else max(0.0, K - S)
    d1 = (math.log(S / K) + (R + 0.5 * sig * sig) * T) / (sig * math.sqrt(T))
    d2 = d1 - sig * math.sqrt(T)
    if cp == "C":
        return S * norm.cdf(d1) - K * math.exp(-R * T) * norm.cdf(d2)
    return K * math.exp(-R * T) * norm.cdf(-d2) - S * norm.cdf(-d1)


STT_RATE = [0.001]  # set per day by run(): 0.10% before 1 Apr 2026, 0.15% after


def charges(b, s, qty):
    bt_, st = b * qty, s * qty
    txn = 0.0003503 * (bt_ + st); sebi = 1e-6 * (bt_ + st)
    return 40 + STT_RATE[0] * st + txn + sebi + 0.00003 * bt_ + 0.18 * (40 + txn + sebi)


def expiry_weekday(day):
    return 1 if day >= pd.Timestamp("2025-09-01") else 3   # Tue from Sep 2025, Thu before


def lot_size(exp):
    if exp < pd.Timestamp("2021-07-30"):   # 75 until the July 2021 series
        return 75
    if exp < pd.Timestamp("2024-04-26"):
        return 50
    if exp < pd.Timestamp("2024-11-20"):
        return 25
    if exp < pd.Timestamp("2026-01-06"):
        return 75
    return 65


# ---- instrument hooks (defaults = Nifty); set_instrument() swaps them for other underlyings ----
STRIKE_STEP = [50]
VOL_MULT = [1.0]          # option IV = previous-day India VIX x VOL_MULT
def expiry_candidate(d):
    return d.weekday() == expiry_weekday(d)


def last_weekday_of_month(d, wd):
    return d.weekday() == wd and (d + pd.Timedelta(days=7)).month != d.month


def set_instrument(strike_step=50, vol_mult=1.0, lot_fn=None, expiry_fn=None):
    """Swap the Nifty defaults for another underlying (BankNifty, a stock...). lot_fn(exp)->units, expiry_fn(day)->bool."""
    global lot_size, expiry_candidate
    STRIKE_STEP[0], VOL_MULT[0] = strike_step, vol_mult
    lot_size = lot_fn or _NIFTY_LOT
    expiry_candidate = expiry_fn or _NIFTY_EXP


class Calendar:
    def __init__(self, trading_days, holidays=frozenset()):
        self.td = set(trading_days)
        self.last = max(trading_days)
        self.hol = set(holidays)

    def expiry_after(self, day):
        d = day + pd.Timedelta(days=1)
        while True:
            if expiry_candidate(d):
                e = d
                while e > day and (e in self.hol or e.weekday() >= 5 or (e <= self.last and e not in self.td)):
                    e -= pd.Timedelta(days=1)
                if e > day:
                    return e + pd.Timedelta(hours=15, minutes=30)
            d += pd.Timedelta(days=1)

    def is_expiry(self, day):
        return self.expiry_after(day - pd.Timedelta(days=1)).normalize() == day


_NIFTY_LOT, _NIFTY_EXP = lot_size, expiry_candidate


def T_years(ts, exp):
    return max((exp - ts).total_seconds(), 0) / (365 * 24 * 3600)


# ---------------- engine ----------------
@dataclass
class Cfg:
    capital: float = 5000.0
    stop: float = 0.25            # option stop-loss, fraction of premium
    target: float = 0.50          # option target, fraction of premium (None = none)
    trail: float = None           # trailing stop on option, fraction below peak
    max_trades: int = 3
    max_otm: int = 6
    risk_cap: float = 0.40        # max fraction of capital lost at stop on one trade
    day_loss: float = 0.30        # stop trading for the day after losing this fraction of start-of-day capital
    halt: float = 0.0             # stop the whole run below this capital
    slip_pct: float = 0.005
    slip_fixed: float = 0.25
    last_entry: str = "14:30"
    flat_time: str = "15:15"
    trade_expiry_day: bool = False
    one_lot: bool = False         # research mode: always 1 lot, ignore capital
    prem_pct: float = None        # if set: pick the strike whose premium is closest to prem_pct * Nifty
    lot_capital: float = None     # with prem_pct: lots = capital // lot_capital (e.g. 1 lot per Rs50,000)
    half_at: float = None         # book part of the position once the option is up this fraction (1.0 = +100%)
    half_whole: bool = True       # book whole lots only (half the lots, rounded down; nothing with 1 lot); False = half the quantity


def run(strategy, intraday, daily, vix, start, end, cfg=Cfg(), bar_min=60, label="", holidays=frozenset()):
    days = sorted(intraday.date.unique())
    cal = Calendar(days, holidays)
    dclose = daily.Close
    cap = cfg.capital
    trades = []
    daylog = []
    le_h, le_m = map(int, cfg.last_entry.split(":"))
    fl_h, fl_m = map(int, cfg.flat_time.split(":"))
    buy = lambda p: p * (1 + cfg.slip_pct) + cfg.slip_fixed
    sell = lambda p: max(0.05, p * (1 - cfg.slip_pct) - cfg.slip_fixed)
    groups = dict(tuple(intraday.groupby("date")))
    for day in days:
        if day < pd.Timestamp(start) or day > pd.Timestamp(end):
            continue
        if not cfg.one_lot and (cap < cfg.halt or cap < 300):
            break
        bars = groups[day]
        STT_RATE[0] = 0.0015 if day >= pd.Timestamp("2026-04-01") else 0.001
        if len(bars) < 3 or (cal.is_expiry(day) and not cfg.trade_expiry_day):
            daylog.append((day, 0.0, cap, 0)); continue
        prevd = daily[daily.index < day]
        if len(prevd) < 60:
            continue
        vol = float(vix[vix.index < day].iloc[-1]) / 100 * VOL_MULT[0]
        exp = cal.expiry_after(day) if not (cal.is_expiry(day) and cfg.trade_expiry_day) else day + pd.Timedelta(hours=15, minutes=30)
        ls = lot_size(exp)
        ctx = dict(day=day, bars=bars, daily=prevd, vix=vix[vix.index < day], vol=vol, state={})
        sod = cap; dpnl = 0.0; n = 0
        pos = None
        for i in range(len(bars)):
            t_close = bars.index[i] + pd.Timedelta(minutes=bar_min)
            b = bars.iloc[i]
            # 1) manage open position inside bar i
            if pos is not None:
                K, cp = pos["K"], pos["cp"]
                t0 = bars.index[i]
                flat = t0.hour > fl_h or (t0.hour == fl_h and t0.minute >= fl_m)
                po = bs(b.Open, K, T_years(t0, exp), vol, cp)
                ex = None
                if flat:
                    ex = (sell(po), "time", b.Open)
                elif po <= pos["stop"]:
                    ex = (sell(po), "stop", b.Open)
                elif pos["tgt"] and po >= pos["tgt"]:
                    ex = (sell(po), "target", b.Open)
                else:
                    worst = b.Low if cp == "C" else b.High
                    best = b.High if cp == "C" else b.Low
                    pw = bs(worst, K, T_years(t_close, exp), vol, cp)
                    pb = bs(best, K, T_years(t_close, exp), vol, cp)
                    if pw <= pos["stop"]:
                        ex = (sell(pos["stop"]), "stop", None)
                    elif pos["tgt"] and pb >= pos["tgt"]:
                        ex = (sell(pos["tgt"]), "target", None)
                    else:
                        if cfg.half_at and not pos.get("booked_t"):
                            pc = bs(b.Close, K, T_years(t_close, exp), vol, cp)
                            q = (pos["lots"] // 2) * ls if cfg.half_whole else pos["qty"] * 0.5
                            if q > 0 and pc >= pos["entry"] * (1 + cfg.half_at):
                                xh = sell(pc)
                                p0 = (xh - pos["entry"]) * q - charges(pos["entry"], xh, q)
                                cap += p0; dpnl += p0; pos["qty"] -= q
                                pos["booked"] = p0; pos["booked_t"] = str(t_close.time())[:5]; pos["booked_px"] = round(xh, 2)
                        if cfg.trail:
                            pos["peak"] = max(pos["peak"], bs(b.Close, K, T_years(t_close, exp), vol, cp))
                            pos["stop"] = max(pos["stop"], pos["peak"] * (1 - cfg.trail))
                if ex is None:
                    sig = strategy(ctx, i)
                    if sig == "EXIT" or sig == "EXIT_" + cp or (sig in ("C", "P") and sig != cp):
                        ex = (sell(bs(b.Close, K, T_years(t_close, exp), vol, cp)), "signal", b.Close)
                if ex is not None:
                    xp, why, Sx = ex
                    ex = (xp, why, Sx)
                    if Sx is None:  # approximate underlying exit level from the option level
                        Sx = b.Low if (why == "stop") == (cp == "C") else b.High
                    ch = charges(pos["entry"], xp, pos["qty"])
                    pnl = (xp - pos["entry"]) * pos["qty"] - ch
                    pts = (Sx - pos["S"]) * (1 if cp == "C" else -1)
                    cap += pnl; dpnl += pnl
                    pnl += pos.get("booked", 0.0)
                    t_out = t0 if ex[2] is not None and why != "signal" else t_close
                    trades.append(dict(day=day.date(), t_in=pos["t"], t_out=str(t_out.time())[:5], cp=cp, K=K,
                                       S=round(pos["S"], 1), lots=pos["lots"], entry=round(pos["entry"], 2),
                                       exit=round(xp, 2), why=why, pts=round(pts, 1), charges=round(ch, 1),
                                       pnl=round(pnl, 1), cap=round(cap, 1)))
                    if cfg.half_at:
                        trades[-1].update(half_t=pos.get("booked_t", ""), half_px=pos.get("booked_px"))
                    pos = None
                    continue
                continue
            # 2) look for an entry at bar close
            if n >= cfg.max_trades or (not cfg.one_lot and dpnl <= -cfg.day_loss * sod):
                continue
            if t_close.hour > le_h or (t_close.hour == le_h and t_close.minute > le_m):
                continue
            sig = strategy(ctx, i)
            if sig not in ("C", "P"):
                continue
            S = float(b.Close)
            stp = STRIKE_STEP[0]
            atm = round(S / stp) * stp
            chosen = None
            if cfg.prem_pct:
                tgt = cfg.prem_pct * S
                best = None
                for k in range(-30, 31):
                    K = atm + stp * k
                    e = buy(bs(S, K, T_years(t_close, exp), vol, sig))
                    if best is None or abs(e - tgt) < abs(best[1] - tgt):
                        best = (K, e)
                K, e = best
                lots = 1 if cfg.one_lot else min(max(1, int(cap // cfg.lot_capital)), int(cap // (e * ls)))
                if lots >= 1:
                    chosen = (K, e, lots)
            for k in ([] if cfg.prem_pct else range(cfg.max_otm + 1)):
                K = atm + stp * k if sig == "C" else atm - stp * k
                e = buy(bs(S, K, T_years(t_close, exp), vol, sig))
                if e < 1:
                    break
                if cfg.one_lot:
                    chosen = (K, e, 1); break
                rpl = (e - sell(e * (1 - cfg.stop))) * ls + charges(e, e * (1 - cfg.stop), ls)
                budget = min(cfg.risk_cap * cap, cfg.day_loss * sod + dpnl)
                lots = min(int(cap // (e * ls)), int(budget // rpl))
                if lots >= 1:
                    chosen = (K, e, lots); break
            if chosen is None:
                ctx["state"]["skipped"] = ctx["state"].get("skipped", 0) + 1
                continue
            K, e, lots = chosen
            pos = dict(K=K, cp=sig, entry=e, lots=lots, qty=lots * ls, S=S, t=str(t_close.time())[:5],
                       stop=e * (1 - cfg.stop), tgt=(e * (1 + cfg.target) if cfg.target else None), peak=e)
            n += 1
        if pos is not None:  # safety: close at last bar
            b = bars.iloc[-1]; t = bars.index[-1] + pd.Timedelta(minutes=bar_min)
            xp = sell(bs(b.Close, pos["K"], T_years(t, exp), vol, pos["cp"]))
            ch = charges(pos["entry"], xp, pos["qty"]); pnl = (xp - pos["entry"]) * pos["qty"] - ch
            cap += pnl; dpnl += pnl
            pnl += pos.get("booked", 0.0)
            trades.append(dict(day=day.date(), t_in=pos["t"], t_out="close", cp=pos["cp"], K=pos["K"], S=pos["S"],
                               lots=pos["lots"], entry=round(pos["entry"], 2), exit=round(xp, 2), why="time",
                               pts=round((b.Close - pos["S"]) * (1 if pos["cp"] == "C" else -1), 1),
                               charges=round(ch, 1), pnl=round(pnl, 1), cap=round(cap, 1)))
            if cfg.half_at:
                trades[-1].update(half_t=pos.get("booked_t", ""), half_px=pos.get("booked_px"))
        daylog.append((day, dpnl, cap, n))
    return pd.DataFrame(trades), pd.DataFrame(daylog, columns=["day", "pnl", "cap", "n"])


def stats(tr, dl, cap0):
    if len(tr) == 0:
        return dict(trades=0, per_day=0, win=0, pf=0, pts_per_trade=0, end=cap0, ret=0, maxdd=0, days5=0)
    w, l = tr[tr.pnl > 0].pnl.sum(), -tr[tr.pnl <= 0].pnl.sum()
    eq = pd.concat([pd.Series([cap0]), dl.cap])
    dd = ((eq - eq.cummax()) / eq.cummax()).min()
    sod = dl.cap - dl.pnl
    return dict(trades=len(tr), per_day=round(len(tr) / max(len(dl), 1), 2),
                win=round(100 * (tr.pnl > 0).mean(), 1), pf=round(w / l, 2) if l else 99,
                pts_per_trade=round(tr.pts.mean(), 1), net_pnl=round(tr.pnl.sum()), charges=round(tr.charges.sum()),
                end=round(float(dl.cap.iloc[-1])), ret=round((float(dl.cap.iloc[-1]) / cap0 - 1) * 100, 1),
                maxdd=round(100 * dd, 1), days5=int((dl.pnl >= 0.05 * sod).sum()))

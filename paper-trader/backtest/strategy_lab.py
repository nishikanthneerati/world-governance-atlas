"""Strategy lab: ~50 intraday option strategies of the kinds sold on Indian algo marketplaces
(short straddles/strangles, iron flies/condors, ORB and trend option buying...), all run on the same
5-minute Nifty / Bank Nifty data with the same modelled option prices and costs, so they can be compared.

Pricing: Black-Scholes on a variance clock: 70% of each day's variance (and so of its time decay) falls in
trading hours, 30% overnight. engine2 used plain calendar time, which puts only ~25% of a day's decay inside
the session and so flatters intraday option BUYING and penalises intraday selling.
IV = previous-day India VIX x vol_mult, constant through the day (no smile,
no intraday IV crush or spike - this flatters sellers on calm days and hides IV spikes on crash days).
Costs: 0.5% + Rs0.25 slippage per side per leg, full Zerodha charges (engine2.charges).
Stops are checked against each bar's worst underlying price (High for short calls, Low for short puts),
filled at the stop level plus slippage; real gaps through stops are not modelled.

Capital per lot (what Rs1 lakh buys):
  option buying  : Rs50,000 per lot (2 lots per lakh), a common marketplace minimum
  naked selling  : 12% of notional (approx. SPAN + exposure for a straddle/strangle)
  hedged selling : wing width x quantity x 1.1 (approx. margin for a defined-risk spread), min 3% notional
Return on Rs1 lakh = P&L per lot x (1,00,000 / capital per lot), no compounding (fractional lots).
"""
import json, math, sys
import numpy as np, pandas as pd
from scipy.special import ndtr
import engine2 as E, strategies_yt as Y

T = pd.Timestamp
RATE = 0.065
CAP0 = 100_000
YEAR_S = 365 * 24 * 3600


def bsv(S, K, Ty, sig, cp):
    S = np.asarray(S, float); Ty = np.maximum(np.asarray(Ty, float), 0.0)
    intr = np.maximum(S - K, 0) if cp == "C" else np.maximum(K - S, 0)
    t = np.where(Ty > 1e-7, Ty, 1e-7)
    d1 = (np.log(S / K) + (RATE + 0.5 * sig * sig) * t) / (sig * np.sqrt(t)); d2 = d1 - sig * np.sqrt(t)
    v = S * ndtr(d1) - K * np.exp(-RATE * t) * ndtr(d2) if cp == "C" else K * np.exp(-RATE * t) * ndtr(-d2) - S * ndtr(-d1)
    return np.where(Ty > 1e-7, np.maximum(v, intr), intr)


buy_px = lambda p: p * 1.005 + 0.25
sell_px = lambda p: max(0.05, p * 0.995 - 0.25)


# ---------------------------------------------------------------- day context
def prepare(intra, daily):
    x = Y.add_indicators(intra, daily)
    c = x.Close
    x["ema9"], x["ema21"] = c.ewm(span=9, adjust=False).mean(), c.ewm(span=21, adjust=False).mean()
    pdh = daily[["High", "Low", "Close", "Open"]].shift(1).rename(columns=lambda k: "pd_" + k)
    return x.join(pdh, on="date")


TRADING = [True]   # variance clock (below) vs plain calendar seconds
DAY_SHARE = 0.7    # share of a day's variance that happens during the session
MIN_BARS = 40      # a day needs this many 5-min bars to be traded (live mode lowers it for the day in progress)


class Day:
    def __init__(self, day, bars, exp, vol, lot, step, holidays=frozenset()):
        self.day, self.b, self.exp, self.vol, self.lot, self.step = day, bars, exp, vol, lot, step
        self.tc = bars.index + pd.Timedelta(minutes=5)
        if TRADING[0]:
            # Variance clock: the option's total variance at today's open (India VIX is quoted on calendar time)
            # is spread over what is left: each session's trading minutes carry 70% of a day's variance and each
            # night (weekend = one night) 30%. So an intraday seller collects ~0.7 of a day's decay, not 1.0
            # (trading-time) or ~0.25 (calendar-time).
            e = exp.normalize()
            full = sum(1 for x in pd.bdate_range(day + pd.Timedelta(days=1), e) if x not in holidays)
            open_t = day + pd.Timedelta(hours=9, minutes=15)
            cal_open = (exp - open_t).total_seconds() / YEAR_S
            u_open = DAY_SHARE + full
            close = day + pd.Timedelta(hours=15, minutes=30)
            self.Ty = np.array([cal_open * (DAY_SHARE * max((close - t).total_seconds(), 0) / 60 / 375 + full) / u_open
                                for t in self.tc])
        else:
            self.Ty = np.array([(exp - t).total_seconds() / YEAR_S for t in self.tc])
        self.S, self.H, self.L = bars.Close.values, bars.High.values, bars.Low.values
        self.hm = np.array([t.hour * 100 + t.minute for t in self.tc])

    chain = None   # real 5-min option bars for this day: {(K, cp): DataFrame(open, high, low, close) on self.b.index}

    def leg(self, cp, off_pct, i0):
        """Strike for a leg chosen at bar i0 and its (close, high, low) price arrays over the day.
        Model mode: Black-Scholes on the underlying's close/high/low. Real mode: traded option prices,
        nearest strike that actually traded at the entry bar."""
        K = self.strike(self.S[i0], off_pct, cp)
        if self.chain is None:
            c = bsv(self.S, K, self.Ty, self.vol, cp)
            up = bsv(self.H if cp == "C" else self.L, K, self.Ty, self.vol, cp)
            dn = bsv(self.L if cp == "C" else self.H, K, self.Ty, self.vol, cp)
            return K, c, up, dn
        ks = [k for (k, t), v in self.chain.items() if t == cp and not np.isnan(v[0][i0])]
        if not ks:
            return None
        K = min(ks, key=lambda k: abs(k - K))
        c, h, l = self.chain[(K, cp)]
        return K, c, h, l

    def idx(self, hhmm):  # first bar whose close time >= hhmm
        k = np.searchsorted(self.hm, hhmm)
        return int(k) if k < len(self.hm) else None

    def strike(self, S, off_pct, cp):
        K = S * (1 + off_pct / 100) if cp == "C" else S * (1 - off_pct / 100)
        return round(K / self.step) * self.step


# ---------------------------------------------------------------- selling engine
def run_short(d, P):
    """P: entry 'HHMM', legs [(cp, otm_pct, side)], sl_leg pct|None, sl_comb pct of credit|None,
    tgt pct of credit|None, exit HHMM, days 'all'|'expiry'|'nonexpiry', vix_min/max."""
    i0 = d.idx(P.get("entry", 920)); ie = d.idx(P.get("exit", 1515))
    if i0 is None or ie is None or ie <= i0:
        return None
    S0 = d.S[i0]
    legs = []
    for cp, off, side in P["legs"]:
        lg = d.leg(cp, off, i0)
        if lg is None:
            return None
        K, path, up, dn = lg
        worst = up if side < 0 else dn
        e = sell_px(path[i0]) if side < 0 else buy_px(path[i0])
        legs.append(dict(cp=cp, K=K, side=side, path=path, worst=worst, e=e, x=None, xi=ie))
    credit = sum(-l["side"] * l["e"] for l in legs)
    if P.get("sl_leg"):
        for l in legs:
            if l["side"] < 0:
                lvl = l["e"] * (1 + P["sl_leg"] / 100)
                hit = np.nonzero(l["worst"][i0 + 1:ie + 1] >= lvl)[0]
                if len(hit):
                    l["xi"] = i0 + 1 + hit[0]; l["x"] = buy_px(lvl)
    # mark-to-market of the whole position at each bar (legs already stopped stay at their stop P&L)
    n = len(d.S); j = np.arange(n)
    mtm = np.zeros(n)
    for l in legs:
        live = l["side"] * (l["path"] - l["e"])
        if l["x"] is not None:
            live = np.where(j >= l["xi"], l["side"] * (l["x"] - l["e"]), live)
        mtm += live
    stop_i = None
    if P.get("sl_comb") or P.get("tgt"):
        rng = mtm[i0 + 1:ie + 1]
        cond = np.zeros(len(rng), bool)
        if P.get("sl_comb"):
            cond |= rng <= -credit * P["sl_comb"] / 100
        if P.get("tgt"):
            cond |= rng >= credit * P["tgt"] / 100
        hit = np.nonzero(cond)[0]
        if len(hit):
            stop_i = i0 + 1 + hit[0]
    pnl, ch = 0.0, 0.0
    for l in legs:
        xi = l["xi"] if l["x"] is not None and (stop_i is None or l["xi"] <= stop_i) else (stop_i or ie)
        x = l["x"] if l["x"] is not None and xi == l["xi"] and (stop_i is None or l["xi"] <= stop_i) else \
            (buy_px(l["path"][xi]) if l["side"] < 0 else sell_px(l["path"][xi]))
        pnl += l["side"] * (x - l["e"]) * d.lot
        b, s = (x, l["e"]) if l["side"] < 0 else (l["e"], x)
        ch += E.charges(b, s, d.lot)
    return dict(n=1, pnl=pnl - ch, credit=credit * d.lot, S0=S0)


# ---------------------------------------------------------------- buying engine
def sig_orb(nb, until=1400):
    def f(d, start):
        hi, lo = d.H[:nb].max(), d.L[:nb].min()
        for i in range(max(nb, start), len(d.S)):
            if d.hm[i] > until: return None
            if d.S[i] > hi: return i, "C"
            if d.S[i] < lo: return i, "P"
    return f


def sig_pdhl(d, start):
    b = d.b
    for i in range(max(1, start), len(d.S)):
        if d.hm[i] > 1430: return None
        if d.S[i] > b.pd_High.iat[i]: return i, "C"
        if d.S[i] < b.pd_Low.iat[i]: return i, "P"


def sig_ema(d, start):
    e9, e21 = d.b.ema9.values, d.b.ema21.values
    for i in range(max(1, start), len(d.S)):
        if d.hm[i] > 1430: return None
        if e9[i] > e21[i] and e9[i - 1] <= e21[i - 1]: return i, "C"
        if e9[i] < e21[i] and e9[i - 1] >= e21[i - 1]: return i, "P"


def sig_st(d, start):
    s = d.b.st_dir.values
    for i in range(max(1, start), len(d.S)):
        if d.hm[i] > 1430: return None
        if s[i] == 1 and s[i - 1] == -1: return i, "C"
        if s[i] == -1 and s[i - 1] == 1: return i, "P"


def sig_simple(mirror):
    def f(d, start):
        b = d.b
        for i in range(start, len(d.S)):
            if d.hm[i] > 1500: return None
            r = b.iloc[i]
            if r.st_dir == 1 and r.rsi > 70 and r.Close > r.R1 and r.Close > r.bbu: return i, "C"
            if mirror and r.st_dir == -1 and r.rsi < 30 and r.Close < r.S1 and r.Close < r.bbl: return i, "P"
    return f


def sig_rsi_rev(d, start):
    r = d.b.rsi.values
    for i in range(max(1, start), len(d.S)):
        if d.hm[i] > 1430: return None
        if r[i - 1] < 30 <= r[i]: return i, "C"
        if r[i - 1] > 70 >= r[i]: return i, "P"


def sig_gap(follow, gap=0.4):
    def f(d, start):
        if start > 0: return None
        g = (d.b.Open.iat[0] / d.b.pd_Close.iat[0] - 1) * 100
        if abs(g) < gap: return None
        up = g > 0
        return 0, ("C" if up == follow else "P")
    return f


def sig_time(hhmm, cp):
    def f(d, start):
        i = d.idx(hhmm)
        return (i, cp) if i is not None and i >= start else None
    return f


def run_long(d, P):
    """P: sig, otm pct, sl pct of premium, tgt pct|None, trail 'st'|None, exit HHMM, max_trades, straddle bool."""
    ie = d.idx(P.get("exit", 1515)); start, n, pnl = 0, 0, 0.0
    if ie is None: return None
    while n < P.get("max_trades", 1):
        s = P["sig"](d, start)
        if s is None or s[0] >= ie: break
        i0, side = s
        sides = ["C", "P"] if P.get("straddle") else [side]
        xi_all, tot = -1, 0.0
        for cp in sides:
            lg = d.leg(cp, P.get("otm", 0), i0)
            if lg is None:
                continue
            K, path, high, low = lg
            e = buy_px(path[i0]); xi, x = ie, None
            for j in range(i0 + 1, ie + 1):
                if P.get("sl") and low[j] <= e * (1 - P["sl"] / 100):
                    xi, x = j, sell_px(e * (1 - P["sl"] / 100)); break
                if P.get("tgt") and high[j] >= e * (1 + P["tgt"] / 100):
                    xi, x = j, sell_px(e * (1 + P["tgt"] / 100)); break
                if P.get("trail") == "st" and d.b.st_dir.iat[j] == (-1 if cp == "C" else 1):
                    xi = j; break
            if x is None: x = sell_px(path[xi])
            tot += (x - e) * d.lot - E.charges(e, x, d.lot)
            xi_all = max(xi_all, xi)
        pnl += tot; n += 1; start = xi_all + 1
    return dict(n=n, pnl=pnl, S0=d.S[0]) if n else None


# ---------------------------------------------------------------- catalogue
def straddle(o=0): return [("C", o, -1), ("P", o, -1)]
def fly(w): return straddle() + [("C", w, 1), ("P", w, 1)]
def condor(s, w): return [("C", s, -1), ("P", s, -1), ("C", w, 1), ("P", w, 1)]


def catalogue():
    C = []
    add = lambda name, grp, und, kind, **P: C.append(dict(name=name, grp=grp, und=und, kind=kind, P=P))
    N, B = "NIFTY", "BANKNIFTY"
    # --- the marketplace classic: 9:20 short straddle, stop-loss sweep
    for sl in (15, 20, 25, 30, 40, 50):
        add(f"9:20 short straddle, {sl}% SL per leg", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_leg=sl)
    for t in (930, 1000, 1100, 1200, 1300):
        add(f"{t // 100}:{t % 100:02d} short straddle, 25% SL per leg", "Short straddle", N, "naked", legs=straddle(), entry=t, sl_leg=25)
    add("9:20 straddle, 30% combined SL", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_comb=30)
    add("9:20 straddle, 25% SL + 50% target", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_leg=25, tgt=50)
    add("9:20 straddle, expiry day only", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_leg=25, days="expiry")
    add("9:20 straddle, non-expiry days", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_leg=25, days="nonexpiry")
    add("9:20 straddle, only when VIX > 15", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_leg=25, vix_min=15)
    add("9:20 straddle, skip VIX > 20", "Short straddle", N, "naked", legs=straddle(), entry=920, sl_leg=25, vix_max=20)
    for o, sl in ((0.5, 30), (1.0, 40), (1.5, 50), (1.0, None)):
        add(f"9:20 strangle {o}% OTM" + (f", {sl}% SL" if sl else ", no SL"), "Short strangle", N, "naked",
            legs=straddle(o), entry=920, sl_leg=sl)
    for w in (1.0, 2.0):
        add(f"Iron fly, {w}% wings", "Iron fly / condor", N, "hedged", legs=fly(w), entry=920, wing=w)
        add(f"Iron fly, {w}% wings, 30% SL", "Iron fly / condor", N, "hedged", legs=fly(w), entry=920, wing=w, sl_comb=30)
    add("Iron condor 1% / 2%", "Iron fly / condor", N, "hedged", legs=condor(1, 2), entry=920, wing=1)
    add("Iron condor 0.5% / 1.5%, 50% SL", "Iron fly / condor", N, "hedged", legs=condor(0.5, 1.5), entry=920, wing=1, sl_comb=50)
    add("Bank Nifty 9:20 straddle, 25% SL", "Short straddle", B, "naked", legs=straddle(), entry=920, sl_leg=25)
    add("Bank Nifty 9:20 strangle 1%, 40% SL", "Short strangle", B, "naked", legs=straddle(1), entry=920, sl_leg=40)
    add("Bank Nifty iron fly, 1.5% wings", "Iron fly / condor", B, "hedged", legs=fly(1.5), entry=920, wing=1.5)
    # --- option buying
    for nb, nm in ((3, 15), (6, 30), (12, 60)):
        add(f"ORB {nm}-min, 30% SL, 60% target", "ORB buying", N, "long", sig=sig_orb(nb), sl=30, tgt=60)
    add("ORB 15-min, Supertrend trail", "ORB buying", N, "long", sig=sig_orb(3), sl=30, trail="st")
    add("ORB 15-min, 2 trades/day", "ORB buying", N, "long", sig=sig_orb(3), sl=30, tgt=60, max_trades=2)
    add("Previous-day high/low breakout", "Breakout buying", N, "long", sig=sig_pdhl, sl=30, tgt=60)
    add("EMA 9/21 crossover", "Trend buying", N, "long", sig=sig_ema, sl=30, trail="st", max_trades=3)
    add("Supertrend flip", "Trend buying", N, "long", sig=sig_st, sl=35, trail="st", max_trades=4)
    add("Simple Trade, calls only", "Trend buying", N, "long", sig=sig_simple(False), trail="st", max_trades=10)
    add("Simple Trade, calls + puts", "Trend buying", N, "long", sig=sig_simple(True), trail="st", max_trades=10)
    add("RSI 30/70 reversal", "Mean reversion buying", N, "long", sig=sig_rsi_rev, sl=30, tgt=40, max_trades=2)
    add("Gap and go (gap > 0.4%)", "Gap buying", N, "long", sig=sig_gap(True), sl=30, tgt=60)
    add("Gap fade (gap > 0.4%)", "Gap buying", N, "long", sig=sig_gap(False), sl=30, tgt=60)
    add("Long straddle 9:20, 20% SL per leg", "Long volatility", N, "long", sig=sig_time(920, "C"), straddle=True, sl=20, tgt=40)
    add("Expiry hero-zero: 13:30 OTM strangle", "Long volatility", N, "long", sig=sig_time(1330, "C"), straddle=True, otm=0.5,
        sl=50, tgt=200, days="expiry")
    add("Bank Nifty ORB 15-min", "ORB buying", B, "long", sig=sig_orb(3), sl=30, tgt=60)
    add("Bank Nifty Supertrend flip", "Trend buying", B, "long", sig=sig_st, sl=35, trail="st", max_trades=4)
    add("Bank Nifty Simple Trade, calls + puts", "Trend buying", B, "long", sig=sig_simple(True), trail="st", max_trades=10)
    # --- tweaks: lessons from the first real-price run applied
    TW = "Tweaks (lessons applied)"
    add("Expiry straddle + 3% wings (fits Rs1L)", TW, N, "hedged", legs=fly(3.0), entry=920, wing=3.0, sl_leg=25, days="expiry")
    add("Expiry straddle + 2% wings", TW, N, "hedged", legs=fly(2.0), entry=920, wing=2.0, sl_leg=25, days="expiry")
    add("Expiry straddle, no SL", TW, N, "naked", legs=straddle(), entry=920, days="expiry")
    add("Expiry straddle, 40% SL", TW, N, "naked", legs=straddle(), entry=920, sl_leg=40, days="expiry")
    add("Expiry straddle, 10:00 entry", TW, N, "naked", legs=straddle(), entry=1000, sl_leg=25, days="expiry")
    add("Expiry straddle, VIX > 13 only", TW, N, "naked", legs=straddle(), entry=920, sl_leg=25, days="expiry", vix_min=13)
    add("Simple Trade c+p, skip expiry day", TW, N, "long", sig=sig_simple(True), trail="st", max_trades=10, days="nonexpiry")
    add("Simple Trade c+p, 30% SL", TW, N, "long", sig=sig_simple(True), trail="st", sl=30, max_trades=10)
    add("Simple Trade c+p, 1% OTM", TW, N, "long", sig=sig_simple(True), trail="st", otm=1.0, max_trades=10)
    add("Simple Trade c+p, max 3 trades/day", TW, N, "long", sig=sig_simple(True), trail="st", max_trades=3)
    return C


# ---------------------------------------------------------------- runner
def bank_lot(e):
    return 25 if e < T("2023-07-01") else 15 if e < T("2024-11-20") else 30 if e < T("2025-06-26") else 35 if e < T("2026-01-06") else 30


def bank_exp(d):
    if d < T("2023-09-01"): return d.weekday() == 3
    if d < T("2024-11-20"): return d.weekday() == 2
    return E.last_weekday_of_month(d, 3 if d < T("2025-09-01") else 1)


UND = {"NIFTY": dict(intra="nifty_5m_5y.csv", daily="nifty_1d_long.csv", step=50, vm=1.0, lot=None, exp=None),
       "BANKNIFTY": dict(intra="banknifty_5m_5y.csv", daily="banknifty_1d_long.csv", step=100, vm=1.2, lot=bank_lot, exp=bank_exp)}


def cap_per_lot(s, S0, lot):
    if s["kind"] == "long": return 50_000
    if s["kind"] == "naked": return 0.12 * S0 * lot
    return max(S0 * s["P"]["wing"] / 100 * lot * 1.1, 0.03 * S0 * lot)


def day_ok(s, d, is_exp, vixv):
    P = s["P"]; dd = P.get("days", "all")
    if dd == "expiry" and not is_exp: return False
    if dd == "nonexpiry" and is_exp: return False
    if P.get("vix_min") and vixv < P["vix_min"]: return False
    if P.get("vix_max") and vixv > P["vix_max"]: return False
    return True


def day_chain(cd, idx):
    """Real option bars for one day -> {(K, cp): (close, high, low)} aligned to the spot bar index (gaps carried forward)."""
    out = {}
    for (K, cp), g in cd.groupby(["strike", "cp"]):
        g = g.set_index("ts").reindex(idx)
        c = g.close.ffill().values
        out[(int(K), cp)] = (c, g.high.fillna(g.close).ffill().values, g.low.fillna(g.close).ffill().values)
    return out


def run_all(start, end, intra_over=None, holidays=frozenset(), only=None, chains=None):
    """Returns {strategy name: DataFrame(day, pnl_lot, cap_lot, ret, n)}. intra_over: {und: (intra, daily)} for live use.
    chains: {und: real option chain DataFrame from build_chain.py} -> price legs from traded prices instead of the model
    (days without chain data are skipped)."""
    vix = E.load_daily("vix_1d_long.csv").Close if intra_over is None else intra_over["VIX"]
    cat = [s for s in catalogue() if only is None or s["name"] in only]
    out = {s["name"]: [] for s in cat}
    for und, u in UND.items():
        ss = [s for s in cat if s["und"] == und]
        if not ss: continue
        E.set_instrument(u["step"], u["vm"], u["lot"], u["exp"])
        if intra_over is None:
            daily = E.load_daily(u["daily"]); x = prepare(E.load_intraday(u["intra"]), daily)
        else:
            x, daily = intra_over[und]; x = prepare(x, daily)
        days = sorted(x.date.unique()); cal = E.Calendar(days, holidays)
        groups = dict(tuple(x.groupby("date")))
        cg = None
        if chains is not None and und in chains:
            ch = chains[und]; cg = dict(tuple(ch.groupby(ch.ts.dt.normalize())))
        for day in days:
            if day < T(start) or day > T(end): continue
            bars = groups[day]
            if len(bars) < MIN_BARS or bars.R1.isna().iat[0]: continue
            pv = vix[vix.index < day]
            if not len(pv): continue
            vixv = float(pv.iloc[-1])
            if cg is not None:
                if day not in cg: continue
                exp = cg[day].exp.iat[0] + pd.Timedelta(hours=15, minutes=30); is_exp = exp.normalize() == day
            else:
                is_exp = cal.is_expiry(day)
                exp = day + pd.Timedelta(hours=15, minutes=30) if is_exp else cal.expiry_after(day)
            E.STT_RATE[0] = 0.0015 if day >= T("2026-04-01") else 0.001
            d = Day(day, bars, exp, vixv / 100 * u["vm"], E.lot_size(exp), u["step"], holidays)
            if cg is not None:
                d.chain = day_chain(cg[day], bars.index)
            for s in ss:
                if not day_ok(s, d, is_exp, vixv): continue
                r = (run_short if s["kind"] != "long" else run_long)(d, s["P"])
                if r is None: continue
                cl = cap_per_lot(s, r["S0"], d.lot)
                out[s["name"]].append((day, r["pnl"], cl, r["pnl"] / cl, r["n"]))
    E.set_instrument()
    meta = {s["name"]: s for s in cat}
    return {k: pd.DataFrame(v, columns=["day", "pnl_lot", "cap_lot", "ret", "n"]) for k, v in out.items()}, meta


def summarize(name, df, s, start, end):
    yrs = (T(end) - T(start)).days / 365.25
    if df.empty:
        return dict(name=name, grp=s["grp"], und=s["und"], kind=s["kind"], trades=0)
    eq = CAP0 * (1 + df.ret.cumsum())
    peak = np.maximum.accumulate(np.r_[CAP0, eq.values])[1:]
    dd = ((eq - peak) / peak).min() * 100
    yr = df.assign(y=df.day.dt.year).groupby("y").ret.sum().mul(100).round(1)
    mo = df.assign(m=df.day.dt.strftime("%Y-%m")).groupby("m").ret.sum().mul(100).round(1)
    wins = (df.pnl_lot > 0).mean() * 100
    gp, gl = df.pnl_lot[df.pnl_lot > 0].sum(), -df.pnl_lot[df.pnl_lot < 0].sum()
    dr = df.ret
    return dict(name=name, grp=s["grp"], und=s["und"], kind=s["kind"], days=len(df), trades=int(df.n.sum()),
                total=round(df.ret.sum() * 100, 1), end=round(float(eq.iloc[-1])), per_year=round(df.ret.sum() * 100 / yrs, 1),
                maxdd=round(float(dd), 1), win=round(wins, 1), pf=round(gp / gl, 2) if gl else None,
                worst_day=round(dr.min() * 100, 1), best_day=round(dr.max() * 100, 1),
                sharpe=round(dr.mean() / dr.std() * math.sqrt(250), 2) if dr.std() else None,
                cap_lot=round(float(df.cap_lot.iloc[-1])), by_year=yr.to_dict(), by_month=mo.to_dict(),
                curve=[round(float(v)) for v in eq.values[::max(1, len(eq) // 120)]] + [round(float(eq.iloc[-1]))])


if __name__ == "__main__":
    # python strategy_lab.py <start> <end> [tag] [real chain parquet]
    a = sys.argv[1:]
    start, end = (a[0], a[1]) if len(a) > 1 else ("2021-11-01", "2026-12-17")
    tag = a[2] if len(a) > 2 else "model"
    chains = {"NIFTY": pd.read_parquet(a[3])} if len(a) > 3 else None
    res, meta = run_all(start, end, chains=chains)
    if chains:   # real prices exist for Nifty only: drop the Bank Nifty strategies from the real run
        res = {k: v for k, v in res.items() if meta[k]["und"] == "NIFTY"}
    rows = [summarize(k, v, meta[k], start, end) for k, v in res.items()]
    pd.DataFrame([{k: v for k, v in r.items() if k not in ("by_month", "curve", "by_year")} for r in rows]) \
        .sort_values("per_year", ascending=False).to_csv(f"results/lab_summary_{tag}.csv", index=False)
    json.dump(dict(start=start, end=end, rows=rows), open(f"results/lab_{tag}.json", "w"), separators=(",", ":"), default=str)
    pd.concat([v.assign(name=k) for k, v in res.items()]).to_csv(f"results/lab_days_{tag}.csv", index=False)
    print(pd.read_csv(f"results/lab_summary_{tag}.csv")[["name", "per_year", "maxdd", "win", "pf", "sharpe", "trades"]].to_string())

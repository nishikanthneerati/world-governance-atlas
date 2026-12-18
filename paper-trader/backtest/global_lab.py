"""Global strategy lab: option strategies from US/global research (CBOE benchmark indices, tastylive, Option Alpha,
SpintwigS 0DTE studies, academic papers), written as specs and run on REAL Nifty weekly option prices with the
positional_lab engine. Strikes by % out of the money or by Black-Scholes delta (India VIX).

A spec:
  legs    [(cp, strike, qty)]   strike: float % OTM (negative = ITM) or "d16" = 16-delta. qty: -1 sell, +1 buy, -2 ...
  entry   ("cycle", hhmm)       first session of each weekly cycle
          ("dte", n, hhmm)      n sessions before expiry (0 = expiry day)
          ("daily", hhmm)       every non-expiry session
  exit    ("expiry", hhmm) | ("next", hhmm) | ("same", hhmm) | ("after", k, hhmm)  k sessions later (capped at expiry)
  tgt, sl   combined profit target / stop, % of credit (credit structures only)
  sl_leg    per-leg stop on sold legs, % above sale price
  filt      dict: vix_min, vix_max, trend ("up"/"down": yesterday's close vs its 20-day average), ivrv (VIX - 10-day realised vol >= x)
  kind      long | naked | hedged (capital per lot, as in strategy_lab); wing % for hedged
    python global_lab.py <wide chain parquet> [workers]
"""
import json, math, sys
from multiprocessing import Pool
import numpy as np, pandas as pd
from scipy.stats import norm
import positional_lab as P, strategy_lab as L

T = pd.Timestamp
YEAR_S = 365.25 * 86400


def strike_off(bk, d, i0, cp, spec):
    """% OTM for a strike spec at bar i0 of day d."""
    if isinstance(spec, (int, float)):
        return float(spec)
    delta = int(spec[1:]) / 100
    S = bk.bars[d].Close.iat[i0]
    pv = bk.vix[bk.vix.index < d]
    sig = float(pv.iloc[-1]) / 100
    t = bk.bars[d].index[i0] + pd.Timedelta(minutes=5)
    Tm = max((bk.exp(d) + pd.Timedelta(hours=15, minutes=30) - t).total_seconds() / YEAR_S, 1 / 365 / 6.25)
    z = norm.ppf(delta if cp == "C" else 1 - delta)
    K = S * math.exp(-z * sig * math.sqrt(Tm) + 0.5 * sig * sig * Tm)
    return (K / S - 1) * 100 if cp == "C" else (1 - K / S) * 100


def filt_ok(bk, d, f):
    if not f: return True
    pv = bk.vix[bk.vix.index < d]
    if not len(pv): return False
    v = float(pv.iloc[-1])
    if f.get("vix_min") and v < f["vix_min"]: return False
    if f.get("vix_max") and v > f["vix_max"]: return False
    c = bk.daily.Close[bk.daily.index < d]
    if f.get("trend"):
        if len(c) < 20: return False
        up = c.iat[-1] > c.tail(20).mean()
        if (f["trend"] == "up") != up: return False
    if f.get("ivrv") is not None:
        if len(c) < 11: return False
        rv = np.log(c.tail(11)).diff().dropna().std() * math.sqrt(252) * 100
        if v - rv < f["ivrv"]: return False
    if f.get("dow") is not None and d.weekday() != f["dow"]: return False
    return True


def run_spec(bk, s, d):
    e = s["entry"]
    if e[0] == "cycle":
        k = bk.pos[d]
        if k == 0 or bk.exp(bk.days[k - 1]) == bk.exp(d): return None
        hh = e[1]
    elif e[0] == "dte":
        if len(bk.cycle(d)) - 1 != e[1]: return None
        hh = e[2]
    else:   # daily
        if P.is_exp(bk, d): return None
        hh = e[1]
    if not filt_ok(bk, d, s.get("filt")): return None
    i0 = bk.idx(d, hh)
    if i0 is None: return None
    x = s["exit"]
    if x[0] == "expiry":
        xd, xh = bk.exp(d), x[1]
    elif x[0] == "same":
        xd, xh = d, x[1]
    else:
        n = 1 if x[0] == "next" else x[1]
        ss = [y for y in bk.sessions(d, n + 1) if y <= bk.exp(d)]
        if len(ss) < n + 1: return None
        xd, xh = ss[n], x[-1]
    if xd == d and xh <= hh: return None
    if xd not in bk.bars and not bk.live: return None
    legs = []
    for cp, st, q in s["legs"]:
        legs.append((cp, strike_off(bk, d, i0, cp, st), q))
    ks = [(cp, bk.pick(d, i0, cp, off)) for cp, off, q in legs]
    if any(k is None for _, k in ks): return None
    if len(set(ks)) < len(ks): return None   # two legs landed on one strike: the structure collapsed
    return P.simulate(bk, d, i0, legs, xd, xh, sl_leg=s.get("sl_leg"), sl_comb=s.get("sl"), tgt_comb=s.get("tgt"))


def cap(s, r):
    if s["kind"] == "long": return 50_000
    if s["kind"] == "naked": return 0.12 * r["S0"] * r["lot"]
    return max(s["wing"] / 100 * r["S0"] * r["lot"] * 1.1, 0.03 * r["S0"] * r["lot"])


# ------------------------------------------------------------------ catalogue
def catalogue():
    C = []

    def add(name, grp, src, legs, entry, exit, kind, wing=None, **kw):
        C.append(dict(name=name, grp=grp, src=src, legs=legs, entry=entry, exit=exit, kind=kind, wing=wing, **kw))
    CY, HOLD = ("cycle", 920), ("expiry", 1515)
    sp = lambda d: [("P", d, -1)]
    sc = lambda d: [("C", d, -1)]
    strangle = lambda d: [("C", d, -1), ("P", d, -1)]
    ic = lambda s, l: [("C", s, -1), ("P", s, -1), ("C", l, 1), ("P", l, 1)]
    pcs = lambda s, l: [("P", s, -1), ("P", l, 1)]
    ccs = lambda s, l: [("C", s, -1), ("C", l, 1)]
    CB, TT, OA, SP, AC = "CBOE benchmark indices", "tastylive research", "Option Alpha 0DTE studies", "SpintwigS 0DTE backtests", "Academic papers"

    # 1. CBOE PUT / WPUT: sell a put, hold to expiry (weekly analogue). Delta and management variants.
    for dl in ("d50", "d30", "d16"):
        add(f"Weekly put-write {dl[1:]}-delta, hold to expiry", "Put-write (CBOE PUT/WPUT)", CB, sp(dl), CY, HOLD, "naked")
        add(f"Weekly put-write {dl[1:]}-delta, take 50% profit", "Put-write (CBOE PUT/WPUT)", TT, sp(dl), CY, HOLD, "naked", tgt=50)
        add(f"Weekly put-write {dl[1:]}-delta, stop at 2x credit", "Put-write (CBOE PUT/WPUT)", TT, sp(dl), CY, HOLD, "naked", sl=200)
    add("Put-write 30-delta, only in uptrend (close > 20-day avg)", "Put-write (CBOE PUT/WPUT)", AC, sp("d30"), CY, HOLD, "naked", filt=dict(trend="up"))
    add("Put-write 30-delta, only when VIX above realised vol", "Put-write (CBOE PUT/WPUT)", AC, sp("d30"), CY, HOLD, "naked", filt=dict(ivrv=0))
    # 2. Call-writing (BXM/BXMD analogue: the short call of a covered call)
    for dl in ("d30", "d16"):
        add(f"Weekly call-write {dl[1:]}-delta, hold to expiry (BXMD idea)", "Call-write (CBOE BXM/BXMD)", CB, sc(dl), CY, HOLD, "naked")
    add("Weekly call-write 16-delta, only in downtrend", "Call-write (CBOE BXM/BXMD)", AC, sc("d16"), CY, HOLD, "naked", filt=dict(trend="down"))
    # 3. tastylive short strangle
    for dl in ("d25", "d16", "d10"):
        add(f"Short strangle {dl[1:]}-delta, hold to expiry", "Short strangle (tastylive)", TT, strangle(dl), CY, HOLD, "naked")
        add(f"Short strangle {dl[1:]}-delta, take 50% profit", "Short strangle (tastylive)", TT, strangle(dl), CY, HOLD, "naked", tgt=50)
        add(f"Short strangle {dl[1:]}-delta, stop at 2x credit", "Short strangle (tastylive)", TT, strangle(dl), CY, HOLD, "naked", sl=200)
        add(f"Short strangle {dl[1:]}-delta, 50% target + 2x stop", "Short strangle (tastylive)", TT, strangle(dl), CY, HOLD, "naked", tgt=50, sl=200)
    add("Short strangle 16-delta, VIX below 15 only", "Short strangle (tastylive)", TT, strangle("d16"), CY, HOLD, "naked", filt=dict(vix_max=15))
    add("Short strangle 16-delta, VIX above 15 only", "Short strangle (tastylive)", TT, strangle("d16"), CY, HOLD, "naked", filt=dict(vix_min=15))
    add("Short strangle 16-delta, VIX above realised vol + 2", "Short strangle (tastylive)", AC, strangle("d16"), CY, HOLD, "naked", filt=dict(ivrv=2))
    add("Short strangle 16-delta, entered 2 days before expiry", "Short strangle (tastylive)", TT, strangle("d16"), ("dte", 2, 920), HOLD, "naked")
    # 4. Straddles (tastylive: manage at 25%)
    add("Short straddle, hold to expiry", "Short straddle (weekly)", TT, strangle(0), CY, HOLD, "naked")
    add("Short straddle, take 25% profit", "Short straddle (weekly)", TT, strangle(0), CY, HOLD, "naked", tgt=25)
    add("Short straddle, 25% target + 1x stop", "Short straddle (weekly)", TT, strangle(0), CY, HOLD, "naked", tgt=25, sl=100)
    # 5. Iron condors (CBOE CNDR; tastylive)
    for s_, l_ in (("d20", "d10"), ("d16", "d5"), ("d10", "d3")):
        w = None
        nm = f"Iron condor {s_[1:]}/{l_[1:]}-delta"
        add(nm + ", hold to expiry", "Iron condor (CBOE CNDR / tastylive)", CB, ic(s_, l_), CY, HOLD, "hedged", wing=1.5)
        add(nm + ", take 50% profit", "Iron condor (CBOE CNDR / tastylive)", TT, ic(s_, l_), CY, HOLD, "hedged", wing=1.5, tgt=50)
        add(nm + ", 50% target + 2x stop", "Iron condor (CBOE CNDR / tastylive)", TT, ic(s_, l_), CY, HOLD, "hedged", wing=1.5, tgt=50, sl=200)
    # 6. Iron fly (CBOE BFLY)
    for w in (2.0, 3.0):
        add(f"Iron fly, {w:g}% wings, hold to expiry", "Iron fly (CBOE BFLY)", CB, ic(0, w), CY, HOLD, "hedged", wing=w)
        add(f"Iron fly, {w:g}% wings, take 25% profit", "Iron fly (CBOE BFLY)", TT, ic(0, w), CY, HOLD, "hedged", wing=w, tgt=25)
    # 7. Credit spreads
    for s_, l_ in (("d30", "d16"), ("d20", "d10"), ("d16", "d5")):
        add(f"Put credit spread {s_[1:]}/{l_[1:]}-delta, hold", "Credit spreads (weekly)", TT, pcs(s_, l_), CY, HOLD, "hedged", wing=1.0)
        add(f"Put credit spread {s_[1:]}/{l_[1:]}-delta, take 50%", "Credit spreads (weekly)", TT, pcs(s_, l_), CY, HOLD, "hedged", wing=1.0, tgt=50)
        add(f"Call credit spread {s_[1:]}/{l_[1:]}-delta, hold", "Credit spreads (weekly)", TT, ccs(s_, l_), CY, HOLD, "hedged", wing=1.0)
        add(f"Call credit spread {s_[1:]}/{l_[1:]}-delta, take 50%", "Credit spreads (weekly)", TT, ccs(s_, l_), CY, HOLD, "hedged", wing=1.0, tgt=50)
    add("Put credit spread 30/16-delta, uptrend only", "Credit spreads (weekly)", AC, pcs("d30", "d16"), CY, HOLD, "hedged", wing=1.0, filt=dict(trend="up"))
    add("Call credit spread 30/16-delta, downtrend only", "Credit spreads (weekly)", AC, ccs("d30", "d16"), CY, HOLD, "hedged", wing=1.0, filt=dict(trend="down"))
    add("Trend credit spread: puts in uptrend, calls in downtrend", "Credit spreads (weekly)", AC, pcs("d30", "d16"), CY, HOLD, "hedged",
        wing=1.0, alt=dict(legs=ccs("d30", "d16"), filt=dict(trend="down")), filt=dict(trend="up"))
    # 8. Exotic-ish tastylive structures
    add("Jade lizard (short 30d put + 30/16d call spread), hold", "Jade lizard / BWB / ratios", TT,
        [("P", "d30", -1), ("C", "d30", -1), ("C", "d16", 1)], CY, HOLD, "naked")
    add("Jade lizard, take 50% profit", "Jade lizard / BWB / ratios", TT, [("P", "d30", -1), ("C", "d30", -1), ("C", "d16", 1)], CY, HOLD, "naked", tgt=50)
    add("Put broken-wing butterfly (1% / 2x 2% / 4%)", "Jade lizard / BWB / ratios", TT, [("P", 1.0, 1), ("P", 2.0, -2), ("P", 4.0, 1)], CY, HOLD, "hedged", wing=2.0)
    add("Call broken-wing butterfly (1% / 2x 2% / 4%)", "Jade lizard / BWB / ratios", TT, [("C", 1.0, 1), ("C", 2.0, -2), ("C", 4.0, 1)], CY, HOLD, "hedged", wing=2.0)
    add("Put ratio spread 1x2 (buy 40d, sell 2x 20d)", "Jade lizard / BWB / ratios", TT, [("P", "d40", 1), ("P", "d20", -2)], CY, HOLD, "naked")
    add("Call ratio spread 1x2 (buy 40d, sell 2x 20d)", "Jade lizard / BWB / ratios", TT, [("C", "d40", 1), ("C", "d20", -2)], CY, HOLD, "naked")
    # 9. Long volatility (the other side of the premium)
    add("Long straddle, cycle start to expiry", "Long volatility", AC, [("C", 0, 1), ("P", 0, 1)], CY, HOLD, "long")
    add("Long straddle, 2-day hold", "Long volatility", AC, [("C", 0, 1), ("P", 0, 1)], CY, ("after", 2, 1515), "long")
    add("Long strangle 25-delta, cycle start to expiry", "Long volatility", AC, [("C", "d25", 1), ("P", "d25", 1)], CY, HOLD, "long")
    add("Long straddle when VIX below 12, 2-day hold", "Long volatility", AC, [("C", 0, 1), ("P", 0, 1)], CY, ("after", 2, 1515), "long", filt=dict(vix_max=12))
    # 10. Directional spreads / risk reversals on trend (time-series momentum, Moskowitz et al.)
    add("Bull call spread (ATM / 25d) in uptrend, to expiry", "Trend spreads (TSMOM)", AC, [("C", 0, 1), ("C", "d25", -1)], CY, HOLD, "long", filt=dict(trend="up"))
    add("Bear put spread (ATM / 25d) in downtrend, to expiry", "Trend spreads (TSMOM)", AC, [("P", 0, 1), ("P", "d25", -1)], CY, HOLD, "long", filt=dict(trend="down"))
    add("Trend debit spread: calls up / puts down", "Trend spreads (TSMOM)", AC, [("C", 0, 1), ("C", "d25", -1)], CY, HOLD, "long",
        filt=dict(trend="up"), alt=dict(legs=[("P", 0, 1), ("P", "d25", -1)], filt=dict(trend="down")))
    add("Risk reversal (sell 25d put, buy 25d call) in uptrend", "Trend spreads (TSMOM)", AC, [("P", "d25", -1), ("C", "d25", 1)], CY, HOLD, "naked", filt=dict(trend="up"))
    # 11. 0DTE (expiry day) - Option Alpha / SpintwigS style
    E0 = lambda h: ("dte", 0, h)
    X0 = ("same", 1515)
    for h in (1000, 1200):
        add(f"0DTE put credit spread 10/5-delta at {h//100}:{h%100:02d}, hold", "0DTE expiry day (US studies)", SP, pcs("d10", "d5"), E0(h), X0, "hedged", wing=0.5)
        add(f"0DTE call credit spread 10/5-delta at {h//100}:{h%100:02d}, hold", "0DTE expiry day (US studies)", SP, ccs("d10", "d5"), E0(h), X0, "hedged", wing=0.5)
        add(f"0DTE iron condor 10/5-delta at {h//100}:{h%100:02d}, hold", "0DTE expiry day (US studies)", OA, ic("d10", "d5"), E0(h), X0, "hedged", wing=0.5)
        add(f"0DTE iron fly 1% wings at {h//100}:{h%100:02d}, hold", "0DTE expiry day (US studies)", OA, ic(0, 1.0), E0(h), X0, "hedged", wing=1.0)
    add("0DTE put credit spread 10/5-delta, 2x stop", "0DTE expiry day (US studies)", SP, pcs("d10", "d5"), E0(1000), X0, "hedged", wing=0.5, sl=200)
    add("0DTE put credit spread 10/5-delta, 50% target", "0DTE expiry day (US studies)", SP, pcs("d10", "d5"), E0(1000), X0, "hedged", wing=0.5, tgt=50)
    add("0DTE iron condor 10/5-delta, 50% target + 1x stop", "0DTE expiry day (US studies)", OA, ic("d10", "d5"), E0(1000), X0, "hedged", wing=0.5, tgt=50, sl=100)
    add("0DTE iron fly 1% wings, 10% target / 25% stop", "0DTE expiry day (US studies)", OA, ic(0, 1.0), E0(1000), X0, "hedged", wing=1.0, tgt=10, sl=25)
    add("0DTE iron fly 1% wings at 13:00, hold", "0DTE expiry day (US studies)", OA, ic(0, 1.0), E0(1300), X0, "hedged", wing=1.0)
    add("0DTE short strangle 10-delta at 13:00, 100% leg stop", "0DTE expiry day (US studies)", SP, strangle("d10"), E0(1300), X0, "naked", sl_leg=100)
    add("0DTE short straddle at 12:00, 30% leg stop", "0DTE expiry day (US studies)", OA, strangle(0), E0(1200), X0, "naked", sl_leg=30)
    add("0DTE short straddle at 13:30, 30% leg stop", "0DTE expiry day (US studies)", OA, strangle(0), E0(1330), X0, "naked", sl_leg=30)
    add("0DTE long straddle at 13:30 (gamma bet)", "0DTE expiry day (US studies)", AC, [("C", 0, 1), ("P", 0, 1)], E0(1330), X0, "long")
    # 12. 1DTE / 2DTE
    add("1DTE put credit spread 16/5-delta from 15:15, hold", "1-2 DTE", SP, pcs("d16", "d5"), ("dte", 1, 1515), HOLD, "hedged", wing=1.0)
    add("1DTE iron condor 16/5-delta from 15:15, hold", "1-2 DTE", SP, ic("d16", "d5"), ("dte", 1, 1515), HOLD, "hedged", wing=1.0)
    add("2DTE iron condor 16/5-delta at 9:20, hold", "1-2 DTE", TT, ic("d16", "d5"), ("dte", 2, 920), HOLD, "hedged", wing=1.0)
    add("2DTE short strangle 10-delta at 9:20, hold", "1-2 DTE", TT, strangle("d10"), ("dte", 2, 920), HOLD, "naked")
    # 13. Overnight (Muravyev & Ni; Bhat et al.) with delta strikes
    add("Overnight short put 30-delta (15:15 to 9:20)", "Overnight premium", AC, sp("d30"), ("daily", 1515), ("next", 920), "naked")
    add("Overnight short strangle 16-delta (15:15 to 9:20)", "Overnight premium", AC, strangle("d16"), ("daily", 1515), ("next", 920), "naked")
    return C


def catalogue2():
    """Second batch: variants that probe what made the first batch's winners work (strike, timing, skew, regime, stops)."""
    C = []

    def add(name, grp, src, legs, entry, exit, kind, wing=None, **kw):
        C.append(dict(name=name, grp=grp, src=src, legs=legs, entry=entry, exit=exit, kind=kind, wing=wing, **kw))
    CY, HOLD = ("cycle", 920), ("expiry", 1515)
    strangle = lambda d: [("C", d, -1), ("P", d, -1)]
    TT, AC, SN = "tastylive research", "Academic papers", "Sinclair / Natenberg volatility trading"
    G2 = "Short strangle variants"
    add("Short strangle 5-delta, hold to expiry", G2, TT, strangle("d5"), CY, HOLD, "naked")
    add("Short strangle 16-delta, 100% stop per leg", G2, TT, strangle("d16"), CY, HOLD, "naked", sl_leg=100)
    add("Short strangle 16-delta, 200% stop per leg", G2, TT, strangle("d16"), CY, HOLD, "naked", sl_leg=200)
    add("Short strangle 16-delta from 15:15 the day before expiry", G2, TT, strangle("d16"), ("dte", 1, 1515), HOLD, "naked")
    add("Short strangle 10-delta from 15:15 the day before expiry", G2, TT, strangle("d10"), ("dte", 1, 1515), HOLD, "naked")
    add("Short strangle 16-delta entered 3 days before expiry", G2, TT, strangle("d16"), ("dte", 3, 920), HOLD, "naked")
    add("Skewed strangle: 16-delta put, 10-delta call", G2, SN, [("C", "d10", -1), ("P", "d16", -1)], CY, HOLD, "naked")
    add("Skewed strangle: 10-delta put, 16-delta call", G2, SN, [("C", "d16", -1), ("P", "d10", -1)], CY, HOLD, "naked")
    add("Short strangle 16-delta, VIX above 18 only", G2, TT, strangle("d16"), CY, HOLD, "naked", filt=dict(vix_min=18))
    add("Short strangle 16-delta, VIX 12 to 18 only", G2, TT, strangle("d16"), CY, HOLD, "naked", filt=dict(vix_min=12, vix_max=18))
    add("Short strangle 16-delta, uptrend only", G2, AC, strangle("d16"), CY, HOLD, "naked", filt=dict(trend="up"))
    add("Short strangle 16-delta, downtrend only", G2, AC, strangle("d16"), CY, HOLD, "naked", filt=dict(trend="down"))
    add("Short strangle 16-delta, exit the morning of expiry (9:30)", G2, TT, strangle("d16"), CY, ("expiry", 930), "naked")
    add("Short strangle 16-delta, exit at 12:00 on expiry day", G2, TT, strangle("d16"), CY, ("expiry", 1200), "naked")
    G3 = "Short straddle / put variants"
    add("Short straddle, 50% stop per leg, hold to expiry", G3, TT, strangle(0), CY, HOLD, "naked", sl_leg=50)
    add("Short straddle, 100% stop per leg, hold to expiry", G3, TT, strangle(0), CY, HOLD, "naked", sl_leg=100)
    add("Short straddle entered 2 days before expiry", G3, TT, strangle(0), ("dte", 2, 920), HOLD, "naked")
    add("Weekly put-write 10-delta, hold to expiry", G3, "CBOE benchmark indices", [("P", "d10", -1)], CY, HOLD, "naked")
    add("Weekly put-write 16-delta, VIX above 15 only", G3, "CBOE benchmark indices", [("P", "d16", -1)], CY, HOLD, "naked", filt=dict(vix_min=15))
    add("Put-write 16-delta entered 2 days before expiry", G3, "CBOE benchmark indices", [("P", "d16", -1)], ("dte", 2, 920), HOLD, "naked")
    add("Weekly call-write 10-delta, hold to expiry", G3, "CBOE benchmark indices", [("C", "d10", -1)], CY, HOLD, "naked")
    G4 = "Ratio spreads"
    add("Put ratio spread 1x2 (buy 30d, sell 2x 16d)", G4, TT, [("P", "d30", 1), ("P", "d16", -2)], CY, HOLD, "naked")
    add("Put ratio spread 1x2 (buy 40d, sell 2x 20d), uptrend only", G4, TT, [("P", "d40", 1), ("P", "d20", -2)], CY, HOLD, "naked", filt=dict(trend="up"))
    add("Put ratio spread 1x2 (buy 40d, sell 2x 20d), 2 days before expiry", G4, TT, [("P", "d40", 1), ("P", "d20", -2)], ("dte", 2, 920), HOLD, "naked")
    add("Call ratio spread 1x2 (buy 30d, sell 2x 16d)", G4, TT, [("C", "d30", 1), ("C", "d16", -2)], CY, HOLD, "naked")
    G5 = "Expiry-day selling, delta strikes"
    E0 = lambda h: ("dte", 0, h)
    add("Expiry-day short strangle 30-delta at 9:20, 50% leg stop", G5, TT, strangle("d30"), E0(920), ("same", 1515), "naked", sl_leg=50)
    add("Expiry-day short strangle 20-delta at 9:20, 50% leg stop", G5, TT, strangle("d20"), E0(920), ("same", 1515), "naked", sl_leg=50)
    add("Expiry-day short straddle 9:20, 30% combined stop", G5, TT, strangle(0), E0(920), ("same", 1515), "naked", sl=30)
    add("Overnight short strangle 10-delta, night before expiry only", G5, AC, strangle("d10"), ("dte", 1, 1515), ("next", 920), "naked")
    return C


def expand(C):
    """A spec with 'alt' trades its main legs when its filter holds and the alternative legs when the alt filter holds."""
    return C


def run_one(args):
    chain_fn, specs, start, end = args
    ch = pd.read_parquet(chain_fn)
    bk = P.Book(ch, start, end)
    del ch
    out = {}
    for s in specs:
        rows = []
        for d in bk.days:
            r = run_spec(bk, s, d)
            if r is None and s.get("alt"):
                r = run_spec(bk, dict(s, **s["alt"]), d)
            if r is None: continue
            cl = cap(s, r)
            rows.append((r["xd"], r["pnl"], cl, r["pnl"] / cl, 1))
        out[s["name"]] = rows
        print(s["name"], len(rows), round(sum(x[3] for x in rows) * 100, 1), flush=True)
    return out


if __name__ == "__main__":
    chain_fn = sys.argv[1]
    nw = int(sys.argv[2]) if len(sys.argv) > 2 else 4
    start, end = "2021-06-01", "2026-07-31"
    batch = sys.argv[3] if len(sys.argv) > 3 else "1"
    C = catalogue() if batch == "1" else catalogue2()
    names = [c["name"] for c in C]
    assert len(names) == len(set(names)), "duplicate names"
    print(len(C), "strategies", flush=True)
    chunks = [C[i::nw] for i in range(nw)]
    with Pool(nw) as pool:
        parts = pool.map(run_one, [(chain_fn, ch, start, end) for ch in chunks])
    res = {k: v for p in parts for k, v in p.items()}
    days = pd.concat([pd.DataFrame(v, columns=["day", "pnl_lot", "cap_lot", "ret", "n"]).assign(name=k) for k, v in res.items()])
    tag = "global" if batch == "1" else "global" + batch
    days.to_csv(f"results/lab_days_{tag}.csv", index=False)
    rows = []
    for s in C:
        v = pd.DataFrame(res[s["name"]], columns=["day", "pnl_lot", "cap_lot", "ret", "n"])
        v["day"] = pd.to_datetime(v.day); v = v.sort_values("day")
        rows.append(L.summarize(s["name"], v, dict(grp=s["grp"], und="NIFTY", kind=s["kind"]), start, end) | dict(src=s["src"]))
    json.dump(dict(start=start, end=end, rows=rows), open(f"results/lab_{tag}.json", "w"), separators=(",", ":"), default=str)
    print(pd.DataFrame([{k: r.get(k) for k in ("name", "per_year", "maxdd", "win", "trades")} for r in rows]).sort_values("per_year", ascending=False).to_string())

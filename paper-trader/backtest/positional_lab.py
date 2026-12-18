"""Positional (multi-day) and overnight Nifty option strategies on REAL option prices (nearest weekly expiry chain from
build_chain.py). Complements strategy_lab.py, whose strategies are all intraday.

A position is opened at a bar on an entry day and closed at a bar on a later day (or by a stop). Legs keep their strike
and expiry across days; prices come from each day's chain (5-minute bars, gaps carried forward). Stops are checked
at each 5-minute bar: per-leg on the bar's high (short legs), or on the whole position's mark at bar close.
Overnight gaps go straight through stops, as they do in real life.
Capital per lot and costs as in strategy_lab. Each trade's P&L is booked on its exit day.
    python positional_lab.py <chain parquet> [start] [end]
"""
import json, sys
import numpy as np, pandas as pd
import engine2 as E, strategy_lab as L

T = pd.Timestamp


class Book:
    """Per-day spot bars + real chains, with helpers to price a leg at (day, bar)."""
    def __init__(self, chain, start, end):
        daily = E.load_daily("nifty_1d_long.csv")
        x = L.prepare(E.load_intraday("nifty_5m_5y.csv"), daily)
        self.daily = daily
        self.vix = E.load_daily("vix_1d_long.csv").Close
        self.cg = dict(tuple(chain.groupby(chain.ts.dt.normalize())))
        self.days = [d for d in sorted(x.date.unique()) if T(start) <= d <= T(end) and d in self.cg]
        self.bars = {d: g for d, g in x.groupby("date") if d in set(self.days)}
        self.days = [d for d in self.days if len(self.bars[d]) >= 40]
        self.pos = {d: k for k, d in enumerate(self.days)}
        self._ch = {}

    def chain(self, d):
        if d not in self._ch:
            self._ch[d] = {k: tuple(a.astype(np.float32) for a in v) for k, v in L.day_chain(self.cg[d], self.bars[d].index).items()}
        return self._ch[d]

    def exp(self, d):
        return self.cg[d].exp.iat[0]

    live = False

    def sessions(self, d, n):
        """d and the trading sessions after it, n in all (fewer at the end of the data)."""
        k = self.pos[d]
        return self.days[k:k + n]

    def cycle(self, d):
        """Trading sessions from d to its expiry, inclusive."""
        e = self.exp(d); k = self.pos[d]; out = []
        for x in self.days[k:]:
            if x > e: break
            out.append(x)
        return out

    def hm(self, d):
        if not hasattr(self, "_hm"): self._hm = {}
        if d in self._hm: return self._hm[d]
        self._hm[d] = np.array([(t + pd.Timedelta(minutes=5)).hour * 100 + (t + pd.Timedelta(minutes=5)).minute for t in self.bars[d].index])
        return self._hm[d]

    def idx(self, d, hhmm):
        k = int(np.searchsorted(self.hm(d), hhmm))
        return k if k < len(self.bars[d]) else None

    def pick(self, d, i, cp, off_pct, S=None):
        S = self.bars[d].Close.iat[i] if S is None else S
        K = S * (1 + off_pct / 100) if cp == "C" else S * (1 - off_pct / 100)
        ch = self.chain(d)
        ks = [k for (k, t), v in ch.items() if t == cp and not np.isnan(v[0][i])]
        return min(ks, key=lambda k: abs(k - K)) if ks else None

    fallback = 0

    def px(self, d, K, cp):
        """(close, high, low) of strike K on day d. Leading gaps take the first traded price. A strike missing that
        day (spot ran >8% away) is priced at intrinsic value: near-zero far OTM, a lower bound deep ITM."""
        b = self.bars[d]
        iv = lambda S: np.maximum(S - K, 0.0) if cp == "C" else np.maximum(K - S, 0.0)
        v = self.chain(d).get((K, cp))
        if v is None or np.isnan(v[0]).all():
            self.fallback += 1
            hi, lo = (b.High.values, b.Low.values) if cp == "C" else (b.Low.values, b.High.values)
            return iv(b.Close.values), iv(hi), iv(lo)
        return tuple(pd.Series(a).bfill().values for a in v)


def simulate(bk, d0, i0, legs, exit_day, exit_hhmm, sl_leg=None, sl_comb=None, tgt_comb=None):
    """legs: [(cp, off_pct, side)]. Returns pnl per lot (after costs), exit day, credit, S0."""
    lot = E.lot_size(bk.exp(d0) + pd.Timedelta(hours=15, minutes=30))
    S0 = bk.bars[d0].Close.iat[i0]
    L_ = []
    for cp, off, side in legs:
        K = bk.pick(d0, i0, cp, off)
        if K is None: return None
        c = bk.px(d0, K, cp)[0][i0]
        e = L.sell_px(c) if side < 0 else L.buy_px(c)
        L_.append(dict(K=K, cp=cp, side=side, e=e, x=None))
    credit = sum(-l["side"] * l["e"] for l in L_)
    span = [d for d in bk.days if d0 <= d <= exit_day]
    if not span: return None
    still_open = False
    if span[-1] != exit_day or (exit_day == bk.days[-1] and bk.idx(exit_day, exit_hhmm) is None):
        # the exit is in the future: only possible live. Mark the position at the latest bar.
        if not bk.live: return None
        still_open, exit_day, exit_hhmm = True, span[-1], 9999
    xd = exit_day
    for d in span:
        ie = bk.idx(d, exit_hhmm) if d == exit_day else len(bk.bars[d]) - 1
        if ie is None: ie = len(bk.bars[d]) - 1
        j0 = i0 + 1 if d == d0 else 0
        p = {id(l): bk.px(d, l["K"], l["cp"]) for l in L_}
        if any(v is None for v in p.values()): return None
        for j in range(j0, ie + 1):
            mtm = 0.0
            for l in L_:
                if l["x"] is not None:
                    mtm += l["side"] * (l["x"] - l["e"]); continue
                c, h, lo = p[id(l)][0][j], p[id(l)][1][j], p[id(l)][2][j]
                if sl_leg and l["side"] < 0 and h >= l["e"] * (1 + sl_leg / 100):
                    # a gap through the stop fills at the bar's open-ish close, not at the stop level
                    l["x"] = L.buy_px(max(l["e"] * (1 + sl_leg / 100), c if j == 0 else l["e"] * (1 + sl_leg / 100)))
                    mtm += l["side"] * (l["x"] - l["e"]); continue
                mtm += l["side"] * (c - l["e"])
            if (sl_comb and mtm <= -credit * sl_comb / 100) or (tgt_comb and mtm >= credit * tgt_comb / 100):
                for l in L_:
                    if l["x"] is None:
                        c = p[id(l)][0][j]; l["x"] = L.buy_px(c) if l["side"] < 0 else L.sell_px(c)
                xd = d; break
        else:
            if d == exit_day:
                for l in L_:
                    if l["x"] is None:
                        c = p[id(l)][0][ie]; l["x"] = L.buy_px(c) if l["side"] < 0 else L.sell_px(c)
            continue
        break
    pnl = 0.0
    for l in L_:
        pnl += l["side"] * (l["x"] - l["e"]) * lot
        b, s = (l["x"], l["e"]) if l["side"] < 0 else (l["e"], l["x"])
        pnl -= E.charges(b, s, lot * abs(l["side"]))   # side may be +-2 for ratio legs
    legs_out = [dict(cp=l["cp"], K=int(l["K"]), side=l["side"], entry=round(float(l["e"]), 2), now=round(float(l["x"]), 2)) for l in L_]
    return dict(pnl=pnl, xd=xd, credit=credit * lot, S0=S0, lot=lot, open=still_open, legs=legs_out,
                entry_day=d0, entry_t=int(bk.hm(d0)[i0]))


def next_day(bk, d):
    s = bk.sessions(d, 2)
    return s[1] if len(s) > 1 else None


def is_exp(bk, d): return bk.exp(d) == d


# ------------------------------------------------------------------ catalogue
def strategies():
    S = []
    add = lambda name, grp, kind, fn, **kw: S.append(dict(name=name, grp=grp, kind=kind, fn=fn, wing=kw.get("wing")))
    straddle, strangle = (lambda o=0: [("C", o, -1), ("P", o, -1)]), None
    fly = lambda w, o=0: [("C", o, -1), ("P", o, -1), ("C", w, 1), ("P", w, 1)]
    condor = lambda s, w: [("C", s, -1), ("P", s, -1), ("C", w, 1), ("P", w, 1)]

    # 1) overnight selling: sell at 15:15, buy back next morning 9:20 (skip if tomorrow is past expiry)
    def overnight(legs, sl_comb=None, only_pre_exp=False):
        def f(bk, d):
            if is_exp(bk, d): return None
            nd = next_day(bk, d)
            if nd is None or bk.exp(nd) != bk.exp(d): return None
            if only_pre_exp and not is_exp(bk, nd): return None
            i0 = bk.idx(d, 1515)
            return simulate(bk, d, i0, legs, nd, 920, sl_comb=sl_comb) if i0 is not None else None
        return f
    PN, HG = "Positional / overnight selling", "Positional / overnight selling"
    add("Overnight short straddle (15:15 to 9:20)", PN, "naked", overnight(straddle()))
    add("Overnight short strangle 1% (15:15 to 9:20)", PN, "naked", overnight(straddle(1.0)))
    add("Overnight iron fly 2% wings", PN, "hedged", overnight(fly(2.0)), wing=2.0)
    add("Overnight short straddle, night before expiry only", PN, "naked", overnight(straddle(), only_pre_exp=True))

    # 2) hold to expiry: enter on the first day of the weekly cycle
    def to_expiry(legs, hhmm=920, sl_leg=None, sl_comb=None, days_before=None):
        def f(bk, d):
            k = bk.pos[d]
            if days_before is None:
                if k == 0 or bk.exp(bk.days[k - 1]) == bk.exp(d): return None   # not the first day of this expiry
            elif len(bk.cycle(d)) != days_before + 1: return None                # enter N sessions before expiry
            i0 = bk.idx(d, hhmm)
            ed = bk.exp(d)
            if (ed not in bk.bars and not bk.live) or i0 is None: return None
            return simulate(bk, d, i0, legs, ed, 1515, sl_leg=sl_leg, sl_comb=sl_comb)
        return f
    add("Weekly short strangle 1.5%, hold to expiry, 100% SL/leg", PN, "naked", to_expiry(straddle(1.5), sl_leg=100))
    add("Weekly short strangle 2%, hold to expiry, no SL", PN, "naked", to_expiry(straddle(2.0)))
    add("Weekly short strangle 1%, hold to expiry, 50% SL/leg", PN, "naked", to_expiry(straddle(1.0), sl_leg=50))
    add("Weekly short straddle, hold to expiry, 30% SL/leg", PN, "naked", to_expiry(straddle(), sl_leg=30))
    add("Weekly iron condor 1.5% / 3%, hold to expiry", HG, "hedged", to_expiry(condor(1.5, 3.0)), wing=1.5)
    add("Weekly iron fly 3% wings, hold to expiry", HG, "hedged", to_expiry(fly(3.0)), wing=3.0)
    add("Weekly iron condor 1.5% / 3%, 50% combined SL", HG, "hedged", to_expiry(condor(1.5, 3.0), sl_comb=50), wing=1.5)
    add("Strangle 1% from 1 day before expiry, 50% SL/leg", PN, "naked", to_expiry(straddle(1.0), hhmm=1515, sl_leg=50, days_before=1))
    add("Straddle from 1 day before expiry (15:15), 30% SL/leg", PN, "naked", to_expiry(straddle(), hhmm=1515, sl_leg=30, days_before=1))
    add("Iron fly 3% from 1 day before expiry (15:15)", HG, "hedged", to_expiry(fly(3.0), hhmm=1515, days_before=1), wing=3.0)

    # 3) BTST option buying: strong close -> buy ATM in that direction at 15:15, sell next day 9:20
    def btst(th=0.75):
        def f(bk, d):
            if is_exp(bk, d): return None
            nd = next_day(bk, d)
            if nd is None or bk.exp(nd) != bk.exp(d): return None
            b = bk.bars[d]; i0 = bk.idx(d, 1515)
            if i0 is None: return None
            hi, lo, c, o = b.High.iloc[:i0 + 1].max(), b.Low.iloc[:i0 + 1].min(), b.Close.iat[i0], b.Open.iat[0]
            pos = (c - lo) / (hi - lo) if hi > lo else 0.5
            if c > o and pos >= th: legs = [("C", 0, 1)]
            elif c < o and pos <= 1 - th: legs = [("P", 0, 1)]
            else: return None
            return simulate(bk, d, i0, legs, nd, 920)
        return f
    add("BTST: buy ATM in direction of a strong close", "Overnight buying", "long", btst())

    # 4) intraday momentum (Gao, Han, Li & Zhou 2018): first half-hour return predicts the last half-hour
    def imom(th=0.0):
        def f(bk, d):
            b = bk.bars[d]
            prev = bk.daily.Close[bk.daily.index < d]
            if not len(prev): return None
            i30, i0, ie = bk.idx(d, 945), bk.idx(d, 1500), bk.idx(d, 1525)
            if None in (i30, i0, ie): return None
            r = b.Close.iat[i30] / prev.iat[-1] - 1
            if abs(r) * 100 < th: return None
            return simulate(bk, d, i0, [("C" if r > 0 else "P", 0, 1)], d, 1525)
        return f
    add("Intraday momentum: first 30 min sets last 30 min", "Academic: intraday momentum", "long", imom())
    add("Intraday momentum, only if first 30 min moved > 0.5%", "Academic: intraday momentum", "long", imom(0.5))

    # ---------------- from the research shortlist ----------------
    R = "Research picks"
    def weekend(legs):   # Jones & Shemesh (JF 2018): option returns are low over weekends -> sell Friday close, cover Monday
        def f(bk, d):
            nd = next_day(bk, d)
            if nd is None or (nd - d).days < 3 or is_exp(bk, d) or bk.exp(nd) != bk.exp(d): return None
            i0 = bk.idx(d, 1515)
            return simulate(bk, d, i0, legs, nd, 920) if i0 is not None else None
        return f
    add("Weekend theta: short straddle Fri 15:15 to Mon 9:20", R, "naked", weekend(straddle()))
    add("Weekend theta: iron fly 3% wings Fri to Mon", R, "hedged", weekend(fly(3.0)), wing=3.0)
    add("Weekly put-write 1% OTM, hold to expiry (CBOE PUT idea)", R, "naked", to_expiry([("P", 1.0, -1)]))
    add("Weekly put-write 1% OTM, 100% SL", R, "naked", to_expiry([("P", 1.0, -1)], sl_leg=100))

    def drift(cond=None):   # overnight drift: Nifty's gains come overnight (arXiv 2010.01727)
        def f(bk, d):
            nd = next_day(bk, d)
            if nd is None or is_exp(bk, d) or bk.exp(nd) != bk.exp(d): return None
            i0 = bk.idx(d, 1515)
            if i0 is None: return None
            if cond and not cond(bk, d, i0): return None
            return simulate(bk, d, i0, [("C", 0, 1)], nd, 920)
        return f
    add("Overnight drift: buy ATM call 15:15, sell 9:20", R, "long", drift())
    add("BTST call when close is above yesterday's high", R, "long",
        drift(lambda bk, d, i0: bk.bars[d].Close.iat[i0] > bk.bars[d].pd_High.iat[0]))
    add("Bull put spread overnight (ATM / 1.5%)", R, "hedged",
        lambda bk, d: weekend_like(bk, d, [("P", 0, -1), ("P", 1.5, 1)]), wing=1.5)

    def vrp(legs, sl_leg=None):   # sell only when implied (VIX) > realised vol
        base = to_expiry(legs, sl_leg=sl_leg)
        def f(bk, d):
            c = bk.daily.Close[bk.daily.index < d].tail(11)
            v = bk.vix[bk.vix.index < d]
            if len(c) < 11 or not len(v): return None
            rv = np.log(c).diff().dropna().std() * np.sqrt(252) * 100
            return base(bk, d) if v.iat[-1] > rv + 2 else None
        return f
    add("VRP-timed weekly strangle 1.5% (VIX > realised + 2)", R, "naked", vrp(straddle(1.5), sl_leg=100))
    add("VRP-timed weekly straddle, 30% SL/leg", R, "naked", vrp(straddle(), sl_leg=30))

    def rsi2(bk, d):   # Connors RSI(2): close > 200-dma and RSI(2) < 10 -> bull put spread for 3 sessions
        c = bk.daily.Close[bk.daily.index <= d].tail(201)
        if len(c) < 201: return None
        ch = c.diff().tail(2); up, dn = ch.clip(lower=0).mean(), -ch.clip(upper=0).mean()
        r = 100 if dn == 0 else 100 - 100 / (1 + up / dn)
        if not (c.iat[-1] > c.mean() and r < 10): return None
        fut = [x for x in bk.sessions(d, 4) if bk.exp(x) == bk.exp(d)]
        if len(fut) < 2: return None
        i0 = bk.idx(d, 1515)
        return simulate(bk, d, i0, [("P", 0, -1), ("P", 1.5, 1)], fut[-1], 1515) if i0 is not None else None
    add("Connors RSI(2) dip: bull put spread, 3 sessions", R, "hedged", rsi2, wing=1.5)

    def zdte_fly(w, tgt, sl):
        def f(bk, d):
            if not is_exp(bk, d): return None
            i0 = bk.idx(d, 1000)
            return simulate(bk, d, i0, fly(w), d, 1430, sl_comb=sl, tgt_comb=tgt) if i0 is not None else None
        return f
    add("Expiry-day iron fly 1% wings, 25% target / 50% stop", R, "hedged", zdte_fly(1.0, 25, 50), wing=1.0)
    add("Expiry-day iron fly 2% wings, 20% target / 30% stop", R, "hedged", zdte_fly(2.0, 20, 30), wing=2.0)
    return S


def weekend_like(bk, d, legs):
    nd = next_day(bk, d)
    if nd is None or is_exp(bk, d) or bk.exp(nd) != bk.exp(d): return None
    i0 = bk.idx(d, 1515)
    return simulate(bk, d, i0, legs, nd, 920) if i0 is not None else None


def cap_lot(kind, S0, lot, wing):
    if kind == "long": return 50_000
    if kind == "naked": return 0.12 * S0 * lot
    return max(S0 * wing / 100 * lot * 1.1, 0.03 * S0 * lot)


def run(chain, start, end):
    bk = Book(chain, start, end)
    out = {}
    for s in strategies():
        rows = []
        for d in bk.days:
            r = s["fn"](bk, d)
            if r is None: continue
            cl = cap_lot(s["kind"], r["S0"], r["lot"], s["wing"])
            rows.append((r["xd"], r["pnl"], cl, r["pnl"] / cl, 1))
        out[s["name"]] = (pd.DataFrame(rows, columns=["day", "pnl_lot", "cap_lot", "ret", "n"]), s)
        print(s["name"], len(rows), round(sum(r[3] for r in rows) * 100, 1), "intrinsic fallbacks", bk.fallback, flush=True)
        bk.fallback = 0
    return out


if __name__ == "__main__":
    ch = pd.read_parquet(sys.argv[1])
    start, end = (sys.argv[2], sys.argv[3]) if len(sys.argv) > 3 else ("2021-06-01", "2026-07-31")
    out = run(ch, start, end)
    meta = {k: dict(grp=s["grp"], kind=s["kind"]) for k, (v, s) in out.items()}
    days = pd.concat([v.assign(name=k) for k, (v, s) in out.items()])
    days.to_csv("results/lab_days_positional.csv", index=False)
    rows = [L.summarize(k, v.assign(day=pd.to_datetime(v.day)).sort_values("day"), dict(grp=s["grp"], und="NIFTY", kind=s["kind"]), start, end) for k, (v, s) in out.items()]
    json.dump(dict(start=start, end=end, rows=rows), open("results/lab_positional.json", "w"), separators=(",", ":"), default=str)
    print(pd.DataFrame([{k: r.get(k) for k in ("name", "per_year", "maxdd", "win", "pf", "trades")} for r in rows]).sort_values("per_year", ascending=False).to_string())

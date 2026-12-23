"""Live paper desk: run every WINNING strategy (from desk_winners.json) on live Nifty 5-minute bars, every day,
with ₹1,00,000 behind each strategy. Positions can be open (marked at the latest bar) or closed.

Prices: there is no free live option chain, so options are priced with the model (Black-Scholes, India VIX,
variance clock), the same model the backtest used before real prices. The backtest numbers on the desk come from
REAL option prices; the paper trades here are model-priced, and the dashboard says so.

Closed trades are kept in desk_ledger.csv (Yahoo keeps only 60 days of 5-minute bars, the ledger keeps everything).
    python live_desk.py            # one pass now (any time; after 15:30 it books the day)
    SCAN_NOW="2026-12-18 11:00" python live_desk.py   # replay a moment
"""
import json, os, sys
from datetime import datetime, timedelta, timezone
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "backtest"))
import engine2 as E  # noqa: E402
import strategy_lab as L  # noqa: E402
import positional_lab as P  # noqa: E402
import global_lab as G  # noqa: E402
import live_scan as S  # noqa: E402
import data, run_day as R  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
START = pd.Timestamp("2026-12-18")          # first day of the forward paper test
CAPITAL = 100_000
WINNERS = os.environ.get("DESK_WINNERS", os.path.join(HERE, "desk_winners.json"))
LEDGER = os.path.join(HERE, "desk_ledger.csv")
STATE = os.environ.get("DESK_STATE", os.path.join(HERE, "desk_state.json"))
T = pd.Timestamp


def now_ist():
    s = os.environ.get("SCAN_NOW")
    return T(s) if s else T(datetime.now(IST).replace(tzinfo=None))


def bars_60d(now):
    d = S.clean(S.yf.download("^NSEI", period="60d", interval="5m", progress=False, auto_adjust=False))
    idx = pd.to_datetime(d.index)
    idx = idx.tz_convert("Asia/Kolkata") if idx.tz is not None else idx.tz_localize("Asia/Kolkata")
    d.index = idx.tz_localize(None)
    d = d[["Open", "High", "Low", "Close"]].dropna()
    d = d[d.index + pd.Timedelta(minutes=5) <= now]
    d["date"] = d.index.normalize()
    return d


class ModelBook:
    """Same interface as positional_lab.Book, priced by the model on live bars. Knows future sessions and expiries
    from the NSE calendar, so a position whose exit is in the future stays open."""
    live = True
    fallback = 0

    def __init__(self, intra, daily, vix, hol):
        x = L.prepare(intra, daily)
        self.daily, self.vix, self.hol = daily, vix, hol
        self.bars = {d: g for d, g in x.groupby("date")}
        self.days = sorted(self.bars)
        self.pos = {d: k for k, d in enumerate(self.days)}
        self.cal = E.Calendar(self.days, hol)
        self._d, self._hm = {}, {}

    hm, idx = P.Book.hm, P.Book.idx

    def is_session(self, x):
        return x in self.pos if x <= self.days[-1] else (x.weekday() < 5 and x not in self.hol)

    def exp(self, d):
        return d if self.cal.is_expiry(d) else self.cal.expiry_after(d).normalize()

    def sessions(self, d, n):
        out, x = [d], d
        while len(out) < n:
            x += pd.Timedelta(days=1)
            if self.is_session(x): out.append(x)
        return out

    def cycle(self, d):
        e, out, x = self.exp(d), [], d
        while x <= e:
            if self.is_session(x): out.append(x)
            x += pd.Timedelta(days=1)
        return out

    def day(self, d):
        if d not in self._d:
            pv = self.vix[self.vix.index < d]
            e = self.exp(d) + pd.Timedelta(hours=15, minutes=30)
            self._d[d] = L.Day(d, self.bars[d], e, float(pv.iloc[-1]) / 100 * L.UND["NIFTY"]["vm"], E.lot_size(e), 50, self.hol)
        return self._d[d]

    def pick(self, d, i, cp, off, S=None):
        S = self.bars[d].Close.iat[i] if S is None else S
        K = S * (1 + off / 100) if cp == "C" else S * (1 - off / 100)
        return int(round(K / 50) * 50)

    def px(self, d, K, cp):
        D = self.day(d)
        hi, lo = (D.H, D.L) if cp == "C" else (D.L, D.H)
        return L.bsv(D.S, K, D.Ty, D.vol, cp), L.bsv(hi, K, D.Ty, D.vol, cp), L.bsv(lo, K, D.Ty, D.vol, cp)


def run_intraday(names, intra, daily, vix, hol, today, partial):
    """The intraday winners (strategy_lab catalogue), every day from START. Today, if the session is still running,
    is run on the bars so far: a position whose exit time has not come is marked at the latest bar."""
    marked = {}
    orig_idx = L.Day.idx

    def idx_live(self, hhmm):
        k = orig_idx(self, hhmm)
        if k is None and partial and self.day == today and hhmm >= 1430:
            self._open = True
            return len(self.hm) - 1
        return k
    L.Day.idx = idx_live
    o_short, o_long = L.run_short, L.run_long

    def wrap(fn):
        def f(d, Pm):
            d._open = False
            r = fn(d, Pm)
            if r is not None and d.day == today:
                marked[id(Pm)] = bool(getattr(d, "_open", False))
            return r
        return f
    L.run_short, L.run_long = wrap(o_short), wrap(o_long)
    L.MIN_BARS = 1
    try:
        res, meta = L.run_all(START, today, intra_over={"NIFTY": (intra, daily), "VIX": vix}, holidays=hol, only=names)
    finally:
        L.Day.idx, L.run_short, L.run_long, L.MIN_BARS = orig_idx, o_short, o_long, 40
    out = []
    for k, v in res.items():
        Pm = meta[k]["P"]
        for r in v.itertuples():
            op = r.day == today and marked.get(id(Pm), False)
            out.append(dict(name=k, entry_day=r.day, exit_day=r.day, pnl_lot=r.pnl_lot, cap_lot=r.cap_lot, ret=r.ret,
                            open=op, legs=None, entry_t=Pm.get("entry")))
    return out


def run_positional(names, bk):
    out = []
    specs = [dict(name=s["name"], fn=s["fn"], cap=lambda r, s=s: P.cap_lot(s["kind"], r["S0"], r["lot"], s["wing"]))
             for s in P.strategies()]
    for g in G.catalogue() + G.catalogue2():   # global strategies: a spec run by global_lab (with its alternative legs, if any)
        def fn(bk, d, g=g):
            r = G.run_spec(bk, g, d)
            return G.run_spec(bk, dict(g, **g["alt"]), d) if r is None and g.get("alt") else r
        specs.append(dict(name=g["name"], fn=fn, cap=lambda r, g=g: G.cap(g, r)))
    for s in specs:
        if s["name"] not in names: continue
        for d in bk.days:
            if d < START: continue
            r = s["fn"](bk, d)
            if r is None: continue
            cl = s["cap"](r)
            out.append(dict(name=s["name"], entry_day=d, exit_day=r["xd"], pnl_lot=r["pnl"], cap_lot=cl, ret=r["pnl"] / cl,
                            open=r["open"], legs=r["legs"], entry_t=r["entry_t"]))
    return out


def main():
    now = now_ist(); today = now.normalize()
    partial = now.hour * 100 + now.minute < 1530
    W = json.load(open(WINNERS))
    hol = R.load_holidays()
    vix = data.daily("^INDIAVIX").Close
    intra = bars_60d(now)
    daily = data.daily("^NSEI", period="2y")
    daily = daily[daily.index <= today]
    if partial:   # today's daily bar is not final: build it from the bars so far
        t = intra[intra.date == today]
        if len(t):
            daily.loc[today, ["Open", "High", "Low", "Close"]] = [t.Open.iat[0], t.High.max(), t.Low.min(), t.Close.iat[-1]]
    vix_today = float(vix.iloc[-1])
    vix = vix[vix.index < today]   # strategies use yesterday's VIX, as in the backtest
    wi = [w["name"] for w in W if w["src"] == "intraday"]
    wp = [w["name"] for w in W if w["src"] in ("positional", "global")]
    rows = run_intraday(wi, intra, daily, vix, hol, today, partial) if wi else []
    bk = ModelBook(intra, daily, vix, hol)
    rows += run_positional(set(wp), bk) if wp else []

    # ledger: closed trades are kept for good; open ones are only on the desk
    closed = pd.DataFrame([{k: v for k, v in r.items() if k != "legs"} for r in rows if not r["open"]])
    old = pd.read_csv(LEDGER, parse_dates=["entry_day", "exit_day"]) if os.path.exists(LEDGER) else pd.DataFrame()
    if len(closed):
        closed = closed.drop(columns=["open"])
        if len(old):
            key = set(zip(closed.name, closed.entry_day))
            old = old[[(n, d) not in key for n, d in zip(old.name, old.entry_day)]]
        led = pd.concat([old, closed], ignore_index=True).sort_values(["exit_day", "name"])
    else:
        led = old
    if len(led) and not partial:
        led.to_csv(LEDGER, index=False)

    last = intra.iloc[-1]
    st = dict(updated=str(now)[:16], spot=round(float(last.Close), 2), vix=round(vix_today, 2),
              start=str(START.date()), capital=CAPITAL, market_open=bool(partial and len(intra[intra.date == today])),
              strategies=[])
    for w in W:
        lg = led[led.name == w["name"]] if len(led) else pd.DataFrame()
        op = [r for r in rows if r["name"] == w["name"] and r["open"]]
        td = [r for r in rows if r["name"] == w["name"] and r["exit_day"] == today and not r["open"]]
        booked = float(lg.ret.sum()) * CAPITAL if len(lg) else 0.0
        mtm = sum(r["ret"] for r in op) * CAPITAL
        st["strategies"].append(dict(   # kept small: this document is pushed to the dashboard's database as is
            name=w["name"], trades=int(len(lg)), wins=int((lg.pnl_lot > 0).sum()) if len(lg) else 0,
            equity=round(CAPITAL + booked + mtm),
            today=round(sum(r["ret"] for r in td) * CAPITAL + mtm),
            open=[dict(entry_day=str(r["entry_day"].date()), entry_t=r["entry_t"], legs=r["legs"],
                       pnl=round(r["ret"] * CAPITAL), cap_lot=round(float(r["cap_lot"]), 2)) for r in op],
            recent=[dict(entry_day=str(T(x.entry_day).date()), exit_day=str(T(x.exit_day).date()), pnl=round(x.ret * CAPITAL))
                    for x in lg.tail(5).itertuples()] if len(lg) else []))
    json.dump(st, open(STATE, "w"), separators=(",", ":"), default=str)
    tot = sum(s["equity"] - CAPITAL for s in st["strategies"])
    print(f"DESK {str(now)[11:16]} spot {st['spot']} | {len(W)} winners | open {sum(len(s['open']) for s in st['strategies'])}"
          f" | total P&L Rs{tot:+,.0f}")
    for s in st["strategies"]:
        if s["open"] or s["today"]:
            print(f"  {s['name'][:55]:55s} today Rs{s['today']:+,} open {len(s['open'])}")


if __name__ == "__main__":
    main()

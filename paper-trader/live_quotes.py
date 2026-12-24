"""1-minute live quotes for the trading terminal, from Yahoo Finance (free, no key).

    python live_quotes.py OUT.json            # one snapshot
    python live_quotes.py OUT.json --loop     # every minute until 15:31 IST; prints "TICK HH:MM" after each write

OUT.json is one document: {updated, as_of, quotes: [{name, t, last, prev_close, chg_pct, day_high, day_low,
bars: [[HH:MM, o, h, l, c], ...]}]} with today's 1-minute bars for the scanner's 12 instruments,
pos: [{key, now, pnl, spot}] every open paper position re-marked at the latest price.
"""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

import pandas as pd
import yfinance as yf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from live_scan import INSTR  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
TICKERS = [i["yf"] for i in INSTR]


def prev_closes():
    # last 5-min close before today (Yahoo's daily bars sometimes miss a session)
    d = yf.download(TICKERS, period="5d", interval="5m", progress=False, auto_adjust=False, group_by="ticker")
    today = datetime.now(IST).date()
    out = {}
    for tk in TICKERS:
        s = d[tk]["Close"].dropna()
        ix = pd.to_datetime(s.index)
        ix = ix.tz_convert("Asia/Kolkata") if ix.tz is not None else ix.tz_localize("Asia/Kolkata")
        s = s[ix.date < today]
        out[tk] = float(s.iloc[-1]) if len(s) else float("nan")
    return out


def snapshot(prev):
    d = yf.download(TICKERS, period="1d", interval="1m", progress=False, auto_adjust=False, group_by="ticker")
    rows = []
    for ins in INSTR:
        try:
            x = d[ins["yf"]][["Open", "High", "Low", "Close"]].dropna()
        except KeyError:
            continue
        if x.empty:
            continue
        idx = pd.to_datetime(x.index)
        idx = idx.tz_convert("Asia/Kolkata") if idx.tz is not None else idx.tz_localize("Asia/Kolkata")
        x.index = idx
        x = x[x.index.date == datetime.now(IST).date()]
        if x.empty:
            continue
        last = float(x.Close.iloc[-1])
        pc = prev.get(ins["yf"], float("nan"))
        r2 = lambda v: round(float(v), 2)
        rows.append(dict(name=ins["name"], t=x.index[-1].strftime("%H:%M"), last=r2(last),
                         prev_close=r2(pc) if pc == pc else None,
                         chg_pct=round((last / pc - 1) * 100, 2) if pc == pc else None,
                         day_high=r2(x.High.max()), day_low=r2(x.Low.min()),
                         bars=[[t.strftime("%H:%M"), r2(o), r2(h), r2(l), r2(c)] for t, (o, h, l, c) in x.iterrows()]))
    return dict(updated=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                as_of=datetime.now(IST).strftime("%H:%M:%S"), quotes=rows)


def _bs(S, K, T, sig, cp):
    from strategy import bs
    return bs(S, K, max(T, 1e-6), max(sig, 1e-4), cp)


def _iv(px, S, K, T, cp):
    from scipy.optimize import brentq
    try:
        return brentq(lambda s: _bs(S, K, T, s, cp) - px, 0.01, 3.0)
    except Exception:
        return None


def _expiry(now, monthly):
    """Weekly Nifty expiry: next Tuesday (today if Tuesday). Stock options: last Tuesday of the month."""
    d = pd.Timestamp(now.date())
    e = d + pd.Timedelta(days=(1 - d.weekday()) % 7)   # next Tuesday
    if monthly:
        while (e + pd.Timedelta(days=7)).month == e.month:   # last Tuesday of its month
            e += pd.Timedelta(days=7)
    return pd.Timestamp(e).tz_localize(IST) + pd.Timedelta(hours=15, minutes=30)


def reprice(quotes):
    """Re-mark every open paper position at the latest 1-minute price. The engines mark positions every 5 minutes;
    between their runs each option is moved with Black-Scholes from the engine's last mark, keeping its implied vol."""
    now = pd.Timestamp(datetime.now(IST))
    spot = {r["name"]: r["last"] for r in quotes}
    out = []
    try:
        dash = json.load(open(os.path.join(HERE, "dash_state.json")))
    except Exception:
        dash = {}
    marked = {i["name"]: float(i["close"]) for i in dash.get("instruments", []) if i.get("close") is not None}
    for r in dash.get("today", []):
        if r.get("t_out") != "close" or r["name"] not in spot or r["name"] not in marked:
            continue
        # the scanner's last mark ("exit") was taken at its last 5-min close of the underlying
        S0, S1, K, cp = marked[r["name"]], spot[r["name"]], float(r["K"]), r["cp"]
        T = (_expiry(now, r["name"] not in ("NIFTY", "BANKNIFTY")) - now).total_seconds() / (365 * 86400)
        iv = _iv(float(r["exit"]), S0, K, T, cp)
        new = _bs(S1, K, T, iv, cp) if iv else float(r["exit"]) + (S1 - S0) * (0.5 if cp == "C" else -0.5)
        qty = float(r["prem"]) / float(r["entry"]) if float(r["entry"]) else 0
        pnl = float(r["pnl"]) + (new - float(r["exit"])) * qty
        out.append(dict(key=f"Scanner|{r['name']}|{int(float(K))} {cp}E", now=round(new, 2), pnl=round(pnl), spot=S1))
    try:
        desk = json.load(open(os.path.join(HERE, "desk_state.json")))
    except Exception:
        desk = {}
    S0, S1 = float(desk.get("spot") or 0), spot.get("NIFTY")
    if S0 and S1:
        T = (_expiry(now, False) - now).total_seconds() / (365 * 86400)
        for s in desk.get("strategies", []):
            for o in s.get("open", []):
                legs = o.get("legs") or []
                if not legs:   # intraday Simple Trade rows: no legs to reprice, keep the 5-min mark
                    continue
                U0 = sum(g["side"] * (g["now"] - g["entry"]) for g in legs)
                if not o.get("cap_lot"):
                    continue
                scale = 65 * float(desk.get("capital", 100000)) / float(o["cap_lot"])   # rupees per option point, on the Rs1L book
                new_legs, U1 = [], 0.0
                for g in legs:
                    iv = _iv(float(g["now"]), S0, float(g["K"]), T, g["cp"])
                    nw = _bs(S1, float(g["K"]), T, iv, g["cp"]) if iv else float(g["now"])
                    U1 += g["side"] * (nw - g["entry"])
                    new_legs.append(nw)
                net_now = -sum(g["side"] * nw for g, nw in zip(legs, new_legs))
                out.append(dict(key=f"Strategy desk|{s['name']}|{o['entry_day']}", now=round(net_now, 2),
                                pnl=round(float(o["pnl"]) + (U1 - U0) * scale), spot=S1))
    return out


def main():
    out = sys.argv[1]
    prev = prev_closes()
    while True:
        now = datetime.now(IST)
        if "--loop" in sys.argv and now.strftime("%H%M") > "1531":
            print("DONE market closed", flush=True)
            return
        try:
            snap = snapshot(prev)
            if snap["quotes"]:
                try:
                    snap["pos"] = reprice(snap["quotes"])
                except Exception as e:
                    snap["pos"] = []
                    print("REPRICE failed", type(e).__name__, str(e)[:120], flush=True)
                tmp = out + ".tmp"
                json.dump(snap, open(tmp, "w"), separators=(",", ":"))
                os.replace(tmp, out)
                n = snap["quotes"][0]
                print(f"TICK {snap['as_of'][:5]} {n['name']} {n['last']} bar {n['t']} open P&L {sum(p['pnl'] for p in snap.get('pos', [])):+,} size {os.path.getsize(out)}", flush=True)
        except Exception as e:  # keep the feed going through data hiccups
            print("TICK failed", type(e).__name__, str(e)[:120], flush=True)
        if "--loop" not in sys.argv:
            return
        time.sleep(60 - datetime.now().second + 2)  # just after each new minute


if __name__ == "__main__":
    main()

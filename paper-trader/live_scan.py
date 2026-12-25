"""Live multi-instrument scanner for the dashboard (paper only - nothing goes to a broker).
Every 5 minutes (about 20 s after each bar closes) until 15:20 IST it:
  - pulls today's 5-minute bars from Yahoo for Nifty, Bank Nifty and a list of liquid F&O stocks,
  - works out the 'Simple Trade' conditions on the last completed bar (calls and mirrored puts),
  - re-runs today's paper trades for each instrument (1 lot each, no compounding: the 'scanner book'),
  - writes dash_state.json and prints 'STATE <time>' so the dashboard can be refreshed.
At the end of the day the scanner book's closed trades are appended to scan_trades.csv.

Option prices are modelled (Black-Scholes). IV: India VIX x 1.2 for Bank Nifty; for stocks, the stock's own
20-day realised volatility x 1.15. Stocks: monthly expiry (last Tuesday), lot ~ Rs15 lakh of stock
(SEBI's minimum contract value; real NSE lots differ a little), at-the-money strike (far OTM stock options are
illiquid), slippage doubled to 1% a side for wider spreads.
    python live_scan.py          # loop
    python live_scan.py --once   # one pass
"""
import json, math, os, sys, time
from datetime import datetime, timedelta, timezone
import numpy as np, pandas as pd, yfinance as yf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "backtest"))
import engine2 as E  # noqa: E402
import strategies_yt as Y  # noqa: E402
import data, run_day as R  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
T = pd.Timestamp
STOCKS = ["RELIANCE", "HDFCBANK", "ICICIBANK", "INFY", "TCS", "SBIN", "AXISBANK", "BHARTIARTL", "LT", "ITC"]
INSTR = [dict(name="NIFTY", yf="^NSEI", kind="index"), dict(name="BANKNIFTY", yf="^NSEBANK", kind="index")] + \
        [dict(name=s, yf=s + ".NS", kind="stock") for s in STOCKS]
STATE = os.environ.get("DASH_STATE") or os.path.join(HERE, "dash_state.json")
BOOK = os.path.join(HERE, "scan_trades.csv")


def monthly_exp(d):   # NSE monthly F&O expiry: last Tuesday of the month (from Sep 2025)
    return E.last_weekday_of_month(d, 1)


def step_for(p):
    return 5 if p < 500 else 10 if p < 1000 else 20 if p < 2500 else 50 if p < 5000 else 100


def clean(d):
    if isinstance(d.columns, pd.MultiIndex):
        d.columns = [c[0] for c in d.columns]
    return d


def intraday(tk):
    d = clean(yf.download(tk, period="10d", interval="5m", progress=False, auto_adjust=False))
    idx = pd.to_datetime(d.index)
    idx = idx.tz_convert("Asia/Kolkata") if idx.tz is not None else idx.tz_localize("Asia/Kolkata")
    d.index = idx.tz_localize(None)
    d = d[["Open", "High", "Low", "Close"]].dropna()
    d["date"] = d.index.normalize()
    return d


def conditions(b):
    c = dict(st=int(b.st_dir), rsi=round(float(b.rsi), 1), close=round(float(b.Close), 2),
             R1=round(float(b.R1), 2), S1=round(float(b.S1), 2), st_line=round(float(b.st), 2),
             bbu=round(float(b.bbu), 2), bbl=round(float(b.bbl), 2))
    c["call"] = [b.st_dir == 1, b.rsi > 70, b.Close > b.R1, b.Close > b.bbu]
    c["put"] = [b.st_dir == -1, b.rsi < 30, b.Close < b.S1, b.Close < b.bbl]
    c["call"], c["put"] = [bool(x) for x in c["call"]], [bool(x) for x in c["put"]]
    return c


def scan_one(ins, now, vix, hol):
    day = T(now.date())
    h = intraday(ins["yf"])
    h = h[h.index + pd.Timedelta(minutes=5) <= now]
    d = data.daily(ins["yf"], period="1y")
    if ins["name"] == "NIFTY":
        E.set_instrument()
    elif ins["name"] == "BANKNIFTY":
        E.set_instrument(100, 1.2, lambda e: 30, monthly_exp)
    else:
        rv = float(np.log(d.Close).diff().tail(20).std() * math.sqrt(252))
        vm = rv * 1.15 / (float(vix.iloc[-1]) / 100)
        px = float(d.Close.iloc[-1])
        lot = max(1, int(round(1_500_000 / px)))
        E.set_instrument(step_for(px), vm, lambda e, lot=lot: lot, monthly_exp)
    x = Y.add_indicators(h[h.date <= day], d)
    today = x[x.date == day]
    out = dict(name=ins["name"], kind=ins["kind"], lot=E.lot_size(day), bars=len(today))
    if today.empty:
        out["status"] = "waiting for first bar"; return out, pd.DataFrame()
    last = today.iloc[-1]
    out.update(conditions(last), t=str((today.index[-1] + pd.Timedelta(minutes=5)).time())[:5],
               chg=round((float(last.Close) / float(d.Close[d.index < day].iloc[-1]) - 1) * 100, 2),
               spark=[round(float(v), 2) for v in today.Close.values])
    cfg = E.Cfg(capital=10_000_000, lot_capital=1e12, stop=0.999, target=None, max_trades=20, day_loss=99,
                prem_pct=None if ins["kind"] == "stock" else 0.01, one_lot=ins["kind"] == "stock",
                last_entry="15:00", trade_expiry_day=True, slip_pct=0.01 if ins["kind"] == "stock" else 0.005,
                half_at=1.0, half_whole=False)  # from 26 Dec: book half at +100%, let the rest run (paper: half of 1 lot)
    tr, _ = E.run(Y.make_yt(mirror=True, bar_min=5), x, d, vix, day, day, cfg, bar_min=5, holidays=hol)
    if len(tr):
        tr.insert(0, "name", ins["name"])
        tr["prem"] = (tr.entry * E.lot_size(day)).round(0)
    return out, tr


def check(final=False):
    now = datetime.now(IST).replace(tzinfo=None)
    if os.environ.get("SCAN_NOW"):            # replay a past moment, e.g. SCAN_NOW="2026-12-17 15:25"
        now = datetime.fromisoformat(os.environ["SCAN_NOW"])
    hol = R.load_holidays()
    vix = data.daily("^INDIAVIX").Close
    vix = vix[vix.index < T(now.date())]
    rows, trades = [], []
    for ins in INSTR:
        try:
            o, tr = scan_one(ins, now, vix, hol)
        except Exception as e:  # one bad ticker must not stop the scan
            o, tr = dict(name=ins["name"], kind=ins["kind"], status=f"data error: {e}"[:120]), pd.DataFrame()
        rows.append(o)
        if len(tr):
            trades.append(tr)
    E.set_instrument()
    tr = pd.concat(trades) if trades else pd.DataFrame()
    # account 3 (Nifty, compounding) from its ledger + today's re-run
    acct = {}
    for key, f in [("noise", "ledger.csv"), ("yt", "yt_ledger.csv"), ("yt_mirror", "ytm_ledger.csv")]:
        led = R.read(os.path.join(HERE, f))
        acct[key] = [dict(day=str(r.day)[:10], cap=round(float(r.cap)), pnl=round(float(r.pnl))) for r in led.itertuples()] if len(led) else []
    hist = pd.read_csv(BOOK) if os.path.exists(BOOK) else pd.DataFrame()
    state = dict(updated=now.strftime("%Y-%m-%d %H:%M"), vix=round(float(vix.iloc[-1]), 2), instruments=rows,
                 today=json.loads(tr.astype({"day": str}).to_json(orient="records")) if len(tr) else [],
                 book=json.loads(hist.to_json(orient="records")) if len(hist) else [], accounts=acct)
    with open(STATE, "w") as fh:
        json.dump(state, fh, separators=(",", ":"))
    if final and len(tr):
        tr = tr[tr.t_out != "close"] if now.hour * 60 + now.minute < 15 * 60 + 20 else tr
        day = str(now.date())
        hist = hist[hist.day.astype(str) != day] if len(hist) else hist
        pd.concat([hist, tr]).to_csv(BOOK, index=False)
    sig = [f"{t.name} {'CE' if t.cp == 'C' else 'PE'} {t.K} in {t.t_in}"
           + (f" half booked {t.half_t}" if isinstance(getattr(t, "half_t", ""), str) and getattr(t, "half_t", "") else "")
           + f" out {t.t_out} Rs{t.pnl:+,.0f}" for t in tr.itertuples()] if len(tr) else []
    return f"STATE {now:%H:%M} trades today: {len(tr)}" + ("" if not sig else " | " + "; ".join(sig))


if __name__ == "__main__":
    once = "--once" in sys.argv
    while True:
        now = datetime.now(IST)
        last = once or now.hour * 60 + now.minute >= 15 * 60 + 20
        try:
            print(check(final=last and not once), flush=True)
        except Exception as e:
            print(f"check failed: {e}", flush=True)
        if last:
            break
        time.sleep(300 - (now.minute % 5) * 60 - now.second + 25)

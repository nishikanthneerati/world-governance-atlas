"""Paper-trade one trading day (v2 rules, Rs50,000 paper capital) and record it.

    python run_day.py                 # today (IST); run after 15:30
    python run_day.py --date 2026-12-17

Files: ledger.csv (one row per day), trades.csv (one row per trade), REPORT.md.
Safe to re-run: a day already in the ledger is not traded twice.
"""
import argparse, os, sys
from datetime import datetime, timedelta, timezone
import pandas as pd

import data
import live
import live_yt
import live_yt_mirror

HERE = os.path.dirname(os.path.abspath(__file__))
ACCOUNTS = {
    "noise": dict(files=("ledger.csv", "trades.csv", "REPORT.md"), mod=live, interval="1h",
                  title="Paper trader v2 — Nifty weekly options, trend-filtered noise-band breakout"),
    "yt": dict(files=("yt_ledger.csv", "yt_trades.csv", "REPORT_YT.md"), mod=live_yt, interval="5m",
               title="Paper account 2 — 'Simple Trade' podcast system (5-min Supertrend + RSI>70 + R1 + Bollinger), calls only"),
    "yt_mirror": dict(files=("ytm_ledger.csv", "ytm_trades.csv", "REPORT_YT_MIRROR.md"), mod=live_yt_mirror, interval="5m",
                      title="Paper account 3 — 'Simple Trade' 5-min system, calls + mirrored puts, 1 lot per Rs1 lakh"),
}
LEDGER, TRADES, REPORT = (os.path.join(HERE, f) for f in ACCOUNTS["noise"]["files"])
TITLE = ACCOUNTS["noise"]["title"]
HOLIDAYS = os.path.join(HERE, "holidays.txt")
START_CAPITAL = 50000.0
IST = timezone(timedelta(hours=5, minutes=30))


def load_holidays():
    out = set()
    if os.path.exists(HOLIDAYS):
        for line in open(HOLIDAYS):
            line = line.split("#")[0].strip()
            if line:
                out.add(pd.Timestamp(line).normalize())
    return frozenset(out)


def read(path):
    try:
        return pd.read_csv(path) if os.path.exists(path) else pd.DataFrame()
    except pd.errors.EmptyDataError:
        return pd.DataFrame()


def write_report(ledger, trades, path=None):
    cap = float(ledger.cap.iloc[-1]) if len(ledger) else START_CAPITAL
    wins = int((trades.pnl > 0).sum()) if len(trades) else 0
    L = ["# " + TITLE,
         "", "Yahoo data, modelled option prices. No real money.", "",
         f"Start: Rs{START_CAPITAL:,.0f}  |  Now: **Rs{cap:,.0f}** ({(cap / START_CAPITAL - 1) * 100:+.1f}%)  |  "
         f"Days: {len(ledger)}  |  Trades: {len(trades)}  |  Wins: {wins}", "",
         "## Days", "", "| Day | Trades | P&L | Capital | Note |", "|---|---|---|---|---|"]
    for _, r in ledger.iloc[::-1].iterrows():
        L.append(f"| {r.day} | {int(r.trades)} | {r.pnl:+,.0f} | {r.cap:,.0f} | {r.note if isinstance(r.note, str) else ''} |")
    L += ["", "## Trades", "", "| Day | Option | Lots | In | Entry | Out | Exit | Reason | P&L |",
          "|---|---|---|---|---|---|---|---|---|"]
    for _, t in trades.iloc[::-1].iterrows():
        L.append(f"| {t.day} | NIFTY {int(t.K)} {'CE' if t.cp == 'C' else 'PE'} | {int(t.lots)} | {t.t_in} | {t.entry} | "
                 f"{t.t_out} | {t.exit} | {t.why} | {t.pnl:+,.0f} |")
    open(path or REPORT, "w").write("\n".join(L) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=datetime.now(IST).strftime("%Y-%m-%d"))
    ap.add_argument("--account", choices=list(ACCOUNTS), default="noise")
    a = ap.parse_args()
    day = pd.Timestamp(a.date).normalize()
    global LEDGER, TRADES, REPORT, TITLE
    acc = ACCOUNTS[a.account]
    LEDGER, TRADES, REPORT = (os.path.join(HERE, f) for f in acc["files"])
    TITLE = acc["title"]
    ledger, trades = read(LEDGER), read(TRADES)
    if len(ledger) and str(day.date()) in set(ledger.day.astype(str)):
        print(f"{day.date()}: already recorded — nothing to do."); return 0
    h = data.intraday(acc["interval"])
    h = h[["Open", "High", "Low", "Close"]].copy(); h["date"] = h.index.normalize()
    bars = h[h.date == day]
    if bars.empty:
        print(f"{day.date()}: no market data — market closed or data not yet published."); return 0
    if bars.index.max().hour < 15:
        print(f"{day.date()}: day not complete (last bar {bars.index.max().time()}). Run after 15:30 IST."); return 2
    dly, vix = data.daily("^NSEI"), data.daily("^INDIAVIX").Close
    cap0 = float(ledger.cap.iloc[-1]) if len(ledger) else START_CAPITAL
    tr, cap, expiry = acc["mod"].trade_day(day, h, dly, vix, cap0, load_holidays())
    note = "expiry day — no trades" if expiry else ("" if len(tr) else "no signal")
    ledger = pd.concat([ledger, pd.DataFrame([dict(day=str(day.date()), cap_open=round(cap0, 2), trades=len(tr),
                                                   pnl=round(cap - cap0, 2), cap=round(cap, 2), note=note)])], ignore_index=True)
    if len(tr):
        trades = pd.concat([trades, tr], ignore_index=True)
    write_report(ledger, trades)
    ledger.to_csv(LEDGER, index=False); trades.to_csv(TRADES, index=False)
    lines = [f"[{a.account}] {day.date()}: {len(tr)} trade(s), day P&L Rs{cap - cap0:+,.0f}, capital Rs{cap:,.0f} "
             f"({(cap / START_CAPITAL - 1) * 100:+.1f}% since start). {note}".strip()]
    for t in tr.itertuples():
        lines.append(f"  NIFTY {t.K} {'CE' if t.cp == 'C' else 'PE'} x{t.lots} lot: in {t.t_in} @ {t.entry}, "
                     f"out {t.t_out} @ {t.exit} ({t.why}), P&L Rs{t.pnl:+,.0f}")
    print("\n".join(lines)); return 0


if __name__ == "__main__":
    sys.exit(main())

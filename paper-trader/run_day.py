"""Paper-trade one trading day and append it to the ledger.

    python run_day.py                 # today (IST)
    python run_day.py --date 2026-12-17

Safe to re-run: a day already in the ledger is not traded twice.
Run after 15:30 IST so the day's last hourly bar is available.
"""
import argparse
import os
import sys
from datetime import datetime, timedelta, timezone

import pandas as pd

import data
from strategy import Params, decide_day

HERE = os.path.dirname(os.path.abspath(__file__))
LEDGER = os.path.join(HERE, "ledger.csv")
REPORT = os.path.join(HERE, "REPORT.md")
HOLIDAYS = os.path.join(HERE, "holidays.txt")
START_CAPITAL = 5000.0
IST = timezone(timedelta(hours=5, minutes=30))


def load_holidays():
    if not os.path.exists(HOLIDAYS):
        return frozenset()
    out = set()
    for line in open(HOLIDAYS):
        line = line.split("#")[0].strip()
        if line:
            out.add(pd.Timestamp(line).normalize())
    return frozenset(out)


def load_ledger():
    if os.path.exists(LEDGER) and os.path.getsize(LEDGER) > 0:
        return pd.read_csv(LEDGER)
    return pd.DataFrame()


def current_capital(ledger):
    return float(ledger.cap.iloc[-1]) if len(ledger) else START_CAPITAL


def write_report(ledger, path=None):
    cap = current_capital(ledger)
    if "exit_reason" not in ledger:
        ledger = ledger.assign(exit_reason=pd.NA)
    trades = ledger[ledger.exit_reason.notna()]
    wins = int((trades.pnl > 0).sum()) if len(trades) else 0
    lines = [
        "# Paper trader — Nifty weekly options (Yahoo data, modelled option prices)",
        "",
        f"Start capital: Rs{START_CAPITAL:,.0f}  |  Now: **Rs{cap:,.0f}** "
        f"({(cap / START_CAPITAL - 1) * 100:+.1f}%)  |  Days: {len(ledger)}  |  "
        f"Trades: {len(trades)}  |  Wins: {wins}",
        "",
        "| Day | Action | Entry | Exit | Reason | P&L | Capital |",
        "|---|---|---|---|---|---|---|",
    ]
    for _, r in ledger.iloc[::-1].iterrows():
        if isinstance(r.get("exit_reason"), str):
            lines.append(f"| {r.day} | {r.action} x{int(r.lots)} lot @ {r.entry_time} | {r.entry} | "
                         f"{r.exit} @ {r.exit_time} | {r.exit_reason} | {r.pnl:+,.0f} | {r.cap:,.0f} |")
        else:
            lines.append(f"| {r.day} | {r.action} | | | | 0 | {r.cap:,.0f} |")
    open(path or REPORT, "w").write("\n".join(lines) + "\n")


def summary_line(row):
    if str(row["action"]).startswith("skip"):
        return f"{row['day']}: no trade ({row['action'][6:]}). Capital Rs{row['cap']:,.0f}"
    return (f"{row['day']}: {row['action']} x{row['lots']} lot @ Rs{row['entry']} ({row['entry_time']}), "
            f"exit Rs{row['exit']} ({row['exit_reason']}, {row['exit_time']}). "
            f"P&L Rs{row['pnl']:+,.0f}. Capital Rs{row['cap']:,.0f}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=datetime.now(IST).strftime("%Y-%m-%d"))
    a = ap.parse_args()
    day = pd.Timestamp(a.date).normalize()

    ledger = load_ledger()
    if len(ledger) and str(day.date()) in set(ledger.day.astype(str)):
        print(f"{day.date()}: already in ledger — nothing to do.")
        return 0

    h = data.hourly()
    bars = h[h.index.normalize() == day]
    if bars.empty:
        print(f"{day.date()}: no market data — market closed (holiday/weekend) or data not yet published.")
        return 0
    if bars.index.max().hour < 15:
        print(f"{day.date()}: day not complete yet (last bar {bars.index.max().time()}). Run after 15:30 IST.")
        return 2
    dly = data.daily("^NSEI")
    vix = data.daily("^INDIAVIX").Close

    row = decide_day(day, bars, dly, vix, current_capital(ledger), Params(), load_holidays())
    ledger = pd.concat([ledger, pd.DataFrame([row])], ignore_index=True)
    write_report(ledger)
    ledger.to_csv(LEDGER, index=False)
    print(summary_line(row))
    return 0


if __name__ == "__main__":
    sys.exit(main())

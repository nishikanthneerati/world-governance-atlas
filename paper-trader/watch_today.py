"""Live paper watch for account 3 (calls + mirrored puts): every 5 minutes, re-run today's completed 5-min bars
and print any new entry or exit. Paper only - nothing is sent to a broker.
    python watch_today.py            # loops until 15:20 IST
    python watch_today.py --once     # one check"""
import sys, time
from datetime import datetime, timedelta, timezone
import pandas as pd
import data, live_yt_mirror as M, run_day as R

IST = timezone(timedelta(hours=5, minutes=30))
seen = set()


def check():
    now = datetime.now(IST).replace(tzinfo=None)
    day = pd.Timestamp(now.date())
    h = data.intraday("5m")[["Open", "High", "Low", "Close"]].copy(); h["date"] = h.index.normalize()
    h = h[h.index + pd.Timedelta(minutes=5) <= now]          # completed bars only
    today = h[h.date == day]
    if today.empty:
        return f"{now:%H:%M} no bars yet"
    led = R.read(R.os.path.join(R.HERE, "ytm_ledger.csv"))
    cap0 = float(led.cap.iloc[-1]) if len(led) else R.START_CAPITAL
    tr, cap, _ = M.trade_day(day, h, data.daily("^NSEI"), data.daily("^INDIAVIX").Close, cap0, R.load_holidays())
    last = today.iloc[-1]
    msgs = []
    for t in tr.itertuples():
        opt = f"NIFTY {t.K} {'CE' if t.cp == 'C' else 'PE'} x{t.lots}"
        if ("in", t.t_in, t.K) not in seen:
            seen.add(("in", t.t_in, t.K)); msgs.append(f"ENTRY {t.t_in} BUY {opt} @ ~{t.entry} (Nifty {t.S})")
        if t.t_out != "close" and ("out", t.t_in, t.K) not in seen:
            seen.add(("out", t.t_in, t.K)); msgs.append(f"EXIT {t.t_out} {opt} @ ~{t.exit} ({t.why}), P&L Rs{t.pnl:+,.0f}")
    openpos = [t for t in tr.itertuples() if t.t_out == "close"]
    status = (f"{now:%H:%M} Nifty {last.Close:,.1f} | closed trades {len(tr) - len(openpos)} | "
              + (f"OPEN {openpos[0].cp} {openpos[0].K}, now ~{openpos[0].exit} (P&L Rs{openpos[0].pnl:+,.0f} if closed now)"
                 if openpos else "no open position") + f" | day P&L Rs{cap - cap0:+,.0f}")
    return "\n".join(msgs + [status])


if __name__ == "__main__":
    once = "--once" in sys.argv
    while True:
        try:
            print(check(), flush=True)
        except Exception as e:  # keep watching through data hiccups
            print(f"check failed: {e}", flush=True)
        now = datetime.now(IST)
        if once or now.hour * 60 + now.minute >= 15 * 60 + 20:
            break
        time.sleep(300 - (now.minute % 5) * 60 - now.second + 20)   # ~20s after each 5-min bar closes

"""Live paper-trading rules (v2): trend-filtered noise-band breakout on Nifty weekly options.

Same engine and rules as backtest/run3.py (Rs50,000 case):
  * Signal at each hourly close (10:15 ... 14:15): Nifty above its 'noise band' (typical move for that
    time of day over the last 14 days) -> buy CALL, below -> buy PUT, only in the daily-trend direction
    (close vs 20/50-day EMAs). Exit when price falls back inside the band.
  * Option: at most 2 strikes out of the money. Stop -30%, then 25% trailing stop. Flat by 15:15.
  * Size: a stop-out may lose at most 10% of capital; stop for the day after -10%. Max 3 trades/day.
  * No trades on weekly-expiry day.
"""
import os, sys
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "backtest"))
import engine2 as E  # noqa: E402
import strategies2 as S  # noqa: E402


def cfg_for(capital):
    return E.Cfg(capital=capital, stop=0.30, target=None, trail=0.25, max_trades=3,
                 max_otm=2, risk_cap=0.10, day_loss=0.10)


def trade_day(day, intraday, daily, vix, capital, holidays=frozenset()):
    """Paper-trade one day. `intraday` must include history (>=15 days) up to and including `day`.
    Returns (trades DataFrame, end capital)."""
    day = pd.Timestamp(day).normalize()
    hist = intraday[intraday.date <= day]
    strat = S.make_noise(hist, trend_filter=True)
    tr, dl = E.run(strat, hist, daily, vix, day, day, cfg_for(capital), holidays=holidays)
    end = float(dl.cap.iloc[-1]) if len(dl) else capital
    return tr, end, (len(dl) and int(dl.n.iloc[-1]) == 0 and E.Calendar(sorted(hist.date.unique()), holidays).is_expiry(day))

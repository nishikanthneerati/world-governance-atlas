"""Paper account 3: 'Simple Trade' 5-minute system, calls AND mirrored puts.
Calls: candle closes above Supertrend(10,3), RSI(14) > 70, above daily pivot R1, above upper Bollinger(20,2).
Puts (my mirror image; his put rules were never disclosed): below Supertrend, RSI < 30, below S1, below lower band.
Exit when Supertrend flips against the position, or at 15:15. Premium ~1% of Nifty.
Size: 1 lot per Rs1,00,000 of capital (minimum 1 lot) - the safer setting from the sizing study.
"""
import os, sys
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "backtest"))
import engine2 as E  # noqa: E402
import strategies_yt as Y  # noqa: E402

BAR_MIN = 5


def cfg_for(capital):
    return E.Cfg(capital=capital, stop=0.999, target=None, max_trades=20, day_loss=99, prem_pct=0.01,
                 lot_capital=100000, last_entry="15:00", trade_expiry_day=True)


def trade_day(day, intraday5, daily, vix, capital, holidays=frozenset()):
    day = pd.Timestamp(day).normalize()
    hist = Y.add_indicators(intraday5[intraday5.date <= day], daily)
    tr, dl = E.run(Y.make_yt(mirror=True, bar_min=BAR_MIN), hist, daily, vix, day, day, cfg_for(capital),
                   bar_min=BAR_MIN, holidays=holidays)
    end = float(dl.cap.iloc[-1]) if len(dl) else capital
    return tr, end, False

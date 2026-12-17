"""Paper account 2: 'Simple Trade' podcast system on 5-minute Nifty, calls only (as shown in the video).
Buy a call (premium ~1% of Nifty) when the 5-min candle closes above Supertrend(10,3), RSI(14) > 70,
above the daily pivot R1 and above the upper Bollinger Band(20,2). Exit when price closes back below
Supertrend, or at 15:15. One lot per Rs50,000. Trades expiry day too.
"""
import os, sys
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "backtest"))
import engine2 as E  # noqa: E402
import strategies_yt as Y  # noqa: E402

BAR_MIN = 5


def cfg_for(capital):
    return E.Cfg(capital=capital, stop=0.999, target=None, max_trades=20, day_loss=99, prem_pct=0.01,
                 lot_capital=50000, last_entry="15:00", trade_expiry_day=True)


def trade_day(day, intraday5, daily, vix, capital, holidays=frozenset()):
    day = pd.Timestamp(day).normalize()
    hist = Y.add_indicators(intraday5[intraday5.date <= day], daily)
    tr, dl = E.run(Y.make_yt(False), hist, daily, vix, day, day, cfg_for(capital), bar_min=BAR_MIN, holidays=holidays)
    end = float(dl.cap.iloc[-1]) if len(dl) else capital
    return tr, end, False

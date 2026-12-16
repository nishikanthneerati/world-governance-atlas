"""Research-backed intraday strategies, adapted to Nifty hourly bars (09:15, 10:15 ... 15:15).

1. orb      - opening-range breakout with daily trend (our old rule; reference).
2. noise    - Zarattini/Aziz/Barbon (2024) "noise area" breakout: trade when price leaves the
              band of typical intraday moves for that time of day; exit when it falls back in.
              Can trade several times a day.
3. momo     - Gao/Han/Li/Zhou (2018) market intraday momentum: the move from yesterday's close
              to the end of the first hour predicts the last part of the day. 1 trade/day.
4. combo    - noise during the day + momo in the last hour (aims at 2-3 trades/day).
"""
import numpy as np, pandas as pd


def trend_dir(daily):
    c = daily.Close
    e20, e50 = c.ewm(span=20).mean().iloc[-1], c.ewm(span=50).mean().iloc[-1]
    x = c.iloc[-1]
    return 1 if x > e20 > e50 else -1 if x < e20 < e50 else 0


def make_orb():
    def f(ctx, i):
        if i == 0:
            return None
        st = ctx["state"]
        if "t" not in st:
            st["t"] = trend_dir(ctx["daily"])
        b0, x = ctx["bars"].iloc[0], ctx["bars"].iloc[i].Close
        if st["t"] == 1 and x > b0.High:
            return "C"
        if st["t"] == -1 and x < b0.Low:
            return "P"
    return f


def noise_sigma(intraday, lookback=14):
    """sigma[day][slot] = mean over previous `lookback` days of |close_slot / day_open - 1|."""
    g = intraday.groupby("date")
    rows = {}
    for day, bars in g:
        o = bars.iloc[0].Open
        rows[day] = (bars.Close.values / o - 1)[:7]
    df = pd.DataFrame.from_dict(rows, orient="index").sort_index()
    return df.abs().rolling(lookback).mean().shift(1)


def make_noise(intraday, mult=1.0, trend_filter=False):
    sig = noise_sigma(intraday)

    def f(ctx, i):
        day, bars = ctx["day"], ctx["bars"]
        if day not in sig.index or i >= sig.shape[1] or np.isnan(sig.loc[day, i]):
            return None
        st = ctx["state"]
        if "pc" not in st:
            st["pc"] = ctx["daily"].Close.iloc[-1]
            st["t"] = trend_dir(ctx["daily"])
        o = bars.iloc[0].Open
        s = mult * sig.loc[day, i]
        up, lo = max(o, st["pc"]) * (1 + s), min(o, st["pc"]) * (1 - s)
        x = bars.iloc[i].Close
        if x > up and (not trend_filter or st["t"] >= 0):
            return "C"
        if x < lo and (not trend_filter or st["t"] <= 0):
            return "P"
        if lo <= x <= up:
            return "EXIT"
        return None
    return f


def make_momo(min_r1=0.0, entry_slot=4):
    """entry_slot 4 = close of the 13:15 bar (14:15); held to 15:15."""
    def f(ctx, i):
        if i != entry_slot:
            return None
        pc = ctx["daily"].Close.iloc[-1]
        r1 = ctx["bars"].iloc[0].Close / pc - 1
        if abs(r1) < min_r1:
            return None
        return "C" if r1 > 0 else "P"
    return f


def make_combo(intraday, mult=1.0):
    n, m = make_noise(intraday, mult), make_momo()

    def f(ctx, i):
        if i == 4:
            s = m(ctx, i)
            if s:
                return s
        return n(ctx, i)
    return f

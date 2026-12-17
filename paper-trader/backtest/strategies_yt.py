"""'Simple Trade' podcast system (YouTube, Absurd podcast): Supertrend(10,3) + RSI(14)>70 +
close above daily pivot R1 + close above upper Bollinger Band(20,2) -> buy call.
Exit when price closes back below Supertrend. Puts were not disclosed; the 'mirror' variant
assumes the opposite rules (below Supertrend, RSI<30, below S1, below lower band)."""
import numpy as np, pandas as pd


def add_indicators(x, daily, st_len=10, st_mult=3.0):
    x = x.copy()
    h, l, c = x.High, x.Low, x.Close
    # RSI 14 (Wilder)
    d = c.diff()
    up = d.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
    x["rsi"] = 100 - 100 / (1 + up / dn)
    # Bollinger 20, 2
    m, sd = c.rolling(20).mean(), c.rolling(20).std(ddof=0)
    x["bbu"], x["bbl"] = m + 2 * sd, m - 2 * sd
    # Supertrend 10, 3
    tr = pd.concat([h - l, (h - c.shift()).abs(), (l - c.shift()).abs()], axis=1).max(axis=1)
    atr = tr.ewm(alpha=1 / st_len, adjust=False).mean()
    hl2 = (h + l) / 2
    ub, lb = (hl2 + st_mult * atr).values, (hl2 - st_mult * atr).values
    cv = c.values
    fu, fl = ub.copy(), lb.copy()
    st = np.full(len(x), np.nan); dirn = np.zeros(len(x), int)
    for i in range(1, len(x)):
        fu[i] = ub[i] if (ub[i] < fu[i - 1] or cv[i - 1] > fu[i - 1]) else fu[i - 1]
        fl[i] = lb[i] if (lb[i] > fl[i - 1] or cv[i - 1] < fl[i - 1]) else fl[i - 1]
        if dirn[i - 1] >= 0:
            dirn[i] = -1 if cv[i] < fl[i] else 1
        else:
            dirn[i] = 1 if cv[i] > fu[i] else -1
        st[i] = fl[i] if dirn[i] == 1 else fu[i]
    x["st"], x["st_dir"] = st, dirn
    # Classic pivots from previous day's daily bar
    p = (daily.High + daily.Low + daily.Close) / 3
    piv = pd.DataFrame({"R1": 2 * p - daily.Low, "S1": 2 * p - daily.High}).shift(1)
    x = x.join(piv, on="date")
    return x


def make_yt(mirror=False, last_entry=None, daily_trend=False, bar_min=5, vix_max=None, vix_min=None):
    """vix_max: skip new entries when the previous day's India VIX is above this.
    last_entry: 'HH:MM' latest bar-close time for new entries (None = engine default).
    daily_trend: calls only if daily close > EMA20 > EMA50 (puts mirror)."""
    le = None if last_entry is None else tuple(map(int, last_entry.split(":")))

    def f(ctx, i):
        b = ctx["bars"].iloc[i]
        if np.isnan(b.rsi) or np.isnan(b.bbu) or np.isnan(b.R1):
            return None
        st = ctx["state"]
        if daily_trend and "t" not in st:
            c = ctx["daily"].Close
            e20, e50 = c.ewm(span=20).mean().iloc[-1], c.ewm(span=50).mean().iloc[-1]
            st["t"] = 1 if c.iloc[-1] > e20 > e50 else -1 if c.iloc[-1] < e20 < e50 else 0
        tclose = ctx["bars"].index[i] + pd.Timedelta(minutes=bar_min)
        late = le is not None and (tclose.hour, tclose.minute) > le
        if vix_max is not None and ctx["vol"] * 100 > vix_max:
            late = True
        if vix_min is not None and ctx["vol"] * 100 < vix_min:
            late = True
        if not late:
            if b.st_dir == 1 and b.rsi > 70 and b.Close > b.R1 and b.Close > b.bbu and (not daily_trend or st["t"] == 1):
                return "C"
            if mirror and b.st_dir == -1 and b.rsi < 30 and b.Close < b.S1 and b.Close < b.bbl and (not daily_trend or st["t"] == -1):
                return "P"
        # exit signal: supertrend flips against the open side (engine only uses EXIT when a position is open)
        return "EXIT_C" if b.st_dir == -1 else ("EXIT_P" if b.st_dir == 1 else None)
    return f

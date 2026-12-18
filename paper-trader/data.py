"""Free market data from Yahoo Finance (Nifty 50 ^NSEI, India VIX ^INDIAVIX)."""
import pandas as pd
import yfinance as yf


def _clean(d):
    if isinstance(d.columns, pd.MultiIndex):
        d.columns = [c[0] for c in d.columns]
    return d


def hourly(period="60d"):
    return intraday("1h", period)


def intraday(interval="1h", period="60d"):
    d = _clean(yf.download("^NSEI", period=period, interval=interval, progress=False, auto_adjust=False))
    idx = pd.to_datetime(d.index)
    idx = idx.tz_convert("Asia/Kolkata") if idx.tz is not None else idx.tz_localize("Asia/Kolkata")
    d.index = idx.tz_localize(None)
    return d


def daily(ticker="^NSEI", period="2y"):
    d = _clean(yf.download(ticker, period=period, interval="1d", progress=False, auto_adjust=False))
    d.index = pd.to_datetime(d.index).tz_localize(None).normalize()
    return d.dropna(subset=["Close"])   # Yahoo sometimes publishes a blank row (seen for India VIX, 17 Dec 2026)

"""Build a compact real-option-price table from the free Hugging Face dataset thetrademarkk/india-index-options-1m
(CC-BY-NC 4.0, educational use): for each trading day keep only the NEAREST expiry, strikes within +-3% of the
day's open, resampled to 5-minute OHLC (bars labelled by their start, like our spot data).
    python build_chain.py <dataset dir> <SYMBOL> <out parquet>
"""
import glob, os, sys
import pandas as pd

src, sym, out = sys.argv[1], sys.argv[2], sys.argv[3]
BAND = float(sys.argv[4]) if len(sys.argv) > 4 else 0.03   # strikes kept: within BAND of the day open
spot = pd.read_parquet(os.path.join(src, "index", f"{sym}.parquet"))
spot["ts"] = pd.to_datetime(spot.timestamp).dt.tz_convert("Asia/Kolkata").dt.tz_localize(None)
day_open = spot.groupby(spot.ts.dt.normalize()).open.first()

files = sorted(glob.glob(os.path.join(src, "options", sym, "*.parquet")))
expiries = sorted(pd.Timestamp(os.path.basename(f)[:10]) for f in files)
parts = []
for f in files:
    exp = pd.Timestamp(os.path.basename(f)[:10])
    x = pd.read_parquet(f, columns=["timestamp", "open", "high", "low", "close", "volume", "strike", "option_type", "trading_day"])
    x["ts"] = pd.to_datetime(x.timestamp).dt.tz_convert("Asia/Kolkata").dt.tz_localize(None)
    x["day"] = x.ts.dt.normalize()
    # keep the days on which this is the nearest listed expiry
    prev = max([e for e in expiries if e < exp], default=pd.Timestamp("1990-01-01"))
    x = x[(x.day > prev) & (x.day <= exp)]
    if x.empty:
        continue
    o = x.day.map(day_open)
    x = x[(x.strike - o).abs() <= BAND * o]
    x = x.set_index("ts")
    g = x.groupby(["day", "strike", "option_type"])
    bars = g.resample("5min").agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"}).dropna(subset=["close"])
    bars = bars.reset_index().drop(columns=["day"]).rename(columns={"option_type": "cp"})
    bars["exp"] = exp
    parts.append(bars)
    print(exp.date(), len(bars), flush=True)
chain = pd.concat(parts, ignore_index=True)
chain["cp"] = chain.cp.str[0]
chain = chain[(chain.ts.dt.hour * 60 + chain.ts.dt.minute).between(9 * 60 + 15, 15 * 60 + 25)]
chain.to_parquet(out, index=False)
print("rows", len(chain), "days", chain.ts.dt.normalize().nunique())

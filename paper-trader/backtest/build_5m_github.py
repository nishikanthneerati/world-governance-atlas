"""Build 5-minute Nifty bars (09:15-15:25 IST) from technovusin/nifty50-historical-data 1-minute files.
Usage: python3 build_5m_github.py <path to repo's 1min folder> <out csv in data/>"""
import sys, glob, os, pandas as pd
src, out = sys.argv[1], sys.argv[2]
fs = sorted(glob.glob(os.path.join(src, "202[1-6]", "*.csv")))
x = pd.concat([pd.read_csv(f, usecols=["Timestamp", "Open", "High", "Low", "Close"]) for f in fs])
x.index = pd.to_datetime(x.pop("Timestamp")); x = x[~x.index.duplicated()].sort_index()
x = x.between_time("09:15", "15:29")
r = x.resample("5min", label="left", closed="left").agg(dict(Open="first", High="max", Low="min", Close="last")).dropna()
r = r.between_time("09:15", "15:25")
r.index = r.index.tz_localize("Asia/Kolkata"); r.index.name = "Datetime"
r.to_csv(os.path.join("data", out))
print(len(fs), "files |", r.index.min(), "->", r.index.max(), "|", len(r), "bars |", r.index.normalize().nunique(), "days")

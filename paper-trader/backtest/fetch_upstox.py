"""Download Nifty 50 5-minute candles from Upstox's public historical-candle API (no login)."""
import json, time, sys, urllib.request
import pandas as pd

KEY = "NSE_INDEX%7CNifty%2050"


def month_chunks(start, end):
    s = pd.Timestamp(start)
    while s <= pd.Timestamp(end):
        e = min(s + pd.offsets.MonthEnd(0), pd.Timestamp(end))
        yield s, e
        s = e + pd.Timedelta(days=1)


def fetch(start, end, minutes=5):
    rows = []
    for s, e in month_chunks(start, end):
        url = f"https://api.upstox.com/v3/historical-candle/{KEY}/minutes/{minutes}/{e.date()}/{s.date()}"
        for attempt in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"Accept": "application/json"}), timeout=60) as r:
                    data = json.load(r)["data"]["candles"]
                break
            except Exception as ex:  # retry with backoff
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
        rows += data
        print(s.date(), e.date(), len(data), file=sys.stderr)
        time.sleep(0.5)
    df = pd.DataFrame(rows, columns=["Datetime", "Open", "High", "Low", "Close", "Volume", "OI"])
    df["Datetime"] = pd.to_datetime(df.Datetime)
    df = df.drop_duplicates("Datetime").sort_values("Datetime").set_index("Datetime")
    t = df.index.tz_convert("Asia/Kolkata")
    keep = (t.hour * 60 + t.minute >= 9 * 60 + 15) & (t.hour * 60 + t.minute <= 15 * 60 + 25)  # drop post-close 15:30+ bars
    return df[keep]


if __name__ == "__main__":
    out = fetch(sys.argv[1], sys.argv[2])
    out.to_csv(sys.argv[3])
    print(len(out), out.index.min(), out.index.max())

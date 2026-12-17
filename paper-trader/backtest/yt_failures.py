"""Where does the 'Simple Trade' system lose? Baseline rules (calls only), Rs50,000, full costs.
Usage: python3 yt_failures.py <intraday csv> <bar minutes> <start> <end>"""
import sys, pandas as pd, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 200)
fn, bm, a, b = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday(fn), d)
cfg = E.Cfg(capital=50000, lot_capital=50000, stop=0.999, target=None, max_trades=20, day_loss=99,
            prem_pct=0.01, last_entry="15:00", trade_expiry_day=True)
tr, dl = E.run(Y.make_yt(bar_min=bm), x, d, v, a, b, cfg, bar_min=bm)
print(E.stats(tr, dl, 50000))
cal = E.Calendar(sorted(x.date.unique()))
day = pd.to_datetime(tr.day)
dc = d.Close; e20 = dc.ewm(span=20).mean(); e50 = dc.ewm(span=50).mean()
prev = lambda s, t: s[s.index < t].iloc[-1]
tr["expiry_day"] = [cal.is_expiry(t) for t in day]
tr["vix"] = [round(prev(v, t)) for t in day]
tr["daily_trend_up"] = [prev(dc, t) > prev(e20, t) > prev(e50, t) for t in day]
tr["entry_hour"] = tr.t_in.str[:2]
tr["win"] = tr.pnl > 0
tr["vix_band"] = pd.cut(tr.vix, [0, 13, 16, 20, 99], labels=["<13", "13-16", "16-20", ">20"])
# how much of the move did the trade give back? best price seen vs exit isn't stored; use exit reason
for col in ["expiry_day", "daily_trend_up", "entry_hour", "vix_band", "why"]:
    g = tr.groupby(col, observed=True).agg(trades=("pnl", "size"), win_pct=("win", "mean"), net=("pnl", "sum"),
                                           avg=("pnl", "mean"))
    g["win_pct"] = (g.win_pct * 100).round(0); g[["net", "avg"]] = g[["net", "avg"]].round(0)
    print(f"\n--- by {col} ---\n{g}")
big = tr.nsmallest(8, "pnl")[["day", "t_in", "t_out", "why", "pts", "pnl", "vix", "expiry_day", "daily_trend_up"]]
print("\n--- 8 worst trades ---\n", big.to_string(index=False))
print("\nlargest win/loss:", tr.pnl.max(), tr.pnl.min(), "| avg win", round(tr[tr.win].pnl.mean()), "avg loss", round(tr[~tr.win].pnl.mean()))

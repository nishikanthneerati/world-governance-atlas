"""Build the trading desk's data: winners (backtested on REAL option prices, ₹1 lakh each), the graveyard (what did
not work, kept as lessons), research findings and the marketplace survey. Also writes ../desk_winners.json, the list
the live paper desk (live_desk.py) trades every day.
    python desk_data.py <out data.json>
A strategy is a WINNER when, with ₹1 lakh behind it and no compounding:
  - the account was never wiped out,
  - it made money over the whole period (Jun 2021 - Jul 2026),
  - it made money on 2021-23 (train) AND at least 5% a year on 2024-26 (test: years a tweak could not have seen).
"""
import json, os, sys
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CAP = 100_000
TRAIN_END = pd.Timestamp("2023-12-31")
TEST_MIN = 5.0
out_fn = sys.argv[1]

src = []
for tag, kind_src in (("real", "intraday"), ("positional", "positional")):
    meta = {r["name"]: r for r in json.load(open(f"{HERE}/results/lab_{tag}.json"))["rows"]}
    st = json.load(open(f"{HERE}/results/lab_{tag}.json"))
    days = pd.read_csv(f"{HERE}/results/lab_days_{tag}.csv", parse_dates=["day"])
    src.append((kind_src, meta, days, pd.Timestamp(st["start"]), pd.Timestamp(st["end"])))

rows = []
for kind_src, meta, days, start, end in src:
    yrs = (end - start).days / 365.25
    ytr, yte = (TRAIN_END - start).days / 365.25, (end - TRAIN_END).days / 365.25
    for name, x in days.groupby("name"):
        x = x.sort_values("day")
        if name not in meta or len(x) < 20:
            continue
        m = meta[name]
        eq = CAP * (1 + x.ret.cumsum().values)
        blown = None
        if (eq <= 0).any():
            k = int(np.argmax(eq <= 0)); blown = str(x.day.iloc[k].date()); eq = np.r_[eq[:k], np.zeros(len(eq) - k)]
        peak = np.maximum.accumulate(np.r_[CAP, eq])[1:]
        dd = float(((eq - peak) / np.where(peak > 0, peak, 1)).min() * 100)
        step = max(1, len(eq) // 100)
        curve = [[str(pd.Timestamp(d).date()), round(float(v))] for d, v in zip(x.day.values[::step], eq[::step])]
        curve.append([str(x.day.iloc[-1].date()), round(float(eq[-1]))])
        tr = x[x.day <= TRAIN_END].ret.sum() * 100 / ytr
        te = x[x.day > TRAIN_END].ret.sum() * 100 / yte
        per_year = x.ret.sum() * 100 / yrs
        yr = x.assign(y=x.day.dt.year).groupby("y").ret.sum().mul(100).round(1)
        mo = x.assign(m=x.day.dt.strftime("%Y-%m")).groupby("m").ret.sum().mul(100).round(1)
        gp, gl = x.pnl_lot[x.pnl_lot > 0].sum(), -x.pnl_lot[x.pnl_lot < 0].sum()
        win = bool(blown is None and per_year > 0 and tr > 0 and te >= TEST_MIN)
        why = None
        if not win:
            why = ("Wiped out" if blown else "Lost money" if per_year <= 0 else
                   "Lost in 2021-23" if tr <= 0 else "Faded in 2024-26")
        rows.append(dict(name=name, src=kind_src, grp=m["grp"], kind=m["kind"], trades=int(x.n.sum()),
                         per_year=round(per_year, 1), end=round(float(eq[-1])), blown=blown, maxdd=round(max(dd, -100), 1),
                         train=round(tr, 1), test=round(te, 1), win=round((x.pnl_lot > 0).mean() * 100, 1),
                         pf=round(gp / gl, 2) if gl else None, worst=round(x.ret.min() * CAP), best=round(x.ret.max() * CAP),
                         cap_lot=round(float(x.cap_lot.iloc[-1])), fits=bool(x.cap_lot.iloc[-1] <= CAP * 1.05),
                         by_year=yr.to_dict(), by_month=mo.to_dict(), curve=curve, winner=win, why=why))

ST = "Supertrend(10,3) up, RSI(14) above 70, close above pivot R1 and above the upper Bollinger band (20,2) on 5-minute Nifty: buy the ATM call. The mirror (Supertrend down, RSI below 30, below S1 and the lower band): buy the ATM put. Exit when Supertrend flips"
RULES = {
    "BTST: buy ATM in direction of a strong close": "At 15:15: if Nifty is above its open and in the top quarter of the day's range, buy the ATM call; if below the open and in the bottom quarter, buy the ATM put. Sell at 9:20 next morning. Not traded on expiry day, and never held across an expiry.",
    "Simple Trade c+p, 30% SL": ST + ", or at a 30% loss on the option.",
    "Simple Trade c+p, max 3 trades/day": ST + ". At most 3 trades a day.",
    "Simple Trade, calls + puts": ST + ".",
    "Simple Trade c+p, skip expiry day": ST + ". No trades on expiry day.",
    "Weekly short strangle 2%, hold to expiry, no SL": "First session of each weekly cycle, 9:20: sell a call 2% above and a put 2% below spot on the new weekly expiry. Hold both to 15:15 on expiry day. No stop-loss.",
    "Weekly short strangle 1%, hold to expiry, 50% SL/leg": "First session of each weekly cycle, 9:20: sell a call and a put 1% out of the money. Buy back a leg if it rises 50% above its sale price; hold the rest to 15:15 on expiry day.",
    "Expiry straddle, 40% SL": "Expiry day only, 9:20: sell the ATM call and put. Buy back a leg if it rises 40%; exit everything at 15:15.",
    "Strangle 1% from 1 day before expiry, 50% SL/leg": "15:15 the day before expiry: sell a call and a put 1% out of the money. Buy back a leg if it rises 50%; exit at 15:15 on expiry day.",
    "9:20 straddle, expiry day only": "Expiry day only, 9:20: sell the ATM call and put. Buy back a leg if it rises 25%; exit at 15:15.",
    "Expiry straddle, VIX > 13 only": "Expiry day, and only if yesterday's India VIX was above 13: sell the ATM straddle at 9:20, 25% stop per leg, exit 15:15.",
    "Expiry straddle + 3% wings (fits Rs1L)": "Expiry day, 9:20: sell the ATM call and put and buy a call and a put 3% away as insurance. 25% stop on each sold leg; exit 15:15. One lot fits in Rs1 lakh.",
    "Weekly iron condor 1.5% / 3%, 50% combined SL": "First session of each weekly cycle, 9:20: sell a call and a put 1.5% out of the money and buy wings 3% out. Close everything if the loss reaches 50% of the credit; otherwise hold to expiry.",
}
winners, seen = [], set()
for r in sorted([r for r in rows if r["winner"]], key=lambda r: -r["test"]):
    key = (r["per_year"], r["maxdd"])   # same results (e.g. a trade cap that almost never binds): keep one
    if key in seen: continue
    seen.add(key); r["rule"] = RULES.get(r["name"], ""); winners.append(r)
grave = sorted([r for r in rows if not r["winner"]], key=lambda r: -r["per_year"])
for r in grave:      # the graveyard keeps the numbers, not the charts
    for k in ("curve", "by_month"):
        r.pop(k)

json.dump([dict(name=r["name"], src=r["src"], grp=r["grp"], kind=r["kind"],
                bt=dict(per_year=r["per_year"], test=r["test"], maxdd=r["maxdd"], win=r["win"], end=r["end"]))
           for r in winners], open(f"{ROOT}/desk_winners.json", "w"), indent=1)

R = {r["name"]: r for r in rows}
g = lambda n, k="per_year": R[n][k] if n in R else float("nan")
old = json.load(open(f"{ROOT}/strategy_lab/data.json"))
lessons = [l for l in old["lessons"]]
lessons += [
    ("Hold the short strangle to expiry; don't trade it intraday",
     f"Selling a 2% OTM strangle when the weekly cycle opens and holding it to expiry made {g('Weekly short strangle 2%, hold to expiry, no SL'):+.0f}% a year "
     f"({g('Weekly short strangle 2%, hold to expiry, no SL','train'):+.0f}% on 2021-23, {g('Weekly short strangle 2%, hold to expiry, no SL','test'):+.0f}% on 2024-26), "
     f"with a worst drawdown of {g('Weekly short strangle 2%, hold to expiry, no SL','maxdd'):.0f}%. The daily 9:20 straddle lost in every stop-loss setting. "
     "The academic finding (sellers are paid for overnight risk) shows up in real Nifty prices."),
    ("Selling only overnight does not pay after costs",
     f"Sell at 15:15, buy back at 9:20: the straddle returned {g('Overnight short straddle (15:15 to 9:20)'):+.0f}% a year and the 1% strangle "
     f"{g('Overnight short strangle 1% (15:15 to 9:20)'):+.0f}%. The premium is real, but a round trip every night costs more than one night of it. "
     "This matches the published Nifty study."),
    ("The weekend theta trade is a myth on Nifty",
     f"Short straddle Friday 15:15 to Monday 9:20: {g('Weekend theta: short straddle Fri 15:15 to Mon 9:20'):+.0f}% a year. "
     "Friday's price already allows for the weekend."),
    ("Wide stops, or none, for positional sellers",
     f"Weekly 1% put-write held to expiry made {g('Weekly put-write 1% OTM, hold to expiry (CBOE PUT idea)'):+.0f}% a year; the same trade with a 100% stop made "
     f"{g('Weekly put-write 1% OTM, 100% SL'):+.0f}%. Tight stops on multi-day shorts turn normal noise into realised losses."),
    ("Four legs kill you at every horizon",
     f"Iron flies lost overnight ({g('Overnight iron fly 2% wings'):+.0f}% a year), over weekends ({g('Weekend theta: iron fly 3% wings Fri to Mon'):+.0f}%) "
     f"and held for the week ({g('Weekly iron fly 3% wings, hold to expiry'):+.0f}%). Wings cost premium plus spread on every leg."),
    ("Strong close, then follow it overnight",
     f"Buying an ATM option at 15:15 in the direction of a close near the day's high or low, and selling at 9:20, made "
     f"{g('BTST: buy ATM in direction of a strong close'):+.0f}% a year, positive in every year. Blindly buying a call overnight lost "
     f"{g('Overnight drift: buy ATM call 15:15, sell 9:20'):+.0f}%. The edge is the overnight gap that follows a strong close; "
     "most of the profit came from a handful of big gap days, so expect long dull stretches."),
    ("US intraday momentum does not survive Nifty option costs",
     f"First half-hour predicts the last half-hour (Gao et al. 2018) lost {g('Intraday momentum: first 30 min sets last 30 min'):+.0f}% a year bought with ATM options. "
     "A 30-minute hold pays the full spread and costs for a small move."),
]

research = [
    dict(t="Option sellers are paid mainly for overnight risk, in Nifty itself", g="A",
         src="Bhat, Pandey & Nageswara Rao, Journal of Futures Markets 2024 (Nifty 2017-20); Muravyev & Ni, JFE 2020 (S&P 500)",
         url="https://ideas.repec.org/a/wly/jfutmk/v44y2024i8p1320-1337.html",
         tested=["Weekly short strangle 2%, hold to expiry, no SL", "Overnight short straddle (15:15 to 9:20)"]),
    dict(t="Option returns are low over weekends", g="A", src="Jones & Shemesh, Journal of Finance 2018 (US)",
         url="https://ideas.repec.org/a/bla/jfinan/v73y2018i2p861-900.html",
         tested=["Weekend theta: short straddle Fri 15:15 to Mon 9:20"]),
    dict(t="Systematic put-writing (CBOE PUT index) has a better Sharpe than the index", g="B",
         src="Wilshire 2016, Bondarenko 2019 (CBOE-funded); CXO Advisory independent check",
         url="https://www.cxoadvisory.com/equity-options/performance-of-cboe-putwrite-indexes",
         tested=["Weekly put-write 1% OTM, hold to expiry (CBOE PUT idea)", "Weekly put-write 1% OTM, 100% SL"]),
    dict(t="Intraday momentum: the first half-hour predicts the last half-hour", g="A",
         src="Gao, Han, Li & Zhou, JFE 2018 (SPY 1993-2013)", url="https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414",
         tested=["Intraday momentum: first 30 min sets last 30 min", "Intraday momentum, only if first 30 min moved > 0.5%"]),
    dict(t="Nifty's gains come overnight, not intraday", g="B", src="arXiv 2010.01727 (21 indices, 1990-2020)",
         url="https://arxiv.org/pdf/2010.01727.pdf",
         tested=["Overnight drift: buy ATM call 15:15, sell 9:20", "BTST call when close is above yesterday's high",
                 "BTST: buy ATM in direction of a strong close"]),
    dict(t="Sell volatility only when implied is above realised (variance risk premium timing)", g="B",
         src="QuantConnect dual-VIX study; NY Fed SR867", url="https://www.quantconnect.com/research/21143/harvesting-the-volatility-risk-premium-with-a-dual-vix-signal/",
         tested=["VRP-timed weekly strangle 1.5% (VIX > realised + 2)", "VRP-timed weekly straddle, 30% SL/leg"]),
    dict(t="Connors RSI(2) dip buying above the 200-day average", g="C", src="StockCharts ChartSchool; mixed replications",
         url="https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2",
         tested=["Connors RSI(2) dip: bull put spread, 3 sessions"]),
    dict(t="0DTE iron fly with a small profit target", g="B", src="Option Alpha user data (SPY, only 65 trades)",
         url="https://optionalpha.com/blog/0dte-options-strategy-performance",
         tested=["Expiry-day iron fly 1% wings, 25% target / 50% stop", "Expiry-day iron fly 2% wings, 20% target / 30% stop"]),
    dict(t="The 9:20 straddle's profit sits in a few days and has decayed with crowding", g="C",
         src="TradingQnA analysis of ~1,300 trades; Groww, Marketcalls", url="https://tradingqna.com/t/detailed-analysis-of-920-short-straddle-strategy-is-it-stopped-working/130677",
         tested=["9:20 short straddle, 25% SL per leg", "9:20 straddle, expiry day only"]),
    dict(t="93% of individual F&O traders lost money in FY22-24; algorithmic firms took the profits", g="B",
         src="SEBI study, Sept 2024 (and July 2025: 91% in FY25)",
         url="https://www.sebi.gov.in/media-and-notifications/press-releases/sep-2024/updated-sebi-study-reveals-93-of-individual-traders-incurred-losses-in-equity-fando-between-fy22-and-fy24-aggregate-losses-exceed-1-8-lakh-crores-over-three-years_86906.html",
         tested=[]),
]
for r in research:
    r["results"] = [dict(name=n, per_year=g(n), test=g(n, "test"), winner=R[n]["winner"]) for n in r["tested"] if n in R]
not_found = ["Streak's built-in strategies and their deployment counts are not public (Streak is free for Zerodha users since Jan 2024).",
             "No published rules from Shankar Nath; Power of Stocks (Subasish Pani) publishes only the 5-EMA setup.",
             "Elliott-wave counting has no peer-reviewed, out-of-sample support, and wave counts are not mechanical, so there is nothing fixed to backtest."]

port_end = sum(r["end"] for r in winners)
out = dict(start="2021-06-01", end="2026-07-31", winners=winners, graveyard=grave, lessons=lessons, research=research,
           not_found=not_found, landscape=old["landscape"],
           totals=dict(tested=len(rows), winners=len(winners), wiped=sum(r["blown"] is not None for r in rows),
                       losers=sum(r["per_year"] <= 0 for r in rows), port_start=CAP * len(winners), port_end=port_end))
json.dump(out, open(out_fn, "w"), separators=(",", ":"), default=str)
print(out["totals"])
for r in winners:
    print(f"  {r['name'][:58]:58s} {r['per_year']:+6.1f}%/yr  train {r['train']:+6.1f} test {r['test']:+6.1f}  dd {r['maxdd']:6.1f}  cap/lot {r['cap_lot']:,}")

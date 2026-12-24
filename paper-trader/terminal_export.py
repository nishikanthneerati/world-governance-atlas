"""Export the paper-trading state to the CSV files the Trading terminal dashboard reads.

    python terminal_export.py OUT_DIR            # trades, positions, strategies, market, candles
    python terminal_export.py OUT_DIR --no-bars  # skip the Yahoo download (market, candles)

trades.csv     every closed paper trade (scanner, strategy desk, Account 3)
positions.csv  every open paper position with its live mark and P&L
strategies.csv the 50 desk strategies: paper equity and 5-year backtest stats
market.csv     last price and change for the scanner's 12 instruments
candles.csv    5-minute bars for the last 3 trading days
"""
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
IST = timezone(timedelta(hours=5, minutes=30))
SCRATCH_LOG = os.environ.get("WATCH_LOG", "")


def p(name):
    return os.path.join(HERE, name)


def leg(cp, k):
    return f"{int(float(k))} {cp}E"


def scanner_rows(state):
    book = pd.read_csv(p("scan_trades.csv")) if os.path.exists(p("scan_trades.csv")) else pd.DataFrame()
    today = pd.DataFrame(state.get("today", []))
    closed = pd.concat([book, today[today.t_out != "close"]] if len(today) else [book], ignore_index=True)
    if len(closed):
        closed = closed.drop_duplicates(subset=["name", "day", "t_in"], keep="last")
    out = [dict(book="Scanner", name=r["name"], group="Intraday option buying", leg=leg(r["cp"], r["K"]),
                entry_day=r["day"], exit_day=r["day"], t_in=r["t_in"], t_out=r["t_out"], entry=r["entry"],
                exit=r["exit"], why=r["why"], pnl=round(float(r["pnl"])), reason=why_scanner(r["cp"], r["why"]))
           for _, r in closed.iterrows()]
    opened = [dict(book="Scanner", name=r["name"], underlying=r["name"], leg=leg(r["cp"], r["K"]),
                   entry_day=r["day"], t_in=r["t_in"], entry=r["entry"], now=r["exit"], spot=round(float(r["S"]), 2),
                   pnl=round(float(r["pnl"])), detail=f"Buy 1 lot {leg(r['cp'], r['K'])}",
                   reason=why_scanner(r["cp"]))
              for r in state.get("today", []) if r.get("t_out") == "close"]
    return out, opened


def desk_rows(desk, winners):
    grp = {w["name"]: w for w in winners}

    def why(n):
        w = grp.get(n, {})
        b = w.get("bt", {})
        return (f"Rule-based entry: '{n}'. Idea from {w.get('source') or w.get('src') or 'our lab'}. "
                f"Picked because the 5-year backtest on real option prices made {b.get('per_year', '?')}%/yr "
                f"({b.get('test', '?')}%/yr in 2024-26 out-of-sample), never wiped out, max drawdown {b.get('maxdd', '?')}%.")
    led = pd.read_csv(p("desk_ledger.csv"))
    out = [dict(book="Strategy desk", name=r["name"], group=grp.get(r["name"], {}).get("grp", ""), leg="",
                entry_day=r["entry_day"], exit_day=r["exit_day"], t_in="", t_out="", entry="", exit="",
                why="rule", pnl=round(float(r["ret"]) * desk.get("capital", 100000)), reason=why(r["name"]))
           for _, r in led.iterrows()]
    opened = []
    for s in desk["strategies"]:
        for o in s["open"]:
            legs = o.get("legs") or []   # intraday Simple Trade rows carry no legs
            txt = " / ".join(f"{'Sell' if g['side'] < 0 else 'Buy'}{' ' + str(abs(g['side'])) + 'x' if abs(g['side']) > 1 else ''}"
                             f" {leg(g['cp'], g['K'])}" for g in legs)
            txt = txt or "Intraday option buy (Simple Trade rules)"
            net_in = -sum(g["side"] * g["entry"] for g in legs)
            net_now = -sum(g["side"] * g["now"] for g in legs)
            t = f"{int(o['entry_t']) // 100:02d}:{int(o['entry_t']) % 100:02d}" if o.get("entry_t") else ""
            opened.append(dict(book="Strategy desk", name=s["name"], underlying="NIFTY", leg=txt,
                               strikes=" ".join(f"{'S' if g['side'] < 0 else 'B'}{int(g['K'])}{g['cp']}" for g in legs), entry_day=o["entry_day"],
                               t_in=t, entry=round(net_in, 2), now=round(net_now, 2), spot=desk.get("spot", ""),
                               pnl=round(float(o["pnl"])),
                               detail="Net credit (₹/unit) at entry vs now" if net_in > 0 else "Net debit (₹/unit) at entry vs now",
                               reason=why(s["name"])))
    strat = [dict(name=s["name"], group=grp.get(s["name"], {}).get("grp", ""), kind=grp.get(s["name"], {}).get("kind", ""),
                  trades=s["trades"], wins=s["wins"], open=len(s["open"]), equity=s["equity"], pnl=s["equity"] - desk.get("capital", 100000),
                  open_pnl=sum(round(float(o["pnl"])) for o in s["open"]),
                  bt_per_year=grp.get(s["name"], {}).get("bt", {}).get("per_year", ""),
                  bt_test=grp.get(s["name"], {}).get("bt", {}).get("test", ""),
                  bt_maxdd=grp.get(s["name"], {}).get("bt", {}).get("maxdd", ""),
                  bt_win=grp.get(s["name"], {}).get("bt", {}).get("win", "")) for s in desk["strategies"]]
    return out, opened, strat


def account3_rows():
    out, opened = [], []
    if os.path.exists(p("ytm_trades.csv")):
        for _, r in pd.read_csv(p("ytm_trades.csv")).iterrows():
            out.append(dict(book="Account 3", name="NIFTY", group="Simple Trade mirror (puts)", leg=leg(r["cp"], r["K"]),
                            entry_day=r["day"], exit_day=r["day"], t_in=r["t_in"], t_out=r["t_out"], entry=r["entry"],
                            exit=r["exit"], why=r["why"], pnl=round(float(r["pnl"])), reason="Account 3 (Simple Trade mirror): " + why_scanner(r["cp"], r["why"])))
    if SCRATCH_LOG and os.path.exists(SCRATCH_LOG):
        lines = [l for l in open(SCRATCH_LOG).read().splitlines() if "|" in l]
        if lines and "no open position" not in lines[-1]:
            last = lines[-1]
            m = re.search(r"(\d+)\s*([CP])E.*?@\s*([\d.]+).*?now\s*([\d.]+)", last)
            pnl = re.search(r"open P&L Rs([+-][\d,]+)", last) or re.search(r"day P&L Rs([+-][\d,]+)", last)
            opened.append(dict(book="Account 3", name="NIFTY", underlying="NIFTY",
                               leg=leg(m.group(2), m.group(1)) if m else "", entry_day=datetime.now(IST).date().isoformat(),
                               t_in="", entry=float(m.group(3)) if m else "", now=float(m.group(4)) if m else "", spot="",
                               pnl=int(pnl.group(1).replace(",", "")) if pnl else 0, detail=last.split("|", 1)[-1].strip(),
                               reason="Account 3 (Simple Trade mirror): " + why_scanner(m.group(2) if m else "P")))
    return out, opened


CALL_RULES = ["Supertrend up", "RSI above 70", "Close above pivot R1", "Close above upper Bollinger"]
PUT_RULES = ["Supertrend down", "RSI below 30", "Close below pivot S1", "Close below lower Bollinger"]


def scan_rows(state):
    """The scanner's latest check of each instrument: the 4 call and 4 put conditions and how close each side is."""
    out = []
    for i in state.get("instruments", []):
        c, pt = i.get("call", [False] * 4), i.get("put", [False] * 4)
        nc, npt = sum(c), sum(pt)
        if nc == 4:
            status = "CALL signal: all 4 agree"
        elif npt == 4:
            status = "PUT signal: all 4 agree"
        else:
            side, met, rules = ("call", c, CALL_RULES) if nc >= npt else ("put", pt, PUT_RULES)
            missing = [r for r, ok in zip(rules, met) if not ok]
            status = f"{max(nc, npt)}/4 for a {side}; waiting on: " + ", ".join(missing)
        row = dict(name=i["name"], t=i.get("t", ""), close=i.get("close"), chg=i.get("chg"), st=i.get("st"),
                   st_line=i.get("st_line"), rsi=i.get("rsi"), R1=i.get("R1"), S1=i.get("S1"), bbu=i.get("bbu"),
                   bbl=i.get("bbl"), call_met=nc, put_met=npt, best=max(nc, npt), status=status)
        for k in range(4):
            row[f"call{k + 1}"] = int(bool(c[k]))
            row[f"put{k + 1}"] = int(bool(pt[k]))
        out.append(row)
    return out


def why_scanner(cp, why_exit=None):
    rules = CALL_RULES if cp == "C" else PUT_RULES
    s = f"Bought a {'call' if cp == 'C' else 'put'} because all 4 agreed on the entry bar: " + "; ".join(rules) + "."
    if why_exit:
        s += " Exit: " + {"signal": "Supertrend flipped against it.", "time": "15:15 square-off."}.get(why_exit, why_exit)
    else:
        s += " Exits when Supertrend flips or at 15:15."
    return s


def bars(out_dir):
    sys.path.insert(0, HERE)
    import live_scan as L
    import data as DATA
    C, M = [], []
    for ins in L.INSTR:
        d = L.intraday(ins["yf"])
        try:  # the scanner's own indicators, so the chart shows what it saw
            x = L.Y.add_indicators(d, DATA.daily(ins["yf"], period="1y"))
            for col in ["rsi", "bbu", "bbl", "st", "st_dir", "R1", "S1"]:
                d[col] = x[col]
        except Exception as e:  # keep the bars even if indicators fail
            print("indicators failed", ins["name"], e)
        days = sorted(d["date"].unique())
        if not days:
            continue
        last_day = days[-1]
        prev = d[d["date"] < last_day]["Close"]
        prev = float(prev.iloc[-1]) if len(prev) else float("nan")
        td = d[d["date"] == last_day]
        last = float(d["Close"].iloc[-1])
        M.append(dict(name=ins["name"], kind=ins["kind"], last=round(last, 2), prev_close=round(prev, 2),
                      chg_pct=round((last / prev - 1) * 100, 2), day_high=round(float(td.High.max()), 2),
                      day_low=round(float(td.Low.min()), 2), last_bar=td.index[-1].strftime("%H:%M"),
                      day=pd.Timestamp(last_day).date().isoformat()))
        for t, r in d[d["date"].isin(days[-3:])].iterrows():
            row = dict(name=ins["name"], t=t.strftime("%Y-%m-%d %H:%M"), o=round(r.Open, 2), h=round(r.High, 2),
                       l=round(r.Low, 2), c=round(r.Close, 2))
            for col in ["rsi", "bbu", "bbl", "st", "R1", "S1"]:
                if col in d and pd.notna(r.get(col)):
                    row[col] = round(float(r[col]), 2)
            if "st_dir" in d and pd.notna(r.get("st_dir")):
                row["st_dir"] = int(r["st_dir"])
            C.append(row)
    pd.DataFrame(C).to_csv(os.path.join(out_dir, "candles.csv"), index=False)
    pd.DataFrame(M).to_csv(os.path.join(out_dir, "market.csv"), index=False)


NEWS_QUERIES = [("Nifty 50", "NIFTY"), ("Sensex", "MARKET"), ("Bank Nifty", "BANKNIFTY"), ("RBI policy", "MACRO"),
                ("India stock market", "MARKET"), ("Reliance Industries", "RELIANCE"), ("HDFC Bank", "HDFCBANK"),
                ("ICICI Bank", "ICICIBANK"), ("Infosys", "INFY"), ("Tata Consultancy Services", "TCS"),
                ("State Bank of India", "SBIN"), ("Axis Bank", "AXISBANK"), ("Bharti Airtel", "BHARTIARTL"),
                ("Larsen & Toubro", "LT"), ("ITC Limited", "ITC")]


def news(out_dir, max_age_min=15):
    """Headlines from Yahoo Finance search (free); refreshed at most every 15 minutes."""
    path = os.path.join(out_dir, "news.csv")
    if os.path.exists(path) and (datetime.now().timestamp() - os.path.getmtime(path)) < max_age_min * 60:
        return
    from yfinance.data import YfData
    yd, rows, seen = YfData(), [], set()
    for q, tag in NEWS_QUERIES:
        try:
            j = yd.get("https://query1.finance.yahoo.com/v1/finance/search",
                       params={"q": q, "newsCount": 6, "quotesCount": 0}, timeout=20).json()
        except Exception as e:
            print("news failed", q, e)
            continue
        for n in j.get("news", []):
            key = n.get("uuid") or n.get("link")
            if not key or key in seen or not n.get("title"):
                continue
            seen.add(key)
            rows.append(dict(id=key[:40], ts=int(n.get("providerPublishTime") or 0), publisher=n.get("publisher", ""),
                             title=" ".join(str(n["title"]).split())[:240], link=n.get("link", ""), tag=tag))
    if rows:
        pd.DataFrame(rows).sort_values("ts", ascending=False).head(60).to_csv(path, index=False)


def main():
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    state = json.load(open(p("dash_state.json")))
    desk = json.load(open(p("desk_state.json")))
    winners = json.load(open(p("desk_winners.json")))
    s_closed, s_open = scanner_rows(state)
    d_closed, d_open, strat = desk_rows(desk, winners)
    a_closed, a_open = account3_rows()
    closed = sorted(s_closed + d_closed + a_closed, key=lambda r: (r["exit_day"], r["t_out"] or "99"))
    for i, r in enumerate(closed, 1):
        r["id"] = i
    cols = ["id", "book", "name", "group", "leg", "entry_day", "exit_day", "t_in", "t_out", "entry", "exit", "why", "pnl", "reason"]
    pd.DataFrame(closed)[cols].to_csv(os.path.join(out_dir, "trades.csv"), index=False)
    opened = s_open + a_open + d_open
    for i, r in enumerate(opened, 1):
        r["id"] = f"P{i}"
    pcols = ["id", "book", "name", "underlying", "leg", "entry_day", "t_in", "entry", "now", "spot", "pnl", "detail", "reason", "strikes"]
    pd.DataFrame(opened, columns=pcols).to_csv(os.path.join(out_dir, "positions.csv"), index=False)
    pd.DataFrame(scan_rows(state)).to_csv(os.path.join(out_dir, "scan.csv"), index=False)
    pd.DataFrame(strat).to_csv(os.path.join(out_dir, "strategies.csv"), index=False)
    if "--no-bars" not in sys.argv:
        bars(out_dir)
        news(out_dir)
    stamp = max(state.get("updated", ""), desk.get("updated", ""))
    print(f"exported {len(closed)} closed, {len(opened)} open, as of {stamp}")


if __name__ == "__main__":
    main()

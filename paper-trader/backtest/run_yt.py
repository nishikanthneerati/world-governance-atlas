import pandas as pd, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 250, "display.max_columns", 30)
d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
sets = {"5-min (18 Sep-16 Dec 2026)": ("nifty_5m.csv", 5, "2026-09-18"),
        "15-min (18 Sep-16 Dec 2026)": ("nifty_15m.csv", 15, "2026-09-18"),
        "1-hour (Mar 2024-Dec 2026)": ("nifty_1h_2y.csv", 60, "2024-03-15")}
rows = []
for name, (fn, bm, start) in sets.items():
    x = Y.add_indicators(E.load_intraday(fn), d)
    for side, mirror in [("calls only (as shown)", False), ("calls + mirrored puts", True)]:
        for exp_day in [True, False]:
            base = dict(stop=0.999, target=None, max_trades=20, day_loss=99, prem_pct=0.01,
                        last_entry="15:00", trade_expiry_day=exp_day)
            tr, dl = E.run(Y.make_yt(mirror), x, d, v, start, "2026-12-31", E.Cfg(one_lot=True, **base), bar_min=bm)
            s1 = E.stats(tr, dl, 50000)
            tr2, dl2 = E.run(Y.make_yt(mirror), x, d, v, start, "2026-12-31",
                             E.Cfg(capital=50000, lot_capital=50000, **base), bar_min=bm)
            s2 = E.stats(tr2, dl2, 50000)
            rows.append(dict(data=name, side=side, expiry_day=exp_day, trades=s1["trades"], per_day=s1["per_day"],
                             win=s1["win"], pf=s1["pf"], avg_pnl=round(tr.pnl.mean()) if len(tr) else 0,
                             net_1lot=s1.get("net_pnl", 0), charges=s1.get("charges", 0),
                             acct50k_end=s2["end"], acct50k_ret=s2["ret"], acct50k_dd=s2["maxdd"]))
            tag = f"{fn.split('.')[0]}_{'mirror' if mirror else 'calls'}_{'exp' if exp_day else 'noexp'}"
            tr.to_csv(f"results/yt_{tag}_1lot.csv", index=False)
out = pd.DataFrame(rows); out.to_csv("results/yt_summary.csv", index=False)
print(out.to_string(index=False))

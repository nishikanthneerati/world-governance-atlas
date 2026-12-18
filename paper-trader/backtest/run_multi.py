"""'Simple Trade' 5-min rules (calls only, and calls + mirrored puts) on several underlyings, same window and sizing.
Rs50,000 start, 1 lot per Rs1,00,000 (minimum 1). Option prices modelled (Black-Scholes), IV = prior-day India VIX x vol_mult.
Per-trade return on premium (pnl / premium paid) is reported too, as it does not depend on lot size."""
import sys, pandas as pd, engine2 as E, strategies_yt as Y
pd.set_option("display.width", 250, "display.max_columns", 30)
T = pd.Timestamp


def nifty_lot(e): return E._NIFTY_LOT(e)


def bank_lot(e):  # approximate NSE BankNifty lot history
    return 25 if e < T("2023-07-01") else 15 if e < T("2024-11-20") else 30 if e < T("2025-06-26") else 35 if e < T("2026-01-06") else 30


def bank_exp(d):  # weekly Thu -> weekly Wed (Sep 2023) -> monthly only (Nov 2024): last Thu, last Tue from Sep 2025
    if d < T("2023-09-01"): return d.weekday() == 3
    if d < T("2024-11-20"): return d.weekday() == 2
    return E.last_weekday_of_month(d, 3 if d < T("2025-09-01") else 1)


INSTR = {
    "NIFTY": dict(intra="nifty_5m_5y.csv", daily="nifty_1d_long.csv", step=50, vm=1.0, lot=None, exp=None),
    "BANKNIFTY": dict(intra="banknifty_5m_5y.csv", daily="banknifty_1d_long.csv", step=100, vm=1.2, lot=bank_lot, exp=bank_exp),
}
START, END = sys.argv[1] if len(sys.argv) > 1 else "2021-11-01", "2026-12-17"
v = E.load_daily("vix_1d_long.csv").Close
rows = []
for name, c in INSTR.items():
    E.set_instrument(c["step"], c["vm"], c["lot"], c["exp"])
    d = E.load_daily(c["daily"]); x = Y.add_indicators(E.load_intraday(c["intra"]), d)
    for side, mirror in [("calls only", False), ("calls + mirrored puts", True)]:
        cfg = E.Cfg(capital=50000, lot_capital=100000, stop=0.999, target=None, max_trades=20, day_loss=99,
                    prem_pct=0.01, last_entry="15:00", trade_expiry_day=True)
        tr, dl = E.run(Y.make_yt(mirror=mirror, bar_min=5), x, d, v, START, END, cfg, bar_min=5)
        tr.to_csv(f"results/multi_{name}_{'mirror' if mirror else 'calls'}_trades.csv", index=False)
        s = E.stats(tr, dl, 50000); yrs = (T(END) - T(START)).days / 365.25
        r = tr.pnl / (tr.entry * tr.lots * [E.lot_size(pd.Timestamp(dd)) for dd in tr.day])  # approx: lot at trade day
        tr["y"] = tr.day.astype(str).str[:4]; tr["ret_on_prem"] = r
        yearly = tr.groupby("y").ret_on_prem.mean().mul(100).round(1).to_dict()
        rows.append(dict(underlying=name, side=side, trades=s["trades"], win=s["win"], pf=s["pf"], end=round(s["end"]),
                         cagr=round(((s["end"] / 50000) ** (1 / yrs) - 1) * 100, 1), maxdd=s["maxdd"],
                         avg_ret_on_premium=round(r.mean() * 100, 1), by_year=yearly))
        print(rows[-1], flush=True)
E.set_instrument()
pd.DataFrame(rows).to_csv("results/multi_summary.csv", index=False)

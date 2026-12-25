"""Hedge / lock-profit variants of the Simple Trade (calls + mirrored puts) system, 5-min Nifty.
Same engine as live; only the open-position management changes. TRAIN 2022-24, TEST 2025-26."""
import sys, os, inspect, time
sys.path.insert(0, "/home/user/world-governance-atlas/paper-trader/backtest")
os.chdir("/home/user/world-governance-atlas/paper-trader/backtest")
import pandas as pd, engine2 as E, strategies_yt as Y
src = inspect.getsource(E.run)
HOOK_MANAGE = """                        if cfg.trail:"""
NEW_MANAGE = """                        if HEDGE["mode"] and not pos.get("hedged"):
                            pc = bs(b.Close, K, T_years(t_close, exp), vol, cp)
                            if pc >= pos["entry"] * (1 + HEDGE["at"]):
                                pos["hedged"] = True
                                if HEDGE["mode"] == "spread":
                                    stp = STRIKE_STEP[0]; a = round(b.Close / stp) * stp
                                    K2 = a + stp * HEDGE["k"] * (1 if cp == "C" else -1)
                                    pos["hK"] = K2; pos["hp"] = sell(bs(b.Close, K2, T_years(t_close, exp), vol, cp))
                                elif HEDGE["mode"] == "half":
                                    q = pos["qty"] * HEDGE.get("frac", 0.5); xp0 = sell(pc)
                                    p0 = (xp0 - pos["entry"]) * q - charges(pos["entry"], xp0, q)
                                    cap += p0; dpnl += p0; pos["qty"] -= q; pos["booked"] = p0
                                elif HEDGE["mode"] == "breakeven":
                                    pos["stop"] = max(pos["stop"], pos["entry"] * (1 + HEDGE.get("lock", 0.0)))
                        if cfg.trail:"""
assert HOOK_MANAGE in src
src = src.replace(HOOK_MANAGE, NEW_MANAGE, 1)
HOOK_PNL = """                    pnl = (xp - pos["entry"]) * pos["qty"] - ch
                    pts"""
NEW_PNL = """                    pnl = (xp - pos["entry"]) * pos["qty"] - ch
                    if pos.get("hK") is not None:
                        tt = t0 if why != "signal" else t_close
                        bb = buy(bs(Sx, pos["hK"], T_years(tt, exp), vol, cp))
                        hp = (pos["hp"] - bb) * pos["qty"] - charges(bb, pos["hp"], pos["qty"]); pnl += hp; ch += 0
                    pnl += pos.get("booked", 0.0); cap -= pos.get("booked", 0.0); dpnl -= pos.get("booked", 0.0)
                    pts"""
assert HOOK_PNL in src
src = src.replace(HOOK_PNL, NEW_PNL, 1)
HOOK_END = """            ch = charges(pos["entry"], xp, pos["qty"]); pnl = (xp - pos["entry"]) * pos["qty"] - ch"""
NEW_END = HOOK_END + """
            if pos.get("hK") is not None:
                bb = buy(bs(b.Close, pos["hK"], T_years(t, exp), vol, pos["cp"]))
                pnl += (pos["hp"] - bb) * pos["qty"] - charges(bb, pos["hp"], pos["qty"])
            pnl += pos.get("booked", 0.0); cap -= pos.get("booked", 0.0); dpnl -= pos.get("booked", 0.0)"""
assert HOOK_END in src
src = src.replace(HOOK_END, NEW_END, 1)
ns = dict(vars(E)); HEDGE = {"mode": None}; ns["HEDGE"] = HEDGE
exec(src, ns); run = ns["run"]

d = E.load_daily("nifty_1d_long.csv"); v = E.load_daily("vix_1d_long.csv").Close
x = Y.add_indicators(E.load_intraday("nifty_5m_5y.csv"), d, 10, 3.0)
TRAIN, TEST = ("2022-03-01", "2024-12-31"), ("2025-01-01", "2026-12-31")
VARS = {
 "current (no hedge)": {"mode": None},
 "spread at +50%, sell 2 strikes OTM": {"mode": "spread", "at": 0.5, "k": 2},
 "spread at +100%, sell 2 strikes OTM": {"mode": "spread", "at": 1.0, "k": 2},
 "spread at +100%, sell 4 strikes OTM": {"mode": "spread", "at": 1.0, "k": 4},
 "spread at +100%, sell ATM": {"mode": "spread", "at": 1.0, "k": 0},
 "book half at +50%": {"mode": "half", "at": 0.5},
 "book half at +100%": {"mode": "half", "at": 1.0},
 "book half at +200%": {"mode": "half", "at": 2.0},
 "stop to cost at +50%": {"mode": "breakeven", "at": 0.5},
 "stop to cost at +100%": {"mode": "breakeven", "at": 1.0},
 "lock +50% once at +100%": {"mode": "breakeven", "at": 1.0, "lock": 0.5},
}
rows, months = [], {}
for name, h in VARS.items():
    HEDGE.clear(); HEDGE.update(h)
    for pn, per in (("train", TRAIN), ("test", TEST)):
        cfg = E.Cfg(capital=50000, lot_capital=50000, stop=0.999, target=None, max_trades=20, day_loss=99,
                    prem_pct=0.01, last_entry="15:00", trade_expiry_day=True, slip_pct=0.005)
        tr, dl = run(Y.make_yt(mirror=True, bar_min=5), x, d, v, *per, cfg, bar_min=5)
        s = E.stats(tr, dl, 50000)
        rows.append(dict(rule=name, period=pn, trades=s["trades"], win=s["win"], pf=s["pf"], ret=s["ret"], maxdd=s["maxdd"], end=s["end"]))
        print(rows[-1], flush=True)
        if pn == "test":
            dl = dl.copy(); dl["m"] = pd.to_datetime(dl.day).dt.to_period("M")
            g = dl.groupby("m").agg(pnl=("pnl", "sum"), cap=("cap", "last")); g["start"] = g.cap - g.pnl
            months[name] = (100 * g.pnl / g.start).round(1)
df = pd.DataFrame(rows); df.to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/hedge.csv", index=False)
pd.DataFrame(months).to_csv("/tmp/claude-0/s/950069216651/scratchpad/exitlab/hedge_months.csv")
print(df.to_string(index=False)); print("DONE")

import os, sys
import pandas as pd
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from strategy import Params, bs, charges, decide_day, expiry_for, is_expiry_day  # noqa: E402

FX = os.path.join(os.path.dirname(__file__), "fixtures")


def _load(fn, hourly=False):
    d = pd.read_csv(os.path.join(FX, fn), index_col=0)
    idx = pd.to_datetime(d.index, utc=hourly)
    d.index = idx.tz_convert("Asia/Kolkata").tz_localize(None) if hourly else idx
    return d


def test_charges_round_trip_one_lot():
    # 65 qty bought at 100, sold at 110: brokerage 40, STT 7.15, txn ~4.78, GST ~8.06, stamp ~0.2
    c = charges(100, 110, 65)
    assert 59 < c < 61


def test_bs_put_call_parity():
    S, K, T, v = 25000, 25000, 5 / 365, 0.14
    c, p = bs(S, K, T, v, "C"), bs(S, K, T, v, "P")
    import math
    assert abs((c - p) - (S - K * math.exp(-0.065 * T))) < 1e-6


def test_expiry_is_tuesday_and_shifts_for_holiday():
    assert expiry_for("2026-12-17").date().isoformat() == "2026-12-22"  # Thu -> next Tue
    hol = frozenset({pd.Timestamp("2026-12-22")})
    assert expiry_for("2026-12-17", hol).date().isoformat() == "2026-12-21"
    assert is_expiry_day("2026-12-22") and not is_expiry_day("2026-12-21")
    assert is_expiry_day("2026-12-21", hol)


def test_replay_2026_matches_backtest_journal():
    h = _load("nifty_1h.csv", hourly=True)
    dly = _load("nifty_1d.csv")
    vix = _load("vix_1d.csv").Close
    days = sorted(set(h.index.normalize()))
    wk = pd.bdate_range("2025-06-02", "2026-12-31")
    holidays = frozenset(d for d in wk if d not in set(days) and d <= days[-1])
    cap = 5000.0
    got = []
    for day in days:
        if day < pd.Timestamp("2026-01-01"):
            continue
        row = decide_day(day, h[h.index.normalize() == day], dly, vix, cap, Params(), holidays)
        cap = row["cap"]
        if "exit_reason" in row:
            got.append((row["day"], row["action"], row["exit_reason"], round(row["pnl"])))
    exp = pd.read_csv(os.path.join(FX, "final_2026_journal.csv"))
    exp = exp[exp.exit_reason.notna()]
    want = [(r.day, r.action, r.exit_reason, int(r.pnl)) for r in exp.itertuples()]
    assert got == want
    assert round(cap) == 694


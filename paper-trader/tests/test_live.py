import os, sys
import pandas as pd

ROOT = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, ROOT)
from live import E, trade_day  # noqa: E402


def test_day_by_day_replay_matches_2026_backtest():
    """Trading 2026 one day at a time through the live code must equal the full-year backtest."""
    h = E.load_intraday("nifty_1h_2y.csv")
    d = E.load_daily("nifty_1d_long.csv")
    v = E.load_daily("vix_1d_long.csv").Close
    import run_day
    hol = run_day.load_holidays()
    cap, n = 50000.0, 0
    for day in sorted(h.date.unique()):
        if day < pd.Timestamp("2026-01-01"):
            continue
        tr, cap, _ = trade_day(day, h, d, v, cap, hol)
        n += len(tr)
    assert n == 67
    assert round(cap) == 69827


def test_report_v2(tmp_path):
    import run_day
    led = pd.DataFrame([dict(day="2026-12-17", cap_open=50000, trades=0, pnl=0.0, cap=50000.0, note="no signal")])
    run_day.write_report(led, pd.DataFrame(), str(tmp_path / "r.md"))
    assert "Rs50,000" in (tmp_path / "r.md").read_text()

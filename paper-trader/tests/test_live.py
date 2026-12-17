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


def test_yt_day_by_day_replay_matches_5min_backtest():
    import run_day
    import live_yt
    h = live_yt.E.load_intraday("nifty_5m.csv")
    d = live_yt.E.load_daily("nifty_1d_long.csv")
    v = live_yt.E.load_daily("vix_1d_long.csv").Close
    full = live_yt.Y.add_indicators(h, d)
    tr_full, dl_full = live_yt.E.run(live_yt.Y.make_yt(False), full, d, v, "2026-09-18", "2026-12-31",
                                     live_yt.cfg_for(50000), bar_min=5, holidays=run_day.load_holidays())
    cap, n = 50000.0, 0
    for day in sorted(h.date.unique()):
        tr, cap, _ = live_yt.trade_day(day, h, d, v, cap, run_day.load_holidays())
        n += len(tr)
    assert n == len(tr_full) == 21
    assert round(cap) == round(float(dl_full.cap.iloc[-1]))


def test_read_handles_empty_trades_file(tmp_path):
    import run_day
    f = tmp_path / "t.csv"
    pd.DataFrame().to_csv(f, index=False)
    assert run_day.read(str(f)).empty
    assert run_day.read(str(tmp_path / "missing.csv")).empty

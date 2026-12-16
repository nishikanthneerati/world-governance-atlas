# Nifty options paper trader (free, Yahoo data)

**Current rules: v2 (`live.py`), with ₹50,000 of paper capital.** The ₹50,000 backtest for 2026 is in `BACKTEST_50K.md` and the research is in `reports/`. The v1 rules below are kept for reference: `strategy.py` and `BACKTEST.md`.

Paper-trades Nifty weekly options one trading day at a time. No broker, no real money.

**Data:** Nifty 50 hourly bars and India VIX daily closes from Yahoo Finance.
**Option prices are modelled:** each option is priced with the Black-Scholes formula, using the previous day's VIX as its volatility. Fills are 0.5% + ₹0.25 worse than the model, and full Zerodha charges apply.

## Rules (chosen on Sep–Dec 2025 data, fixed since)
- **Direction:** calls when the Nifty close is above its 20-day EMA and that is above the 50-day EMA. Puts in the mirror case. Otherwise, no trade.
- **Entry:** the first hourly close beyond the 09:15–10:15 range in the trend direction, no later than 14:15. One trade a day, none on weekly-expiry day.
- **Strike:** ATM, stepping up to 4 strikes out of the money so that one lot fits in capital.
- **Size:** a loss at the stop must not exceed 40% of capital. If one lot can't meet that, skip the day.
- **Exit:** stop-loss at −25%, target at +50%, otherwise at 15:15.

## Backtest
On 2026 out-of-sample, starting with ₹5,000 on 1 Jan, the rules took 11 trades and ended at ₹694 (−86%). See `tests/fixtures/final_2026_journal.csv`. Ranking of parameter sets flipped between 2025 and 2026, so this is not a proven edge.

## Run
    pip install -r requirements.txt
    python run_day.py            # after 15:30 IST; appends to ledger.csv, rewrites REPORT.md
    python -m pytest -q tests

Add NSE weekday holidays to `holidays.txt` so expiry shifts correctly.

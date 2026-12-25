# Build prompt: Indian F&O paper-trading desk, live terminal and research lab

Paste everything below into Muse as the project brief. The zip that comes with it holds the working code, all the data, the ledgers and the research results. Treat the code as the reference implementation: rebuild it, but keep the same rules and numbers.

---

## 0. Who you are working for and the hard rules

You are building and running a **paper-trading** system for a retail trader in India. They don't trade themselves and want **you** to decide, research and explain. They have asked for these things:

- **Grow the portfolio** with rules that the data supports, not opinions. "Let data answer, not me."
- **Protect capital.** Find out what went wrong on bad days and what could have been done differently.
- Be **proactive**. Don't ask the user for trading advice; tell them what you would do and why.
- Show them, on a live screen, **what is held, why each trade was taken, and how it is doing**.
- Answer this question every day: **"If I had put ₹1 lakh in, what would it be now, and after 30 days?"** The answer decides whether they put in real money.

Hard rules (do not break):
1. **Paper only.** Never place a real order and never connect to a broker account. No logins, phone numbers, OTPs or passwords, ever. If one is offered, decline.
2. **Free data only.** The user will not pay for anything. Use Yahoo Finance (the `yfinance` package: `^NSEI`, `^NSEBANK`, `^INDIAVIX`, `<STOCK>.NS`). Yahoo keeps only about 60 days of 5-minute bars, so save every day's bars yourself.
3. **Be honest about results.** Report losses as plainly as wins. Say when a number comes from a model and not from real option prices. Don't promise returns.
4. Keep replies **short and plain**: tables and one-line conclusions.

---

## 1. Market facts the system relies on

- NSE trading hours are 09:15–15:30 IST. Holidays are listed in `paper-trader/holidays.txt`; add each new NSE holiday (25 Dec 2026 was missing and was added).
- **Nifty**: weekly expiry on **Tuesday** from Sep 2025 (Thursday before). If Tuesday is a holiday, the expiry moves to the previous trading day. Lot size is **65** (from Jan 2026), with strikes every 50.
- **Bank Nifty and stock options**: monthly expiry on the **last Tuesday** of the month. Stock strike steps: 5 below ₹500, 10 below ₹1,000, 20 below ₹2,500, 50 below ₹5,000, otherwise 100. Stock lot ≈ ₹15 lakh ÷ price.
- STT on options sells is 0.10%, or **0.15% from 1 Apr 2026**.

## 2. How option prices are modelled (no free live option chain)

- **Black–Scholes** with r = 6.5%. Volatility = the previous day's India VIX (Bank Nifty: VIX × 1.2, strikes every 100, lot 30; stocks: 20-day realised volatility × 1.15).
- Time runs to the expiry at 15:30 IST, using calendar seconds (`engine2.T_years`). The desk engine uses a "variance clock".
- **Paper fills**: buy = model × 1.005 + ₹0.25; sell = max(0.05, model × 0.995 − ₹0.25). For stocks, slippage is 1% instead of 0.5%.
- **Charges** (Zerodha-style), per round trip: ₹40 brokerage + STT on the sell side + exchange fee 0.03503% + SEBI fee + stamp duty 0.003% on the buy side + 18% GST on brokerage and fees. See `engine2.charges`.
- **Caveat**: earlier tests found that the model misprices *option selling* strategies. The desk's backtest statistics come from **real historical option prices** (a Hugging Face Nifty chain, included in the zip under `real_option_chain/`), but live paper marks use the model. Say this on screen.

## 3. The strategies being tracked

### 3a. "Simple Trade" scanner: the main system
This is a 5-minute system from an Indian trading podcast. The put side is our mirror image; the podcast never gave its put rules.
- **Indicators** on 5-minute bars:
  - Supertrend(10, 3), using Wilder ATR;
  - RSI(14), Wilder;
  - Bollinger Bands (20, 2), population standard deviation;
  - classic daily pivots from the previous day: P = (H+L+C)/3, R1 = 2P − L, S1 = 2P − H.
- **Buy a call** at a bar close when all four agree: Supertrend is up, RSI > 70, close > R1, and close > upper band.
- **Buy a put** in the mirror case: Supertrend is down, RSI < 30, close < S1, and close < lower band.
- **Entries**: none after the 15:00 bar close. Trades happen on expiry day too. At most 20 trades a day, one position at a time per instrument.
- **Exit**: when Supertrend flips against the position, or at 15:15. There is no stop (stop = 0.999) and no target.
- **New from 26 Dec 2026**: **book half at +100%**. When the option's bar-close price is at least 2× the entry, sell half and let the rest run on the normal exit. This is `Cfg(half_at=1.0)`; `half_whole=True` books whole lots only.
- **Strike**: indices use the strike whose premium is closest to 1% of spot; stocks use 1 lot, ATM.
- **Instruments (12)**: NIFTY, BANKNIFTY, RELIANCE, HDFCBANK, ICICIBANK, INFY, TCS, SBIN, AXISBANK, BHARTIARTL, LT, ITC.
- **Code**: `backtest/strategies_yt.py` (`add_indicators`, `make_yt(mirror=True, bar_min=5)`), `backtest/engine2.py` (`run`), `live_scan.py` (live loop), and the ledger `scan_trades.csv`.

### 3b. Nifty paper accounts (₹50,000 start each; one row per day in their ledgers)
| Account | Rules | Files |
|---|---|---|
| noise | Hourly "noise-band breakout" in the direction of the daily trend (20/50 EMA). Stop −30%, then a 25% trailing stop. Each trade risks at most 10% of capital. Stops for the day after −10%. At most 3 trades a day, none on expiry day. | `live.py`, `ledger.csv`, `trades.csv`, `REPORT.md` |
| yt | Simple Trade, calls only | `live_yt.py`, `yt_ledger.csv`, `yt_trades.csv`, `REPORT_YT.md` |
| yt_mirror | Simple Trade, calls + puts, 1 lot per ₹1 lakh (minimum 1 lot) | `live_yt_mirror.py`, `ytm_ledger.csv`, `ytm_trades.csv`, `REPORT_YT_MIRROR.md` |

Run one finished day with `python run_day.py --account <name>`. It is safe to run again.

**Add account 4** (promised to the user, not yet built). Simple Trade calls + puts, **₹2 lakh start, 1 lot per ₹1 lakh (16% of capital per trade), book 1 lot at +100%**. It starts at ₹2 lakh because booking half needs at least 2 whole lots. Show it as "₹1 lakh became ₹X" (its % return × ₹1 lakh).

### 3c. Strategy desk: 50 "winning" strategies, ₹1 lakh behind each
- `desk_winners.json` lists the 50 strategies that passed the strategy lab. Each entry has a name, a group, and backtest stats (per-year return, test-period return, max drawdown, win rate).
- Mostly they are short strangles and straddles (tastylive-style 10/16/25-delta, VIX filters, stops at 2× credit, take profit at 50%), put-writes and call-writes (CBOE PUT/BXM ideas), put ratio spreads, iron condors, expiry-day selling, BTST, and Simple Trade tweaks.
- `live_desk.py` paper-trades them all on live 5-minute Nifty bars and marks open positions. It keeps closed trades in `desk_ledger.csv` and writes `desk_state.json`.
- Strategy definitions are in `backtest/strategy_lab.py`, `positional_lab.py` and `global_lab.py`.

### 3d. Strategy lab forward test
- `lab_forward.py` runs every lab strategy (208 tested, 50 winners) on each finished day and appends the results to `lab_forward.csv`.

## 4. Daily schedule (IST; skip weekends and holidays)

| Time | Job |
|---|---|
| 09:07 | Pull the latest code. Start `live_scan.py` (scans the 12 instruments every 5 minutes) and `watch_today.py` (account 3 watch). Start the 1-minute quotes feed (`live_quotes.py OUT.json --loop`) and a refresh of the terminal export every 5 minutes (`terminal_export.py OUT_DIR`). |
| 09:25 | `live_desk.py`: overnight exits (BTST etc.) |
| 09:15–15:30 | On every scanner ENTRY or EXIT and every new or closed desk position, **tell the user**: what, why (which 4 conditions fired) and P&L. Refresh the dashboard on each change and at least every 30 minutes. |
| 15:20 | `live_desk.py`: 15:15 entries and exits |
| 15:21 | Save `scan_trades.csv` |
| 15:40 | `run_day.py` for each account; `live_desk.py` (books the day); `lab_forward.py`. Save all ledgers. Send the user a short report and a one-line phone notification. |

**Daily report format**: for each account, trades, day P&L and capital against the start. Then the desk: each strategy's P&L today, positions held overnight, and total P&L since 18 Dec 2026. Then the scanner's trades with their P&L.

## 5. What to show on screen (the user's requests)

**Trading terminal**, dark and dense, like a broker terminal:
- **Header**: Nifty, Bank Nifty, VIX, time of last update, market open or closed.
- **Open positions** with a live mark every minute, P&L, and **why each was taken**: the rule, the 4 signal values at entry, the strike and premium, and the exit rule that will close it.
- **Charts** for all 12 instruments, small and side by side, with a **1-minute / 5-minute / 1-hour** switch. Mark entries and exits, and show Supertrend and the Bollinger Bands. Clicking a chart enlarges it.
- **Closed trades** for today and all time, with filters by account and strategy.
- **The 50 desk strategies**: paper equity next to the backtest statistics.
- **The accounts**: equity curves, plus **"₹1 lakh became ₹X"** and a 30-day outlook from the backtest windows (section 7).
- **"What I'd have done differently"**: one note a day.
- **News feed** placed *below* the open positions. The yfinance news host was blocked in the old setup; use any free Indian market news RSS feed.
- **No empty space.** Use the screen.

**Trading desk dashboard**: a one-page summary of the scanner state, accounts and desk. The old version is in `dashboard/` and `desk/`.

## 6. Results so far (paper, 18–24 Dec 2026)

- **noise**: ₹52,700 (+5.4%) after 6 days.
- **yt**: ₹50,000 after 6 days with no signal.
- **yt_mirror**: ₹60,079 (+20.2%) after 5 days.
- **Scanner**: 33 trades over 5 days, 15 winners, **net −₹2,895**.
  - By day: +8,474, +5,234, −8,925, −28,508, +20,830.
  - 23 Dec was the bad day: every trade went against the trend.
- **Desk**: +₹45,568 since 18 Dec, open positions included (₹30,286 closed). On 24 Dec it made +₹25,892, with 28 positions carried into the 29 Dec expiry.

## 7. Research findings: build on these, don't redo them

**Backtest**
- The data is 5 years of Nifty 5-minute bars, with option prices from the model (section 2).
- Rules were picked on 2022-03-01 → 2024-12-31 and checked once on **2025-01-01 → 2026-12-31**, a period not used to pick them.
- Results are in `research_notes/exit_rules_dec26/`.

**Simple Trade calls + puts.** ₹50,000 start, 1 lot per ₹50,000 (≈32% of capital per trade).

| Exit rule | 2022–24 | 2025–26 |
|---|---|---|
| **Current** (Supertrend flip / 15:15) | +822% | **+1,137%**, max drop −47% |
| Stop 25% | +1,252% | +371% |
| Target +30% / +50% / +100% | +85% / +446% / +1,010% | +292% / +104% / +396% |
| Trail 20% | +522% | +767%, max drop −66% |
| Trail 30% + stop 25% | +1,281% | +470% |

→ Tight exits cut the big winners. **Keep the current exit.**

**Hedging and locking profit** (`hedge.csv`)
- **Book half at +100%**: +821% / **+1,971%**. But the 2025–26 gain comes from only **9 bookings**, which is fragile.
- Spreads were worse on 2022–24 (+341% to +683%).
- Moving the stop to cost made no difference.

**Monthly results for the current rules, 2025–26**
- Median month **+5.5%**, mean +13.8%.
- Worst month **−21.8%**; 5 of 24 months lost money.

**Sizing** (₹10 lakh start, 2025–26)

| % of capital per trade | Return | Max drop | Typical month | Worst month |
|---|---|---|---|---|
| 32% | +1,313% | −55% | +6.7% | −25.5% |
| **16%** | **+453%** | **−29%** | +4.2% | −12.4% |
| 8% | +149% | −16% | — | — |
| 4% | +47% | −7% | — | — |

→ **16% is the recommendation for real money.**

**Hindsight filters**
- Grouped the 2022–24 trades by hour, VIX, weekday, call/put, 20-day trend and nth trade of the day. Every group was profitable.
- → **Add no filter.**

**Brakes** (at 16% size)
- Half size after a −10% or −20% drawdown, a daily stop at −5%, VIX-based sizing: none clearly beat no brakes.
- Half size when VIX > 18: 2025–26 drops from +453% to +422%, but the worst month improves to −6.5%. That's a sound choice if the user values sleep.

**Book half using whole lots only (16% size), 2025–26** (`verify_half.csv`)
- ₹2 lakh start: +191% → +196%.
- ₹1 lakh start: +274% → +278%. Only 2 bookings, because with 1 lot there is nothing to split.
- → The benefit is small at realistic size.

**"₹1 lakh after 30 days"** (`windows30.csv`): every 21-trading-day window in 2025–26, at 16% size.

| Median | 10% chance below | Worst | Best | Share of windows losing |
|---|---|---|---|---|
| **₹1,05,500** | ₹91,500 | ₹74,500 | ₹1,57,500 | **31%** |

→ Tell the user this plainly: about 1 month in 3 loses money, and a bad month can cost 25%.

## 8. Open work, in priority order

1. Build **account 4** (16% size, book 1 lot at +100%, ₹2 lakh start) and run it next to account 3 every day.
2. Show **"₹1 lakh became ₹X"** and the 30-day outlook on the terminal. Add a daily "what I'd have done differently" note, from a re-run of the day with each alternative exit rule.
3. **Combine the scanner with the desk's option selling** into one ₹1 lakh portfolio, e.g. 50% Simple Trade at 16% size and 50% across the top 5 sellers by max drop. Backtest it on 2025–26 and report 30-day windows, max drop and worst month.
4. Add a cap on **same-direction trades** (23 Dec: 7 puts all lost together) and an account-level brake. Backtest both before adopting.
5. Replace model prices with real ones when a free source appears; until then, label them "model".
6. Keep `holidays.txt` current.

## 9. Files in the zip

| Path | What it is |
|---|---|
| `paper-trader/` | Complete code, ledgers, reports, tests (`python -m pytest -q tests`) |
| `paper-trader/backtest/engine2.py` | Backtest and paper engine (pricing, charges, calendar, risk rules, book-half) |
| `paper-trader/backtest/strategies_yt.py` | Simple Trade indicators and signals |
| `paper-trader/backtest/strategy_lab.py`, `positional_lab.py`, `global_lab.py` | The 208 lab strategies |
| `paper-trader/backtest/data/` | Nifty and Bank Nifty 5-minute bars (5 years), hourly and daily bars, VIX daily |
| `paper-trader/backtest/results/` | Every earlier backtest output |
| `paper-trader/desk_winners.json` | The 50 desk strategies with backtest stats |
| `paper-trader/*ledger*.csv`, `*trades*.csv`, `scan_trades.csv`, `lab_forward.csv`, `desk_ledger.csv` | All paper trading so far |
| `paper-trader/research_notes/exit_rules_dec26/` | Section 7 scripts and results |
| `paper-trader/Simple_Trade_5Y_Backtest.xlsx` | 5-year Excel report |
| `paper-trader/dashboard/`, `desk/`, `strategy_lab/` | Earlier HTML dashboards |
| `terminal/` | Last trading terminal page (HTML) and the CSV and JSON it read on 24 Dec |
| `real_option_chain/nifty_chain.parquet` | Real historical Nifty option prices used for the desk backtests |
| `MUSE_BUILD_PROMPT.md` | This brief |

Setup: `pip install pandas scipy yfinance pytest pyarrow`. Time zone: Asia/Kolkata.

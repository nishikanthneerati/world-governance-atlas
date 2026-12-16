# Backtest: ₹5,000 in Nifty weekly options, 1 Jan – 16 Dec 2026

**Bottom line:** following the rules exactly, ₹5,000 on 1 Jan 2026 would be **₹694 today, down 86%**. It took 11 trades in total, won 2 and lost 9.

## How it was tested
- **Market data:** real Nifty 50 hourly prices and real India VIX daily closes from Yahoo Finance, June 2025 to 16 Dec 2026.
- **Option prices are modelled:** free history of expired option prices doesn't exist. Each option is priced with the Black-Scholes formula, using the previous day's India VIX as its volatility.
- **Realistic costs:**
  - Every fill is 0.5% + ₹0.25 worse than the model price.
  - Full Zerodha fees and taxes: brokerage, STT, exchange charges, SEBI fee, stamp duty and GST.
- **Contract details:** Nifty weekly options, 65 per lot, expiring on Tuesday. No trades on expiry day.
- **No hindsight:** the rules were chosen using Sep–Dec 2025 data only, then run on 2026 without changes.

## The rules
| | |
|---|---|
| Direction | Buy calls when Nifty closes above its 20-day average and that is above its 50-day average. Buy puts in the mirror case. Otherwise, no trade. |
| Entry | First hourly close outside the 9:15–10:15 high–low range, in the trend direction, by 2:15 pm. One trade a day. |
| Option | The strike nearest the current price, moving up to 4 strikes out of the money so one lot fits in capital. |
| Stop-loss | −25% of the premium. |
| Target | +50% of the premium. Otherwise exit at 3:15 pm. |
| Size | A loss at the stop must not exceed 40% of capital. Skip the day if one lot is too big. |

## Every trade in 2026
| Date | Trade | Entry | Exit | Result | P&L | Capital |
|---|---|---|---|---|---|---|
| 2 Jan | NIFTY 26400 CE | ₹66.53 | ₹77.19 | 3:15 exit | +₹637 | ₹5,637 |
| 5 Jan | NIFTY 26350 CE | ₹64.68 | ₹48.02 | stop-loss | −₹1,137 | ₹4,500 |
| 23 Jan | NIFTY 25000 PE | ₹63.55 | ₹47.17 | stop-loss | −₹1,118 | ₹3,383 |
| 27 Feb | NIFTY 25100 PE | ₹47.64 | ₹35.30 | stop-loss | −₹854 | ₹2,529 |
| 1 Jun | NIFTY 23400 PE | ₹34.11 | ₹50.66 | target | +₹1,023 | ₹3,552 |
| 6 Jul | NIFTY 24450 CE | ₹52.14 | ₹38.66 | stop-loss | −₹928 | ₹2,623 |
| 13 Jul | NIFTY 24250 CE | ₹29.75 | ₹21.95 | stop-loss | −₹557 | ₹2,066 |
| 3 Aug | NIFTY 24700 CE | ₹26.36 | ₹19.42 | stop-loss | −₹501 | ₹1,565 |
| 7 Sep | NIFTY 23650 PE | ₹15.93 | ₹11.64 | stop-loss | −₹328 | ₹1,237 |
| 28 Sep | NIFTY 22650 PE | ₹10.69 | ₹7.73 | stop-loss | −₹241 | ₹997 |
| 5 Oct | NIFTY 22300 PE | ₹14.43 | ₹10.51 | stop-loss | −₹303 | ₹694 |

The other 223 days had no trade:
- 75 days had no breakout.
- 64 days had no clear trend.
- 50 were expiry days.
- On 34 days a signal came but one lot was too big for the account.

## Capital month by month
| Month | Trades | P&L | Month-end capital |
|---|---|---|---|
| Jan | 3 | −₹1,618 | ₹3,383 |
| Feb | 1 | −₹854 | ₹2,529 |
| Mar–May | 0 | 0 | ₹2,529 |
| Jun | 1 | +₹1,023 | ₹3,552 |
| Jul | 2 | −₹1,485 | ₹2,066 |
| Aug | 1 | −₹501 | ₹1,565 |
| Sep | 2 | −₹569 | ₹997 |
| Oct | 1 | −₹303 | ₹694 |
| Nov–Dec | 0 | 0 | ₹694 |

## What else was tested
1. **Three strategies, several account sizes** (`results/1_three_strategies.txt`):
   - **Opening-range breakout with the trend:** with one lot on every signal and no account limits, it made +₹15,300 over the year: 45 trades, 42% winners, and winners outweighed losers 1.31 to 1.
   - **Trend pullback and trade-every-day baseline:** both lost money.
   - **₹5,000 with any daily loss limit:** zero trades all year, because one lot never fit.
2. **₹5,000 with a fixed 5% daily target, at 7 stop-loss levels** (`results/2_5k_stop_sweep.txt`):
   - Every stop level lost money, most down 90% or more.
   - Best case was a 50% stop: ₹5,000 became ₹3,030.
   - The pattern: frequent small wins of about ₹230, wiped out by occasional losses of about ₹1,500.
3. **Rules chosen on 2025, run on 2026** (`results/3_walk_forward_final.txt`):
   - The settings that did best in Sep–Dec 2025 (+123%) did worst in 2026 (−86%).
   - The settings that did worst in 2025 did best in 2026 (+366%).
   - Rankings that flip like this mean there's no stable edge, and a good year is luck.

## Limits of this test
- Option prices are modelled, not real quotes. Actual prices for strikes far from the current price are usually higher than the model gives.
- Hourly prices can't show what happened inside each hour. When a stop-loss and a target fall in the same hour, the stop is assumed to come first, which is the cautious choice.
- 2026 is one year and only 11 trades.

## Re-run it
    cd paper-trader/backtest
    pip install -r ../requirements.txt
    python3 backtest.py   # three strategies
    python3 bt5k.py       # 5% target, stop-loss sweep
    python3 final.py      # rules chosen on 2025, run on 2026 (the journal above)

Every trade from every run is saved in `backtest/results/`.

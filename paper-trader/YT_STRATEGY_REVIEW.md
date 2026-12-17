# Review: "Simple Trade" indicator system (Absurd podcast, YouTube)

## What he's doing
The video is a podcast interview with the founder of "Simple Trade". He shows a rule-based, intraday option-buying system on a 5-minute Nifty chart (he says 3-minute also works, and 15-minute to 1-hour for positional trades).

**Buy a call when all four are true at a candle's close:**
1. **Trend:** the candle is above Supertrend (10, 3).
2. **Momentum:** RSI (14) is above 70. He buys exactly when textbooks call the market "overbought".
3. **Structure:** the close is above the day's pivot R1, a level calculated from yesterday's high, low and close. This means one resistance level has already broken.
4. **"Super candle":** the close is above the upper Bollinger Band (20, 2), so the move is bigger than about 95% of candles.

**Exit:** when price closes back below Supertrend. Supertrend is both the initial stop-loss and the trailing stop. There's no fixed target.

**Strike:** an option with a premium of about 1% of Nifty (about ₹250 when Nifty is at 25,000). With weekly options this is usually slightly in the money.

**Size:** about ₹50,000 per lot per strategy, roughly ₹16–20k for the premium plus room for drawdown.

**Puts:** not explained. He says they're "in the course".

## His claims
- **Backtest, 1 lot over about 7–8 years**, with each filter added in turn:

  | Filters | Trades | Profit |
  |---|---|---|
  | Supertrend only | about 6,000 | ₹1.57 lakh, which he says turns negative after slippage |
  | + RSI > 70 | about 1,800 | ₹2.65 lakh |
  | + R1 | about 1,100 | ₹3.41 lakh |
  | + Bollinger | 974 | slightly lower |
- **Live P&L on a fixed ₹10 lakh account:**
  - FY24–25: +₹17 lakh.
  - FY25–26: +₹21 lakh.
  - About +₹7.46 lakh in calendar 2026 at recording time.
  - Only 40–45% of days were profitable.
  - The worst day lost ₹75k and the best day made ₹4.4 lakh.
  - A handful of trades made most of the profit.
- He does **not** claim "no losses in 5 years". He says he has been consistently profitable for 5 years, and shows plenty of losing days.

## What's right
- **The ideas match the research:**
  - It trades with the trend and with momentum. Buying strength (RSI above 70) is consistent with the intraday-momentum evidence in our research report.
  - The rules are objective, so anyone can test or automate them.
- **The risk-reward is honest:**
  - He's open that the win rate is only 40–45% and that the profits come from big trend days.
  - The trailing exit lets winners run, which is the only way option buying can work.
- **Sensible strike and size:**
  - Buying options priced at about 1% of Nifty means buying near-the-money or in-the-money options. These lose less to time decay than cheap out-of-the-money ones.
  - ₹50k per lot matches what our own backtests found is needed to survive losing streaks.

## What's weak or missing
- **The filters were fitted to the past.** Each filter was added while watching the same backtest improve. That's fitting to history, and no held-out test is shown.
- **Costs are unclear:**
  - He admits the base system loses money after slippage.
  - It isn't stated whether the final figures include costs, or whether the platform used real option prices.
- **The live P&L may not come from this strategy.** It's his whole ₹10 lakh portfolio, which he says runs about 5 strategies, so it doesn't prove this one. It's also an unaudited screen share.
- **Half the system is missing:** the put rules are withheld for the paid course. The video is a sales funnel for that course.

## Our backtest
We used his exact call rules, with option prices modelled from India VIX, fills 0.5% + ₹0.25 worse than the model, and full Zerodha fees. The strike is the one with premium closest to 1% of Nifty. Exits happen when Supertrend flips, or at 15:15 at the latest.

| Data | Version | Trades | Win % | Profit factor | 1 lot, net | ₹50,000 account | Worst drop |
|---|---|---|---|---|---|---|---|
| **5-min, 18 Sep – 16 Dec 2026** | **calls only (as shown)** | 21 | 48% | 2.52 | +₹39,610 | **₹89,610 (+79%)** | −13% |
| 5-min, same | calls + mirrored puts (our guess) | 40 | 55% | 2.76 | +₹80,445 | ₹1,42,832 (+186%) | −21% |
| 15-min, same | calls only | 18 | 67% | 2.71 | +₹32,638 | ₹82,638 (+65%) | −11% |
| 1-hour, Mar 2024 – Dec 2026 | calls only, intraday | 57 | 46% | 0.93 | −₹5,953 | ₹44,046 (−12%) | −41% |
| 1-hour, same | calls + mirrored puts | 115 | 51% | 0.84 | −₹36,433 | ₹13,161 (−74%) | −83% |

Profit factor is the money won on winning trades divided by the money lost on losing trades; above 1 means the trades made money overall.

For comparison, our noise-band strategy made **+24%** over the same 5-minute window.

### How to read this
- **The 5-minute result is strong and was out of sample.** The window began after the podcast was recorded (around Sep 2026), so it's new data for his rules.
- **But it's only 60 trading days, during a strong rally.** Nifty rose about 16% from its 8 Oct low. Calls-only trend systems do best in exactly that kind of market.
- **On hourly bars over nearly 3 years it lost money.** That test was intraday only. His "positional" hourly version holds overnight, and we haven't tested that.
- **Yahoo only provides the last 60 days of 5-minute data.** That isn't enough to confirm the 8-year claim. Forward paper trading on new days is the honest test.

## What we did
- **Second paper account:** we added his system, calls only as shown, as a separate ₹50,000 paper account on 5-minute data. It runs every trading day next to the noise-band account.
  - Code: `live_yt.py` and `backtest/strategies_yt.py`.
  - Journal: `REPORT_YT.md`.
- **Matches the backtest:** a test replays the 60 days one day at a time through the live code and matches the backtest exactly. A live trial reproduced the 11 Dec trade exactly.

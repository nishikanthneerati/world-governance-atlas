# Backtest of research-backed strategies on Nifty (own work, not literature)

## Data and method
- Real Nifty 50 hourly bars, Jan 2024 to 16 Dec 2026, and India VIX daily closes, from Yahoo Finance.
- Option prices are modelled with Black-Scholes (IV = previous day's VIX); no free historical option quotes exist.
- Fills are 0.5% + ₹0.25 worse than the model. Full Zerodha charges apply, with STT 0.10%, rising to 0.15% from 1 Apr 2026.
- Contract rules follow the period:
  - lot sizes 25, then 75, then 65
  - weekly expiry Thursday until Aug 2025, Tuesday after
  - no trades on expiry day
- Settings were chosen on TRAIN (15 Mar 2024 – 31 Dec 2025). TEST = 2026, out of sample. Engine: backtest/engine2.py; strategies: backtest/strategies2.py.

### Two views of every strategy
- **(A) Signal quality:** 1 lot near the money on every signal, no capital limit.
- **(B) A real ₹5,000 account:** at most 3 trades a day, risk at most 40% of capital per trade, stop for the day after −30%.

### Strategies tested
- **orb:** first-hour breakout with the daily trend.
- **noise:** Zarattini/Aziz/Barbon noise-band breakout, adapted to hourly bars, with exit on re-entry into the band.
- **noise_trend:** noise, but only in the direction of the daily trend.
- **momo:** Gao et al. intraday momentum, using the first-hour return from yesterday's close and holding from 14:15 to 15:15.
- **momo_0.3%:** momo, only when the first-hour move is at least 0.3%.
- **combo:** noise plus momo, aiming at 2–3 trades a day.

### Exits tested
- stop −25% / target +50%
- stop −30% with a 25% trailing stop
- stop −40% with no target

Full table: backtest/results/v2_summary.csv

## Key results
**Signal quality (1 lot, profit factor = gross wins ÷ gross losses), train → test:**
- noise_trend, the only one positive in both periods with every exit:
  - stop25/tgt50: PF 1.32 → 1.37
  - trail: PF 1.42 → 1.59 (+₹45.1k train, +₹34.4k test, 68 trades in 2026, 0.29 a day)
  - stop40: PF 1.39 → 1.40
- noise without the trend filter: PF 1.17–1.37 train, 1.06–1.18 test, with weaker results in 2026.
- orb: PF 1.07–1.20 train, 1.35–1.48 test. Small edge, about 0.2 trades a day.
- momo (Gao): PF 0.80–0.83 train (lost about ₹33–39k), 1.04–1.11 test. Not reliable.
- combo, about 1 trade a day: PF 0.95–1.04 train, 1.11–1.20 test. More trades did not mean more edge.

**Real ₹5,000 account:** almost every configuration lost 85–96% in train and in test, with drawdowns around −90% or worse.
- The one train-period winner (noise, stop40, +577%) had a −93% drawdown and then lost 60% in 2026.
- Why ₹5,000 fails: it can only afford far out-of-the-money options (premium about ₹76 or less for 65 units), and the position sizing is effectively all-in. Fees of about ₹57 a round trip are about 1% of the account per trade.

**Capital needed for noise_trend** (stop −30%, 25% trailing stop, at most 2 strikes out of the money, risk 10% per trade, day loss stop 10%):

| Capital | Train 2024–25 | Test 2026 |
|---|---|---|
| ₹5,000 | 21 trades, +10%, DD −23% | 5 trades, −17% |
| ₹25,000 | −16.5%, DD −58% | +37.5%, DD −30% |
| ₹50,000 | +100%, DD −43%, 142 trades | +39.7%, DD −28%, 67 trades |
| ₹1,00,000 | +201%, DD −44% | +64.8%, DD −32% |

At ₹5,000 the strategy almost never trades, because one lot near the money breaks the 10% risk cap. Full table: backtest/results/v3_capital_needed.csv

**Days reaching +5%:** 13–17 of about 230 days in 2026 for ₹50k–1L. No configuration comes close to 5% every day.

**Signal frequency:** the best rule fires about 0.3 times a day. Reaching 2–3 trades a day needs looser rules or stacked rules, which lowered the edge here, as the literature also notes.

## Caveats
- Prices are modelled, not real.
- Hourly bars cannot show what happens inside the hour. A stop and a target in the same bar are counted as the stop.
- About 2.75 years and about 210 trades for the best strategy.
- Several strategies were compared on the 2026 test data, so a little selection bias remains.

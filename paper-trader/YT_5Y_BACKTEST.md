# "Simple Trade" system: 5-year backtest (Apr 2021 - Dec 2026)

**Data.** 1-minute NIFTY 50 candles from
[technovusin/nifty50-historical-data](https://github.com/technovusin/nifty50-historical-data) (MIT licence),
turned into 5-minute bars by `backtest/build_5m_github.py`.
- Checked against Yahoo's 5-minute bars for Sep-Dec 2026: the median close difference is 0.0 points.
- 1,475 trading days. The only days missing are two Diwali Muhurat sessions.

**His rules.** Buy a call when all four hold on a 5-minute bar:
- Supertrend(10,3) is up
- RSI(14) is above 70
- the close is above the previous day's pivot R1
- the close is above the upper Bollinger Band(20,2)

Exit when the Supertrend flips, or at 15:15. Pick the strike whose premium is about 1% of spot.
Use 1 lot per Rs50,000 of capital, so position size grows as the account grows.

**Account.** Rs50,000 at the start. Every signal is taken. Charges, STT, slippage, real lot sizes
(75, then 50, 25, 75, 65) and the expiry-day changes are all included.

**Option prices are modelled, not real fills.** They use Black-Scholes with the previous day's India VIX.
Entries fill at the close of the signal bar.

## 1. His rules, year by year (calls only, as he described)
| Year | Trades | Win % | Start | End | Return | Worst drop | Losing months |
|---|---|---|---|---|---|---|---|
| 2021 (Apr-) | 76 | 39.5 | 50,000 | 48,600 | -2.8% | -47.0% | 5 |
| 2022 | 94 | 42.6 | 48,600 | 78,585 | +61.7% | -21.4% | 4 |
| 2023 | 90 | 48.9 | 78,585 | 127,578 | +62.3% | -17.2% | 6 |
| 2024 | 84 | 47.6 | 127,578 | 151,212 | +18.5% | -28.8% | 5 |
| 2025 | 86 | 44.2 | 151,212 | 137,402 | -9.1% | -48.3% | 8 |
| 2026 | 74 | 41.9 | 137,402 | 142,073 | +3.4% | -45.4% | 9 |
| **All** | **504** | **44.2** | **50,000** | **142,073** | **+184%** | **-62.4%** | |

- **Profit at a fixed 1 lot per trade, by year:** 2021 -Rs1,400 · 2022 +Rs30,000 · 2023 +Rs35,400 ·
  2024 +Rs19,300 · 2025 +Rs18,600 · 2026 +Rs9,700.
- **The edge per trade has been shrinking since 2023.**
- **"No losses in 5 years" does not hold up.** Every year has 4-9 losing months. The account twice
  fell by nearly half: -47% in 2021 and -48% in 2025.

## 2. His rules vs tweaks
Each tweak was chosen on Apr 2021 - Dec 2023 and checked on 2024 - Dec 2026, which played no part in
the choice. Both columns start from Rs50,000.

| Version | 2021-23 return | 2021-23 worst drop | 2024-26 return | 2024-26 worst drop |
|---|---|---|---|---|
| His rules | +155% | -47% | +86% | -52% |
| Hard stop -30% of premium | +143% | -36% | +35% | -76% |
| Hard stop -40% of premium | +161% | -41% | +62% | -67% |
| Trailing stop 25% from peak | +232% | -35% | +61% | -56% |
| No new entries after 14:00 | +102% | -46% | +84% | -44% |
| Skip expiry day | +165% | -26% | +32% | -64% |
| Skip days with VIX < 13 | +26% | -41% | +128% | -37% |
| Only with daily uptrend | +43% | -42% | -9% | -61% |
| Stop for the day after -2% | +157% | -42% | +37% | -80% |
| Faster Supertrend (10,2) | +137% | -26% | +23% | -53% |
| **Add mirrored puts** | **+241%** | -72% | **+2,956%** | -54% |
| Combined risk tweaks picked on 2021-23 | +188% | -19% | **-42%** | -72% |

Full table: `backtest/results/yt_compare_5m_5y.csv`.

## 3. Full 5 years of the leading versions (Rs50,000 start)
| Version | Trades | End value | Worst drop | Profit at fixed 1 lot, 2022 / 2023 / 2024 / 2025 / 2026 |
|---|---|---|---|---|
| His rules (calls only) | 504 | Rs1.42 lakh | -62% | 30k / 35k / 19k / 19k / 10k |
| His rules + skip VIX < 13 | 337 | Rs1.15 lakh | -41% | (fewer trades, smoother) |
| His rules + mirrored puts | 979 | Rs80.5 lakh* | -72% | 46k / 54k / 95k / 45k / 172k |
| Mirrored puts + skip VIX < 13 | 661 | Rs6.8 lakh | -86% | |

\*The Rs80 lakh comes from compounding: by late 2026 the model is trading 100+ lots. The fixed 1-lot
column is the honest measure of the edge.

## What I'd change, based on the data
1. **Trade the down side too (mirrored puts).**
   - This is the only tweak that improved both periods, and it made more per lot in every year.
   - His put rules were never disclosed. This is my mirror image of his call rules, so paper-trade it
     before trusting it.
   - It roughly doubles the trade count, and the worst drop is deeper (-72%).
2. **Don't bolt on stops and filters.**
   - The stops, trailing stop and skip-expiry looked good on 2021-23, but most did worse on 2024-26.
   - The combination picked on 2021-23 lost 42% in 2024-26.
   - The Supertrend exit already caps losses. Extra stops mostly cut winners short.
3. **Size smaller than 1 lot per Rs50,000.**
   - Every version had a drop of 40-85%. At about 1% of spot per lot, one lot uses about 30% of a
     Rs50,000 account.
   - With half the size the returns scale down too, but you are far less likely to quit at -50%.
4. **Skip days with VIX < 13 is optional.** It cut the worst drop from -62% to -41% over 5 years,
   but lowered the total return. It helped in 2024-26 and hurt in 2021-23.

Scripts: `backtest/build_5m_github.py`, `backtest/run_yt_5y.py`, `backtest/yt_compare.py`, `backtest/yt_failures.py`.

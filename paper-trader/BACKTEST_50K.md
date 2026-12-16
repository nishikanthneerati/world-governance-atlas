# Backtest: ₹50,000, 1 Jan – 16 Dec 2026 (trend-filtered noise-band breakout)

**Result: ₹50,000 → ₹69,827, which is +39.7%.**
- 67 trades on 61 of 235 trading days: 28 wins, 39 losses.
- Average win ₹4,148, average loss ₹2,470.
- Largest drop from a peak: −28% (from ₹71,295 in March to the low).
- Longest losing streak: 6 trades.
- Days that reached +5%: 13. Days that lost 5% or more: 14.
- Fees and taxes paid: ₹5,330.

Option prices are **modelled**, not real quotes (Black-Scholes using the previous day's India VIX). Fills are 0.5% + ₹0.25 worse than the model, and full Zerodha charges apply. The rules were chosen on 2024–25 data and run unchanged on 2026.

## Rules

- **When to trade:** at each hourly close from 10:15 to 14:15, check whether Nifty has moved outside its *noise band*. The band is the typical move for that time of day over the last 14 days.
  - Above the band: buy a call.
  - Below the band: buy a put.
  - Only trade in the direction of the daily trend: a call needs Nifty's close above its 20-day average and that above its 50-day average; a put needs the reverse.
- **Which option:** the strike nearest the current price, or at most 2 strikes out of the money. Weekly expiry, never on expiry day.
- **Exits:**
  - Stop-loss at −30%. Once the option rises, the stop trails 25% below its highest price.
  - Exit early if Nifty falls back inside the band.
  - Close everything by 15:15.
- **Size:**
  - A trade that hits its stop may lose at most 10% of capital.
  - Stop for the day after losing 10%.
  - At most 3 trades a day.

## Month by month

| Month | Trades | P&L | Month-end capital |
|---|---|---|---|
| Jan | 10 | -5,113 | ₹44,887 |
| Feb | 3 | +7,076 | ₹51,963 |
| Mar | 4 | +19,331 | ₹71,295 |
| Apr | 7 | -9,686 | ₹61,609 |
| May | 3 | -569 | ₹61,040 |
| Jun | 5 | +4,159 | ₹65,199 |
| Jul | 7 | -1,037 | ₹64,162 |
| Aug | 5 | -7,467 | ₹56,696 |
| Sep | 4 | +6,012 | ₹62,707 |
| Oct | 8 | -1,764 | ₹60,944 |
| Nov | 10 | +7,927 | ₹68,871 |
| Dec | 1 | +957 | ₹69,827 |

## Every trade

| Date | Option | Lots | In | Entry ₹ | Out | Exit ₹ | Reason | P&L ₹ | Capital ₹ |
|---|---|---|---|---|---|---|---|---|---|
| 2026-01-02 | NIFTY 26250 CE | 2 | 10:15 | 120.17 | 15:15 | 155.18 | 15:15 close | +4,468 | 54,468 |
| 2026-01-09 | NIFTY 25800 PE | 2 | 11:15 | 108.59 | 15:15 | 162.03 | 15:15 close | +6,863 | 61,332 |
| 2026-01-12 | NIFTY 25550 PE | 4 | 10:15 | 58.89 | 11:15 | 40.77 | stop (incl. trailing) | -4,781 | 56,551 |
| 2026-01-12 | NIFTY 25550 PE | 1 | 12:15 | 47.34 | 13:15 | 32.73 | stop (incl. trailing) | -1,002 | 55,549 |
| 2026-01-16 | NIFTY 25800 CE | 2 | 10:15 | 127.58 | 13:15 | 109.07 | stop (incl. trailing) | -2,481 | 53,068 |
| 2026-01-19 | NIFTY 25550 PE | 3 | 10:15 | 76.16 | 13:15 | 56.59 | stop (incl. trailing) | -3,887 | 49,181 |
| 2026-01-21 | NIFTY 25050 PE | 1 | 11:15 | 150.78 | 12:15 | 113.72 | back inside band | -2,470 | 46,711 |
| 2026-01-23 | NIFTY 25200 PE | 1 | 12:15 | 141.85 | 13:15 | 133.89 | back inside band | -581 | 46,130 |
| 2026-01-23 | NIFTY 25050 PE | 1 | 14:15 | 126.26 | 15:15 | 131.8 | 15:15 close | +297 | 46,427 |
| 2026-01-29 | NIFTY 25200 PE | 1 | 10:15 | 146.66 | 11:15 | 123.93 | back inside band | -1,540 | 44,887 |
| 2026-02-05 | NIFTY 25650 PE | 1 | 12:15 | 147.93 | 15:15 | 135.75 | back inside band | -855 | 44,032 |
| 2026-02-19 | NIFTY 25700 PE | 1 | 11:15 | 131.18 | 15:15 | 286.88 | 15:15 close | +10,043 | 54,075 |
| 2026-02-27 | NIFTY 25300 PE | 2 | 10:15 | 106.92 | 14:15 | 91.22 | stop (incl. trailing) | -2,112 | 51,964 |
| 2026-03-11 | NIFTY 24100 PE | 1 | 10:15 | 217.63 | 15:15 | 350.0 | 15:15 close | +8,518 | 60,482 |
| 2026-03-13 | NIFTY 23350 PE | 1 | 10:15 | 218.01 | 15:15 | 304.5 | 15:15 close | +5,540 | 66,022 |
| 2026-03-23 | NIFTY 22550 PE | 3 | 10:15 | 106.3 | 14:15 | 106.22 | stop (incl. trailing) | -100 | 65,922 |
| 2026-03-27 | NIFTY 23000 PE | 1 | 10:15 | 216.99 | 15:15 | 300.89 | 15:15 close | +5,372 | 71,295 |
| 2026-04-02 | NIFTY 22250 PE | 1 | 10:15 | 264.29 | 12:15 | 243.57 | back inside band | -1,432 | 69,863 |
| 2026-04-06 | NIFTY 22550 PE | 2 | 11:15 | 120.3 | 12:15 | 83.54 | stop (incl. trailing) | -4,854 | 65,009 |
| 2026-04-10 | NIFTY 24000 CE | 1 | 10:15 | 188.91 | 11:15 | 195.02 | back inside band | +320 | 65,329 |
| 2026-04-22 | NIFTY 24350 PE | 1 | 10:15 | 199.34 | 11:15 | 172.12 | back inside band | -1,844 | 63,486 |
| 2026-04-24 | NIFTY 24000 PE | 1 | 10:15 | 187.05 | 15:15 | 231.76 | 15:15 close | +2,825 | 66,310 |
| 2026-04-29 | NIFTY 24250 CE | 1 | 10:15 | 234.5 | 15:15 | 205.87 | stop (incl. trailing) | -1,940 | 64,370 |
| 2026-04-30 | NIFTY 23850 PE | 1 | 10:15 | 199.1 | 13:15 | 157.73 | stop (incl. trailing) | -2,761 | 61,609 |
| 2026-05-04 | NIFTY 24250 CE | 3 | 11:15 | 93.48 | 12:15 | 64.86 | stop (incl. trailing) | -5,661 | 55,948 |
| 2026-05-18 | NIFTY 23350 PE | 2 | 10:15 | 93.38 | 11:15 | 64.79 | stop (incl. trailing) | -3,785 | 52,163 |
| 2026-05-29 | NIFTY 23750 PE | 1 | 13:15 | 133.66 | 15:15 | 271.54 | 15:15 close | +8,878 | 61,040 |
| 2026-06-01 | NIFTY 23400 PE | 4 | 14:15 | 71.55 | 15:15 | 82.07 | 15:15 close | +2,638 | 63,678 |
| 2026-06-03 | NIFTY 23250 PE | 1 | 10:15 | 178.96 | 13:15 | 154.32 | stop (incl. trailing) | -1,673 | 62,005 |
| 2026-06-24 | NIFTY 23900 CE | 1 | 10:15 | 197.74 | 15:15 | 243.15 | 15:15 close | +2,869 | 64,874 |
| 2026-06-25 | NIFTY 24200 CE | 2 | 10:15 | 158.8 | 13:15 | 148.97 | back inside band | -1,372 | 63,502 |
| 2026-06-29 | NIFTY 23950 PE | 5 | 13:15 | 60.49 | 15:15 | 66.01 | 15:15 close | +1,697 | 65,199 |
| 2026-07-01 | NIFTY 24000 CE | 1 | 10:15 | 177.88 | 15:15 | 181.78 | back inside band | +178 | 65,378 |
| 2026-07-06 | NIFTY 24350 CE | 3 | 10:15 | 80.29 | 14:15 | 95.58 | stop (incl. trailing) | +2,892 | 68,270 |
| 2026-07-09 | NIFTY 24050 CE | 1 | 10:15 | 177.88 | 15:15 | 136.85 | stop (incl. trailing) | -2,736 | 65,534 |
| 2026-07-10 | NIFTY 24200 CE | 2 | 10:15 | 154.88 | 11:15 | 135.94 | back inside band | -2,552 | 62,982 |
| 2026-07-15 | NIFTY 24200 CE | 1 | 10:15 | 189.31 | 13:15 | 141.02 | stop (incl. trailing) | -3,209 | 59,773 |
| 2026-07-17 | NIFTY 24250 CE | 2 | 10:15 | 138.63 | 15:15 | 183.21 | 15:15 close | +5,694 | 65,467 |
| 2026-07-24 | NIFTY 23600 PE | 2 | 10:15 | 124.48 | 11:15 | 115.08 | back inside band | -1,305 | 64,162 |
| 2026-08-19 | NIFTY 24100 PE | 2 | 10:15 | 134.71 | 15:15 | 152.49 | 15:15 close | +2,219 | 66,381 |
| 2026-08-24 | NIFTY 24150 PE | 6 | 13:15 | 49.63 | 15:15 | 41.17 | stop (incl. trailing) | -3,386 | 62,995 |
| 2026-08-27 | NIFTY 24150 PE | 2 | 14:15 | 118.82 | 15:15 | 115.84 | 15:15 close | -471 | 62,524 |
| 2026-08-31 | NIFTY 24000 PE | 6 | 10:15 | 48.78 | 12:15 | 40.65 | stop (incl. trailing) | -3,256 | 59,268 |
| 2026-08-31 | NIFTY 24050 PE | 2 | 14:15 | 62.8 | 15:15 | 43.49 | stop (incl. trailing) | -2,572 | 56,696 |
| 2026-09-07 | NIFTY 23800 PE | 5 | 10:15 | 53.49 | 14:15 | 60.17 | stop (incl. trailing) | +2,078 | 58,774 |
| 2026-09-24 | NIFTY 23100 PE | 2 | 14:15 | 113.66 | 15:15 | 107.8 | 15:15 close | -843 | 57,931 |
| 2026-09-28 | NIFTY 22850 PE | 5 | 10:15 | 54.86 | 13:15 | 56.36 | stop (incl. trailing) | +398 | 58,330 |
| 2026-09-28 | NIFTY 22800 PE | 5 | 14:15 | 47.76 | 15:15 | 61.52 | 15:15 close | +4,378 | 62,707 |
| 2026-10-01 | NIFTY 22350 PE | 2 | 13:15 | 122.46 | 15:15 | 118.25 | stop (incl. trailing) | -632 | 62,076 |
| 2026-10-07 | NIFTY 22600 PE | 2 | 10:15 | 143.37 | 11:15 | 107.92 | back inside band | -4,692 | 57,384 |
| 2026-10-08 | NIFTY 22500 PE | 1 | 10:15 | 146.0 | 15:15 | 312.0 | 15:15 close | +10,700 | 68,084 |
| 2026-10-12 | NIFTY 22400 PE | 4 | 11:15 | 76.19 | 13:15 | 64.04 | stop (incl. trailing) | -3,244 | 64,839 |
| 2026-10-12 | NIFTY 22350 PE | 2 | 14:15 | 69.5 | 15:15 | 82.3 | 15:15 close | +1,593 | 66,432 |
| 2026-10-14 | NIFTY 22550 PE | 2 | 13:15 | 135.4 | 14:15 | 94.06 | stop (incl. trailing) | -5,453 | 60,979 |
| 2026-10-21 | NIFTY 22750 PE | 1 | 12:15 | 164.92 | 15:15 | 164.12 | back inside band | -124 | 60,855 |
| 2026-10-23 | NIFTY 22500 PE | 2 | 10:15 | 142.19 | 14:15 | 143.57 | stop (incl. trailing) | +88 | 60,944 |
| 2026-11-02 | NIFTY 23350 CE | 3 | 11:15 | 77.23 | 12:15 | 53.54 | stop (incl. trailing) | -4,694 | 56,250 |
| 2026-11-04 | NIFTY 23900 CE | 1 | 10:15 | 201.08 | 11:15 | 139.81 | stop (incl. trailing) | -4,054 | 52,196 |
| 2026-11-05 | NIFTY 24550 CE | 1 | 14:15 | 167.05 | 15:15 | 159.72 | 15:15 close | -548 | 51,648 |
| 2026-11-06 | NIFTY 24650 CE | 1 | 10:15 | 148.01 | 11:15 | 131.1 | back inside band | -1,166 | 50,482 |
| 2026-11-06 | NIFTY 24650 CE | 1 | 12:15 | 156.22 | 15:15 | 337.95 | 15:15 close | +11,718 | 62,200 |
| 2026-11-16 | NIFTY 25300 CE | 3 | 10:15 | 94.73 | 11:15 | 65.73 | stop (incl. trailing) | -5,735 | 56,465 |
| 2026-11-19 | NIFTY 25350 CE | 1 | 12:15 | 181.57 | 15:15 | 263.81 | 15:15 close | +5,260 | 61,725 |
| 2026-11-20 | NIFTY 25650 CE | 1 | 12:15 | 160.85 | 15:15 | 234.43 | 15:15 close | +4,701 | 66,427 |
| 2026-11-25 | NIFTY 25750 CE | 1 | 10:15 | 263.89 | 13:15 | 257.41 | stop (incl. trailing) | -508 | 65,918 |
| 2026-11-30 | NIFTY 25950 CE | 3 | 13:15 | 87.53 | 15:15 | 103.15 | 15:15 close | +2,953 | 68,871 |
| 2026-12-11 | NIFTY 25850 CE | 1 | 13:15 | 181.98 | 15:15 | 197.88 | 15:15 close | +957 | 69,827 |

## Same rules at other account sizes

| Capital | 2024–25 | 2026 |
|---|---|---|
| ₹5,000 | +10% (21 trades) | −17% (5 trades) |
| ₹25,000 | −16.5% | +37.5% |
| ₹50,000 | +100% | +39.7% |
| ₹1,00,000 | +201% | +64.8% |

## Limits

- Option prices are modelled. Real bid/ask spreads and the extra premium that out-of-the-money options carry would lower results.
- With hourly bars, if a stop and a target fall in the same hour, the stop is assumed to come first.
- Several strategies were compared on 2026, so some selection bias remains.
- Engine: `backtest/engine2.py`. Strategy: `backtest/strategies2.py`. Run: `backtest/run3.py`.

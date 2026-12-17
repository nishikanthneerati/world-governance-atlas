# "Simple Trade" system: his rules vs tweaks

Rs50,000 account, 1 lot per Rs50,000, calls only, all charges and slippage included.
Option prices are modelled (Black-Scholes with the previous day's India VIX), not real fills.

**Status of the 5-year test:** not run yet. It needs 5 years of 5-minute Nifty data from Upstox, and that
download is blocked until the one-line header change and the permission rule are added
(see the conversation). `backtest/yt_compare.py` will rerun this same table on that file.

## Method
Each tweak targets a specific way the system lost money (from `backtest/yt_failures.py`).
Tweaks are tried one at a time. Those that helped on the TRAIN period are combined, and the combination
is then judged on the TEST period, which played no part in choosing it.

## Where it lost money
- Hourly bars, Apr 2024 - Dec 2026, 56 trades:
  - The Supertrend never flipped within a day, so every trade was held to the close.
  - The 8 worst trades lost Rs3,000-11,000 each, all on days when a morning breakout reversed.
  - Quiet days (VIX < 13) lost Rs23,000. Days with the daily chart in an uptrend lost Rs22,000:
    buying an already stretched market.
- 5-minute bars, Sep - Dec 2026, 20 trades:
  - Losses were small and capped by the Supertrend exit (average Rs2,500).
  - Winners held to the close averaged Rs6,600. This is how the system is meant to work.

## Results: hourly bars, train Apr 2024 - Jun 2025, test Jul 2025 - Dec 2026
| Version | Train return | Train max DD | Test return | Test max DD |
|---|---|---|---|---|
| His rules | +45.2% | -17.3% | -58.1% | -58.1% |
| Hard stop -30% | +19.6% | -28.3% | -41.9% | -54.3% |
| Trailing stop 25% | +46.1% | -12.9% | -28.7% | -46.1% |
| Skip expiry day | +20.0% | -18.0% | -42.1% | -48.6% |
| Skip VIX < 13 | +44.7% | -13.4% | -6.8% | -24.0% |
| Only with daily uptrend | +16.9% | -17.3% | -60.4% | -60.6% |
| Mirrored puts | +42.8% | -21.0% | -85.2% | -87.2% |
| Combined (trailing stop, picked on train) | +46.1% | -12.9% | -28.7% | -46.1% |

## Results: 5-minute bars, train 19 Sep - 31 Oct 2026, test 1 Nov - 16 Dec 2026
These periods are very short: 7 and 13 trades. Treat this as a sanity check, not evidence.

| Version | Train return | Test return | Test max DD |
|---|---|---|---|
| His rules | +25.0% | +57.4% | -8.6% |
| Trailing stop 25% | +26.5% | +31.6% | -7.5% |
| Skip VIX < 13 | +34.9% | +57.4% | -8.6% |
| No entries after 14:00 | +12.4% | +60.4% | -8.6% |
| Mirrored puts | +83.2% | +81.0% | -14.3% |
| Combined (trailing stop + skip VIX < 13) | +36.5% | +31.6% | -7.5% |

Full tables: `backtest/results/yt_compare_1h.csv`, `backtest/results/yt_compare_5m.csv`.

## Takeaways
1. On 5-minute bars, his timeframe, his rules made money in late 2026. The tweaks did not beat them
   out of sample. That window was a strong rally, so it flatters any buy-the-breakout system.
2. On hourly bars the system lost badly from mid-2025. Skipping quiet days (VIX < 13) cut the damage
   the most: -6.8% instead of -58%. A 25% trailing stop also helped. But nothing turned it profitable.
3. The tweak worth carrying into the 5-year test is "skip days with VIX < 13". It never made things
   worse in a way that mattered: hourly test -6.8% vs -58%; on 5-minute bars, train +35% vs +25%,
   test unchanged. It is still based on few trades.

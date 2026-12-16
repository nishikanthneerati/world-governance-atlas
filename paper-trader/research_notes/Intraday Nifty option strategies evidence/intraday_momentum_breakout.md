# Evidence-backed intraday momentum and breakout rules for equity indices (Nifty / Bank Nifty / SPY)

Research note, Dec 2026. Network limits: full-text fetches of SSRN, arXiv, RePEc, unisg.ch (Zarattini papers), quantinsti, cxoadvisory, mql5, quantconnect, thealgobench and substack were blocked in this session. Most numbers below come from search-result abstracts/summaries plus one GitHub replication page. Items marked [UNVERIFIED - from memory of the paper] were NOT confirmed by a source in this session and must be checked before use.

## Q1. Gao, Han, Li, Zhou (2018, JFE) "Market intraday momentum"

### Takeaway
The first half-hour return of the S&P 500 ETF, measured from the previous day's close (so it includes the overnight gap), predicts the last half-hour return of the same day. The effect is real but small (R² 1.6%, about 6.67% a year from a once-a-day timing trade). Later work extends it to most developed markets and links it to gamma hedging. It gives one trade per day at most.

### Cited Findings
- Publication: Gao, Han, Li, Zhou, Journal of Financial Economics 129(2), 2018, pp. 394-414 — [EconPapers](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414); [WUSTL profile](https://profiles.wustl.edu/en/publications/market-intraday-momentum/)
- Data: high-frequency SPY, 1993-2013. Signal: the first half-hour return "as measured from the previous day's market close" predicts the last half-hour return. The effect also holds for 10 other actively traded domestic and international ETFs — [EconPapers abstract](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414)
- Predictive R²: 1.6% using the first half-hour alone, 2.6% when the 12th half-hour (second-to-last) return is added. Out-of-sample R² is 1.2% — [Alpha Architect summary](https://alphaarchitect.com/2014/08/attention-prop-traders-the-first-half-hour-of-trading-predicts-the-last-half-hour/)
- Predictability rises with volatility and volume. It is stronger when the first half-hour return is positive. A timing strategy based on the sign of the first half-hour return earns 6.67% a year — [EconPapers](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414)
- Proposed causes: infrequent rebalancing (some investors trade in the first half-hour, others in the last) and late-informed traders acting near the close — [Alpha Architect](https://alphaarchitect.com/2014/08/attention-prop-traders-the-first-half-hour-of-trading-predicts-the-last-half-hour/)
- An earlier working-paper version used data from Jan 4 1999 to Dec 31 2012 — [EconPapers search summary](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414); working paper PDF: [mql5 mirror](https://c.mql5.com/forextsd/forum/173/intraday_momentum_-_the_first_half-hour_return_predicts_the_last_half-hour_return.pdf)
- Replication in 16 developed markets: Li, Sakkas and Urquhart (2022, Journal of Financial Markets, vol. 57) find the first half-hour return significantly predicts the last half-hour return in 12 of 16 markets. It is significant both in- and out-of-sample and strongest when liquidity is low, volatility is high and information arrives in discrete jumps — [RePEc](https://ideas.repec.org/a/eee/finmar/v57y2022ics138641812100001x.html); [Reading repository](https://centaur.reading.ac.uk/95566)
- Baltussen, Da, Lammers and Martens (2021, JFE) "Hedging demand and market intraday momentum": more than 60 futures on equities, bonds, commodities and FX, 1974-2020. Market intraday momentum shows up broadly and is driven by hedging of short gamma (option market makers, leveraged/inverse ETFs). It is much stronger on days with negative net gamma exposure (NGE) and not significant on positive-NGE days — [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S0304405X21001598); [ND PDF](https://www3.nd.edu/~zda/intramom.pdf); [Alpha Architect](https://alphaarchitect.com/2021/02/01/hot-topic-does-gamma-hedging-actually-affect-stock-prices/)
- Single stocks behave differently. An individual stock's return earlier in the day negatively predicts its last-half-hour return in the cross-section ("End-of-Day Reversal", Baltussen, Da, Soebhag) — [ND PDF](https://www3.nd.edu/~zda/EOD.pdf)
- India: a ResearchGate item titled "Hedging Demand and Intraday Momentum within the Indian Stock Market" reportedly finds strong intraday momentum into the last half hour. Only its title and snippet were seen; authors, sample and method were not checked — [ResearchGate](https://www.researchgate.net/publication/383567351_Hedging_Demand_and_Intraday_Momentum_within_the_Indian_Stock_Market)
- India, practitioner blog (not peer-reviewed): a Nifty synthetic-futures rule traded in the direction of the first 15 minutes, held from 14:45 to close. It reports about +2,600 Nifty points after costs over the last 18 months but about −1,100 points over the 2.2 years before. The edge is regime-dependent — [The Algo Bench (search snippet; page not fetchable)](https://thealgobench.com/strategies/nifty-intraday-momentum/)

### Implementation spec (Nifty adaptation)
- Paper rule: r1 = price at 10:00 / previous close − 1. If r1 > 0, buy at 15:30 and sell at 16:00. If r1 < 0, short (or stay flat in a long-only version). Hold one position per day for 30 minutes.
- Nifty mapping (NSE 09:15-15:30): r1 = Nifty at 09:45 / previous close at 15:30 − 1. Enter at 15:00 in the direction of r1 and exit at 15:30. Optional filter: also require the 14:30-15:00 return to agree (the paper's "12th half-hour" add-on).
- Optional filters from the evidence: trade only when |r1| is large or the day is high-volatility or high-volume. Baltussen et al. suggest it works best when dealers are short gamma (on Nifty this would need option OI and gamma data).

### Inferences
- Expected edge per trade is a few basis points of index. On Nifty options, the bid-ask spread and theta in the last 30 minutes could eat most of it. This is a filter or add-on, not a stand-alone source of 5% a day.
- One signal per day at most.

### Gaps
- Exact Sharpe of the Gao et al. timing strategy: not confirmed (abstract gives only 6.67% a year).
- Whether Nifty is in Baltussen et al.'s 60+ futures sample: not confirmed.
- No peer-reviewed Nifty/Bank Nifty replication of Gao et al. with costs was found. The Indian ResearchGate paper was not readable.

## Q2. Zarattini, Aziz, Barbon (2024/2025) "Beat the Market: An Effective Intraday Momentum Strategy for S&P500 ETF (SPY)"

### Takeaway
This is the best-documented recent intraday index rule. It trades only when price leaves a "noise area" built from the 14-day average move-from-open at each time of day. It checks only on the half hour, trails with VWAP, sizes to volatility and is flat at the close. The paper reports 19.6% a year net and a Sharpe of 1.33 for 2007-2024. Independent out-of-sample tests show lower Sharpe (about 1.1), heavy dependence on volatile regimes, and Sharpe near zero from 2025 onward.

### Cited Findings
- SFI Research Paper 24-97. First version May 10 2024, revised Feb 3 2025. Fourth place at the Quantpedia Awards 2025 — [SFI](https://www.sfi.ch/fr/publications/n-24-97-beat-the-market-an-effective-intraday-momentum-strategy-for-s-p500-etf-spy); [EconPapers](https://econpapers.repec.org/RePEc:chf:rpseri:rp2497); [FSI news](https://fsi.unisg.ch/de/newsdetail/news/quantpedia-awards-2025-fsis-barbon-and-team-secure-4th-place-with-intraday-momentum-strategy/)
- Reported results 2007 to early 2024, net of costs: total return 1,985%, annualized 19.6%, Sharpe 1.33. Max drawdown about −25% (secondary summary). Effectiveness depends on volatile market regimes — [EconPapers abstract](https://econpapers.repec.org/RePEc:chf:rpseri:rp2497); [cxoadvisory summary (snippet)](https://www.cxoadvisory.com/momentum-investing/complex-intraday-time-series-momentum-strategy-applied-to-spy/)
- Noise area: for each minute of the day, σ is the average absolute move from the open at that minute over the prior 14 days. The bands sit around the open and widen through the day. Gap handling: the bands are anchored to max/min(Open, previous Close), so the upper band is pushed up after a prior gap-down — [GitHub replication (Brusco)](https://github.com/giovannibrusco/zarattini-2024-momentum-spy); [cxoadvisory snippet](https://www.cxoadvisory.com/?p=45565)
- Entry: checked only every half hour, 10:00-15:30 New York time. A close above the upper band means buy; a close below the lower band means sell short — [replication summaries via search](https://github.com/PazSheimy/spy-intraday-momentum-oos); [Brusco repo](https://github.com/giovannibrusco/zarattini-2024-momentum-spy)
- Trailing stop: a long exits below max(upper band, VWAP); a short exits above min(lower band, VWAP). Positions are flat at 16:00 with no overnight holds — [Brusco repo](https://github.com/giovannibrusco/zarattini-2024-momentum-spy); [cxoadvisory snippet](https://www.cxoadvisory.com/?p=45565)
- Sizing: 2% daily volatility target, capped at 4x leverage — [Brusco repo](https://github.com/giovannibrusco/zarattini-2024-momentum-spy)
- Out-of-sample replication (Brusco, GitHub; SPY Jul 2020-Jul 2026, ES May 2024-Jul 2026, costs about 0.4 bp per round trip): SPY Sharpe 1.11 vs 1.33 in the paper. Alpha +16.7% a year (t = 2.85), beta about 0. Per trade: +2.6 bp, win rate 41%, payoff ratio 1.69. Sharpe 1.4-2.0 in each year 2020-2024. 2022: +25.8% vs SPY −19.5%. From 2025 onward, Sharpe about 0 on both SPY and ES. Walk-forward parameter selection gave Sharpe 0.57 vs 0.92 for the fixed config — [GitHub](https://github.com/giovannibrusco/zarattini-2024-momentum-spy)
- Other replications (titles and snippets only): an out-of-sample test argues the results were "entirely in-sample" — [Larry Swedroe substack](https://larryswedroe.substack.com/p/when-beat-the-market-meets-the-real). A Nasdaq rebuild found "long survives, short is a mirage" — [EdgeLab blog](https://edgelabtrading.com/blog/zarattini-intraday-momentum-nasdaq/). A 16-year ES/NQ futures replication after costs exists — [VigorTas GitHub (404 at fetch time)](https://github.com/VigorTas/beat-the-market-replication); [Quantitativo](https://www.quantitativo.com/p/intraday-momentum-for-es-and-nq)
- [UNVERIFIED - from memory of the paper] Exact formulas: σ(t) = mean over the last 14 days of |Close(t)/Open − 1|; UpperBound(t) = max(Open, PrevClose) × (1 + σ(t)); LowerBound(t) = min(Open, PrevClose) × (1 − σ(t)). Cost assumptions of about $0.0035/share commission plus $0.001/share slippage. Check these against the SSRN PDF (id 4824172).

### Implementation spec (Nifty 5-min or 30-min bars)
- Each day, for each bar time t, compute σ(t) = mean over 14 prior days of |Close_t/Open_day − 1|. Upper = max(Open, PrevClose)·(1+σ(t)); Lower = min(Open, PrevClose)·(1−σ(t)).
- Check at 09:45, 10:15, ..., 15:15 IST (half-hour marks after the first 30 minutes). Go long if close > Upper, short if close < Lower. For options: buy an ATM/ITM CE or PE respectively.
- Stop on half-hour checks: long exits if close < max(Upper, VWAP); short exits if close > min(Lower, VWAP). Flat by about 15:20.
- Re-entry is allowed later in the day if the band is broken again. This gives roughly 0-3 signals per day; most days are 0 or 1.

### Inferences
- The signal works on the underlying index. Using it with bought options adds theta and spread drag. With a 41% win rate and a 1.69 payoff, there will be long losing streaks. The edge per trade (+2.6 bp of underlying) is tiny compared with Nifty option spreads.
- The rule makes money mainly in high-volatility trending regimes. Its 2025-26 out-of-sample Sharpe is about 0.

### Gaps
- The full paper text could not be fetched (unisg.ch and SSRN blocked), so the exact cost assumptions and trade counts per year are unconfirmed.
- No published Nifty application of the noise-area rule was found.

## Q3. Zarattini & Aziz (2023) / Zarattini, Barbon, Aziz (2024): 5-minute opening range breakout (ORB)

### Takeaway
ORB works in the papers mainly because of stock selection ("Stocks in Play" with abnormal opening volume), not because of the breakout rule itself. On plain indices the evidence is weak. A 5-index replication blog reports "gross reproduced, net zero" after costs.

### Cited Findings
- "Can Day Trading Really Be Profitable?" (Zarattini & Aziz, SSRN 4416622, 2023): 5-minute ORB on QQQ/TQQQ, 2016-2023. TQQQ ORB +1,484% vs +169% for passive QQQ — [SSRN](https://papers.ssrn.com/abstract=4416622)
- "A Profitable Day Trading Strategy For The U.S. Equity Market" (Zarattini, Barbon, Aziz, SSRN 4729284, 2024): more than 7,000 US stocks, 2016-2023. The top 20 Stocks in Play returned more than 1,600% net, Sharpe 2.81, annualized alpha 36%. Profits are largest with a 5-minute opening range — [EconPapers rp2498](https://econpapers.repec.org/RePEc:chf:rpseri:rp2498); [paper PDF mirror](https://www.wealth-lab.com/api/discussion/download/pdf/8007-ssrn-4729284-1-pdf)
- Universe screen: open > $5, 14-day average volume ≥ 1M shares, ATR(14) > $0.50. Relative volume = first-5-minute volume today / average first-5-minute volume over the last 14 days. Take the top 20 names with relative volume ≥ 100%. Buy a break of the 5-minute high (short a break of the low). Secondary summary: +1,637% total, 41.6% IRR, 2016-2023 — [cxoadvisory snippet](https://www.cxoadvisory.com/individual-investing/intraday-trading-of-overactive-stocks-via-opening-range-breakout/); [danfin](https://danfin.net/opening-range-breakout-research)
- An implementation puts the stop at the opposite end of the opening range with exit at end of day. It rejects stops under 0.2% or over 3% (implementer choice) — [jlmn-code GitHub](https://github.com/jlmn-code/bot_intradia_orb)
- A QuantConnect recreation reports Sharpe about 2.4 and beta −0.04, vs 0.84 for SPY buy-and-hold — [QuantConnect (snippet)](https://www.quantconnect.com/research/18444/opening-range-breakout-for-stocks-in-play/)
- Critiques: plain ORB is weak, and relative-volume selection does almost all the work — [DanFin](https://danfin.net/opening-range-breakout-research). One GitHub replication with costs reports "Failed" — [OMV0601/ORB](https://github.com/OMV0601/ORB). QuantInsti found that removing one Monday turned the classic version into a loser — [QuantInsti (snippet)](https://www.quantinsti.com/articles/opening-range-breakout-strategy/). A replication on five indices: "gross reproduced, net zero" (blog) — [MQL5 blog](https://www.mql5.com/en/blogs/post/776235)
- [UNVERIFIED - from memory] QQQ ORB rules in SSRN 4416622: the direction of the first 5-minute candle sets the trade side (bullish candle, long only on that day). Stop at the opposite extreme of the first candle. Target 10R, otherwise exit at the close. Risk 1% of equity per trade, max leverage 4x.

### Inferences
- On Nifty or Bank Nifty indices there is no stock selection, so the part of ORB that carries the edge is missing. Expect a near-zero net edge, especially through options.
- 15-minute ORB on Bank Nifty is widely promoted by Indian vendors and blogs (e.g. onetradejournal, TradingView scripts), but none publish audited, cost-inclusive, out-of-sample results — [onetradejournal](https://onetradejournal.com/strategies/fifteen-minute-orb-strategy)

### Gaps
- No peer-reviewed ORB study on Nifty or Bank Nifty was found.

## Q4. VWAP-based intraday rules with evidence

### Takeaway
The best evidence for VWAP in an index rule is as the trailing stop in Zarattini et al. (2024/25). No stand-alone peer-reviewed "VWAP cross" index strategy with cost-inclusive results was found in this session.

### Cited Findings
- VWAP is the trailing stop in the noise-area strategy: max(UpperBand, VWAP) for longs and min(LowerBand, VWAP) for shorts — [Brusco GitHub](https://github.com/giovannibrusco/zarattini-2024-momentum-spy)

### Gaps
- No standalone VWAP-reversion or VWAP-trend study on indices was located. Fetch limits prevented deeper search.

## Q5. Indian-market intraday studies and costs

### Takeaway
India-specific evidence is thin. Nifty futures show U-shaped intraday volatility. An older Nifty study found an open-jump effect (the first 20 minutes) and an end-of-session effect. One unverified paper claims Baltussen-style momentum into the close. A practitioner backtest shows the Nifty last-half-hour momentum edge switching from loss to profit by regime. No peer-reviewed study shows a cost-surviving Nifty or Bank Nifty intraday option strategy.

### Cited Findings
- Singh and Gangwar (2018), Nifty futures, 1-minute data 2011-2018: U-shaped intraday volatility, with hourly volatility falling over the sample — [MPRA 89689](https://mpra.ub.uni-muenchen.de/89689/)
- Asian Journal of Management (2017): Nifty 50 time-of-day effects, an open-jump and an end-of-session effect. After rolling settlement, only the first 20 minutes show significant returns — [IndianJournals](https://indianjournals.com/article/ajm-8-3-082)
- Indian hedging-demand/intraday momentum paper (abstract only) — [ResearchGate](https://www.researchgate.net/publication/383567351_Hedging_Demand_and_Intraday_Momentum_within_the_Indian_Stock_Market)
- Nifty practitioner backtest, last-half-hour momentum: profit over the most recent 18 months, loss over the 2.2 years before (blog) — [The Algo Bench](https://thealgobench.com/strategies/nifty-intraday-momentum/)
- Cost note: the all-in cost of a one-lot Bank Nifty futures round trip (brokerage, STT, exchange, SEBI, stamp, GST) is quoted by blogs at anywhere from about ₹255-280 to ₹900-1,000. The estimates conflict, so check the broker's calculator — [search summary of blog sources](https://onetradejournal.com/strategies/fifteen-minute-orb-strategy)

### Gaps
- No NSE or IIM working paper on intraday momentum or ORB profitability net of costs was found (the iima.ac.in search hit was not relevant or verified).

## Q6. Signals per day

### Takeaway
All the well-evidenced rules are low-frequency. Gao et al. gives at most 1 trade a day. The noise-area rule gives about 0-2 a day (on many days price never leaves the band). Index ORB gives 1 a day. The aim of 2-3 trades a day is above what the evidence supports for any single rule.

### Cited Findings
- Gao et al.: one decision per day (sign of r1, held for the last 30 minutes) — [EconPapers](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414)
- Noise-area rule: checks on half-hour marks only. A win rate of 41% with +2.6 bp per trade implies many small trades and few large winners — [Brusco GitHub](https://github.com/giovannibrusco/zarattini-2024-momentum-spy)
- ORB: one breakout per instrument per day. The 2.81 Sharpe came from spreading this across 20 different stocks a day, not from repeated trades on one index — [EconPapers rp2498](https://econpapers.repec.org/RePEc:chf:rpseri:rp2498)

### Inferences
- Getting 2-3 trades a day on Nifty means combining separate rules (for example a noise-area breakout in the morning plus last-half-hour momentum), not loosening one rule's thresholds. Loosening thresholds is the overfitting route that the Brusco walk-forward test penalized (Sharpe 0.57 vs 0.92).
- Nothing in this literature supports +5% a day on capital. The best published index rule (19.6% a year) earns roughly 0.07% a day on average.

### Gaps
- Exact trade counts per year for the noise-area strategy were not available (paper not fetchable).

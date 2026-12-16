# Oscillators, Mean Reversion, Elliott Waves and Technical-Analysis Profitability: Evidence for Index Short-Term Trading (research notes, Dec 2026)

Method note: 16 searches/fetch attempts. Direct page fetches to ideas.repec.org, chartschool.stockcharts.com and irejournals.com failed (hosts not allowed in this session's network), so several findings rest on search-result abstracts and summaries rather than full-text reading. Where that matters it is flagged.

## 1. Connors RSI(2), IBS, and similar short-term mean reversion on indices

### Takeaway
The rules are simple and well documented. RSI(2) is long only above the 200-day SMA, buys when RSI(2) is at or below 5 (or 10), and exits when the close is above the 5-day SMA. IBS buys when the close sits in the bottom 20% of the day's range. The original evidence is in-sample practitioner work (Connors, 1995-2007) with no data-snooping correction. Recent independent backtests show high win rates (around 70%) but losses larger than wins, and on one vendor's 2016-2026 S&P 500 test the result was far below buy-and-hold. IBS has some academic support (an arXiv preprint and a 2013 working paper) at the daily ETF level. No peer-reviewed out-of-sample decay study was found, and intraday RSI(2) versions look weak.

### Cited Findings
- **Exact RSI(2) rules (Connors, practitioner).** Trend filter: long only when price is above the 200-day SMA, short only below it. Long entry: RSI(2) at or below 5 (stricter) or below 10 (commonly published). Long exit: close above the 5-day SMA, usually at market on close. The short side mirrors this: RSI(2) above 95 below the 200-day SMA, exit on a move below the 5-day SMA. — [StockCharts ChartSchool RSI(2)](https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2); [Alpha Algo Trading Research](https://algotr.substack.com/p/this-simple-mean-reversion-strategy); [LuxAlgo RSI-2](https://www.luxalgo.com/library/concept/rsi-2.md). These are summaries; the primary page could not be fetched.
- StockCharts notes that RSI(2) signals can be early, because the existing move often continues after the signal. — [StockCharts](https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2) (via search summary)
- Oxford Strategies found that an RSI-based exit is not significantly better or worse than the 5-day moving-average exit (practitioner). — [oxfordstrat.com](https://oxfordstrat.com/?p=16273)
- **Original evidence is in-sample.** Connors' 2008 book, *Short Term Trading Strategies That Work*, tested on daily S&P 500 and stock data from 1995 to 2007. CXO Advisory's critique says the tests are hypothetical, do not correct for data snooping, and are not out of sample, so they likely overstate what traders could expect. — [CXO Advisory](https://cxoadvisory.com/technical-trading/a-few-notes-on-short-term-trading-strategies-that-work)
- **Recent independent backtest (vendor), S&P 500 CFD, Oct 2016 to Oct 2026:** CAGR +1.7% versus +13.5% for buy-and-hold. There were 73 trades with a 71.2% win rate, an average win of +1.22% and an average loss of -2.10%. This is a single vendor test. — [Backtrex](https://backtrex.com/en/backtests/connors-rsi-2-sp-500)
- One practitioner Substack says the edge has survived more than 17 years out of sample on E-mini futures, but it promotes its own VIX-filtered variant and its method is unverified. — [Alpha Algo Trading Research](https://algotr.substack.com/p/this-simple-mean-reversion-strategy). Another Substack titled "The 2-Period RSI: A Simple System That Still Earns Its Keep" also claims persistence. — [backtest.substack](https://backtest.substack.com/p/the-2-period-rsi-a-simple-system)
- **Intraday RSI(2):** An MQL5 article tested Connors RSI(2) rules on intraday S&P 500 CFD bars. In the classic version, the average profit roughly matched the average loss, which means no meaningful edge before costs. — [MQL5 article 17636](https://www.mql5.com/en/articles/17636)
- **IBS definition and rules.** IBS = (Close − Low) / (High − Low), ranging from 0 to 1. Pagonidis (2013), "The IBS Effect: Mean Reversion in Equity ETFs", found that IBS below 0.2 tends to precede next-day gains and IBS above 0.8 tends to precede declines. Pandey & Joshi (arXiv 2306.12434, June 2023; not peer-reviewed) confirmed these thresholds on recent country-ETF data. They then traded long the lowest-IBS ETF and short the highest. Long-only versions had higher Sharpe ratios than short-only versions, and performance fell when IBS was computed over 2 days. The authors caveat that real-world costs may differ. — [arXiv 2306.12434](https://arxiv.org/abs/2306.12434v1)
- IBS applied to ES/NQ/YM index futures exists only as practitioner write-ups. — [Alpha Algo Trading Research](https://algotr.substack.com/p/the-mean-reversion-portfolio-that)

### Inferences
- Connors-type rules are daily-bar, multi-day holds (typically 2 to 6 days) with a trend filter. They are not intraday scalps. Their edge is a high win rate with small average gains, which makes them very sensitive to costs and slippage. Option bid-ask spreads and theta on Nifty weekly options would hit harder than futures costs do.
- Mean-reversion parameters (RSI 2, thresholds 5/10, IBS 0.2/0.8) transfer to hourly bars only by assumption. The one intraday test found showed no edge.
- These rules are worth backtesting on Nifty daily data as a reference, and on hourly data only with strict out-of-sample splits and full costs.

### Gaps
- No peer-reviewed paper was found that measures RSI(2) out-of-sample decay on indices.
- Connors' own published statistics (win %, average gain per trade) were not verified from primary text.
- Pagonidis (2013) was not retrieved directly.
- No Nifty-specific RSI(2) or IBS study was found.

## 2. Intraday mean reversion and momentum evidence on index futures (including India)

### Takeaway
At the daily horizon, peer-reviewed evidence shows index return autocorrelation turned negative in the 2000s across 20 major indexes, which supports short-term reversal. Within the day, the best-documented index effect is momentum, not reversal: the first half-hour return predicts the last half-hour return (Gao et al., JFE 2018). A strong practitioner/working-paper breakout strategy on SPY builds on this. No rigorous Nifty intraday reversal study was found.

### Cited Findings
- **Baltussen, van Bekkum & Da (JFE 2018), 20 major indexes in 15 countries.** Daily AR(1) coefficients in index returns were positive for decades, declined from the 1980s, switched sign during the 2000s, and have stayed negative since. The authors link this to the growth of indexing and caveat that the link could be spurious. — [Baltussen, van Bekkum & Da, JFE 2018 PDF](https://personal.eur.nl/vanbekkum/2018%20JFE%20BaltussenVanBekkumDa.pdf)
- A 2013 CFA Institute blog estimated the S&P 500 Hurst exponent at 0.61 for the first half of its history and 0.46 for the second half, a shift toward mean reversion. — [CFA Institute blog](https://blogs.cfainstitute.org/?p=3915)
- **Gao, Han, Li & Zhou, "Market Intraday Momentum," JFE 2018 (129(2):394-414).** Data: SPY at high frequency, 1993-2013. The first half-hour return (measured from the prior close) predicts the last half-hour return. In-sample R² is about 1.6%, or 2.6% when the 12th half-hour return is added. Out-of-sample R² is about 1.2-1.4%. The effect is stronger on high-volatility, high-volume days and when the first half-hour is positive. A timing strategy based on the sign of the first half-hour earned about 6.67% a year (one summary says 6.34%). — [RePEc JFE](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:2:p:394-414); [working paper PDF](https://www3.nd.edu/~zda/intramom.pdf); [Alpha Architect summary](https://alphaarchitect.com/2014/08/attention-prop-traders-the-first-half-hour-of-trading-predicts-the-last-half-hour/)
- Follow-up work finds that the overnight component drives much of the first-half-hour predictability, and reports related effects in Chinese markets. — [Adelaide repository](https://digital.library.adelaide.edu.au/dspace/bitstream/2440/141224/2/hdl_141224.pdf); [Hull repository](https://hull-repository.worktribe.com/OutputFile/3016448)
- **Zarattini, Aziz & Barbon, "Beat the Market: An Effective Intraday Momentum Strategy for SPY" (SFI working paper 24-97, May 2024, not peer-reviewed).** A "Noise Area" is built from the average intraday move over the prior 14 days. The strategy goes long or short when price breaks out of it and uses dynamic trailing stops. Results for 2007 to early 2024: total return 1,985% net of costs, 19.6% annualized, Sharpe 1.33. CXO Advisory reports a max drawdown of about -25% and notes the test is in-sample. — [SFI](https://www.sfi.ch/de/publications/n-24-97-beat-the-market-an-effective-intraday-momentum-strategy-for-s-p500-etf-spy); [CXO Advisory](https://www.cxoadvisory.com/?p=45565)
- **India, adjacent evidence only:**
  - Nifty 50 futures 1-minute data (2011-2018) show a U-shaped intraday volatility pattern, with higher volatility at the open and close. — [MPRA 89689](https://mpra.ub.uni-muenchen.de/89689/)
  - A Nifty 200 study (2004-2024) finds a Hurst exponent below 0.5 and a mean-reversion half-life of about 51 days, a daily or multi-week horizon rather than intraday. — [Cogent Business & Management 2022 via search](https://informahealthcare.com/doi/abs/10.1080/23311975.2022.2100616)
  - Day trades are about 30% of Nifty futures trades and 46% of Nifty options trades. — [UI ICMR](https://scholarhub.ui.ac.id/icmr/vol16/iss2/2)
- A QuantInsti EPAT student project tested a 15-minute Nifty futures trend-following strategy (Heikin Ashi, WMA, RSI, ADX) on 1-minute TrueData from 2015 to 2024. It charged costs, filled at the next-bar open with slippage, and reported a profit factor of 1.72. This is an in-sample, non-peer-reviewed student project. — [QuantInsti blog](https://blog.quantinsti.com/epat-project-intraday-nifty-futures-strategy-heikin-ashi-adx/)
- A guide reports a 58% win rate and 1.4 reward-to-risk for a 5-minute VWAP-EMA setup on Nifty, with no methodology disclosed. Treat it as unverified marketing. — [tradingzenith](https://tradingzenith-net.pages.dev/artigos/nifty-intraday-scalping-strategy-2026)

### Inferences
- For Nifty intraday work, the stronger-evidenced hypotheses are:
  - **Intraday momentum or breakout**, meaning the first-half-hour sign predicts the last-hour direction, or a noise-band breakout.
  - **Daily or multi-day reversal**, meaning buying index weakness. Baltussen et al. show the latter at the daily level.
- Pure 5-minute oscillator reversal has the weakest support.
- The Gao et al. edge is small (R² about 1-2%; about 6-7% a year on the underlying with one trade a day). That is orders of magnitude below a 5%-a-day target.

### Gaps
- No peer-reviewed test of intraday reversal or momentum specifically on Nifty futures or Nifty options was found.
- No check was found on whether Gao et al. intraday momentum holds on Nifty.

## 3. Elliott wave theory and Fibonacci retracements: rigorous tests

### Takeaway
There is no strong, independently replicated, peer-reviewed evidence that Elliott wave counts predict index prices out of sample. Fibonacci ratios do not show up at turning points more often than chance in the main bootstrap test on the Dow (Batchelor & Ramyar, 2006). Because wave counting is subjective, it is also hard to backtest mechanically.

### Cited Findings
- **Batchelor & Ramyar, "Magic Numbers in the Dow" (Cass Business School discussion paper, 2006).** They identified DJIA turning points and tested whether trend ratios cluster around Fibonacci ratios, using a block bootstrap. A few significant ratios appear, but no more than chance would produce given the number of tests, so the Fibonacci clustering hypothesis is rejected. — [City, University of London open access](https://openaccess.city.ac.uk/16276/)
- Wikipedia summarizes backtests across thousands of stocks finding that 38%, 50% and 62% retracements were no likelier than other retracement values. It also says Arthur Merrill found no reliable standard retracement. This is a secondary source. — [Wikipedia: Fibonacci retracement](https://en.wikipedia.org/wiki/Fibonacci_retracement)
- An HKUST student project on Vanguard ETFs found Fibonacci-based trading significantly underperformed passive holding. — [HKUST project PDF](https://cse.hkust.edu.hk/~rossiter/independent_studies_projects/fibonacci_trading/fibonacci_trading.pdf)
- A 2021 paper on US energy stocks and energy cryptocurrencies reports that Fibonacci retracement captured energy stock moves better than crypto moves. This is a narrow, single-sector result. — [PMC8752186](https://pmc.ncbi.nlm.nih.gov/articles/PMC8752186)
- A Nazarbayev University capstone (2023) tested Elliott patterns on daily FX with probabilistic pattern models. Per the abstract, it found no statistically significant predictive power. — [NU repository](https://nur.nu.edu.kz/handle/123456789/7226)
- D'Angelo & Grimaldi (2017, *International Business Research*) tested Elliott waves on currency data. Only the abstract was found, and the results were not verified. — [RePEc](https://econpapers.repec.org/RePEc:ibn:ibrjnl:v:10:y:2017:i:6:p:1-18)
- A 2019 *Estudios de Economía Aplicada* paper applied Elliott waves to Portugal's PSI20 index. It cites mixed earlier literature, some of it claiming significant forecasting power. — [Dialnet PDF](https://dialnet.unirioja.es/descarga/articulo/6963173.pdf)
- A vendor, Elliott Wave Research (Rich Swannell), reported in its own testing that in about 65% of instruments the theory was too unreliable to trade. This is self-reported and not peer-reviewed. — [Scribd](https://www.scribd.com/doc/7136714/Elliot-Waves-by-Rich-Swannell)

### Inferences
- Elliott waves and Fibonacci levels are poor candidates for a mechanical Nifty backtest. They have no robust evidence base, and their subjectivity invites look-ahead bias, since a wave count is easy to assign in hindsight.
- If used at all, they should be reduced to testable proxies (for example zig-zag swing retracements) and judged against random-level benchmarks.

### Gaps
- No peer-reviewed out-of-sample Elliott wave test on equity indexes was found.
- No India-specific Elliott or Fibonacci study was found.

## 4. Big-picture technical-analysis evidence: Park & Irwin, STW, Bajgrowicz & Scaillet, Lo et al., and India

### Takeaway
The consensus is that simple technical rules looked profitable on US stock indexes up to roughly the late 1980s or early 1990s. Once data snooping is corrected and realistic costs are charged, the profits mostly disappear, and the best rules cannot be identified in advance. Evidence for emerging markets, including India, is more positive before costs but fragile after them.

### Cited Findings
- **Park & Irwin (2007), *Journal of Economic Surveys* 21(4):786-826.**
  - Of 95 modern studies, 56 are positive, 20 negative and 19 mixed. The 2004 working-paper version counted 92 studies (58 / 24 / 10).
  - Early studies found TA profitable in FX and futures markets but not in stock markets.
  - Modern studies found consistent economic profits in various markets at least until the early 1990s.
  - The authors flag widespread data snooping, ex-post rule selection, and problems in estimating risk and costs. — [RePEc](https://econpapers.repec.org/RePEc:bla:jecsur:v:21:y:2007:i:4:p:786-826); [AgEcon working paper](https://ageconsearch.umn.edu/record/37487/files/AgMAS04_04.pdf)
- **Sullivan, Timmermann & White (1999), *Journal of Finance* 54(5):1647-1691.**
  - They test a universe of 7,846 rules (moving averages, filters, support/resistance, channel breakouts, on-balance volume) on about 100 years of daily DJIA data, using White's Reality Check to correct for data snooping.
  - The best rule looked significant over the long history, but the Brock-Lakonishok-LeBaron rules did not carry over to the 1987-1996 out-of-sample period.
  - Secondary accounts summarize the result as TA losing predictive power for major US indexes after the mid-1980s. — [RePEc](https://econpapers.repec.org/RePEc:bla:jfinan:v:54:y:1999:i:5:p:1647-1691); [PDF](https://bashtage.github.io/kevinsheppard.com/files/teaching/mfe/advanced-econometrics/Sullivan_Timmermann_White.pdf); universe size per [Bajgrowicz & Scaillet summary](https://ideas.repec.org/p/chf/rpseri/rp0805.html). The out-of-sample result is per Park & Irwin's description; exact p-values were not verified.
- **Bajgrowicz & Scaillet (2012), *JFE* 106(3):473-491.**
  - They take the same 7,846-rule DJIA universe from 1897 to 2011 and apply a false discovery rate (FDR) method, which is more powerful than the Reality Check.
  - Investors could never have picked the future best rules in advance (persistence fails).
  - Even in-sample, performance is completely offset by low transaction costs.
  - The results call into question the reported economic value of TA, even for early periods. — [RePEc JFE](https://econpapers.repec.org/RePEc:eee:jfinec:v:106:y:2012:i:3:p:473-491); [working paper](https://ideas.repec.org/p/chf/rpseri/rp0805.html); [PDF](https://bashtage.github.io/kevinsheppard.com/files/teaching/mfe/advanced-econometrics/Bajgrowicz_Scaillet.pdf)
- **Lo, Mamaysky & Wang (2000), *Journal of Finance* 55(4):1705-1765.**
  - They used kernel regression to automate chart-pattern recognition (head-and-shoulders, double bottoms and others) on US stocks from 1962 to 1996.
  - Several patterns provide incremental information about the return distribution and may have some practical value.
  - Statistical significance is not the same as trading profit: patterns optimal for detecting anomalies need not be optimal for trading. The paper did not report net trading profits. — [MIT page](https://web.mit.edu/Alo/www/Papers/techanal.html); [NBER w7613](https://www.nber.org/papers/w7613); [CFA digest](https://rpc.cfainstitute.org/-/media/documents/article/cfa-digest/2001/dig-v31-n1-811-pdf.pdf)
- **Recent multi-market FDR study (Financial Markets and Portfolio Management, 2023).** The predictive power of many rules is quickly offset by low costs. At single-trip costs of at least 20 bp, only 5 of 23 developed markets and 4 of 18 emerging markets have significantly outperforming rules. — [Springer s11408-023-00433-2](https://link.springer.com/10.1007/s11408-023-00433-2)
- MSCI-index FDR evidence on technical analysis is in [arXiv 1811.06766](https://arxiv.org/pdf/1811.06766). Its details were not verified.
- **Southeast Asia and China.** Technical rules give statistically significant gross returns, but most are not positive net of costs. On Chinese indexes, costs eliminate the profits completely. — [PMC4583561](https://pmc.ncbi.nlm.nih.gov/articles/PMC4583561); [arXiv 1504.04254](https://arxiv.org/pdf/1504.04254). An HF Chinese index-futures study is at [arXiv 1710.07470](https://arxiv.org/pdf/1710.07470).
- **India.**
  - A 2011 *Quantitative Finance* paper (11(2):287-297) tested moving-average rules on four Indian index series. The returns cannot be fully exploited because of real-world costs (bid-ask spread, brokerage), even though costs have fallen over time. — [RePEc](https://econpapers.repec.org/RePEc:taf:quantf:v:11:y:2011:i:2:p:287-297). This is likely Mitra (2011); the authorship was not confirmed directly.
  - Yadav & Shewale (IRE Journals, low-tier journal) tested 74 simple rules on daily Nifty 50 and Nifty Bank. They selected rules on 2012-2019 data, tested out of sample on 2020-2026, and charged 0.10% per side. The full results could not be retrieved. — [IRE Journals PDF](https://www.irejournals.com/formatedpaper/1725814.pdf)

### Inferences
- Any rule found by searching many parameter combinations on Nifty should be judged with a multiple-testing correction (Reality Check, SPA or FDR) and a true out-of-sample period, charging STT, brokerage, exchange fees and option spreads.
- The academic base rate is that most such rules fail after costs. Higher trade frequency (2-3 trades a day) multiplies the cost drag.
- Nothing in this literature supports compounding returns anywhere near 5% a day. The best documented edges are a few percent to roughly 20% a year on the underlying.

### Gaps
- Exact Nifty out-of-sample numbers from Yadav & Shewale, and the Indian 2011 paper's per-index results, were not retrieved.
- No peer-reviewed intraday (5-minute or hourly) Nifty TA-profitability study was found.

## 5. Combined regime approaches (trend filter plus mean-reversion entries)

### Takeaway
The best-known combined design is Connors' own: trade mean-reversion entries only in the direction of the 200-day SMA trend. Evidence for the combination is practitioner backtests rather than peer-reviewed tests. The academic pieces that support it come from separate literatures: daily index reversal (Baltussen et al.) and intraday trend/momentum (Gao et al.; Zarattini et al.).

### Cited Findings
- Connors' RSI(2) is itself a regime filter plus a mean-reversion entry: long only above the 200-day SMA, short only below it. — [StockCharts](https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2); [TradingView RSI(2) Dip Above SMA200](https://www.tradingview.com/script/cj2GstWg/)
- A volatility-regime filter (VIX) is used in a practitioner variant claiming more than 17 years of out-of-sample survival on E-mini futures. This is unverified. — [Alpha Algo Trading Research](https://algotr.substack.com/p/this-simple-mean-reversion-strategy)
- An MQL5 blog says "buying dips in stock indices held up on data it was not picked on" (practitioner). — [MQL5 blog](https://www.mql5.com/en/blogs/post/778376)
- Intraday predictability is stronger on high-volatility and high-volume days (Gao et al.), which suggests conditioning intraday trend trades on a volatility regime. — [Gao et al. PDF](https://www3.nd.edu/~zda/intramom.pdf)
- Index daily autocorrelation turned negative from the 2000s, which favors buying dips at a daily horizon. — [Baltussen et al. 2018](https://personal.eur.nl/vanbekkum/2018%20JFE%20BaltussenVanBekkumDa.pdf)

### Inferences
- A reasonable testable Nifty design combines:
  - a daily trend filter (for example, Nifty above its 200-day SMA);
  - mean-reversion entries on daily or hourly oversold readings (RSI(2) at or below 10, or IBS below 0.2), exiting on a close above the 5-period SMA;
  - optionally, an intraday momentum/breakout module (first-half-hour sign, or a noise-band breakout) as a separate, uncorrelated sleeve.
- Each sleeve should be validated out of sample with a multiple-testing correction and full option costs.

### Gaps
- No peer-reviewed study was found that formally tests a trend filter plus mean-reversion entry combination on equity indexes, or on Nifty specifically.

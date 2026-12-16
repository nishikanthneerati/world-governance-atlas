# Returns to Option Buyers vs Sellers: Academic Evidence and Indian F&O (Nifty Weekly) Trader Outcomes

Research notes compiled 16 Dec 2026. Method note: web search worked, but direct page fetches of sebi.gov.in and some news sites failed in this session (host not allowed). Figures below come from search-result extracts of primary SEBI pages or reputable press (Business Standard, Business Today, Moneylife, Zerodha, NSE). Where sources disagree, that is noted. Exact figures should be checked against the SEBI PDFs before being quoted as final.

## (a) Academic evidence: expected returns of buying index options (Coval & Shumway, Bakshi & Kapadia, Carr & Wu, 0DTE)

### Takeaway
Across 25 years of literature, buying index options (especially puts and straddles, and especially very short-dated ones) has had negative average returns. The option seller earns a variance risk premium (VRP): implied volatility is on average higher than realized volatility. Buying a delta-neutral ATM index straddle has historically lost about 3% per week, and US retail 0DTE buyers lost about 53-61% of position value per trade on average.

### Cited Findings
- Coval & Shumway, "Expected Option Returns" (Journal of Finance, 2001, vol. 56(3), pp. 983-1009): zero-beta, at-the-money S&P 500 index straddles lose about 3% per week on average. The authors read this as evidence that volatility risk is priced. Expected call returns exceed those of the underlying and rise with strike; puts show the mirror pattern (negative expected returns). — [typeset.io PDF of paper](https://typeset.io/pdf/expected-option-returns-3jlmb0lesi.pdf); [RePEc record](https://econpapers.repec.org/RePEc:bla:jfinan:v:56:y:2001:i:3:p:983-1009)
- Replications put the short-straddle side at about +3.15% per week, so the buyer loses about 3.15% per week. — [Option Strategies: Good Deals and Margin Calls (eScholarship)](https://escholarship.org/content/qt0499w44p/qt0499w44p_noSplash_a53c67820225e4ebff79454eb60c5447.pdf); [JFQA 2024 supplement](https://static.cambridge.org/content/id/urn%3Acambridge.org%3Aid%3Aarticle%3AS0022109024000309/resource/name/S0022109024000309sup001.pdf)
- Bakshi & Kapadia (2003) use delta-hedged option portfolios to test the sign of the volatility risk premium. Delta-hedged index option returns are negative on average, which is consistent with a negative market volatility risk premium: option buyers pay to hold volatility. — [Dallas Fed WP 2214 summarizing literature](https://www.dallasfed.org/-/media/documents/research/papers/2022/wp2214.pdf); [typeset summary](https://typeset.io/papers/expected-option-returns-3jlmb0lesi)
- Carr & Wu's work (Review of Financial Studies 2009 "Variance Risk Premiums"; JFE 2016 follow-up) treats the variance risk premium as a standard, persistent feature. The 2016 paper extracts volatility risk premia from option surfaces. Note: I could only confirm the 2016 JFE paper's framing from search, not the exact 2009 figures. — [Carr & Wu JFE 2016 (NYU)](https://engineering.nyu.edu/sites/default/files/2018-09/CarrJournalofFinEconomics2016.pdf)
- Beckmeyer, Branger & Gayda (2023), "Retail Traders Love 0DTE Options... But Should They?": 0DTE options made up more than 75% of retail S&P 500 index option volume. Average daily retail losses were $184,000 over the full sample and $358,000 per day after daily expirations began (16 May 2022). About 60% of losses came from transaction costs (bid-ask spreads). Average long retail position lost 53% (full sample) and 61% (post-May-2022). The sellers' average returns were +48% and +56%. Authors conclude motives appear to be "gambling and entertainment". — [WealthManagement](https://www.wealthmanagement.com/equities/retail-investors-are-in-love-with-same-day-options); [Bloomberg, 21 Apr 2023](https://www.bloomberg.com/news/articles/2023-04-21/day-traders-lose-358-000-per-day-gambling-on-zero-day-options); [CXO Advisory summary](https://www.cxoadvisory.com/individual-investing/retail-0dte-option-trader-performance)
- Bandi & Fusari (Johns Hopkins) built a 0DTE valuation model tested on intraday SPX option data from 2 Jan 2014 to 11 May 2023, aimed at measuring the compensation investors require to hold market risk within a single day. The search turned up no retail buyer/seller return figures from this work. — [JHU Carey](https://carey.jhu.edu/news/risk-reward-insights-0dte-option-trading)
- Frankfurt School study of SPX 0DTEs (Sep 2016 - Jan 2024): most strategies averaged close to zero. Only risk reversals (long call, short put) had slightly positive means, about 0.01% of index value, which is trivial before costs. — [summary via JHU/Cboe search results](https://carey.jhu.edu/articles/risk-reward-insights-0dte-option-trading)
- Counterpoint: Cboe (2025) estimates retail is about 50-60% of SPX 0DTE volume and says over 95% of 0DTE trades are in a limited-risk format. This describes structure, not profitability. — [Cboe 0DTEs Decoded](https://www.cboe.com/insights/posts/0-dt-es-decoded-positioning-trends-and-market-impact)

### Inferences
- On average, the buyer of a short-dated index option is paying an insurance premium. The structural expected return is negative before costs, and much more negative after costs, because the spread and fees are a large fraction of a cheap option's price.
- Weekly or 0DTE option buying concentrates exposure to theta decay and the spread, which is where the US retail losses came from.

### Gaps
- I could not open the primary Carr-Wu 2009 or Bakshi-Kapadia 2003 tables, so exact magnitudes (for example, monthly OTM put returns) are not quoted. Bondarenko's "Why are put options so expensive?" (OTM puts strongly negative) was not checked in this session.

## (b) SEBI studies of individual F&O trader outcomes (Jan 2023, Sept 2024, July 2025, Aug 2026)

### Takeaway
In every SEBI study, roughly 9 in 10 individual F&O traders lost money: 89% (FY22), 93% (FY22-24 cumulative), about 91% (FY25) and 87.7% (FY26). Options account for about 92% of individual losses, and 97% of individual traders are predominantly option buyers. On the other side, proprietary traders and FPIs profit, and 96-99% of their profits come from algorithmic trading.

### Cited Findings
**Jan 2023 study (FY22):**
- 89% of individual equity F&O traders lost money in FY22. — [Business Standard, 23 Sep 2024](https://business-standard.com/markets/news/over-93-retail-traders-lost-money-in-f-o-in-three-years-says-sebi-124092300853_1.html)

**Sept 2024 updated study (FY22-FY24), press release 23 Sep 2024:**
- 93% of over 1 crore individual F&O traders lost money over FY22-FY24. Aggregate net losses, including transaction costs, were about ₹1.81 lakh crore (1.13 crore unique traders). The average loss was about ₹2 lakh per trader over three years. — [SEBI press release](https://www.sebi.gov.in/media-and-notifications/press-releases/sep-2024/updated-sebi-study-reveals-93-of-individual-traders-incurred-losses-in-equity-fando-between-fy22-and-fy24-aggregate-losses-exceed-1-8-lakh-crores-over-three-years_86906.html); [Outlook Business](https://www.outlookbusiness.com/markets/fo-frenzy-over-93-retail-investors-lost-average-rs-2-lakh-in-three-years-says-sebi)
- FY24 alone: about ₹75,000 crore in net individual losses. 91.1% of individuals were loss-making, with an average loss of about ₹1.20 lakh per trader. — [Business Standard](https://www.business-standard.com/markets/capital-market-news/sebi-study-exposes-massive-losses-for-individual-f-o-traders-in-india-124092400948_1.html); [Angel One summary](https://www.angelone.in/news/market-updates/sebi-reports-disclosed-increasing-losses-in-f-and-o-fy22-to-fy24)
- Only 7.2% of individual traders were profitable over the three years, and only about 1% earned more than ₹1 lakh after transaction costs. — [Business Standard](https://www.business-standard.com/markets/capital-market-news/sebi-study-exposes-massive-losses-for-individual-f-o-traders-in-india-124092400948_1.html)
- Transaction costs: on average individuals spent about ₹26,000 per person on F&O transaction costs in FY24. Total costs exceeded ₹50,000 crore over FY22-24. — [Business Standard](https://www.business-standard.com/markets/capital-market-news/sebi-study-exposes-massive-losses-for-individual-f-o-traders-in-india-124092400948_1.html); [SEBI press release](https://www.sebi.gov.in/media-and-notifications/press-releases/sep-2024/updated-sebi-study-reveals-93-of-individual-traders-incurred-losses-in-equity-fando-between-fy22-and-fy24-aggregate-losses-exceed-1-8-lakh-crores-over-three-years_86906.html)
- Persistence: 76.3% of loss-makers kept trading after two consecutive loss-making years. — [Business Standard](https://www.business-standard.com/amp/markets/stock-market-news/trapped-in-the-game-93-of-f-o-traders-lose-money-but-refuse-to-quit-why-124092400536_1.html)
- Young traders: the share of traders under 30 rose from 31% (FY23) to 43% (FY24). — [Business Today, 23 Sep 2024](https://www.businesstoday.in/markets/story/93-of-individual-traders-incurred-losses-in-equity-fo-during-fy22-fy24-sebi-study-447102-2024-09-23)
- Who wins: in FY24, proprietary traders made about ₹33,000 crore and FPIs about ₹28,000 crore in gross trading profits (before costs), while individuals lost over ₹61,000 crore (gross). 97% of FPI profits and 96% of proprietary profits came from algorithmic trading. — [Business Standard](https://www.business-standard.com/markets/capital-market-news/sebi-study-exposes-massive-losses-for-individual-f-o-traders-in-india-124092400948_1.html)

**July 2025 study (FY25 vs FY24), released 7 Jul 2025:**
- About 91% of individual traders incurred a net loss in FY25, a similar pattern to FY24. — [SEBI study PDF](https://www.sebi.gov.in/sebi_data/attachdocs/jul-2025/1751900271726.pdf) (extract via search)
- Net individual losses after transaction costs were ₹1,05,603 crore in FY25, against ₹74,812 crore in FY24, up about 41%. — [Business Standard, 7 Jul 2025](https://www.business-standard.com/markets/news/net-losses-of-traders-in-fo-widens-in-fy25-sebi-study-125070701221_1.html); [Moneylife](https://moneylife.in/article/91-percentage-of-retail-traders-lost-money-in-derivatives-losses-in-fo-surged-41-percentage-to-rs105-lakh-crore-in-fy25-sebi-study/77613.html). Conflict: the Aug 2026 study restates the FY25 loss as about ₹1.12 lakh crore (₹1,11,788 crore), probably because of broader data coverage. — [sensexnifty](https://sensexnifty.com/sebi-fy26-study-877-of-individual-fo-traders-lost-money-despite-decline-in-overall-losses)
- Average loss was about ₹1.1 lakh per trader in FY25. — [Value Research](https://www.valueresearchonline.com/stories/225398/average-trader-lost-rs-1-1-lakh-fo-fy25/)
- Unique individual traders fell from 61.4 lakh (Q1 FY25) to 42.7 lakh (Q4 FY25). The study covered about 96 lakh traders across the top 13 brokers. Business Standard reported about a 20% decline in individual participation after SEBI's intervention. — [Business Standard](https://www.business-standard.com/markets/news/individual-investors-shrink-20-percent-fo-segment-125070800801_1.html)
- Retail losses were concentrated in weekly index options (Nifty 50, Sensex, Bank Nifty, Bankex). — [NISM blog](https://www.nism.ac.in/blog/equity-linked-exchange-traded-derivative-contracts-the-retail-rush-and-regulatory-measures/)

**Aug 2026 study, "Profitability of Individual Traders in the Equity Derivatives Segment (FY25-FY26)" (released about 21 Aug 2026):**
- 87.7% of individual traders were loss-making in FY26, down from 90.9% in FY25. Aggregate net losses were about ₹91,685 crore, down about 18% from about ₹1.12 lakh crore. — [SEBI on X](https://x.com/SEBI_updates/status/2090451964626894921); [Business Today, 21 Aug 2026](https://www.businesstoday.in/markets/story/rs91685-cr-lost-88-of-individual-traders-lost-money-in-fy26-options-drove-92-of-losses-550474-2026-08-21)
- About 92% of aggregate individual losses came from options trading, and 97% of individual traders were predominantly option buyers. — [Moneylife](https://www.moneylife.in/article/92-percentage-of-aggregate-losses-incurred-by-individuals-are-from-options-trading-sebi-study/81429.html); [Business Today](https://www.businesstoday.in/markets/story/rs91685-cr-lost-88-of-individual-traders-lost-money-in-fy26-options-drove-92-of-losses-550474-2026-08-21)
- Options traders lost more often than futures traders. Reported figures are about 91.0% of options traders loss-making versus 68.4% of futures traders; another cut gives 87.7% versus about 66%. — [Finnovate summary of SEBI study](https://www.finnovate.in/learn/blog/sebi-fno-trader-losses-fy26-individual-derivatives); [SEBI PDF](https://www.sebi.gov.in/sebi_data/attachdocs/aug-2026/1787233506209.pdf)
- Average loss was about ₹1.17 lakh per trader (₹1,16,654 per sensexnifty). — [Asianet Newsable](https://newsable.asianetnews.com/business/sebi-nearly-90-of-individual-derivatives-traders-lost-money-in-fy26-articleshow-thplma7); [sensexnifty](https://sensexnifty.com/sebi-fy26-study-877-of-individual-fo-traders-lost-money-despite-decline-in-overall-losses)
- Participation fell. Conflicting figures: SEBI's post says 87.5 lakh traders (-18%); Open magazine says 98.1 lakh to 78.6 lakh. Commentary says the improvement came mainly from fewer participants, not better retail skill. — [SEBI on X](https://x.com/SEBI_updates/status/2090451964626894921); [Business Today](https://www.businesstoday.in/personal-finance/story/87-7-of-fo-traders-lost-money-in-fy26-despite-sebi-curbs-why-retail-investors-keep-losing-567419-2026-11-14)
- 99% of FPI and proprietary profits came from "algo entities". Proprietary gross profits were about ₹44,483 crore in FY26, down 3% year on year. — [Business Today, 21 Aug 2026](https://www.businesstoday.in/markets/story/proprietary-traders-derivatives-profits-fall-in-fy26-says-sebi-study-550558-2026-08-21)
- Reportedly, younger, lower-income and frequent traders faced higher risk (no exact numbers found). — [Business Today](https://www.businesstoday.in/markets/story/rs91685-cr-lost-88-of-individual-traders-lost-money-in-fy26-options-drove-92-of-losses-550474-2026-08-21)
- Related SEBI finding on frequency (equity cash intraday, FY23): over 70% of intraday traders lost money, and loss-makers made more trades on average than profit-makers. — [Business Standard, 24 Jul 2024](https://www.business-standard.com/amp/markets/news/over-70-intra-day-traders-incur-losses-during-fy23-reveals-sebi-study-124072401110_1.html)

### Inferences
- The profitable side (prop desks and FPIs) is overwhelmingly algorithmic, high-capacity and mostly on the liquidity-providing or option-selling side, with institutional cost structures (co-location, exchange membership). The SEBI data does not show retail option buyers as a group capturing those profits.
- The 7.2% three-year profitable rate and about 1% earning more than ₹1 lakh give a rough base rate. A strategy proposing about 5% per day would put the trader far beyond the top 1% of a population of more than 1 crore.

### Gaps
- I could not open the SEBI PDFs directly, so there are no exact FY25/FY26 tables on outcomes by trade count, account size or income bracket. Small-account loss rates and the share of losses due to transaction costs in FY26 (one blog says 82.1% loss-making before costs) are unverified.

## (c) Nifty weekly expiry / gamma / 0DTE effects in India

### Takeaway
India's index option market was dominated by expiry-day (0DTE) trading: 70% of index option turnover happened on expiry day in FY25, falling to 59% in FY26 after SEBI's measures. Indian retail option trades are extremely short-horizon and surge as options approach zero days to maturity. I found no rigorous public study showing positive expiry-day returns for Nifty option buyers.

### Cited Findings
- 70% of index options turnover was on expiry day (0DTE) in FY25, falling to 59% in FY26. — [Business Today, 21 Aug 2026 (SEBI FY26 study)](https://www.businesstoday.in/markets/story/rs91685-cr-lost-88-of-individual-traders-lost-money-in-fy26-options-drove-92-of-losses-550474-2026-08-21)
- Agarwal, Ghosh, Prabhala & Zhao (Nov 2025 working paper) use the full NSE retail options panel. Retail option trades are "extremely short horizon, dominated by day trading or short duration directional bets"; activity rises from 5 days before expiry and "surges as options converge zero days to maturity". — [AEA 2026 program](https://www.aeaweb.org/conference/2026/program/paper/StD8aadb)
- An academic study tests a day/night (intraday vs overnight) return asymmetry in Nifty options (2017-2020), framed against the VRP explanation. Exact results were not retrieved. — [vLex abstract](https://law-journals-books.vlex.com/vid/the-asymmetry-in-day-1115554990)
- India VIX is computed from near-term Nifty options, and Nifty returns are negatively related to changes in India VIX. — [NSE Working Paper 9](https://nsearchives.nseindia.com/research/content/res_WorkingPaper9.pdf)
- Nifty weekly contracts now expire on Tuesday, and expiry moves to the previous trading day if Tuesday is a holiday. — [NSE Nifty 50 derivatives page](https://www.nseindia.com/static/products-services/equity-derivatives-nifty50)
- Market-manipulation context: SEBI's July 2025 action against Jane Street, alleging index manipulation on expiry days, was cited in press analyses of why retail expiry-day buyers lose. — [Business Today, 10 Jul 2025](https://businesstoday.in/markets/market-commentary/story/retail-traders-losing-big-in-fo-trades-derivatives-analysts-decode-key-reasons-beyond-jane-street-saga-484069-2025-07-10)

### Inferences
- Expiry-day ATM/OTM options have very high gamma and theta. Small index moves create large percentage swings, which produces occasional multi-bagger wins (the lottery appeal). But time decay is steepest, and the US 0DTE evidence shows the average buyer loses about half the premium per trade.
- Expiry-day price action can be shaped by large, sophisticated, algorithmic participants, which is a structural disadvantage for a retail buyer reacting to price.

### Gaps
- No peer-reviewed study found that measures average returns to buying Nifty weekly options on expiry day, or decomposes them into VRP versus spread costs. The exact date Nifty weekly expiry moved from Thursday to Tuesday (believed to be around Sept 2025) was not confirmed in search.

## (d) SEBI regulatory changes since late 2024 affecting small retail option buyers

### Takeaway
Since Nov 2024: a higher minimum contract size, only one weekly-expiry index per exchange (Nifty on NSE), full upfront premium collection, intraday position-limit monitoring, a retail algo framework (fully mandatory 1 Apr 2026), lot-size revisions (Nifty lot 65 from Jan 2026), and an STT hike on options from 1 Apr 2026. All of these raise the cost or capital needed for a small option buyer.

### Cited Findings
- SEBI circular of 1 Oct 2024 had six measures. (1) Minimum index derivative contract value raised to ₹15 lakh, effective 20 Nov 2024. (2) Weekly expiry allowed on only one benchmark index per exchange, so only Nifty (NSE) and Sensex (BSE) weeklies remain. (3) Upfront collection of option premium from buyers, effective 1 Feb 2025. (4) Calendar-spread benefit removed on expiry day, effective 1 Feb 2025. (5) Intraday monitoring of position limits, effective 1 Apr 2025, with at least four random intraday snapshots. (6) Extra tail-risk margin on expiry day. — [Business Standard, 1 Oct 2024](https://www.business-standard.com/amp/markets/news/sebi-announces-six-key-changes-to-curb-speculation-in-derivatives-trading-124100101316_1.html); [Zerodha Z-Connect](https://zerodha.com/z-connect/business-updates/sebis-new-rules-for-index-derivatives-heres-whats-changing); [Fyers](https://fyers.in/notice-board/sebi-announces-significant-reforms-in-equity-index-derivatives-framework/)
- Nifty lot size went from 75 to 65 (Bank Nifty from 35 to 30). The first weekly expiry on the new size was 6 Jan 2026 (NSE circular NSE/FAOP/70616, 3 Oct 2025). — [Angel One](https://www.angelone.in/news/market-updates/nse-revises-lot-sizes-for-index-derivatives-from-december-2025-nifty-lot-size-to-reduce-to-65); [Fyers](https://fyers.in/notice-board/revision-in-index-derivatives-contracts-lot-size/)
- Retail algo framework: SEBI circular "Safer participation of retail investors in Algorithmic trading", dated 4 Feb 2025. Deadlines were extended from 1 Apr 2025 to 1 Aug 2025, then 1 Oct 2025, with broker milestones through 3 Jan 2026. Brokers missing them were barred from onboarding new retail API-algo clients from 5 Jan 2026. The framework is mandatory for all brokers from 1 Apr 2026 (algos registered or approved via exchange, with order tagging). — [SEBI circular 30 Sep 2025](https://www.sebi.gov.in/legal/circulars/sep-2025/extension-of-timeline-for-implementation-of-sebi-circular-dated-february-04-2025-on-safer-participation-of-retail-investors-in-algorithmic-trading-_96979.html); [Business Standard](https://www.business-standard.com/markets/news/sebi-extends-retail-algo-trading-framework-rollout-to-2026-125093000956_1.html); [BSE notice summary](https://rhnvrm.github.io/stock-market-circulars/circulars/bse/2025/bse-2025-11-24-e6eac9e12bd239db-adherence-to-milestones-and-the-rules-related-to-retail-algo)
- Union Budget 2026 (1 Feb 2026): STT on option premium (sell side) raised from 0.10% to 0.15%, STT on exercised options from 0.125% to 0.15%, and STT on futures from 0.02% to 0.05%, all effective 1 Apr 2026. — [Business Standard, 1 Feb 2026](https://www.business-standard.com/markets/news/markets-fm-hikes-stt-on-fo-trades-surprise-move-126020100888_1.html); [Business Today, 26 Mar 2026](https://www.businesstoday.in/markets/story/stt-hike-on-fo-trades-to-take-effect-from-april-1-trading-costs-to-rise-522428-2026-03-26)
- Zerodha's F&O brokerage is ₹20 per executed order. From 1 Apr 2026 an extra ₹20 per order applies only if the 50:50 cash-collateral ratio is breached with a shortfall over ₹5 lakh. Other option charges: NSE transaction charge about 0.0355% of premium (one page lists 0.03553%), stamp duty 0.003% on the buy side, SEBI fee ₹10 per crore, and GST 18% on brokerage, exchange and SEBI charges. Brokerage also applies on exercised and assigned contracts. — [Zerodha charges](https://www.zerodha.com/charges); [Zerodha support](https://support.zerodha.com/category/trading-and-markets/trading-faqs/f-otrading/articles/40rs-brokerage)

### Inferences
- With the Nifty lot at 65 and the full premium collected upfront, a ₹5,000 account can only buy options priced at or below about ₹76 (5,000 / 65). In practice that means OTM weeklies or near-expiry options, the segment with the most negative expected returns in the literature. Position size is always 1 lot, the whole account, with no room for scaling or diversification.
- A self-built API algo now has to go through a broker's registered retail algo framework, with static IP and order tagging requirements. Exact operational details are on the exchange circulars, which were not fetched.

### Gaps
- Details of SEBI's later intraday position-limit refinements (delta-based, late 2025) and any 2026 SEBI consultation on weekly expiries were not verified in this session.

## Conclusion: When does an option buyer have positive expectancy, and what do costs do to a ₹5,000 account doing 2-3 trades/day?

### Takeaway
Positive expectancy for option buyers is documented only in narrow, conditional settings: buying when implied volatility is cheap relative to forecast realized volatility (cross-sectional stock-option evidence), or with genuine short-horizon forecasting skill large enough to overcome the VRP plus costs. Not one of these was shown for retail intraday Nifty buying. With a ₹5,000 account, round-trip costs alone are about 1.1-1.5% of capital per trade before slippage, roughly 3-4.5% of capital per day at 2-3 trades. That is about the same as the 5% daily target.

### Cited Findings
- Goyal & Saretto (JFE 2009, vol. 94(2), 310-326): sorting stocks on the gap between historical (realized) and implied volatility, buying straddles where IV is low relative to HV and selling where it is high produces large abnormal returns. A follow-up reports about 3.5% per month average (t about 20). This is monthly, cross-sectional, individual-stock, long-short evidence, not intraday index buying. — [RePEc](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326); [UPenn copy](https://www.cis.upenn.edu/~mkearns/finread/CrossOptions.pdf); [Dallas Fed WP 2214](https://www.dallasfed.org/-/media/documents/research/papers/2022/wp2214.pdf)
- US 0DTE: about 60% of retail losses were transaction costs, and the average long position lost 53-61%. — [WealthManagement](https://www.wealthmanagement.com/equities/retail-investors-are-in-love-with-same-day-options)
- India: about ₹26,000 average transaction cost per trader in FY24, and over ₹50,000 crore in total over FY22-24. — [Business Standard](https://www.business-standard.com/markets/capital-market-news/sebi-study-exposes-massive-losses-for-individual-f-o-traders-in-india-124092400948_1.html)
- Cost inputs (brokerage ₹20/order, STT 0.15% sell premium, exchange about 0.0355%, stamp 0.003% buy, GST 18%). — [Zerodha charges](https://www.zerodha.com/charges); [Business Standard on STT](https://www.business-standard.com/markets/news/markets-fm-hikes-stt-on-fo-trades-surprise-move-126020100888_1.html)

### Inferences (my own calculations, labelled as such)
- Worked cost example, 1 Nifty lot (65 units), buy at ₹60 (₹3,900 premium) and sell at ₹63 (₹4,095):
  - brokerage ₹40
  - exchange charge ≈ ₹2.84 ((3,900 + 4,095) × 0.0355%)
  - STT ≈ ₹6.14 (4,095 × 0.15%)
  - stamp ≈ ₹0.12
  - SEBI fee ≈ ₹0.01
  - GST ≈ ₹7.71 (18% × (40 + 2.84))
  - Total ≈ ₹57 per round trip, which is about 1.14% of a ₹5,000 account. The ₹3 move (+5% on premium, ₹195 gross) nets about ₹138.
  - Bid-ask slippage of ₹0.5-1 per unit each side would add about ₹65-130 per round trip (assumed spread, not sourced). Real all-in friction is then about 2.4-3.7% of capital per trade.
  - Fixed costs at 3 round trips per day ≈ ₹170/day (3.4% of capital). Over about 245 trading days that is about ₹42,000 per year, roughly 8x the starting capital, before slippage. Fees are mostly fixed per order, so a small account suffers most.
- The 5%/day target compounds to 1.05^245 ≈ 155,000x per year (₹5,000 → about ₹78 crore). No documented trader population comes close. SEBI data shows only about 1% of individual F&O traders made more than ₹1 lakh over three years. The target should be treated as inconsistent with the evidence, not as a parameter to tune.
- Conditions where an option buyer can have positive expectancy:
  1. Implied volatility is genuinely cheap relative to subsequent realized volatility. The documented evidence is cross-sectional and monthly; for an index it is rare, because index IV usually exceeds realized volatility (the VRP).
  2. The trader has a real directional or timing forecast edge large enough to beat theta, the spread and fees.
  3. Low cost and size relative to fees, which is the opposite of a ₹5,000 account.
  4. Event or jump scenarios where realized moves exceed implied ones; these are infrequent and hard to identify beforehand.
  The professional winners in SEBI's data are algorithmic, institutional and largely liquidity-providing or premium-collecting, not small directional option buyers.
- Practical implication for the backtest: any Nifty option-buying backtest must model the ₹57+ fixed round-trip cost, realistic bid-ask spreads (Yahoo data has no option quotes, so option prices would be modelled, not observed), the lot-size constraint (1 lot of 65, premium ≤ about ₹76), and theta decay. Otherwise it will overstate results.

### Gaps
- I found no peer-reviewed evidence of a persistent edge from intraday option buying around momentum breakouts or low-IV regimes in Nifty specifically. Practitioner claims exist (broker blogs) but are not systematic evidence.
- Actual Nifty weekly option bid-ask spreads by moneyness and time of day were not sourced.

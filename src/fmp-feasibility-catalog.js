// Stable single-symbol endpoints. "limit" is always the local inspection cap.
// Only documented options listed in params are transmitted to the provider.
const statementFields =
  "symbol date period fiscalYear cik reportedCurrency filingDate acceptedDate";
const statement = { params: "period limit", date: "date", fiscalPeriod: true };
const price = { params: "from to", date: "date" };
const ohlc = "symbol date open high low close volume";

export const feasibilityCatalog = Object.freeze({
  profile: {
    fields:
      "symbol companyName description sector industry country currency cik exchange exchangeFullName exchangeShortName isin cusip marketCap beta price lastDividend",
  },
  quote: {
    fields:
      "symbol name price previousClose open dayLow dayHigh yearLow yearHigh volume marketCap exchange timestamp",
  },
  dividends: {
    params: "limit",
    date: "date",
    fields:
      "symbol date declarationDate recordDate paymentDate dividend adjDividend yield frequency",
  },
  "ratios-ttm": {
    fields:
      "symbol dividendYieldTTM dividendYieldPercentageTTM dividendPayoutRatioTTM priceToEarningsRatioTTM",
  },
  "price-target-consensus": {
    fields: "symbol targetHigh targetLow targetConsensus targetMedian",
  },
  "price-target-summary": {
    fields:
      "symbol lastMonthCount lastMonthAvgPriceTarget lastQuarterCount lastQuarterAvgPriceTarget lastYearCount lastYearAvgPriceTarget allTimeCount allTimeAvgPriceTarget",
  },
  grades: {
    date: "date",
    fields: "symbol date gradingCompany previousGrade newGrade action",
  },
  "grades-consensus": {
    fields: "symbol strongBuy buy hold sell strongSell consensus",
  },
  "grades-historical": {
    params: "limit",
    date: "date",
    fields:
      "symbol date analystRatingsStrongBuy analystRatingsBuy analystRatingsHold analystRatingsSell analystRatingsStrongSell",
  },
  earnings: {
    params: "limit",
    date: "date",
    fields:
      "symbol date epsActual epsEstimated revenueActual revenueEstimated lastUpdated",
  },
  "income-statement": {
    ...statement,
    fields:
      statementFields +
      " revenue grossProfit operatingIncome netIncome eps epsDiluted epsdiluted weightedAverageShsOutDil interestIncome interestExpense netInterestIncome",
  },
  "balance-sheet-statement": {
    ...statement,
    fields:
      statementFields +
      " netReceivables accountsReceivables otherReceivables goodwill intangibleAssets goodwillAndIntangibleAssets shortTermDebt longTermDebt totalDebt netDebt totalAssets totalLiabilities totalStockholdersEquity",
  },
  "cash-flow-statement": {
    ...statement,
    fields:
      statementFields +
      " acquisitionsNet accountsReceivables netCashProvidedByInvestingActivities netCashUsedForInvestingActivities netCashUsedForInvestingActivites debtRepayment netDebtIssuance longTermNetDebtIssuance shortTermNetDebtIssuance interestPaid dividendsPaid netDividendsPaid commonStockRepurchased",
  },
  "analyst-estimates": {
    params: "period page limit",
    date: "date",
    fields:
      "symbol date epsAvg epsLow epsHigh numAnalystsEps revenueAvg revenueLow revenueHigh numAnalystsRevenue",
  },
  "enterprise-values": {
    params: "period limit",
    date: "date",
    fields:
      "symbol date stockPrice numberOfShares marketCapitalization enterpriseValue addTotalDebt minusCashAndCashEquivalents",
  },
  "historical-market-capitalization": {
    params: "from to limit",
    date: "date",
    fields: "symbol date marketCap",
  },
  "historical-price-eod/full": {
    ...price,
    fields: ohlc + " change changePercent vwap",
  },
  "historical-price-eod/non-split-adjusted": {
    ...price,
    fields: ohlc + " adjOpen adjHigh adjLow adjClose",
  },
  "sec-filings-search/symbol": {
    params: "from to page",
    date: "filingDate",
    symbolNullable: true,
    fields:
      "symbol cik filingDate acceptedDate formType hasFinancials link finalLink",
  },
  "earning-call-transcript-dates": {
    date: "date",
    symbolOptional: true,
    fields: "date fiscalYear quarter",
  },
  "earning-call-transcript": {
    params: "year quarter",
    date: "date",
    fields: "symbol period year date content",
  },
});

export function providerQuery(slot, endpoint) {
  const query = { symbol: slot.symbol };
  for (const param of endpoint.params?.split(" ") ?? []) {
    query[param] = param === "page" ? (slot.page ?? 0) : slot[param];
  }
  return query;
}

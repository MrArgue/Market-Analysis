export function financialRows() {
  const rows = [];
  for (let i = 0; i < 48; i++) {
    const q = 2026 * 4 + 1 - 47 + i,
      year = Math.floor(q / 4),
      m = ((q % 4) + 1) * 3,
      end = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10),
      available = new Date(Date.parse(end) + 32 * 86400000)
        .toISOString()
        .slice(0, 10);
    for (const kind of ["income", "balance", "cash", "metrics"]) {
      const payload = {
        symbol: "APH",
        reportedCurrency: "USD",
        date: end,
        revenue: 1000 + i * 23,
        operatingIncome: 150 + i * 5,
        grossProfit: 500 + i * 11,
        netIncome: 100 + i * 3,
        incomeBeforeTax: 125 + i * 4,
        incomeTaxExpense: 25 + i,
        ebit: 135 + i * 4,
        ebitda: 200 + i * 5,
        interestExpense: 10,
        verifiedInterestExpense: 10,
        operatingCashFlow: 180 + i * 4,
        capitalExpenditure: -40,
        freeCashFlow: 140 + i * 4,
        totalStockholdersEquity: 600 + i * 15,
        totalDebt: 300,
        cashAndCashEquivalents: 100,
        totalAssets: 1500 + i * 30,
        totalCurrentAssets: 600,
        totalCurrentLiabilities: 300,
        totalLiabilities: 900,
        returnOnInvestedCapital: 0.03 + i * 0.0004,
        weightedAverageShsOutDil: 100,
        stockBasedCompensation: 10,
        depreciationAndAmortization: 30,
        inventory: 100,
        netReceivables: 100,
        accountPayables: 100,
      };
      for (let j = 0; j < 12; j++)
        payload["unusedProviderAuditField" + j] =
          "retained original fixture ".repeat(3) + i;
      rows.push({
        symbol: "APH",
        kind,
        fiscal_quarter: q,
        period_end: end,
        filing_date: available,
        accepted_at: available + "T12:00:00Z",
        earnings_date: null,
        available_date: available,
        observed_at: available + "T14:00:00Z",
        source: "fixture/" + kind,
        revision: kind + "-" + q,
        payload: JSON.stringify(payload),
      });
    }
  }
  return rows;
}

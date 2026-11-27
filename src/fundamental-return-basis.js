export const returnHistoryKey = (symbol, mode) =>
  mode === "total"
    ? "fundamental-empirical-v1:adjusted-history:" +
      (symbol === "^GSPC" ? "SPY" : symbol)
    : "monitor-v1:history:" + symbol;
export const adjustedBasis = "verified-split-and-dividend-adjusted";

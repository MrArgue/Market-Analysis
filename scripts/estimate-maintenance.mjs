// Explicit planning assumptions, not measured subscription consumption.
const estimate={
  "assumptions": {
    "priceSeries": 1016,
    "financialCompanies": 1000,
    "sessions": 252,
    "cohortSessions": 5,
    "earningsPriorityExtraSessionsPerReport": 7,
    "repairWindowsPerYear": 7200
  },
  "annual": {
    "prices": 256032,
    "rollingIncome": 50400,
    "earningsPriorityIncome": 28000,
    "monthlyFiveEndpointReconciliation": 60000,
    "profiles": 12000,
    "changedIncomeFollowups": 16000,
    "earningsCalendar": 252,
    "illustrativeAdjustmentRepair": 7200
  },
  "annualTotal": 429884,
  "monthlyAverage": 35823.666666666664,
  "sessionDayAverage": 1705.888888888889,
  "normalDay": {
    "prices": 1016,
    "rollingIncome": 200,
    "calendar": 1,
    "total": 1217
  },
  "busyDay": {
    "prices": 1016,
    "incomeUpperBound": 1000,
    "calendar": 1,
    "followupEndpoints": 4000,
    "monthlyReconciliation": 5000,
    "profiles": 1000,
    "total": 12017
  },
  "monthlyInitialDefault": 60000,
  "monthlyRetryDefault": 1200,
  "hardMonthlyConfigurationMaximum": 81600,
  "notEnabled": true
};
console.log(JSON.stringify(estimate,null,2));

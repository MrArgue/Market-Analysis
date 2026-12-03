// Deterministic planning assumptions, not an account usage forecast or approval.
const counts={prices:1016,financial:1000,profiles:1011,tradingDays:252,weeks:52,filingsPerCompany:4,otherEndpointsPerFiling:4};
const annual={prices:counts.prices*counts.tradingDays,incomeDetection:counts.financial*counts.tradingDays,weeklyFiveEndpoints:counts.financial*counts.weeks*5,profiles:counts.profiles*12,filingFollowups:counts.financial*4*4,annualDeepCheck:counts.financial*5,threeCalendars:counts.tradingDays*3,illustrativeAdjustmentRepairs:600*4*3};
const total=Object.values(annual).reduce((a,b)=>a+b,0);
console.log(JSON.stringify({assumptions:counts,annual,annualTotal:total,monthlyAverage:total/12,tradingDayAverage:total/252,proposedMonthlyInitialCeiling:80000,proposedMonthlyRetryReserve:1600,proposedAnnualPolicyCeiling:12*81600,rateFloorMinutesPerAverageTradingDay:total/252/550,storageGB:[1,3,5].map(years=>({years,low:3.415289856+years*.9,high:3.415289856+years*1.8})),notEnabled:true},null,2));

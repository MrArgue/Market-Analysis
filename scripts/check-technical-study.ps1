param([string]$Root='../../outputs/technical-cagr')
$ErrorActionPreference='Stop'; $checks=@()
foreach($folder in @('results','results-aligned')){
 $daily=Import-Csv -LiteralPath (Join-Path $Root "$folder/daily-portfolios.csv")
 $summary=Import-Csv -LiteralPath (Join-Path $Root "$folder/portfolio-summary.csv")
 foreach($timing in @('cc','oo')){foreach($group in @('Weak 0-1','Strong 5-6','All Eligible')){
  $rows=@($daily | Where-Object {$_.timing -eq $timing -and $_.group -eq $group})
  $target=$summary | Where-Object {$_.timing -eq $timing -and $_.group -eq $group -and $_.benchmark -eq 'sector'}
  $wealth=1.0;$net=1.0;$relative=1.0;$peak=1.0;$dd=0.0;$missing=0;$n=0
  foreach($r in $rows){if($r.r -eq ''){$missing++;continue};$ret=[double]$r.r;$sec=[double]$r.sector;$wealth*=1+$ret;$relative*=(1+$ret)/(1+$sec);$net*=(1+$ret)*(1-.0025*[double]$r.stockTraded);$peak=[Math]::Max($peak,$wealth);$dd=[Math]::Min($dd,$wealth/$peak-1);$n++}
  if($missing -eq 0){$years=([datetime]$rows[-1].exitDate-[datetime]$rows[0].entryDate).TotalDays/365.25;$cagr=[Math]::Pow($wealth,1/$years)-1;$rel=[Math]::Pow($relative,1/$years)-1;$cost=[Math]::Pow($net,1/$years)-1;if([Math]::Abs($cagr-[double]$target.fullPeriodCagr) -gt 1e-9 -or [Math]::Abs($rel-[double]$target.relativeCagr) -gt 1e-9 -or [Math]::Abs($dd-[double]$target.maximumDrawdown) -gt 1e-9 -or [Math]::Abs($cost-[double]$target.cost25bps) -gt 1e-9){throw "Independent reconciliation failed: $folder $timing $group"}}elseif($target.fullPeriodCagr -ne ''){throw 'Missing-day CAGR was not withheld'}
  $checks+= [pscustomobject]@{cohort=$folder;timing=$timing;group=$group;observations=$n;missing=$missing;passed=$true}
 }}
}
$checks | ConvertTo-Json | Set-Content -Encoding utf8 -LiteralPath (Join-Path $Root 'independent-calculation-checks.json');Write-Output "Independent PowerShell reconciliation passed: $($checks.Count) portfolio paths (CAGR, relative wealth, drawdown, 25bp costs and missing-day suppression)."

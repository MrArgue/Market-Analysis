param([string]$Root='../../outputs/fumo-full')
$ErrorActionPreference='Stop';$checked=@();$summary=Import-Csv -LiteralPath (Join-Path $Root 'portfolio-summary.csv')
foreach($model in @('A','F')){foreach($cohort in @('model-specific','all-six-matched')){
 $daily=Import-Csv -LiteralPath (Join-Path $Root "daily-$model-$cohort.csv")
 foreach($group in @('Positive','Negative','All')){
  $rows=@($daily | Where-Object group -eq $group);$valid=@($rows | Where-Object {$_.r -ne '' -and $_.sector -ne ''});$s=$summary | Where-Object {$_.model -eq $model -and $_.cohort -eq $cohort -and $_.rebalance -eq 'daily' -and $_.group -eq $group -and $_.benchmark -eq 'sector'}
  [double]$wealth=1;[double]$bench=1;[double]$peak=1;[double]$dd=0
  foreach($r in $valid){$wealth*=1+[double]$r.r;$bench*=1+[double]$r.sector;$peak=[Math]::Max($peak,$wealth);$dd=[Math]::Min($dd,$wealth/$peak-1)}
  if([Math]::Abs($dd-[double]$s.maximumDrawdown) -gt 1e-10){throw 'Drawdown reconciliation failed'}
  $years=([datetime]$rows[-1].exitDate-[datetime]$rows[0].entryDate).TotalDays/365.25
  if($valid.Count -eq $rows.Count){$cagr=[Math]::Pow($wealth,1/$years)-1;$relative=[Math]::Pow($wealth/$bench,1/$years)-1;if([Math]::Abs($cagr-[double]$s.fullPeriodCagr) -gt 1e-10 -or [Math]::Abs($relative-[double]$s.relativeCagr) -gt 1e-10){throw 'CAGR reconciliation failed'}}elseif($s.fullPeriodCagr -ne ''){throw 'Incomplete calendar CAGR not withheld'}
  $paired=@($rows | Where-Object {$_.r -ne '' -and $_.market -ne ''});$mx=($paired | ForEach-Object {[double]$_.market} | Measure-Object -Average).Average;$my=($paired | ForEach-Object {[double]$_.r} | Measure-Object -Average).Average;[double]$num=0;[double]$den=0;foreach($r in $paired){$num+=([double]$r.market-$mx)*([double]$r.r-$my);$den+=[Math]::Pow(([double]$r.market-$mx),2)};if($den -gt 0 -and [Math]::Abs($num/$den-[double]$s.beta) -gt 1e-10){throw 'Beta reconciliation failed'}
  if($valid.Count -eq $rows.Count -and @($rows | Where-Object stockTraded -eq '').Count -eq 0){[double]$net=1;foreach($r in $rows){$net*=(1+[double]$r.r)*(1-0.0025*[double]$r.stockTraded)};$netCagr=[Math]::Pow($net,1/$years)-1;if([Math]::Abs($netCagr-[double]$s.cost25bps) -gt 1e-10){throw 'Actual cost CAGR reconciliation failed'}}
  $checked+=@{model=$model;cohort=$cohort;group=$group;observed=$valid.Count;missing=$rows.Count-$valid.Count;wealth=$wealth;relativeWealth=$wealth/$bench;passed=$true}
 }
}}
$checked | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 (Join-Path $Root 'independent-calculation-checks.json')
Write-Output "$($checked.Count) actual portfolio paths independently reconciled"

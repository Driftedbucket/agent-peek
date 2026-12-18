# Measures CPU and memory of a separate agent-peek copy (own profile and port), then stops it.
#   powershell -File scripts/measure.ps1 [-Demo] [-Tray] [-Seconds 30]
# -Tray closes the window first. CPU is percent of one core; `claude` runs are not included.
param([switch]$Demo, [switch]$Tray, [int]$Seconds = 30, [int]$Warmup = 10)

$repo = Split-Path $PSScriptRoot -Parent
$exe = Join-Path $repo 'node_modules\electron\dist\electron.exe'
$userData = Join-Path $env:TEMP "agent-peek-measure-$PID"
$env:AGENT_PEEK_PORT = '47999'
# Keep drawing even if another window covers this one, so runs are comparable.
$argList = @("`"$repo`"", "--user-data-dir=`"$userData`"", '--disable-backgrounding-occluded-windows',
  '--disable-features=CalculateNativeWinOcclusion')
if ($Demo) { $argList += '--demo' }

function Get-Sample($rootId) {
  $sample = @{}
  foreach ($c in Get-CimInstance Win32_Process -Filter "ProcessId=$rootId OR ParentProcessId=$rootId") {
    $p = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue
    if (-not $p -or $c.Name -ne 'electron.exe') { continue }
    $type = if ($c.CommandLine -match '--type=([\w-]+)') { $matches[1] } else { 'main' }
    $sample[$c.ProcessId] = [pscustomobject]@{
      Type = $type; Cpu = $p.TotalProcessorTime.TotalMilliseconds
      WorkingSetMB = [int]($p.WorkingSet64 / 1MB); PrivateMB = [int]($p.PrivateMemorySize64 / 1MB)
    }
  }
  $sample
}

$root = Start-Process $exe -ArgumentList $argList -PassThru
try {
  Start-Sleep $Warmup
  if ($Tray) { [void](Get-Process -Id $root.Id).CloseMainWindow(); Start-Sleep 5 }
  $before = Get-Sample $root.Id
  $clock = [Diagnostics.Stopwatch]::StartNew()
  Start-Sleep $Seconds
  $after = Get-Sample $root.Id
  $ms = $clock.ElapsedMilliseconds
  $rows = foreach ($id in $after.Keys) {
    $start = if ($before[$id]) { $before[$id].Cpu } else { 0 }
    $after[$id] | Select-Object Type, @{ n = 'CpuPercent'; e = { [math]::Round(100 * ($_.Cpu - $start) / $ms, 1) } }, WorkingSetMB, PrivateMB
  }
  $rows | Format-Table -AutoSize
  $sum = $rows | Measure-Object CpuPercent, WorkingSetMB, PrivateMB -Sum
  'Total: {0:N1}% of one core, {1} MB working set, {2} MB private' -f $sum[0].Sum, $sum[1].Sum, $sum[2].Sum
} finally {
  foreach ($id in (Get-Sample $root.Id).Keys) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
  Start-Sleep 1
  Remove-Item $userData -Recurse -Force -ErrorAction SilentlyContinue
}

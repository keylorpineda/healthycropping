<#
.SYNOPSIS
  Measures HealthyCropping on a connected Android device (issue #75): inference latency, memory and APK size.

.DESCRIPTION
  Drives the installed app through N gallery scans with adb and uiautomator, then reads:
    - model_run_ms, preprocess_ms, model_load_ms and duration_ms from the [HCDIAG] "ml_inference" lines in logcat
      (p50 / p95 / min / max, cold = first scan after a force-stop, hot = the rest)
    - memory: TOTAL PSS from "dumpsys meminfo" after every scan, plus VmHWM (the kernel's true peak RSS) when readable
    - APK size: the installed base.apk plus any splits (and the local file when -ApkPath is given)
  Results are printed and saved as JSON next to the script (or under -OutDir).

  Needs: adb on PATH, one device (USB debugging on), the app installed, diagnostics recording ON (Settings, About,
  tap the version 5 times, "Record diagnostics"; it is ON by default), and at least a few photos in the gallery.
  Push photos with:  adb push <folder>\. /sdcard/Pictures/hc/   then rescan or reboot the media store.

  The script taps by text (es and en), so it does not depend on screen size. The system photo picker is the part that
  differs between phones: if tile detection fails, pass -TileXY "x,y" with the centre of a photo in the picker.

  EMULATOR NUMBERS ARE NOT PHONE NUMBERS. The script warns when it detects an emulator. Only a run on the real phone
  counts for #75.

.PARAMETER Crop      coffee, cacao or banana (default coffee).
.PARAMETER Runs      Number of scans (default 10).
.PARAMETER Serial    adb serial when more than one device is attached.
.PARAMETER ApkPath   Optional local APK to report its size too (the ARM-only target is under 80 MB).
.PARAMETER Tiles     1-based photo positions in the picker to cycle through, e.g. "1,2,3" (default "1").
.PARAMETER TileXY    "x,y" pixel centre of a picker tile, overrides tile detection.
.PARAMETER WarmUp    Skip the force-stop before the first scan (the first scan then is not a true cold start).
.PARAMETER OutDir    Folder for the JSON result (default: the script folder).

.EXAMPLE
  .\measure_device.ps1 -Crop coffee -Runs 10 -Tiles "1,2,3" -ApkPath ..\..\app\android\app\build\outputs\apk\release\app-release.apk
#>
[CmdletBinding()]
param(
  [ValidateSet('coffee', 'cacao', 'banana')][string]$Crop = 'coffee',
  [int]$Runs = 10,
  [string]$Serial = '',
  [string]$ApkPath = '',
  [string]$Tiles = '1',
  [string]$TileXY = '',
  [switch]$WarmUp,
  [string]$OutDir = $PSScriptRoot
)

$ErrorActionPreference = 'Stop'
$Pkg = 'com.keylorpineda.healthycropping'
$Work = Join-Path ([IO.Path]::GetTempPath()) 'hc_measure'
New-Item -ItemType Directory -Force $Work | Out-Null

# Labels per crop, Spanish and English (the app language is es by default).
$CropLabel = @{ coffee = '^(Café|Coffee)$'; cacao = '^Cacao$'; banana = '^(Banano|Banana)$' }

function Invoke-Adb {
  # Not named "Adb": PowerShell is case-insensitive and the function would call itself.
  # adb writes progress to stderr; with $ErrorActionPreference = 'Stop' Windows PowerShell 5.1 would treat that as an error.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $all = if ($Serial) { & adb.exe -s $Serial @args 2>&1 } else { & adb.exe @args 2>&1 }
    $all | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { $_ } }
  } finally { $ErrorActionPreference = $previous }
}
function AdbText { (Invoke-Adb @args | Out-String).Trim() }

function Get-Ui {
  Invoke-Adb shell uiautomator dump /sdcard/hc_ui.xml 2>$null | Out-Null
  Invoke-Adb pull /sdcard/hc_ui.xml (Join-Path $Work 'ui.xml') 2>$null | Out-Null
  [xml](Get-Content (Join-Path $Work 'ui.xml') -Raw -Encoding UTF8)
}
function Get-Centre($node) {
  if ($node.bounds -match '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    return @([int](([int]$Matches[1] + [int]$Matches[3]) / 2), [int](([int]$Matches[2] + [int]$Matches[4]) / 2))
  }
}
function Find-Node($ui, $pattern) {
  $ui.SelectNodes('//node') | Where-Object { ($_.text -match $pattern) -or ($_.'content-desc' -match $pattern) } | Select-Object -First 1
}
function Tap-Text($pattern, [int]$timeoutSec = 8) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  do {
    $n = Find-Node (Get-Ui) $pattern
    if ($n) { $c = Get-Centre $n; Invoke-Adb shell input tap $c[0] $c[1]; return $true }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $deadline)
  return $false
}
function Wait-Text($pattern, [int]$timeoutSec) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  do {
    if (Find-Node (Get-Ui) $pattern) { return $true }
    Start-Sleep -Milliseconds 700
  } while ((Get-Date) -lt $deadline)
  return $false
}
function Get-Percentile($values, [double]$p) {
  if (-not $values -or $values.Count -eq 0) { return $null }
  $s = @($values | Sort-Object)
  $rank = [Math]::Ceiling($p / 100.0 * $s.Count)
  return $s[[Math]::Max(0, [int]$rank - 1)]
}
function Get-Stats($values) {
  $v = @($values | Where-Object { $null -ne $_ })
  if ($v.Count -eq 0) { return [ordered]@{ n = 0; p50 = $null; p95 = $null; min = $null; max = $null } }
  [ordered]@{
    n = $v.Count; p50 = (Get-Percentile $v 50); p95 = (Get-Percentile $v 95)
    min = ($v | Measure-Object -Minimum).Minimum; max = ($v | Measure-Object -Maximum).Maximum
  }
}
function Pick-Tile([int]$index) {
  if ($TileXY) { $xy = $TileXY.Split(','); Invoke-Adb shell input tap $xy[0] $xy[1]; return $true }
  $ui = Get-Ui
  $h = [int](AdbText shell wm size | Select-String '(\d+)x(\d+)' | ForEach-Object { $_.Matches[0].Groups[2].Value })
  # Tiles are clickable, roughly square image cells whose description mentions a photo ("Photo taken on ...", "Foto tomada ...").
  $tiles = @($ui.SelectNodes("//node[@clickable='true']") | Where-Object {
      $_.'content-desc' -match 'Photo|Foto|Imagen|Image' -and $_.bounds -match '\[(\d+),(\d+)\]\[(\d+),(\d+)\]' -and
      ([int]$Matches[3] - [int]$Matches[1]) -gt 150 -and ([int]$Matches[4] - [int]$Matches[2]) -gt 150
    } | Sort-Object { if ($_.bounds -match '\[(\d+),(\d+)\]') { [int]$Matches[2] * 10000 + [int]$Matches[1] } })
  if ($tiles.Count -eq 0) { return $false }
  $pick = $tiles[[Math]::Min($index, $tiles.Count) - 1]
  $c = Get-Centre $pick
  Invoke-Adb shell input tap $c[0] $c[1]
  return $true
}
function Get-Pid { (AdbText shell pidof $Pkg) -split '\s+' | Select-Object -First 1 }
function Get-MemoryMb {
  $out = AdbText shell dumpsys meminfo $Pkg
  $pss = $null
  if ($out -match 'TOTAL PSS:\s+(\d+)') { $pss = [int]$Matches[1] } elseif ($out -match '(?m)^\s*TOTAL\s+(\d+)') { $pss = [int]$Matches[1] }
  $hwm = $null
  $p = Get-Pid
  if ($p) {
    $status = AdbText shell cat /proc/$p/status
    if ($status -match 'VmHWM:\s+(\d+) kB') { $hwm = [int]$Matches[1] }
  }
  [ordered]@{ pss_mb = if ($pss) { [Math]::Round($pss / 1024, 1) } else { $null }; vmhwm_mb = if ($hwm) { [Math]::Round($hwm / 1024, 1) } else { $null } }
}

# ---------------------------------------------------------------- preflight
$devices = @(& adb.exe devices | Select-Object -Skip 1 | Where-Object { $_ -match '\tdevice$' })
if ($devices.Count -eq 0) { throw 'No adb device in "device" state. Check the cable and USB debugging.' }
if ($devices.Count -gt 1 -and -not $Serial) { throw 'More than one device. Pass -Serial (see "adb devices").' }
if (-not (AdbText shell pm list packages $Pkg)) { throw "$Pkg is not installed." }

$model = AdbText shell getprop ro.product.model
$release = AdbText shell getprop ro.build.version.release
$abi = AdbText shell getprop ro.product.cpu.abi
$isEmu = ((AdbText shell getprop ro.kernel.qemu) -eq '1') -or ($model -match 'sdk_gphone|Emulator|Android SDK') -or ($abi -eq 'x86_64')
Write-Host "Device: $model, Android $release, ABI $abi"
if ($isEmu) {
  Write-Warning 'This looks like an EMULATOR (or an x86 device). These numbers are NOT phone numbers and do not close #75.'
}
$tileList = @($Tiles.Split(',') | ForEach-Object { [int]$_.Trim() })

# ---------------------------------------------------------------- scans
function Step([string]$name, [scriptblock]$action, [int]$pauseMs) {
  if ($script:failStep) { return }
  if (-not (& $action)) { $script:failStep = $name }
  Start-Sleep -Milliseconds $pauseMs
}

Invoke-Adb logcat -c | Out-Null
if (-not $WarmUp) { Invoke-Adb shell am force-stop $Pkg | Out-Null; Start-Sleep 1 }
$memory = @()
$failed = 0
for ($i = 1; $i -le $Runs; $i++) {
  Write-Host ("Scan {0}/{1} ..." -f $i, $Runs) -NoNewline
  Invoke-Adb shell am start -n "$Pkg/.MainActivity" | Out-Null
  Start-Sleep -Seconds 4
  $failStep = ''
  Step 'Home tab' { Tap-Text '^(Inicio|Home)$' 6 } 800
  Step 'crop card' { Tap-Text $CropLabel[$Crop] 5 } 600
  Step 'scan button' { Tap-Text '^(Escanear|Scan) ' 5 } 3000
  # Camera permission may be asked on first use; grant it in advance for unattended runs:
  #   adb shell pm grant com.keylorpineda.healthycropping android.permission.CAMERA
  Step 'gallery button' { Tap-Text '(Elegir de galería|Pick from gallery|Galería|Gallery)' 6 } 3000
  Step 'photo tile' { Pick-Tile $tileList[($i - 1) % $tileList.Count] } 3000
  Step 'crop confirm' { Tap-Text '^(CROP|Crop|RECORTAR|Recortar)$' 8 } 500
  # The result screen ("Resultado" / "Diagnóstico", "Result" / "Diagnosis") appears once inference finishes.
  Step 'result screen' { Wait-Text '^(Resultado|Diagnóstico|Result|Diagnosis)$' 45 } 0
  $ok = -not $failStep
  if (-not $ok) {
    $failed++
    Write-Host " FAILED at step '$failStep' (try -TileXY, or check the app and picker language)" -ForegroundColor Yellow
    Invoke-Adb shell input keyevent 4 | Out-Null; Invoke-Adb shell input keyevent 4 | Out-Null
    continue
  }
  Start-Sleep -Seconds 1
  $mem = Get-MemoryMb
  $memory += [pscustomobject]$mem
  Write-Host (" PSS {0} MB, peak RSS {1} MB" -f $mem.pss_mb, $mem.vmhwm_mb)
  if (-not (Tap-Text '^(Finalizar|Done|Volver al inicio|Back to home|Inicio)$' 4)) {
    Invoke-Adb shell input keyevent 4 | Out-Null
  }
  Start-Sleep -Seconds 1
}
Start-Sleep -Seconds 2   # let the logger flush echo lines

# ---------------------------------------------------------------- parse logcat
$raw = Invoke-Adb logcat -d -s ReactNativeJS:V
$inf = @()
foreach ($line in $raw) {
  if ($line -notmatch '\[HCDIAG\] (\{.*\})\s*$') { continue }
  try { $j = $Matches[1] | ConvertFrom-Json } catch { continue }
  if ($j.event -ne 'ml_inference') { continue }
  $inf += [pscustomobject]@{
    crop = $j.data.crop; model_run_ms = $j.data.model_run_ms; preprocess_ms = $j.data.preprocess_ms
    model_load_ms = $j.data.model_load_ms; duration_ms = $j.data.duration_ms; abstained = $j.data.abstained
    quality_issue = $j.data.quality_issue
  }
}
$inf = @($inf | Where-Object { $_.crop -eq $Crop })
$cold = @($inf | Select-Object -First 1)
$hot = @($inf | Select-Object -Skip 1)

# ---------------------------------------------------------------- APK size
$apkInstalled = @()
foreach ($l in (Invoke-Adb shell pm path $Pkg)) {
  $p = ($l -replace '^package:', '').Trim()
  if ($p) { $sz = AdbText shell stat -c %s $p; $apkInstalled += [pscustomobject]@{ path = $p; bytes = [int64]$sz } }
}
$apkTotalMb = [Math]::Round((($apkInstalled | Measure-Object bytes -Sum).Sum) / 1MB, 1)
$apkLocalMb = $null
if ($ApkPath -and (Test-Path $ApkPath)) { $apkLocalMb = [Math]::Round((Get-Item $ApkPath).Length / 1MB, 1) }
$ver = AdbText shell dumpsys package $Pkg | Select-String 'versionName=(\S+)' | ForEach-Object { $_.Matches[0].Groups[1].Value } | Select-Object -First 1

# ---------------------------------------------------------------- report
$peakPss = ($memory | Where-Object pss_mb | Measure-Object pss_mb -Maximum).Maximum
$peakHwm = ($memory | Where-Object vmhwm_mb | Measure-Object vmhwm_mb -Maximum).Maximum
$summary = [ordered]@{
  generated_at = (Get-Date).ToString('s')
  is_emulator = [bool]$isEmu
  device = [ordered]@{ model = $model; android = $release; abi = $abi }
  app_version = $ver
  crop = $Crop
  runs_requested = $Runs
  runs_failed_ui = $failed
  inferences_logged = $inf.Count
  model_run_ms_all = Get-Stats ($inf.model_run_ms)
  model_run_ms_cold = Get-Stats ($cold.model_run_ms)
  model_run_ms_hot = Get-Stats ($hot.model_run_ms)
  preprocess_ms_all = Get-Stats ($inf.preprocess_ms)
  duration_ms_all = Get-Stats ($inf.duration_ms)
  model_load_ms_first = if ($cold.Count) { $cold[0].model_load_ms } else { $null }
  memory_mb = [ordered]@{ peak_pss_sampled = $peakPss; peak_rss_vmhwm = $peakHwm; samples = $memory.Count }
  apk_installed_mb = $apkTotalMb
  apk_local_mb = $apkLocalMb
  targets = [ordered]@{ model_run_ms_p50 = '< 300'; ram_mb = '< 250'; apk_mb_arm_only = '< 80' }
  note = if ($isEmu) { 'EMULATOR RUN. Not valid for #75.' } else { 'Real device run.' }
}

Write-Host ''
Write-Host '==== Result ===='
Write-Host ("model_run_ms  all: p50 {0}  p95 {1}  min {2}  max {3}  (n={4})" -f $summary.model_run_ms_all.p50, $summary.model_run_ms_all.p95, $summary.model_run_ms_all.min, $summary.model_run_ms_all.max, $summary.model_run_ms_all.n)
Write-Host ("model_run_ms  cold (first scan): {0}   hot p50 {1} p95 {2}  (n={3})" -f $summary.model_run_ms_cold.p50, $summary.model_run_ms_hot.p50, $summary.model_run_ms_hot.p95, $summary.model_run_ms_hot.n)
Write-Host ("preprocess_ms p50 {0}   duration_ms p50 {1} p95 {2}   first model_load_ms {3}" -f $summary.preprocess_ms_all.p50, $summary.duration_ms_all.p50, $summary.duration_ms_all.p95, $summary.model_load_ms_first)
Write-Host ("memory        peak PSS (sampled) {0} MB   peak RSS (VmHWM) {1} MB   target < 250" -f $peakPss, $peakHwm)
Write-Host ("apk           installed {0} MB   local file {1} MB   target < 80 (ARM only)" -f $apkTotalMb, $apkLocalMb)
if ($isEmu) { Write-Host 'WARNING: emulator run, numbers are NOT phone numbers.' -ForegroundColor Yellow }
if ($inf.Count -lt $Runs) {
  Write-Host ("Only {0} of {1} scans produced an ml_inference line. Check that diagnostics recording is ON and that no UI step failed." -f $inf.Count, $Runs) -ForegroundColor Yellow
}

New-Item -ItemType Directory -Force $OutDir | Out-Null
$file = Join-Path $OutDir ("measure_{0}_{1}_{2}.json" -f ($model -replace '\W', ''), $Crop, (Get-Date -Format 'yyyyMMdd_HHmmss'))
$summary['inferences'] = $inf
$summary['memory_samples'] = $memory
$summary['apk_files'] = $apkInstalled
$summary | ConvertTo-Json -Depth 6 | Set-Content $file -Encoding UTF8
Write-Host "Saved $file"

# Starts a program of the experiment twice on Windows (issue #191) and reports size, start
# time, whether the counter survives the restart, and which addresses the engine asked for.
param(
  [Parameter(Mandatory)] [string] $Name,
  [Parameter(Mandatory)] [string] $Folder,
  [Parameter(Mandatory)] [string] $Evidence
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force $Evidence | Out-Null
$Evidence = (Resolve-Path $Evidence).Path
$program = Join-Path (Resolve-Path $Folder).Path "Tennis Manager.exe"

function Report([string] $text) {
  # Annotations can be read without opening the log.
  Write-Output "::notice title=$Name::$text"
}

function Save-Screenshot([string] $file) {
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $picture = [System.Drawing.Bitmap]::new($area.Width, $area.Height)
  $graphics = [System.Drawing.Graphics]::FromImage($picture)
  $graphics.CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
  $picture.Save((Join-Path $Evidence $file))
}

# Number of pixels that differ, looking at every fourth one in both directions.
function Compare-Screenshots([string] $first, [string] $second) {
  $a = [System.Drawing.Bitmap]::new((Join-Path $Evidence $first))
  $b = [System.Drawing.Bitmap]::new((Join-Path $Evidence $second))
  $changed = 0
  for ($y = 0; $y -lt $a.Height; $y += 4) {
    for ($x = 0; $x -lt $a.Width; $x += 4) {
      if ($a.GetPixel($x, $y) -ne $b.GetPixel($x, $y)) { $changed++ }
    }
  }
  $a.Dispose(); $b.Dispose()
  $changed
}

# Addresses outside this computer to which the program or its engine is connected.
function Get-Connections([int] $rootId) {
  $all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name
  $ids = @($rootId)
  do {
    $before = $ids.Count
    $ids += $all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } |
      ForEach-Object ProcessId
  } while ($ids.Count -gt $before)
  Get-NetTCPConnection -ErrorAction SilentlyContinue |
    Where-Object { $_.OwningProcess -in $ids -and $_.RemoteAddress -notmatch '^(127\.|0\.0\.0\.0|::)' } |
    ForEach-Object { "$($_.RemoteAddress):$($_.RemotePort)" }
}

$bytes = (Get-ChildItem $Folder -Recurse -File | Measure-Object Length -Sum).Sum
$archive = Join-Path $env:RUNNER_TEMP "$Name.zip"
Compress-Archive -Path $Folder -DestinationPath $archive -Force
$packed = (Get-Item $archive).Length
Report ("Größe: {0:N1} MB entpackt, {1:N1} MB gepackt" -f ($bytes / 1MB), ($packed / 1MB))

foreach ($run in 1, 2) {
  $log = Join-Path $Evidence "$Name-netz-$run.json"
  # Both engines are Chromium: Electron takes the switch directly, the Tauri shell the variable.
  $env:EXPERIMENT_NET_LOG = $log
  $process = if ($Name -eq "Electron") {
    Start-Process $program -ArgumentList "--log-net-log=`"$log`"" -PassThru
  } else {
    Start-Process $program -PassThru
  }
  $title = ""
  $deadline = (Get-Date).AddSeconds(90)
  while ($title -notmatch "Start $run\D.*\d,\d s.*Bilder/s") {
    if ((Get-Date) -gt $deadline -or $process.HasExited) {
      Save-Screenshot "$Name-fehler-$run.png"
      throw "$Name, Start ${run}: unerwarteter Titel '$title', beendet: $($process.HasExited)"
    }
    Start-Sleep -Milliseconds 250
    $process.Refresh()
    $title = $process.MainWindowTitle
  }
  Save-Screenshot "$Name-start-$run.png"

  # Tab to the button "Durchlaufen" behind the seed field and start the match.
  [System.Windows.Forms.SendKeys]::SendWait("{TAB}{TAB}{ENTER}")
  $connections = @()
  for ($step = 0; $step -lt 30; $step++) {
    Start-Sleep -Milliseconds 500
    $connections += Get-Connections $process.Id
    if ($step -eq 9) { Save-Screenshot "$Name-match-$run-a.png" }
  }
  Save-Screenshot "$Name-match-$run-b.png"
  $started = Compare-Screenshots "$Name-start-$run.png" "$Name-match-$run-a.png"
  $playing = Compare-Screenshots "$Name-match-$run-a.png" "$Name-match-$run-b.png"
  Report "Start ${run}: geänderte Bildpunkte nach dem Knopf $started, im laufenden Match $playing"
  $remote = $connections | Sort-Object -Unique
  Report "Start ${run}: offene Verbindungen nach außen: $(if ($remote) { $remote -join ' | ' } else { 'keine' })"
  $process.Refresh()
  Report "Start ${run}: $($process.MainWindowTitle)"

  [void] $process.CloseMainWindow()
  if (-not $process.WaitForExit(15000)) {
    throw "$Name, Start ${run}: lässt sich nicht schließen"
  }
  # The engine writes its log and its database when its processes end.
  Start-Sleep -Seconds 5
  $text = if (Test-Path $log) { Get-Content $log -Raw } else { "" }
  if ($text -eq "") {
    Report "Start ${run}: kein Netzprotokoll"
    continue
  }
  $addresses = [regex]::Matches($text, 'https?://[^"\\ ]+') |
    ForEach-Object Value | Where-Object { $_ -notmatch "tauri\.localhost" } | Sort-Object -Unique
  $list = if ($addresses) { $addresses -join " | " } else { "keine" }
  Report "Start ${run}: angefragte Adressen: $list"
}

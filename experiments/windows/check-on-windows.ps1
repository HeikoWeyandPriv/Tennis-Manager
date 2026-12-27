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

$bytes = (Get-ChildItem $Folder -Recurse -File | Measure-Object Length -Sum).Sum
$archive = Join-Path $env:RUNNER_TEMP "$Name.zip"
Compress-Archive -Path $Folder -DestinationPath $archive -Force
$packed = (Get-Item $archive).Length
Report ("Größe: {0:N1} MB entpackt, {1:N1} MB gepackt" -f ($bytes / 1MB), ($packed / 1MB))

foreach ($run in 1, 2) {
  $log = Join-Path $Evidence "$Name-netz-$run.json"
  # Both engines are Chromium: Electron takes the switch directly, WebView2 from the variable.
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--log-net-log=`"$log`""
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
  Start-Sleep -Seconds 15
  Save-Screenshot "$Name-match-$run.png"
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

param(
  [switch]$StartServices
)

$ErrorActionPreference = "Stop"

if ([System.Threading.Thread]::CurrentThread.ApartmentState -ne "STA") {
  $scriptPath = $MyInvocation.MyCommand.Path
  $argumentList = @(
    "-NoProfile",
    "-STA",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$scriptPath`""
  )
  if ($StartServices) {
    $argumentList += "-StartServices"
  }
  Start-Process -FilePath "powershell.exe" -ArgumentList ($argumentList -join " ") -WindowStyle Hidden
  exit
}

$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "MonitoringSupplierTrayController", [ref]$createdNew)
if (-not $createdNew) {
  $mutex.Dispose()
  exit
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path (Join-Path $ScriptDir "..")
$LocalDevScript = Join-Path $ProjectRoot "scripts\local-dev.ps1"
$OpenBrowserScript = Join-Path $ProjectRoot "scripts\open-dev-browser.ps1"
$IconPath = Join-Path $ProjectRoot "launcher-icon.ico"
$ActionOutputPath = Join-Path $ProjectRoot "logs\tray-action.stdout.log"
$ActionErrorPath = Join-Path $ProjectRoot "logs\tray-action.stderr.log"
$script:activeActionProcess = $null
$script:activeAction = ""
$script:activeActionLabel = ""

function Show-Balloon {
  param(
    [System.Windows.Forms.NotifyIcon]$NotifyIcon,
    [string]$Title,
    [string]$Message,
    [System.Windows.Forms.ToolTipIcon]$Icon = [System.Windows.Forms.ToolTipIcon]::Info
  )
  $NotifyIcon.BalloonTipTitle = $Title
  $NotifyIcon.BalloonTipText = $Message
  $NotifyIcon.BalloonTipIcon = $Icon
  $NotifyIcon.ShowBalloonTip(3500)
}

function Invoke-LocalDev {
  param(
    [System.Windows.Forms.NotifyIcon]$NotifyIcon,
    [string]$Action,
    [string]$Label
  )
  try {
    if ($script:activeActionProcess -and -not $script:activeActionProcess.HasExited) {
      Show-Balloon -NotifyIcon $NotifyIcon -Title "Monitoring Supplier" -Message "$($script:activeActionLabel) masih berjalan."
      return
    }

    $argumentList = @(
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", "`"$LocalDevScript`"",
      "-Action", $Action
    )
    $script:activeAction = $Action
    $script:activeActionLabel = $Label
    $script:activeActionProcess = Start-Process -FilePath "powershell.exe" `
      -ArgumentList ($argumentList -join " ") `
      -WindowStyle Hidden `
      -PassThru `
      -RedirectStandardOutput $ActionOutputPath `
      -RedirectStandardError $ActionErrorPath
    $script:actionTimer.Start()
    Show-Balloon -NotifyIcon $NotifyIcon -Title "Monitoring Supplier" -Message "$Label dimulai; tray tetap bisa digunakan."
  } catch {
    Show-Balloon -NotifyIcon $NotifyIcon -Title "Monitoring Supplier" -Message $_.Exception.Message -Icon ([System.Windows.Forms.ToolTipIcon]::Error)
  }
}

function Open-App {
  param([System.Windows.Forms.NotifyIcon]$NotifyIcon)
  try {
    Start-Process -FilePath "powershell.exe" -ArgumentList @(
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", "`"$OpenBrowserScript`""
    ) -WindowStyle Hidden | Out-Null
  } catch {
    Show-Balloon -NotifyIcon $NotifyIcon -Title "Monitoring Supplier" -Message $_.Exception.Message -Icon ([System.Windows.Forms.ToolTipIcon]::Error)
  }
}

function Show-AppStatus {
  param([System.Windows.Forms.NotifyIcon]$NotifyIcon)
  Invoke-LocalDev -NotifyIcon $NotifyIcon -Action "status" -Label "Cek status"
}

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Text = "Monitoring Supplier"
try {
  $notifyIcon.Icon = New-Object System.Drawing.Icon($IconPath)
} catch {
  $notifyIcon.Icon = [System.Drawing.SystemIcons]::Application
}
$notifyIcon.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$script:actionTimer = New-Object System.Windows.Forms.Timer
$script:actionTimer.Interval = 500
$script:actionTimer.add_Tick({
  $process = $script:activeActionProcess
  if (-not $process -or -not $process.HasExited) {
    return
  }

  $script:actionTimer.Stop()
  $action = $script:activeAction
  $label = $script:activeActionLabel
  $exitCode = $process.ExitCode
  $script:activeActionProcess = $null
  $script:activeAction = ""
  $script:activeActionLabel = ""
  $process.Dispose()

  if ($action -eq "status" -and $exitCode -eq 0) {
    $output = Get-Content -LiteralPath $ActionOutputPath -Raw -ErrorAction SilentlyContinue
    $statusLines = @($output -split "`r?`n" | Where-Object { $_ -match "^- (API /api/auth/me|UI /):" })
    if ($statusLines.Count -gt 0) {
      $uiOk = [bool]($statusLines | Where-Object { $_ -match "^- UI /: 200\b" })
      $apiOk = [bool]($statusLines | Where-Object { $_ -match "^- API /api/auth/me: (200|401|403)\b" })
      $icon = if ($uiOk -and $apiOk) { [System.Windows.Forms.ToolTipIcon]::Info } else { [System.Windows.Forms.ToolTipIcon]::Warning }
      Show-Balloon -NotifyIcon $notifyIcon -Title "Monitoring Supplier Status" -Message ($statusLines -join "`n") -Icon $icon
      return
    }
  }

  if ($exitCode -eq 0) {
    Show-Balloon -NotifyIcon $notifyIcon -Title "Monitoring Supplier" -Message "$label selesai." -Icon ([System.Windows.Forms.ToolTipIcon]::Info)
  } else {
    Show-Balloon -NotifyIcon $notifyIcon -Title "Monitoring Supplier" -Message "$label gagal (exit $exitCode). Periksa logs\tray-action.stderr.log." -Icon ([System.Windows.Forms.ToolTipIcon]::Error)
  }
})

$openItem = New-Object System.Windows.Forms.ToolStripMenuItem("Buka Aplikasi")
$openItem.add_Click({ Open-App -NotifyIcon $notifyIcon })
[void]$menu.Items.Add($openItem)

$statusItem = New-Object System.Windows.Forms.ToolStripMenuItem("Status")
$statusItem.add_Click({ Show-AppStatus -NotifyIcon $notifyIcon })
[void]$menu.Items.Add($statusItem)

[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

$restartAllItem = New-Object System.Windows.Forms.ToolStripMenuItem("Restart Semua")
$restartAllItem.add_Click({ Invoke-LocalDev -NotifyIcon $notifyIcon -Action "restart-all" -Label "Restart semua service" })
[void]$menu.Items.Add($restartAllItem)

$restartFrontendItem = New-Object System.Windows.Forms.ToolStripMenuItem("Restart Frontend")
$restartFrontendItem.add_Click({ Invoke-LocalDev -NotifyIcon $notifyIcon -Action "restart-frontend" -Label "Restart frontend" })
[void]$menu.Items.Add($restartFrontendItem)

$restartBackendItem = New-Object System.Windows.Forms.ToolStripMenuItem("Restart Backend")
$restartBackendItem.add_Click({ Invoke-LocalDev -NotifyIcon $notifyIcon -Action "restart-backend" -Label "Restart backend" })
[void]$menu.Items.Add($restartBackendItem)

[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

$exitItem = New-Object System.Windows.Forms.ToolStripMenuItem("Keluar Tray")
[void]$menu.Items.Add($exitItem)

$notifyIcon.ContextMenuStrip = $menu
$notifyIcon.add_DoubleClick({ Open-App -NotifyIcon $notifyIcon })

$script:exitRequested = $false

function Stop-TrayController {
  if ($script:exitRequested) {
    return
  }

  $script:exitRequested = $true
  $notifyIcon.Visible = $false
  $notifyIcon.ContextMenuStrip = $null
  $menu.Close()

  # Application.Exit() can leave a PowerShell-hosted WinForms message loop
  # running. ExitThread() stops the loop owned by this STA thread directly;
  # resource disposal is handled after Application.Run() returns.
  [System.Windows.Forms.Application]::ExitThread()
}

$exitItem.add_Click({ Stop-TrayController })

if ($StartServices) {
  Invoke-LocalDev -NotifyIcon $notifyIcon -Action "restart-all" -Label "Start service"
}

Show-Balloon -NotifyIcon $notifyIcon -Title "Monitoring Supplier" -Message "Tray controller aktif. Klik kanan untuk restart atau buka aplikasi."
try {
  [System.Windows.Forms.Application]::Run()
} finally {
  $script:actionTimer.Stop()
  $script:actionTimer.Dispose()
  if ($script:activeActionProcess) {
    $script:activeActionProcess.Dispose()
  }
  $notifyIcon.Visible = $false
  $notifyIcon.ContextMenuStrip = $null
  $notifyIcon.Dispose()
  $menu.Dispose()

  try {
    $mutex.ReleaseMutex()
  } catch [System.ApplicationException] {
    # The mutex is already released or no longer owned by this thread.
  }
  $mutex.Dispose()
}

# 本地写作后台的开机自启 / 启停管理。
# 由仓库外层的 myblog_admin_autostart.bat 调用，也可以直接：
#   pwsh -File admin\autostart.ps1 -Action status
param(
  [ValidateSet('enable', 'disable', 'status', 'start', 'stop', 'open')]
  [string]$Action = 'status'
)

$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$vbs = Join-Path $here 'daemon.vbs'
$log = Join-Path $here 'server.log'
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'myblog-admin.lnk'
$url = 'http://127.0.0.1:8787/'
$adminPort = 8787
$hugoPort = 1414

function Get-ListenPid([int]$port) {
  $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($conn) { return [int]$conn.OwningProcess }
  return 0
}

function Show-Status {
  $pid8787 = Get-ListenPid $adminPort
  $pidHugo = Get-ListenPid $hugoPort

  if ($pid8787) {
    $proc = Get-Process -Id $pid8787 -ErrorAction SilentlyContinue
    $name = if ($proc) { $proc.ProcessName } else { '?' }
    Write-Host ("  后台进程   : 运行中（pid {0} / {1}）" -f $pid8787, $name) -ForegroundColor Green
  } else {
    Write-Host "  后台进程   : 未运行" -ForegroundColor DarkGray
  }

  if ($pidHugo) {
    Write-Host ("  预览服务   : 运行中（127.0.0.1:{0}）" -f $hugoPort) -ForegroundColor Green
  } else {
    Write-Host "  预览服务   : 未运行" -ForegroundColor DarkGray
  }

  if (Test-Path -LiteralPath $lnk) {
    Write-Host "  开机自启   : 已开启" -ForegroundColor Green
  } else {
    Write-Host "  开机自启   : 未开启" -ForegroundColor DarkGray
  }

  if (Test-Path -LiteralPath $log) {
    $item = Get-Item -LiteralPath $log
    Write-Host ("  最近日志   : {0}（{1:yyyy-MM-dd HH:mm}）" -f (Split-Path -Leaf $log), $item.LastWriteTime) -ForegroundColor DarkGray
  }
}

function Enable-Autostart {
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($lnk)
  $shortcut.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
  $shortcut.Arguments = '"{0}"' -f $vbs
  $shortcut.WorkingDirectory = $here
  $shortcut.WindowStyle = 7
  $shortcut.Description = '湫境剑本地写作后台（静默常驻 127.0.0.1:8787）'
  $shortcut.Save()
  Write-Host "  已开启开机自启：登录 Windows 后静默启动，不弹窗口。" -ForegroundColor Green
  Write-Host ("  启动项：{0}" -f $lnk) -ForegroundColor DarkGray
  Write-Host "  想马上用可以选「立即启动」，或者重启一次电脑。" -ForegroundColor DarkGray
}

function Disable-Autostart {
  if (Test-Path -LiteralPath $lnk) {
    Remove-Item -LiteralPath $lnk -Force
    Write-Host "  已关闭开机自启（当前已经跑着的进程不受影响）。" -ForegroundColor Yellow
  } else {
    Write-Host "  本来就没开自启，不用关。" -ForegroundColor DarkGray
  }
}

function Start-Admin {
  $existing = Get-ListenPid $adminPort
  if ($existing) {
    Write-Host ("  已经在跑了（pid {0}），直接开页面。" -f $existing) -ForegroundColor Yellow
    Start-Process $url
    return
  }
  if (-not (Test-Path -LiteralPath $vbs)) {
    throw "找不到 $vbs"
  }
  Start-Process -FilePath (Join-Path $env:WINDIR 'System32\wscript.exe') -ArgumentList ('"{0}"' -f $vbs) -WindowStyle Hidden
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 300
    if (Get-ListenPid $adminPort) { break }
  }
  $pidNow = Get-ListenPid $adminPort
  if ($pidNow) {
    Write-Host ("  已静默启动（pid {0}）：{1}" -f $pidNow, $url) -ForegroundColor Green
  } else {
    Write-Host "  启动失败，看看 admin\server.log 最后几行。" -ForegroundColor Red
    if (Test-Path -LiteralPath $log) {
      Get-Content -LiteralPath $log -Tail 8 | ForEach-Object { Write-Host ("    " + $_) -ForegroundColor DarkGray }
    }
  }
}

function Stop-Admin {
  $stopped = 0
  foreach ($port in @($adminPort, $hugoPort)) {
    $p = Get-ListenPid $port
    if ($p) {
      Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
      $stopped++
    }
  }
  if ($stopped) {
    Write-Host "  已停止本地后台和预览进程。" -ForegroundColor Yellow
  } else {
    Write-Host "  本来就没在跑。" -ForegroundColor DarkGray
  }
}

switch ($Action) {
  'status' { Show-Status }
  'enable' { Enable-Autostart; Show-Status }
  'disable' { Disable-Autostart; Show-Status }
  'start' { Start-Admin }
  'stop' { Stop-Admin }
  'open' {
    if (-not (Get-ListenPid $adminPort)) {
      Write-Host "  后台没在跑，先帮你启动。" -ForegroundColor Yellow
      Start-Admin
      Start-Sleep -Milliseconds 400
    }
    Start-Process $url
  }
}

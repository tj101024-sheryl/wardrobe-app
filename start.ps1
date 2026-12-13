[CmdletBinding()]
param(
  [string]$Ip = "",
  [switch]$Hotspot,
  [switch]$DetectOnly,
  [switch]$Clear,
  [switch]$OpenWeb,
  [switch]$Visible
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontend = Join-Path $root "frontend"
$backend = Join-Path $root "backend"

function Test-PrivateIp([string]$value) {
  if ($value -match '^10\.') { return $true }
  if ($value -match '^192\.168\.') { return $true }
  if ($value -match '^172\.(1[6-9]|2[0-9]|3[01])\.') { return $true }
  return $false
}

function Get-IPv4Candidates {
  $items = @()
  $configs = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.NetAdapter.Status -eq "Up" }

  foreach ($cfg in $configs) {
    $addr = $cfg.IPv4Address |
      Where-Object { $_.IPAddress -and $_.IPAddress -notlike "169.254.*" } |
      Select-Object -First 1
    if (-not $addr) { continue }

    $gateway = $null
    if ($cfg.IPv4DefaultGateway) {
      $gateway = ($cfg.IPv4DefaultGateway | Select-Object -First 1).NextHop
    }

    $alias = [string]$cfg.InterfaceAlias
    $route = Get-NetRoute -InterfaceIndex $cfg.InterfaceIndex `
      -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
      Sort-Object { [int]$_.RouteMetric + [int]$_.InterfaceMetric } |
      Select-Object -First 1
    $metric = if ($route) { [int]$route.RouteMetric + [int]$route.InterfaceMetric } else { 99999 }
    $hasClients = $false
    if ($addr.IPAddress -eq "192.168.137.1") {
      $neighbors = @(Get-NetNeighbor -InterfaceIndex $cfg.InterfaceIndex `
        -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
          $_.IPAddress -and
          $_.IPAddress -ne $addr.IPAddress -and
          $_.IPAddress -ne "255.255.255.255" -and
          $_.IPAddress -notlike "224.*" -and
          $_.IPAddress -notlike "239.*" -and
          $_.State -ne "Unreachable" -and
          $_.LinkLayerAddress -and
          $_.LinkLayerAddress -notmatch '^FF-FF'
        })
      $hasClients = $neighbors.Count -gt 0
    }

    $items += [pscustomobject]@{
      Alias     = $alias
      IP        = $addr.IPAddress
      Gateway   = $gateway
      Metric    = $metric
      HasClients = $hasClients
      IsWifi    = [bool]($alias -match 'Wi-?Fi|Wireless|WLAN|無線')
      IsHotspot = [bool]($addr.IPAddress -eq "192.168.137.1" -or $alias -match 'Local Area Connection')
      IsVpn     = [bool]($alias -match 'VPN|TAP|WireGuard|Tailscale|ZeroTier|OpenVPN')
      IsVirtual = [bool]($alias -match 'vEthernet|Hyper-V|VMware|VirtualBox|Docker|WSL')
    }
  }

  return @($items)
}

function Stop-ProjectServer([int]$Port, [string]$Pattern) {
  $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($connection in $connections) {
    $ownerPid = $connection.OwningProcess
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerPid" -ErrorAction SilentlyContinue
    $cmd = if ($proc) { [string]$proc.CommandLine } else { "" }

    if ($cmd -match $Pattern) {
      Write-Host "Stopping stale server on port $Port (PID $ownerPid)..."
      Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 700
    } else {
      Write-Warning "Port $Port is already used by another program (PID $ownerPid)."
      Write-Warning "Close it first, otherwise Expo/backend may start on a different port."
    }
  }
}

function Wait-Port([int]$Port, [int]$Seconds) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
      return $true
    }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

$candidates = @(Get-IPv4Candidates)
if ($candidates.Count -eq 0) {
  throw "No active IPv4 network. Connect to Wi-Fi or turn on the Windows mobile hotspot first."
}

if (-not $Ip -and $env:WARDROBE_LAN_IP) {
  $Ip = ([string]$env:WARDROBE_LAN_IP).Trim()
}

$chosen = $null
if ($Ip) {
  if ($Ip -notmatch '^\d{1,3}(\.\d{1,3}){3}$') {
    throw "Invalid IPv4 address: $Ip"
  }
  $chosen = $candidates | Where-Object { $_.IP -eq $Ip } | Select-Object -First 1
  if (-not $chosen) {
    $chosen = [pscustomobject]@{
      Alias = "manual"
      IP = $Ip
      Gateway = $null
      Metric = 0
      HasClients = $false
      IsWifi = $false
      IsHotspot = $false
      IsVpn = $false
      IsVirtual = $false
    }
  }
} else {
  if ($Hotspot) {
    $chosen = $candidates | Where-Object { $_.IP -eq "192.168.137.1" } | Select-Object -First 1
    if (-not $chosen) {
      Write-Warning "192.168.137.1 not found. Turn on the Windows mobile hotspot first."
    }
  }

  if (-not $chosen) {
    # 手機連著電腦熱點時，熱點介面會看到一個已連線的裝置；優先使用它。
    $chosen = $candidates |
      Where-Object { $_.IsHotspot -and $_.HasClients } |
      Select-Object -First 1
    if ($chosen) {
      Write-Host "Detected a device on the mobile hotspot; using hotspot IP." -ForegroundColor Green
    }
  }
  if (-not $chosen) {
    $chosen = $candidates |
      Where-Object { $_.IsWifi -and -not $_.IsVpn -and $_.Gateway -and (Test-PrivateIp $_.IP) } |
      Select-Object -First 1
  }
  if (-not $chosen) {
    # 沒有 Wi-Fi 時，跟隨目前預設路由（例如校園有線網路），但避開 VPN／虛擬網卡。
    $chosen = $candidates |
      Where-Object { $_.Gateway -and -not $_.IsVpn -and -not $_.IsVirtual } |
      Sort-Object Metric |
      Select-Object -First 1
  }
  if (-not $chosen) {
    $chosen = $candidates | Where-Object { $_.IP -eq "192.168.137.1" } | Select-Object -First 1
  }
  if (-not $chosen) {
    $chosen = $candidates |
      Where-Object { $_.Gateway -and -not $_.IsVpn } |
      Sort-Object Metric |
      Select-Object -First 1
  }
  if (-not $chosen) {
    $chosen = $candidates | Where-Object { Test-PrivateIp $_.IP } | Select-Object -First 1
  }
  if (-not $chosen) {
    $chosen = $candidates[0]
  }
}

Write-Host ""
Write-Host "Wardrobe dev launcher" -ForegroundColor Cyan
Write-Host "---------------------"
Write-Host "Active IPv4:"
foreach ($item in $candidates) {
  $kind = if ($item.IsHotspot) { "hotspot" } elseif ($item.IsWifi) { "wifi" } elseif ($item.IsVpn) { "vpn" } elseif ($item.IsVirtual) { "virtual" } else { "other" }
  $gw = if ($item.Gateway) { $item.Gateway } else { "-" }
  Write-Host ("  {0,-8} {1,-15} gw={2,-15} {3}" -f $kind, $item.IP, $gw, $item.Alias)
}
Write-Host ""
Write-Host "Using     : $($chosen.IP)  ($($chosen.Alias))" -ForegroundColor Green
Write-Host "Expo Go   : exp://$($chosen.IP):8081"
Write-Host "Backend   : http://$($chosen.IP):8000"
Write-Host ""
Write-Host "Phone and PC must be on the SAME network (Wi-Fi or PC hotspot)."
if ($candidates | Where-Object { $_.IP -eq "192.168.137.1" }) {
  Write-Host "Using the PC mobile hotspot? run: start.bat -Hotspot"
}
if (-not (Test-PrivateIp $chosen.IP)) {
  Write-Warning "This is not a private LAN IP. If the phone cannot connect, use the PC mobile hotspot and run start.bat -Hotspot."
}
Write-Host ""

if ($DetectOnly) {
  exit 0
}

# 舊的 Metro 會把上一次網路的 IP 寫進 manifest；先關掉這個專案的舊伺服器。
Stop-ProjectServer 8081 'expo|metro|react-native'
Stop-ProjectServer 8000 'uvicorn|app\.main:app'

$env:REACT_NATIVE_PACKAGER_HOSTNAME = $chosen.IP
$env:EXPO_PUBLIC_API_URL = "http://$($chosen.IP):8000"
$env:EXPO_NO_TELEMETRY = "1"

# config.py 要求 SECRET_KEY 必填。本機第一次啟動時自動產生一組並存檔，
# 之後沿用同一組（換掉的話所有人都會被登出）。
if (-not $env:SECRET_KEY) {
  $keyFile = Join-Path $backend ".secret_key"
  if (Test-Path $keyFile) {
    $env:SECRET_KEY = (Get-Content $keyFile -Raw).Trim()
  } else {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $key = ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
    Set-Content -Path $keyFile -Value $key -Encoding ASCII
    $env:SECRET_KEY = $key
    Write-Host "已產生本機 SECRET_KEY 並存到 backend/.secret_key"
  }
}

$logDir = Join-Path $root "logs"
if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir | Out-Null
}

$expoCmd = "npx expo start --port 8081 --host lan"
if ($Clear) { $expoCmd += " --clear" }

if ($Visible) {
  Write-Host "Starting backend on 0.0.0.0:8000 ..."
  Start-Process -FilePath "cmd.exe" `
    -ArgumentList @("/k", "title wardrobe-backend & python -m uvicorn app.main:app --host 0.0.0.0 --port 8000") `
    -WorkingDirectory $backend

  Write-Host "Starting Expo on 0.0.0.0:8081 with host $($chosen.IP) ..."
  Start-Process -FilePath "cmd.exe" `
    -ArgumentList @("/k", "title wardrobe-expo & $expoCmd") `
    -WorkingDirectory $frontend
} else {
  $python = (Get-Command python -ErrorAction SilentlyContinue).Source
  if (-not $python) { throw "python was not found in PATH." }

  Write-Host "Starting backend in the background on 0.0.0.0:8000 ..."
  $backendProc = Start-Process -FilePath $python `
    -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000") `
    -WorkingDirectory $backend `
    -WindowStyle Hidden `
    -PassThru
  Set-Content -Path (Join-Path $logDir "backend.pid") -Value $backendProc.Id

  Write-Host "Starting Expo in the background on 0.0.0.0:8081 with host $($chosen.IP) ..."
  $expoProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList @("/c", $expoCmd) `
    -WorkingDirectory $frontend `
    -WindowStyle Hidden `
    -PassThru
  Set-Content -Path (Join-Path $logDir "expo.pid") -Value $expoProc.Id
}

$metroReady = Wait-Port 8081 60
$apiReady = [bool](Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue)

Write-Host ""
if ($metroReady) {
  Write-Host "Metro is ready." -ForegroundColor Green
} else {
  Write-Warning "Metro did not open port 8081 within 60 seconds. Try start.bat -Visible."
}
if ($apiReady) {
  Write-Host "Backend is ready." -ForegroundColor Green
} else {
  Write-Warning "Backend is not listening on port 8000 yet. Try start.bat -Visible."
}

Write-Host ""
if ($Visible) {
  Write-Host "Mode: visible - keep the wardrobe-expo and wardrobe-backend windows open." -ForegroundColor Yellow
  Write-Host "Scan the QR in the wardrobe-expo window, or enter:"
} else {
  Write-Host "Mode: background - you can close this window; the servers keep running." -ForegroundColor Green
  Write-Host "In Expo Go, choose 'Enter URL manually' and use:"
  Write-Host "Stop: stop.bat"
}
Write-Host "  exp://$($chosen.IP):8081" -ForegroundColor Yellow
Write-Host ""
Write-Host "If the phone still cannot connect, run fix-firewall.bat once (as administrator)."

if ($OpenWeb) {
  Start-Process "http://localhost:8081"
}

$ErrorActionPreference = "SilentlyContinue"

function Stop-ProjectServer([int]$Port, [string]$Pattern) {
  $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  $stopped = $false
  foreach ($connection in $connections) {
    $ownerPid = $connection.OwningProcess
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerPid" -ErrorAction SilentlyContinue
    $cmd = if ($proc) { [string]$proc.CommandLine } else { "" }
    if ($cmd -match $Pattern) {
      Write-Host "Stopping port $Port (PID $ownerPid)..."
      Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
      $stopped = $true
    } else {
      Write-Warning "Port $Port is used by another program (PID $ownerPid); leaving it alone."
    }
  }
  if (-not $stopped -and $connections.Count -eq 0) {
    Write-Host "Port $Port is already free."
  }
  Start-Sleep -Milliseconds 500
}

Stop-ProjectServer 8081 'expo|metro|react-native'
Stop-ProjectServer 8000 'uvicorn|app\.main:app'
Write-Host "Wardrobe dev servers stopped."

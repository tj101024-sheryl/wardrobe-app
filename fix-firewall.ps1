$ErrorActionPreference = "Stop"

$principal = New-Object Security.Principal.WindowsPrincipal(
  [Security.Principal.WindowsIdentity]::GetCurrent()
)
$isAdmin = $principal.IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator
)

if (-not $isAdmin) {
  Write-Host "Requesting administrator rights..."
  Start-Process powershell -Verb RunAs -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$PSCommandPath`""
  )
  exit
}

$ports = @(
  @{ Port = 8081;  Name = "Wardrobe Metro 8081" },
  @{ Port = 8000;  Name = "Wardrobe API 8000" },
  @{ Port = 19000; Name = "Wardrobe Expo legacy 19000" }
)

foreach ($entry in $ports) {
  Get-NetFirewallRule -DisplayName $entry.Name -ErrorAction SilentlyContinue |
    Remove-NetFirewallRule -ErrorAction SilentlyContinue

  New-NetFirewallRule `
    -DisplayName $entry.Name `
    -Direction Inbound `
    -Action Allow `
    -Protocol TCP `
    -LocalPort $entry.Port `
    -Profile Any | Out-Null

  Write-Host "Allowed inbound TCP $($entry.Port) - $($entry.Name)"
}

Write-Host ""
Write-Host "Done. These rules stay after changing Wi-Fi networks." -ForegroundColor Green
Read-Host "Press Enter to close"

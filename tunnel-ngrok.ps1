# 用 ngrok 免費方案給一個「固定」公開網址。
#
# 一次性設定：
#   1. 註冊 https://dashboard.ngrok.com/signup（免費、不用信用卡）
#   2. 複製 authtoken：
#        & "$env:USERPROFILE\ngrok\ngrok.exe" config add-authtoken <你的TOKEN>
#   3. 到 https://dashboard.ngrok.com/domains → New Domain
#      取得例如 abc-123.ngrok-free.app，把網域存進
#        C:\Users\<你>\ngrok\domain.txt
#
# 之後雙擊 tunnel-ngrok.bat 即可，網址每次都一樣。
#
# 特性：電腦要開著；免費方案每分鐘 20 次請求上限。

param([string]$Domain = "")

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$ngrokDir = Join-Path $env:USERPROFILE "ngrok"
$ngrok = Join-Path $ngrokDir "ngrok.exe"
$domainFile = Join-Path $ngrokDir "domain.txt"
$healthUrl = "http://127.0.0.1:8000/api/health"

function Test-Backend {
    $conn = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
    if (-not $conn) { return $false }
    try {
        $res = Invoke-WebRequest $healthUrl -UseBasicParsing -TimeoutSec 5
        return $res.StatusCode -eq 200
    } catch {
        return $false
    }
}

if (-not (Test-Path $ngrok)) {
    Write-Host "找不到 ngrok，正在下載..."
    New-Item -ItemType Directory -Force -Path $ngrokDir | Out-Null
    $zip = Join-Path $ngrokDir "ngrok.zip"
    Invoke-WebRequest `
        "https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-windows-amd64.zip" `
        -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $ngrokDir -Force
    Remove-Item $zip -Force
}

# 沒有給 -Domain 就讀 domain.txt
if (-not $Domain -and (Test-Path $domainFile)) {
    $Domain = (Get-Content $domainFile -Raw).Trim()
}
$Domain = $Domain -replace "^https?://", "" -replace "/.*$", ""

# authtoken 檢查（直接看 ngrok 的設定檔，避免 PowerShell 把 stderr 當錯誤）
$configPath = Join-Path $env:LOCALAPPDATA "ngrok\ngrok.yml"
$hasToken = $false
if (Test-Path $configPath) {
    $hasToken = (Get-Content $configPath -Raw) -match "authtoken:\s*\S+"
}
if (-not $hasToken) {
    Write-Host ""
    Write-Host "還沒設定 ngrok authtoken。" -ForegroundColor Yellow
    Write-Host "1) 註冊（免費）：https://dashboard.ngrok.com/signup"
    Write-Host "2) 複製 authtoken：https://dashboard.ngrok.com/get-started/your-authtoken"
    Write-Host "3) 執行這行（換成你的 token）："
    Write-Host "   & `"$ngrok`" config add-authtoken 你的TOKEN" -ForegroundColor Cyan
    Write-Host ""
    exit 1
}

if (-not (Test-Backend)) {
    Write-Host "啟動後端（port 8000）..."
    Start-Process -FilePath "python" `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000" `
        -WorkingDirectory $backend -WindowStyle Minimized
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-Backend) { break }
    }
}

if (-not (Test-Backend)) {
    Write-Host "後端沒有啟動，請先在 backend 執行：python -m uvicorn app.main:app --port 8000" -ForegroundColor Red
    exit 1
}

if ($Domain) {
    Write-Host ""
    Write-Host "固定網址：https://$Domain" -ForegroundColor Green
    Write-Host "這個視窗要留著，關掉就斷線。" -ForegroundColor Yellow
    Write-Host ""
    & $ngrok http 8000 --url "https://$Domain"
} else {
    Write-Host ""
    Write-Host "沒有找到固定網域（$domainFile）。" -ForegroundColor Yellow
    Write-Host "這次會給一個臨時網址；要固定請到 https://dashboard.ngrok.com/domains 建一個。"
    Write-Host ""
    & $ngrok http 8000
}

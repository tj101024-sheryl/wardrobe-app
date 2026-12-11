# 用 Cloudflare 免費通道，把這台電腦變成公開網址。
#
# 用法：在專案資料夾按右鍵 →「在終端機中執行」→ powershell -ExecutionPolicy Bypass -File .\tunnel.ps1
# 或雙擊 tunnel.bat。
#
# 特性：
# - 完全免費、不用註冊
# - 電腦要開著（關機／休眠／斷網就失效）
# - 每次重開網址都會變（https://xxx.trycloudflare.com）
# - 網站、API、照片、AI 去背全部照常運作

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$cf = Join-Path $env:USERPROFILE "cloudflared\cloudflared.exe"
$url = "http://127.0.0.1:8000"

function Test-Backend {
    $conn = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
    if (-not $conn) { return $false }
    try {
        $res = Invoke-WebRequest "$url/api/health" -UseBasicParsing -TimeoutSec 5
        return $res.StatusCode -eq 200
    } catch {
        return $false
    }
}

if (-not (Test-Path $cf)) {
    Write-Host "找不到 cloudflared，正在下載（約 55MB）..."
    New-Item -ItemType Directory -Force -Path (Split-Path $cf) | Out-Null
    Invoke-WebRequest `
        "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" `
        -OutFile $cf -UseBasicParsing
}

if (-not (Test-Path (Join-Path $root "frontend\dist\index.html"))) {
    Write-Host "找不到前端 production build，先建置（第一次約 1 分鐘）..."
    Push-Location (Join-Path $root "frontend")
    npx expo export --platform web --output-dir dist
    Pop-Location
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
    Write-Host "後端沒有成功啟動，請先在 backend 執行：python -m uvicorn app.main:app --port 8000" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "後端 OK。正在建立公開網址，下面會出現 https://xxx.trycloudflare.com" -ForegroundColor Green
Write-Host "這個視窗要留著；關掉視窗或按 Ctrl+C 就會斷線。" -ForegroundColor Yellow
Write-Host ""

& $cf tunnel --url $url --no-autoupdate

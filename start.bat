@echo off
setlocal
cd /d "%~dp0"
echo.
echo Wardrobe launcher: detects the current network, then starts backend + Expo.
echo Default mode runs the servers in the background, so you can close this window.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
echo.
echo Tip: start.bat -Hotspot   (phone connects to this PC's mobile hotspot)
echo      start.bat -Visible   (open windows + QR; keep them open)
echo      start.bat -Ip 192.168.1.111
echo      start.bat -DetectOnly
echo      stop.bat             (stop background servers)
echo.
pause

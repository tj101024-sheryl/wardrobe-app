@echo off
setlocal
cd /d "%~dp0"
echo.
echo Wardrobe launcher: detects the current Wi-Fi IP, then starts backend + Expo.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
echo.
echo Tip: start.bat -Hotspot   (phone connects to this PC's mobile hotspot)
echo      start.bat -Ip 192.168.1.111
echo      start.bat -DetectOnly
echo.
pause

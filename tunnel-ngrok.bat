@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tunnel-ngrok.ps1" %*
pause

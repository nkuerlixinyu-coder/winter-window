@echo off
rem Double-click to open the site in your browser (keep the black window open).
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1"
pause

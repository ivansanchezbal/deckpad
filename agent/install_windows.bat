@echo off
REM Doble clic para instalar DeckPad (autoarranque, firewall y dependencias).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install_windows.ps1"
pause

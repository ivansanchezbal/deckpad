@echo off
REM Reinicia el agente DeckPad (sin ventana). No necesita permisos de administrador.
cd /d "%~dp0"
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe' OR Name='python.exe'\" | Where-Object { $_.CommandLine -like '*deckpad.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
start "" ".venv\Scripts\pythonw.exe" "%~dp0deckpad.py"
echo DeckPad reiniciado. En la tableta: Ajustes - Recargar (o espera unos segundos).
timeout /t 4 >nul

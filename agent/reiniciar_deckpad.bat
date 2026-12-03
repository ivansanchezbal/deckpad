@echo off
REM Reinicia el agente DeckPad (sin ventana) y deja programado el vigilante que lo rearranca
REM si alguna vez se cierra. No necesita permisos de administrador.
cd /d "%~dp0"
schtasks /Create /F /SC MINUTE /MO 5 /TN "DeckPad vigilante" /TR "\"%~dp0.venv\Scripts\pythonw.exe\" \"%~dp0deckpad.py\" --ensure" >nul
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe' OR Name='python.exe'\" | Where-Object { $_.CommandLine -like '*deckpad.py*' -and $_.CommandLine -notlike '*--ensure*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
start "" ".venv\Scripts\pythonw.exe" "%~dp0deckpad.py"
echo DeckPad reiniciado. El vigilante lo vuelve a arrancar si se cierra.
timeout /t 4 >nul

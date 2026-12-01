@echo off
REM Quita el arranque automático, las reglas de firewall y para el agente.
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\DeckPad.lnk" 2>nul
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*deckpad.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
powershell -NoProfile -Command "Start-Process cmd -Verb RunAs -WindowStyle Hidden -ArgumentList '/c netsh advfirewall firewall delete rule name=\"DeckPad TCP\" & netsh advfirewall firewall delete rule name=\"DeckPad UDP\"'"
echo DeckPad desinstalado (la carpeta no se borra).
pause

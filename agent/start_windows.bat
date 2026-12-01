@echo off
REM Arranca DeckPad con ventana (para ver errores). Para el uso normal usa install_windows.bat.
cd /d "%~dp0"
if not exist .venv (
  py -3 -m venv .venv || python -m venv .venv
)
.venv\Scripts\python -m pip install -q -r requirements.txt
.venv\Scripts\python deckpad.py
pause

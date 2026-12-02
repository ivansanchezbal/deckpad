@echo off
REM Doble clic: instala Claude Code e inicia sesion (para los widgets de Claude).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0claude_login.ps1"

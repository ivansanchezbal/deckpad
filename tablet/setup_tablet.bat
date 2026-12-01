@echo off
REM Instala DeckPad en la tableta por ADB y le da todos los permisos (sin tocar la tableta).
REM Uso: conecta la tableta por USB con "Depuracion USB" activada y haz doble clic.
REM      Por wifi (Android 11+ o con adb tcpip):  setup_tablet.bat 192.168.1.80:5555
setlocal
cd /d "%~dp0"
set PKG=es.ivan.deckpad

set ADB=adb
where adb >nul 2>nul || (
  for %%P in ("%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" "C:\platform-tools\adb.exe" "%USERPROFILE%\platform-tools\adb.exe") do if exist %%P set ADB=%%P
)
%ADB% version >nul 2>nul || (echo No encuentro adb. Descarga "SDK Platform-Tools" de Google y ponlo en C:\platform-tools & pause & exit /b 1)

if not "%~1"=="" %ADB% connect %1

set APK=
for %%F in (deckpad.apk app-debug.apk *.apk) do if not defined APK set APK=%%F
if not defined APK (echo Pon la APK ^(deckpad.apk^) en esta carpeta. & pause & exit /b 1)

echo Esperando a la tableta (acepta el aviso de depuracion en la pantalla si aparece)...
%ADB% wait-for-device
echo Instalando %APK%...
%ADB% install -r "%APK%" || (echo Fallo la instalacion & pause & exit /b 1)

echo Concediendo permisos...
%ADB% shell appops set %PKG% SYSTEM_ALERT_WINDOW allow
%ADB% shell dpm set-active-admin %PKG%/.DeckAdminReceiver
%ADB% shell dumpsys deviceidle whitelist +%PKG%
%ADB% shell pm grant %PKG% android.permission.POST_NOTIFICATIONS 2>nul
%ADB% shell appops set %PKG% USE_FULL_SCREEN_INTENT allow 2>nul
%ADB% shell appops set %PKG% REQUEST_INSTALL_PACKAGES allow 2>nul
REM Permite que la pantalla se apague al cargar (si estaba en "pantalla siempre activa", el bloqueo no se notaria)
%ADB% shell settings put global stay_on_while_plugged_in 0

echo Abriendo DeckPad...
%ADB% shell monkey -p %PKG% -c android.intent.category.LAUNCHER 1 >nul
echo.
echo Listo. En la tableta: DeckPad buscara el PC; escribe el PIN que aparece en el PC.
pause

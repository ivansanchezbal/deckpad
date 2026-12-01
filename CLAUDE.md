# DeckPad — contexto para Claude Code

Stream Deck casero: tableta Android (antigua, su cámara no lee QR) como panel de botones para el
PC Windows de Ivan, con widgets de uso de Claude y domótica futura en una Raspberry Pi.
Comunicar en español. Ivan es ingeniero de redes.

## Estructura
- `agent/` — agente Python (FastAPI). El mismo código corre en el PC y en la Pi.
  `deckpad.py` (API, emparejamiento por PIN, descubrimiento UDP 8766, `/api/ping`, `git pull` al
  arrancar), `actions.py`, `claude_usage.py`, `web/` (interfaz de la tableta), `install_windows.ps1`.
- `android/` — APK en Kotlin (WebView + `WatchService`): busca el PC en la red, se abre sola cuando el
  PC se enciende y bloquea la tableta cuando se apaga. Se autoactualiza desde GitHub Releases.
- `.github/workflows/build-apk.yml` — en cada push a main compila una APK firmada y publica la
  release `v<run_number>`.
- `tablet/setup_tablet.bat` — instala la APK por ADB y concede los permisos.
- `config.json` (en `agent/`) NO se sube: contiene el token, el PIN y los botones de Ivan.

## Estado (2026-12-01)
Código terminado en una sesión de Claude en la nube. La APK **nunca se ha compilado** (allí no había
SDK de Android); el Kotlin solo se ha revisado en sintaxis. El agente sí está probado.

## Pendiente — hazlo en este orden
1. Crear el repo público y subirlo:
   `gh repo create ivansanchezbal/deckpad --public --source . --push`
   (si `gh` no tiene sesión: `gh auth login`). La rama es `main`.
2. Vigilar el workflow: `gh run watch`. Si falla la compilación, corrige el Kotlin o el Gradle, haz push
   y repite hasta que publique la release con `deckpad.apk`.
   Gradle 8.7, AGP 8.5.2, Kotlin 1.9.24, compileSdk 34, minSdk 21, JDK 17.
3. Instalar en el PC: ejecutar `agent\install_windows.bat` (abre el firewall; pide permisos de
   administrador) y comprobar que `http://localhost:8765/api/ping` responde.
   Si `C:\Users\ivans\Documents\DeckPad` es una copia antigua sin `.git`, el instalador la enlaza con
   el repo (necesita Git).
4. Tableta: descargar la APK de la última release, copiarla como `tablet\deckpad.apk` y ejecutar
   `tablet\setup_tablet.bat` con la tableta conectada por USB y la depuración activada
   (`adb` puede estar en el PATH: Ivan ya lo usó con sus teles Xiaomi).
5. Probar el ciclo completo: apagar y encender el PC (o parar y arrancar el agente) y comprobar que la
   tableta se bloquea a los ~15 s y se despierta y abre DeckPad a los ~5 s.

## Detalles útiles
- Agente sin ventana: acceso directo en la carpeta Inicio → `.venv\Scripts\pythonw.exe deckpad.py`.
  Log en `agent\deckpad.log`.
- La página del PIN está en `http://localhost:8765/pair` (solo desde el propio PC).
- La APK se firma con `android/deckpad.keystore` (contraseña `deckpad`), incluido a propósito para que
  las actualizaciones se instalen encima de la versión anterior.
- El uso del plan de Claude usa el endpoint no documentado `/api/oauth/usage` con el token de
  `%USERPROFILE%\.claude\.credentials.json`.

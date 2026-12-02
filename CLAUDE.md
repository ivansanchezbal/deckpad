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
- Repo público: https://github.com/ivansanchezbal/deckpad (rama `main`).
- La APK compila en GitHub Actions; la release `v1` está publicada y copiada en `tablet\deckpad.apk`
  del PC. Todavía no se ha probado en la tableta.
- El agente está probado en Linux; en Windows falta ejecutar el instalador nuevo.

## Pendiente — hazlo en este orden
1. Instalar en el PC: ejecutar `agent\install_windows.bat` (abre el firewall; pide permisos de
   administrador) y comprobar que `http://localhost:8765/api/ping` responde. Si la carpeta no tiene
   `.git`, el instalador la enlaza con el repo (necesita Git).
2. Tableta: con la depuración USB activada, ejecutar `tablet\setup_tablet.bat`.
3. Probar el ciclo completo: apagar y encender el PC (o parar y arrancar el agente) y comprobar que la
   tableta se bloquea a los ~15 s y se despierta y abre DeckPad a los ~5 s.
4. Si algo falla en la app: corregir, hacer push a main (se publica `v<n>` y la tableta se actualiza).

## Detalles útiles
- **Interfaz web:** se edita `agent/web/src/app.js` y se compila a ES5 con `node agent/web/build.js`
  (Babel; `npm i @babel/core @babel/preset-env regenerator-runtime` en `agent/web`). Hay que subir
  también el `app.js` generado: la tableta es antigua y su WebView no entiende JS moderno. Si la UI no
  arranca, `index.html` muestra en pantalla el error y el user-agent.
- **Iconos originales:** `agent/icons.py` extrae el icono del `.exe` (icoextract + Pillow) para
  `/api/icon/<id>`; cada botón puede llevar `icon_exe` (ruta o lista). Si no hay icono, se usa el emoji.
- **Actualizar sin tocar nada:** el agente se reinicia solo si cambia algún `agent/*.py` o
  `requirements.txt` (hilo `maintenance`), busca commits nuevos en GitHub cada 15 min e instala
  dependencias nuevas al arrancar. La interfaz (`web/`) y `config.json` se sirven en caliente: basta
  con escribir los archivos en el PC y recargar la tableta.
- **Firewall:** el instalador borra las reglas de BLOQUEO de entrada para python/pythonw (Windows
  las crea si se cancela su aviso) y crea reglas TCP 8765 y UDP 8766 para redes privadas.
- Agente sin ventana: acceso directo en la carpeta Inicio → `.venv\Scripts\pythonw.exe deckpad.py`.
  Log en `agent\deckpad.log`.
- La página del PIN está en `http://localhost:8765/pair` (solo desde el propio PC).
- La APK se firma con `android/deckpad.keystore` (contraseña `deckpad`), incluido a propósito para que
  las actualizaciones se instalen encima de la versión anterior.
- El uso del plan de Claude usa el endpoint no documentado `/api/oauth/usage` con el token de
  `%USERPROFILE%\.claude\.credentials.json`.

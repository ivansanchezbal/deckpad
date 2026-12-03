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

## Estado (2026-12-02)
- Funcionando en el PC (agente nuevo con reinicio y actualización automáticos) y en la tableta (APK v2).
- Diseño claro estilo iOS (opción B): pestañas Apps / Multimedia / Juegos, iconos originales de los
  .exe y panel de Plan Claude abajo. Claude Code instalado con sesión iniciada (`agent/claude_login.bat`).
- La tableta es antigua: su WebView guarda caché agresivamente (la v2 la vacía al abrir) y su fuente no
  tiene símbolos como ⚙ o ⛶; usar SVG para los iconos de la interfaz.

## Ideas pendientes (propuestas a Ivan)
- **Grabador de Teams (pendiente, pedido por Ivan):** PC del trabajo (es administrador; la transcripción de
  Teams no está disponible). Grabar audio del sistema (loopback) + micro por separado, transcribir en
  local con faster-whisper ("Yo:" / "Ellos:") y guardar .txt. Interfaz: ventanita Grabar/Parar.
- Silenciar el micro de Teams y Discord, volumen por app, tecla "modo trabajo" que abra varias apps.
- Widget de ping/latencia a equipos de red, el tiempo en Madrid, Spotify.
- Perfiles automáticos según la app activa; Home Assistant y Wake-on-LAN con la Raspberry Pi.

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
- **YouTube PC ↔ tableta:** `chrome-extension/` (MV3, cargada descomprimida en Chrome) informa cada
  segundo del vídeo de cada pestaña a `/api/yt/ext` (solo localhost) y ejecuta pausa/salto. Botón
  `yt_to_tablet` (Multimedia) → la tableta abre el reproductor de YouTube en ese segundo; "Devolver al
  PC" → `/api/yt/to-pc` reanuda en la pestaña o abre `watch?v=…&t=…s`.
- **Spotify (pestaña Música, `type: "spotify"`):** `agent/spotify.py`, Web API con PKCE. Conexión una vez en
  `http://127.0.0.1:8765/spotify` (solo desde el PC) con el Client ID de la app de Ivan en
  developer.spotify.com (redirect `http://127.0.0.1:8765/spotify/callback`); el refresh token va a
  `config.json` → `spotify`. Los altavoces (Alexa) salen de `/me/player/devices`; hace falta Premium.
- **Silenciar micro (`mic_mute`):** silencia el micrófono por defecto de Windows con pycaw (afecta a
  todas las apps, incluida la voz de Claude). Iconos sin programa: `"icon": "svg:<nombre>"` (ver GLYPHS
  en `app.js`); cada página puede tener sus propios `widgets`.
- **Notas (botón `notes` en Apps):** lista de tareas con casillas; se guarda en `agent/notes.json` del PC
  (no se sube a git). API: `GET/POST /api/notes`, `POST /api/notes/<id>` ({done}|{text}|{delete}),
  `POST /api/notes-clear-done`. Pendiente: pasarlas al iPhone (Ivan lo decidirá más adelante).
- **Firewall:** el instalador borra las reglas de BLOQUEO de entrada para python/pythonw (Windows
  las crea si se cancela su aviso) y crea reglas TCP 8765 y UDP 8766 para redes privadas.
- Agente sin ventana: acceso directo en la carpeta Inicio → `.venv\Scripts\pythonw.exe deckpad.py`.
  Log en `agent\deckpad.log`.
- La página del PIN está en `http://localhost:8765/pair` (solo desde el propio PC).
- La APK se firma con `android/deckpad.keystore` (contraseña `deckpad`), incluido a propósito para que
  las actualizaciones se instalen encima de la versión anterior.
- El uso del plan de Claude usa el endpoint no documentado `/api/oauth/usage` con el token de
  `%USERPROFILE%\.claude\.credentials.json`.

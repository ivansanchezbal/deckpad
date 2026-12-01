# DeckPad — Stream Deck casero para tableta Android

La tableta muestra una rejilla de botones y un panel de widgets. Los botones ejecutan
acciones en el **PC (Windows)** o en la **Raspberry Pi** (domótica). El mismo agente
Python corre en los dos equipos.

```
 Tableta (APK / navegador)
        │  HTTP + token
        ▼
 Raspberry Pi  ── hub, siempre encendida: sirve la UI, Wake-on-LAN, Home Assistant
        │  reenvía las acciones de host "pc"
        ▼
 PC Windows    ── agente: abre apps, atajos, multimedia, uso de Claude
```

> Sin Raspberry también funciona: la tableta se conecta directamente al agente del PC
> (el `config.example.json` ya viene así).

---

## 1. Agente del PC (Windows)

1. Instala Python 3.11+ desde python.org (marca *Add to PATH*).
2. Doble clic en **`agent\install_windows.bat`**. Hace todo de una vez:
   - instala las dependencias,
   - abre los puertos en el firewall (TCP 8765 y UDP 8766; acepta el aviso de Windows),
   - deja DeckPad **arrancando solo y sin ventana** cada vez que inicias sesión,
   - lo arranca ya y abre la página con el PIN (solo hasta que emparejes la tableta).
3. Tu red tiene que estar como **privada** en Windows (el instalador avisa si no).

`start_windows.bat` lo arranca con ventana, para ver errores. `uninstall_windows.bat` quita el
autoarranque y las reglas del firewall. Si algo falla en segundo plano, mira `agent\deckpad.log`.

## 2. Raspberry Pi como hub (opcional, recomendado)

```bash
scp -r agent pi@raspberrypi:~/deckpad
ssh pi@raspberrypi 'cd ~/deckpad && ./install_pi.sh'
```
Si la Pi es el hub, la tableta la encontrará a ella primero; abrir/bloquear sigue mirando si el **PC**
está encendido (la Pi lo consulta).

Luego edita `~/deckpad/config.json` en la Pi:
- `hosts.pc.url` → IP del PC, puerto 8765.
- `hosts.pc.token` → el `auth_token` del `config.json` del PC.
- El botón `wake_pc` → MAC del PC y broadcast de tu LAN (activa WoL en la BIOS y en la NIC).
- `homeassistant` → URL y *long-lived token* de HA si lo usas.

`sudo systemctl restart deckpad` solo hace falta si cambias `port`/`bind`. El resto de la
config se relee en cada petición: guardas y refrescas la tableta.

## 3. La tableta (APK, modo automático)

Con la APK, la tableta funciona sola:
- **Enciendes el PC** → al iniciar sesión arranca el agente → en ~5 s la tableta enciende la
  pantalla y abre DeckPad.
- **Apagas el PC** → a los ~15 s sin respuesta, DeckPad pasa a reposo y bloquea la tableta.
- **Reinicias la tableta** → la vigilancia arranca sola.
- **Primera vez:** la app busca el PC en la red (UDP 8766); solo escribes el PIN que sale en el PC.

### Conseguir la APK
Descárgala de la última versión publicada:
**https://github.com/ivansanchezbal/deckpad/releases/latest** → `deckpad.apk`.

### Instalarla — opción A: por ADB (sin tocar la tableta)
Activa *Depuración USB* en la tableta, conéctala por USB, pon la APK en la carpeta `tablet\`
con el nombre `deckpad.apk` y haz doble clic en `tablet\setup_tablet.bat`. Instala la app y
concede todos los permisos.

### Instalarla — opción B: a mano
Copia la APK a la tableta, ábrela (permite *orígenes desconocidos*) y, al arrancar, la app te
pide uno a uno los permisos:
1. **Mostrar sobre otras aplicaciones** → para abrirse sola al encender el PC.
2. **Administrador del dispositivo** → solo para poder bloquear la pantalla.
3. **Sin optimización de batería** → para que Android no la cierre en segundo plano.
4. **Notificaciones** (Android 13+).

### Recomendaciones en la tableta
- Déjala **enchufada**: con el cargador puesto Android no la duerme y la detección es inmediata.
- Si tiene bloqueo con PIN/patrón, DeckPad se muestra por encima del bloqueo, pero para salir
  de DeckPad a otras apps tendrás que desbloquear. Con bloqueo «deslizar» o ninguno es más cómodo.
- Para desinstalar la app: Ajustes → Seguridad → Administradores de dispositivo → quitar DeckPad.
- Ajustes de la app: botón ⚙ de la interfaz o pulsación larga de *atrás*.

Sin APK (solo navegador): abre `http://<IP-del-PC>:8765`, mete el PIN y *Añadir a pantalla de
inicio*. Funciona, pero sin abrirse ni bloquearse sola.

Consejo: reserva la IP del PC (o de la Pi) en el DHCP del router.

---

## Actualizaciones automáticas

Repositorio: https://github.com/ivansanchezbal/deckpad (público; `config.json` con tokens y PIN
no se sube nunca).

- **Tableta:** cada push a `main` que toque `android/` compila una APK firmada en GitHub Actions
  y la publica como release `v<n>`. La app lo comprueba cada 6 h mientras el PC está encendido
  (o en ⚙ → *Buscar actualizaciones*), la descarga y la instala. En Android 12+ se instala sin
  preguntar a partir de la segunda actualización; en versiones anteriores sale un aviso con un toque.
- **PC / Pi:** si la carpeta es un clon de git (el instalador de Windows lo hace solo si tienes Git),
  el agente hace `git pull` al arrancar y se reinicia con la versión nueva. Como la interfaz web la
  sirve el agente, los cambios de botones y de diseño llegan a la tableta al reiniciar el PC.
  Se desactiva con `"auto_update": false`.
- La APK se firma con `android/deckpad.keystore`, que está en el repo para que todas las versiones
  se instalen encima de la anterior. Es aceptable para un proyecto personal; si quieres más
  seguridad, se puede mover a un *secret* de GitHub.

## Configuración (`config.json`)

| Clave | Qué hace |
|---|---|
| `name` | Nombre de este host (`pc`, `pi`). Los botones con ese `host` se ejecutan aquí. |
| `auth_token` | Se genera solo. La tableta y el hub lo envían en cada petición. |
| `allow_remote_exec` | Si es `false`, este agente no acepta acciones reenviadas por un hub. |
| `hosts` | Otros agentes: `{ "pc": { "url": "...", "token": "..." } }` |
| `deck.columns` | Columnas de la rejilla. |
| `deck.widgets` | `clock`, `claude_plan`, `claude_code`, `system` (+ `host`, `title`). |
| `deck.pages[].buttons[]` | `id`, `label`, `icon` (emoji o URL), `color`, `host`, `confirm`, `action`. |

### Tipos de acción

```jsonc
{ "type": "app", "path": "C:\\...\\app.exe", "args": [] }      // también .lnk o shell:AppsFolder\...
{ "type": "url", "url": "https://..." }                        // o steam://, ms-settings:, etc.
{ "type": "shell", "command": "...", "wait": true }            // wait=true devuelve la salida
{ "type": "hotkey", "keys": "ctrl+shift+m" }                   // Windows
{ "type": "media", "key": "play_pause" }                       // prev, next, vol_up, vol_down, mute
{ "type": "wol", "mac": "AA:BB:CC:DD:EE:FF", "broadcast": "192.168.1.255" }
{ "type": "http", "method": "POST", "url": "http://esp32.local/pulse", "body": {} }
{ "type": "homeassistant", "service": "light.toggle", "data": { "entity_id": "light.salon" } }
```

## Widgets de Claude

- **Plan Claude**: % usado de la ventana de 5 h y de la semanal, con la hora de reinicio.
  Es el mismo límite que comparten claude.ai y Claude Code. Se lee de un endpoint
  **no documentado** que usa el propio Claude Code (`/api/oauth/usage`), con el token OAuth
  que Claude Code guarda en `%USERPROFILE%\.claude\.credentials.json`. Requisitos: Claude
  Code instalado y con sesión iniciada en el PC. El token no sale del PC: la tableta solo
  recibe porcentajes. Si Anthropic cambia ese endpoint, el widget mostrará un error.
  Si sale "token caducado", abre Claude Code un momento y se renueva.
- **Claude Code hoy**: tokens del día sumando los logs locales `~/.claude/projects/**/*.jsonl`.

## Seguridad

- Pensado **solo para LAN**. No abras el puerto 8765 a Internet. Para acceso remoto usa una VPN
  (WireGuard/Tailscale).
- Quien tenga el token puede ejecutar las acciones de tu `config.json`, y el endpoint
  `/api/exec` acepta comandos `shell`. Trata el token como una contraseña. Pon
  `allow_remote_exec: false` en los hosts que no necesiten recibir acciones de un hub.
- Va por HTTP en claro dentro de la LAN. Si quieres TLS, pon un Caddy o nginx delante en la Pi.

## Ideas para siguientes versiones

- Widget de ping/latencia a gateways o dispositivos de red (y estado de CVaaS).
- Estados de Home Assistant en los botones (luz encendida/apagada).
- Editor visual de botones desde la propia tableta.
- WebSocket en vez de polling. Carpetas/subpáginas. Iconos de apps extraídos del .exe.

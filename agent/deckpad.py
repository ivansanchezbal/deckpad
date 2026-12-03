"""DeckPad agent — un mismo programa para el PC (Windows) y la Raspberry Pi.

    python deckpad.py            (usa config.json junto al script)
    python deckpad.py otra.json

El agente que sirve la interfaz a la tableta es el "hub". Cada botón indica en
qué host se ejecuta ("local" por defecto); si es otro host, el hub reenvía la
acción a su agente con el token de ese host.
"""
from __future__ import annotations

import json
import os
import platform
import secrets
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psutil
import uvicorn
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from fastapi.staticfiles import StaticFiles

BASE = Path(__file__).resolve().parent
if sys.stdout is None or sys.stderr is None:  # pythonw (autoarranque sin ventana)
    class _Stamped:
        """Escribe en deckpad.log con la hora delante de cada línea."""
        def __init__(self, f):
            self.f, self.bol = f, True

        def write(self, text):
            for part in text.splitlines(keepends=True):
                if self.bol and part.strip():
                    self.f.write(time.strftime("%Y-%m-%d %H:%M:%S "))
                self.f.write(part)
                self.bol = part.endswith("\n")
            return len(text)

        def flush(self):
            self.f.flush()

        def isatty(self):  # uvicorn lo consulta al configurar sus logs
            return False

        def __getattr__(self, name):  # encoding, fileno… del archivo real
            return getattr(self.f, name)

    _raw_log = open(BASE / "deckpad.log", "a", encoding="utf-8", buffering=1)
    _log = _Stamped(_raw_log)
    sys.stdout = sys.stdout or _log
    sys.stderr = sys.stderr or _log
    import faulthandler  # si Python se cierra de golpe, deja en el log dónde falló
    faulthandler.enable(file=_raw_log, all_threads=True)

import actions  # noqa: E402
import claude_usage  # noqa: E402
import icons  # noqa: E402
import spotify  # noqa: E402

_ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
CONFIG_PATH = Path(_ARGS[0]).resolve() if _ARGS else BASE / "config.json"
VERSION = "0.2.0"
DISCOVERY_PORT = 8766


# ------------------------------------------------------------------ config
def load_config() -> dict:
    if not CONFIG_PATH.exists():
        shutil.copy(BASE / "config.example.json", CONFIG_PATH)
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    changed = False
    if not cfg.get("auth_token"):
        cfg["auth_token"] = secrets.token_urlsafe(18)
        changed = True
    if not cfg.get("pin"):
        cfg["pin"] = f"{secrets.randbelow(10000):04d}"
        changed = True
    if changed:
        CONFIG_PATH.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    return cfg


CFG = load_config()


def save_config_key(key: str, value) -> None:
    c = cfg()
    c[key] = value
    CONFIG_PATH.write_text(json.dumps(c, indent=2, ensure_ascii=False), encoding="utf-8")


def cfg() -> dict:
    """Relee la config en cada petición: editas config.json y basta con refrescar."""
    global CFG
    try:
        CFG = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        pass  # si el JSON está a medio editar, seguimos con la última válida
    return CFG


def auth(x_deckpad_token: str = Header(default=""), token: str = Query(default="")):
    expected = CFG.get("auth_token", "")
    if not secrets.compare_digest((x_deckpad_token or token).encode(), expected.encode()):
        raise HTTPException(401, "Token incorrecto")


def is_local(host: str | None) -> bool:
    return host in (None, "", "local", CFG.get("name"))


def remote(host: str, method: str, path: str, body=None, timeout=10):
    h = cfg().get("hosts", {}).get(host)
    if not h:
        raise HTTPException(404, f"Host desconocido: {host}")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(h["url"].rstrip("/") + path, data=data, method=method,
                                 headers={"X-DeckPad-Token": h.get("token", ""),
                                          "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            detail = json.loads(e.read()).get("detail", "")
        except Exception:  # noqa: BLE001
            detail = ""
        raise HTTPException(502, f"{host}: {detail or 'HTTP ' + str(e.code)}") from e
    except Exception as e:  # noqa: BLE001
        raise HTTPException(504, f"{host} no responde") from e


# ------------------------------------------------------------------ datos locales
_net = {"t": time.time(), "io": psutil.net_io_counters()}


def system_info() -> dict:
    now, io = time.time(), psutil.net_io_counters()
    dt = max(now - _net["t"], 0.001)
    rx = (io.bytes_recv - _net["io"].bytes_recv) / dt
    tx = (io.bytes_sent - _net["io"].bytes_sent) / dt
    _net.update(t=now, io=io)
    vm = psutil.virtual_memory()
    temp = None
    try:  # Raspberry / Linux
        temps = psutil.sensors_temperatures()
        for k in ("cpu_thermal", "coretemp", "k10temp"):
            if temps.get(k):
                temp = round(temps[k][0].current, 1)
                break
    except (AttributeError, OSError):
        pass
    return {"ok": True, "cpu": psutil.cpu_percent(interval=None), "ram": vm.percent,
            "ram_used_gb": round(vm.used / 2**30, 1), "ram_total_gb": round(vm.total / 2**30, 1),
            "net_rx_kbps": round(rx * 8 / 1000), "net_tx_kbps": round(tx * 8 / 1000),
            "temp": temp, "uptime_h": round((now - psutil.boot_time()) / 3600, 1)}


SP = spotify.Spotify(lambda: cfg(), lambda k, v: save_config_key(k, v))


def mic_state(force: bool = False) -> dict:
    try:
        return {"ok": True, "muted": actions.mic_muted()}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": str(e)}


SOURCES = {
    "spotify": lambda force: SP.state(force),
    "mic": mic_state,
    "system": lambda force: system_info(),
    "claude_plan": claude_usage.plan_usage,
    "claude_code": claude_usage.code_today,
}

# ------------------------------------------------------------------ API
app = FastAPI(title="DeckPad", version=VERSION)


@app.middleware("http")
async def no_cache_ui(request, call_next):
    """La interfaz (HTML/CSS/JS) siempre se revalida: si cambia en el PC, la tableta la ve al recargar."""
    response = await call_next(request)
    if not request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


_fails: dict[str, list[float]] = {}


@app.post("/api/login")
def login(body: dict, request: Request):
    """Cambia el PIN corto por el token. 5 fallos -> bloqueo de 5 minutos para esa IP."""
    ip = request.client.host
    now = time.time()
    recent = [t for t in _fails.get(ip, []) if now - t < 300]
    if len(recent) >= 5:
        raise HTTPException(429, "Demasiados intentos. Espera 5 minutos.")
    pin = str(cfg().get("pin", ""))
    if pin and secrets.compare_digest(str(body.get("pin", "")).encode(), pin.encode()):
        _fails.pop(ip, None)
        if cfg().get("open_pair_page"):
            save_config_key("open_pair_page", False)  # ya hay una tableta emparejada
        return {"token": CFG["auth_token"]}
    recent.append(now)
    _fails[ip] = recent
    raise HTTPException(401, f"PIN incorrecto ({5 - len(recent)} intentos restantes)")


_ping_cache: dict[str, tuple[float, bool]] = {}


@app.get("/api/ping")
def ping(watch: str | None = None):
    """Sin token: la app de la tableta lo usa para saber si el PC está encendido."""
    online = True
    if watch and not is_local(watch) and watch in cfg().get("hosts", {}):
        t, val = _ping_cache.get(watch, (0, False))
        if time.time() - t > 3:
            try:
                remote(watch, "GET", "/api/health", timeout=2)
                val = True
            except HTTPException:
                val = False
            _ping_cache[watch] = (time.time(), val)
        online = val
    return {"ok": True, "name": CFG.get("name"), "online": online}


@app.post("/api/client-info", dependencies=[Depends(auth)])
def client_info(body: dict, request: Request):
    """La tableta informa de su navegador (diagnóstico); queda en deckpad.log."""
    print(f"  Tableta {request.client.host}: {json.dumps(body, ensure_ascii=False)[:400]}")
    return {"ok": True}


@app.get("/api/health", dependencies=[Depends(auth)])
def health():
    return {"ok": True, "name": CFG.get("name"), "os": platform.system(), "version": VERSION}


@app.get("/api/deck", dependencies=[Depends(auth)])
def deck():
    c = cfg()
    return {"name": c.get("name"), "deck": c.get("deck", {}),
            "hosts": [c.get("name")] + list(c.get("hosts", {}).keys())}


@app.get("/api/hosts", dependencies=[Depends(auth)])
def hosts():
    c = cfg()

    def check(name):
        t0 = time.time()
        try:
            remote(name, "GET", "/api/health", timeout=2)
            return name, {"online": True, "ms": round((time.time() - t0) * 1000)}
        except HTTPException:
            return name, {"online": False}

    out = {c.get("name"): {"online": True, "ms": 0, "local": True}}
    names = list(c.get("hosts", {}).keys())
    if names:
        with ThreadPoolExecutor(max_workers=len(names)) as ex:
            out.update(dict(ex.map(check, names)))
    return out


def _find_button(button_id: str) -> dict:
    for page in cfg().get("deck", {}).get("pages", []):
        for b in page.get("buttons", []):
            if b.get("id") == button_id:
                return b
    raise HTTPException(404, f"Botón no encontrado: {button_id}")


@app.post("/api/press/{button_id}", dependencies=[Depends(auth)])
def press(button_id: str):
    b = _find_button(button_id)
    host = b.get("host")
    try:
        r = exec_local(b["action"]) if is_local(host) else remote(host, "POST", "/api/exec", b["action"])
        print(f"  Botón {button_id}: ok")
        return r
    except HTTPException as e:
        print(f"  Botón {button_id}: error {e.status_code} {e.detail}")
        raise


# ------------------------------------------------------------------ YouTube PC <-> tableta
# La extensión de Chrome (chrome-extension/) informa cada segundo del vídeo de cada pestaña.
YT_TABS: dict[str, dict] = {}
YT_FRESH = 5  # s: una pestaña que no informa en este tiempo se considera cerrada


def _local_only(request: Request) -> None:
    if request.client.host not in ("127.0.0.1", "::1"):
        raise HTTPException(403, "Solo desde este equipo")


@app.post("/api/yt/ext")
def yt_ext(body: dict, request: Request):
    """La llama la extensión de Chrome (sin token, solo desde el propio PC)."""
    _local_only(request)
    now = time.time()
    tab_id = str(body.get("tab", "0"))
    state = body.get("state") or {}
    if tab_id not in YT_TABS or YT_TABS[tab_id].get("state", {}).get("videoId") != state.get("videoId"):
        print(f"  Extensión YouTube: pestaña {tab_id} -> {state.get('videoId') or 'sin vídeo'} "
              f"{(state.get('title') or '')[:60]}")
    entry = YT_TABS.setdefault(tab_id, {"cmds": []})
    entry["state"], entry["at"] = state, now
    if state.get("videoId") and not state.get("paused"):
        entry["played_at"] = now
    for k in [k for k, v in YT_TABS.items() if now - v.get("at", 0) > 60]:
        YT_TABS.pop(k, None)
    cmds, entry["cmds"] = entry["cmds"], []
    return {"cmds": cmds}


def _yt_tabs(video_id: str | None = None) -> list[dict]:
    now = time.time()
    tabs = [v for v in YT_TABS.values()
            if now - v.get("at", 0) < YT_FRESH and (v.get("state") or {}).get("videoId")
            and (video_id is None or v["state"]["videoId"] == video_id)]
    return sorted(tabs, key=lambda v: (v.get("played_at", 0), v["at"]), reverse=True)


def yt_action(action: dict) -> dict:
    kind = action["type"]
    if kind == "yt_to_tablet":
        tabs = _yt_tabs()
        if not tabs:
            print(f"  Pasar a la tableta: sin vídeo (pestañas conocidas: {len(YT_TABS)})")
            hint = ("recarga la pestaña de YouTube (F5)" if YT_TABS else
                    "la extensión no ha contactado con DeckPad: recarga la pestaña de YouTube (F5)")
            raise HTTPException(404, f"No veo ningún vídeo de YouTube en Chrome: {hint}.")
        tab = tabs[0]
        st = tab["state"]
        t = float(st.get("time") or 0) + (0 if st.get("paused") else time.time() - tab["at"])
        tab["cmds"].append({"action": "pause"})
        return {"ok": True, "yt": {"videoId": st["videoId"], "start": max(0, int(t)),
                                   "title": st.get("title", "")}}
    if kind == "yt_to_pc":
        vid, t = action["videoId"], max(0, int(float(action.get("time") or 0)))
        tabs = _yt_tabs(vid)
        if tabs:  # la pestaña sigue abierta: seguir ahí
            tabs[0]["cmds"].append({"action": "seek", "time": t, "play": True})
        else:     # se cerró: abrir el vídeo en ese segundo
            actions.run_action({"type": "url", "url": f"https://www.youtube.com/watch?v={vid}&t={t}s"})
        return {"ok": True}
    raise HTTPException(400, f"Acción desconocida: {kind}")


@app.post("/api/yt/to-pc", dependencies=[Depends(auth)])
def yt_to_pc(body: dict):
    """La tableta devuelve el vídeo al PC en el segundo en que lo dejó."""
    action = {"type": "yt_to_pc", "videoId": body["videoId"], "time": body.get("time", 0)}
    host = body.get("host")
    return yt_action(action) if is_local(host) else remote(host, "POST", "/api/exec", action)


def exec_local(action: dict) -> dict:
    if str(action.get("type", "")).startswith("yt_"):
        return yt_action(action)
    if action.get("type") == "spotify":
        try:
            return SP.command(action["action"], action.get("value"))
        except spotify.SpotifyError as e:
            raise HTTPException(400, str(e)) from e
    try:
        return actions.run_action(action, CFG)
    except actions.ActionError as e:
        raise HTTPException(400, str(e)) from e
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, f"{type(e).__name__}: {e}") from e


@app.post("/api/exec", dependencies=[Depends(auth)])
def exec_remote(action: dict):
    """La llama el hub. Solo se permite si este agente lo tiene habilitado."""
    if not cfg().get("allow_remote_exec", True):
        raise HTTPException(403, "allow_remote_exec está desactivado en este host")
    return exec_local(action)


@app.get("/api/data/{source}", dependencies=[Depends(auth)])
def data(source: str, host: str | None = None, force: bool = False):
    if source not in SOURCES:
        raise HTTPException(404, "Fuente desconocida")
    if is_local(host):
        return SOURCES[source](force)
    return remote(host, "GET", f"/api/data/{source}" + ("?force=true" if force else ""))


# ------------------------------------------------------------------ emparejar tableta (QR)
def lan_ip() -> str:
    import socket
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # no envía nada; solo elige la interfaz de salida
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def pair_url() -> str:
    return f"http://{lan_ip()}:{CFG.get('port', 8765)}/?token={CFG['auth_token']}"


@app.get("/pair", response_class=HTMLResponse)
def pair(request: Request):
    """Página con el QR para la tableta. Solo se sirve al propio equipo (contiene el token)."""
    if request.client.host not in ("127.0.0.1", "::1"):
        raise HTTPException(403, "Abre /pair en el propio equipo del agente")
    import io
    import qrcode
    import qrcode.image.svg
    url = pair_url()
    buf = io.BytesIO()
    qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, box_size=14, border=2).save(buf)
    svg = buf.getvalue().decode()
    short = f"{lan_ip()}:{CFG.get('port', 8765)}"
    pin = CFG.get("pin", "")
    return f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>DeckPad · emparejar</title>
<style>body{{background:#0e1116;color:#e6edf3;font-family:system-ui,sans-serif;display:flex;align-items:center;
justify-content:center;min-height:100vh;margin:0;text-align:center}}.qr{{background:#fff;padding:18px;border-radius:18px;
display:block;width:fit-content;margin:0 auto 18px}}.qr svg{{width:260px;height:260px;display:block}}code{{color:#8b949e;font-size:13px;word-break:break-all}}
ol{{text-align:left;display:inline-block;color:#c9d1d9;line-height:1.7}}</style></head><body><div>
<h1 style="font-weight:400;margin-bottom:6px">En la tableta, abre Chrome y escribe:</h1>
<div style="font-size:64px;font-weight:600;letter-spacing:.02em;margin:10px 0 24px">{short}</div>
<div style="color:#8b949e;font-size:20px">PIN</div>
<div style="font-size:96px;font-weight:700;letter-spacing:.25em;color:#d97757;margin-bottom:24px">{pin}</div>
<ol><li>Cuando entres: menú ⋮ de Chrome → <b>Añadir a pantalla de inicio</b>.</li>
<li>Solo hace falta una vez; la tableta lo recuerda.</li></ol>
<details style="margin-top:20px;color:#8b949e"><summary>¿Tu tableta lee QR? Escanea este código</summary>
<div class="qr" style="margin-top:14px">{svg}</div><p><code>{url}</code></p></details><p style="color:#8b949e">La tableta y este equipo tienen que estar en la misma red.</p></div></body></html>"""


# ------------------------------------------------------------------ Notas (lista de tareas)
NOTES_PATH = BASE / "notes.json"


def _notes_load() -> list[dict]:
    try:
        return json.loads(NOTES_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _notes_save(notes: list[dict]) -> list[dict]:
    tmp = NOTES_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(notes, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(NOTES_PATH)  # escritura atómica: nunca queda a medias
    return notes


@app.get("/api/notes", dependencies=[Depends(auth)])
def notes_list():
    return {"notes": _notes_load()}


@app.post("/api/notes", dependencies=[Depends(auth)])
def notes_add(body: dict):
    text = str(body.get("text", "")).strip()[:500]
    if not text:
        raise HTTPException(400, "La nota está vacía")
    notes = _notes_load()
    notes.insert(0, {"id": secrets.token_hex(4), "text": text, "done": False, "created": int(time.time())})
    return {"notes": _notes_save(notes)}


@app.post("/api/notes/{note_id}", dependencies=[Depends(auth)])
def notes_update(note_id: str, body: dict):
    """body: {"done": bool} o {"text": "..."} o {"delete": true}."""
    notes = _notes_load()
    for n in notes:
        if n["id"] == note_id:
            if body.get("delete"):
                notes.remove(n)
            else:
                if "done" in body:
                    n["done"] = bool(body["done"])
                    n["done_at"] = int(time.time()) if n["done"] else None
                if body.get("text"):
                    n["text"] = str(body["text"]).strip()[:500]
            return {"notes": _notes_save(notes)}
    raise HTTPException(404, "Nota no encontrada")


@app.post("/api/notes-clear-done", dependencies=[Depends(auth)])
def notes_clear_done():
    return {"notes": _notes_save([n for n in _notes_load() if not n.get("done")])}


# ------------------------------------------------------------------ Spotify
@app.post("/api/spotify", dependencies=[Depends(auth)])
def spotify_cmd(body: dict):
    """Controles de Spotify desde la tableta: play/pause/toggle/next/prev/volume/vol_up/vol_down/transfer."""
    action = {"type": "spotify", "action": body.get("action"), "value": body.get("value")}
    host = body.get("host")
    return exec_local(action) if is_local(host) else remote(host, "POST", "/api/exec", action)


def _page(title: str, body: str) -> HTMLResponse:
    return HTMLResponse(f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>{title}</title>
<style>body{{font-family:-apple-system,"Segoe UI",Roboto,sans-serif;background:#f5f5f7;color:#1c1c1e;
max-width:720px;margin:40px auto;padding:0 20px;line-height:1.55}}
.card{{background:#fff;border-radius:18px;padding:24px 28px;box-shadow:0 8px 30px rgba(0,0,0,.06);margin-bottom:18px}}
code{{background:#f0f0f3;padding:2px 6px;border-radius:6px}} input{{width:100%;padding:12px;font-size:16px;border:1px solid #ddd;
border-radius:10px;box-sizing:border-box}} button{{margin-top:14px;padding:12px 20px;font-size:16px;font-weight:600;border:0;
border-radius:12px;background:#1ed760;color:#000;cursor:pointer}} .ok{{color:#118a3c;font-weight:600}} .err{{color:#c93400}}
ol li{{margin-bottom:6px}}</style></head><body><h1>{title}</h1>{body}</body></html>""")


@app.get("/spotify", response_class=HTMLResponse)
def spotify_setup(request: Request):
    _local_only(request)
    port = int(CFG.get("port", 8765))
    redirect = SP.redirect_uri(port)
    status = ('<p class="ok">✔ Spotify está conectado. La pestaña Música de la tableta ya funciona.</p>'
              if SP.configured() else '<p>Todavía no está conectado.</p>')
    cid = SP.conf.get("client_id", "")
    return _page("DeckPad · Spotify", f"""
<div class="card">{status}</div>
<div class="card"><h3>1. Crea tu app de Spotify (una vez)</h3><ol>
<li>Entra en <a href="https://developer.spotify.com/dashboard" target="_blank">developer.spotify.com/dashboard</a>
con tu cuenta de Spotify (Premium) y acepta las condiciones si te las pide.</li>
<li>Pulsa <b>Create app</b>. Nombre: <code>DeckPad</code>. Descripción: lo que quieras.</li>
<li>En <b>Redirect URIs</b> pega exactamente: <code>{redirect}</code> y pulsa <b>Add</b>.</li>
<li>En <b>Which API/SDKs are you planning to use?</b> marca <b>Web API</b>, acepta y <b>Save</b>.</li>
<li>Copia el <b>Client ID</b> que aparece en la app.</li></ol></div>
<div class="card"><h3>2. Conecta DeckPad</h3>
<form method="post" action="/spotify/start"><label>Client ID</label>
<input name="client_id" value="{cid}" placeholder="pega aquí el Client ID" required>
<button type="submit">Conectar con Spotify</button></form>
<p style="color:#8e8e93;font-size:14px">Se abrirá Spotify para que autorices a DeckPad. No hace falta ningún «Client secret».</p></div>""")


@app.post("/spotify/start")
async def spotify_start(request: Request):
    _local_only(request)
    from urllib.parse import parse_qs
    form = parse_qs((await request.body()).decode())
    client_id = (form.get("client_id") or [""])[0].strip()
    if not client_id:
        raise HTTPException(400, "Falta el Client ID")
    from fastapi.responses import RedirectResponse
    return RedirectResponse(SP.auth_url(client_id, int(CFG.get("port", 8765))), status_code=303)


@app.get("/spotify/callback", response_class=HTMLResponse)
def spotify_callback(request: Request, code: str = "", state: str = "", error: str = ""):
    _local_only(request)
    if error:
        return _page("DeckPad · Spotify", f'<div class="card err">Spotify no ha dado permiso: {error}. '
                                          f'<a href="/spotify">Volver</a></div>')
    try:
        SP.finish_auth(code, state, int(CFG.get("port", 8765)))
    except spotify.SpotifyError as e:
        return _page("DeckPad · Spotify", f'<div class="card err">{e} <a href="/spotify">Volver</a></div>')
    print("  Spotify conectado")
    return _page("DeckPad · Spotify", '<div class="card"><p class="ok">✔ ¡Conectado!</p>'
                                      '<p>Ya puedes cerrar esta pestaña. En la tableta, abre la pestaña <b>Música</b>.</p></div>')


# ------------------------------------------------------------------ iconos originales
def _png(data: bytes | None) -> Response:
    if not data:
        raise HTTPException(404, "Sin icono")
    return Response(data, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/icon/{button_id}", dependencies=[Depends(auth)])
def button_icon(button_id: str):
    """Icono real del programa del botón (la tableta lo pide con ?token=)."""
    b = _find_button(button_id)
    paths = icons.candidates(b)
    if not paths:
        raise HTTPException(404, "Sin icono")
    if is_local(b.get("host")):
        return _png(icons.icon_png(paths))
    h = cfg().get("hosts", {}).get(b["host"])
    if not h:
        raise HTTPException(404, "Host desconocido")
    from urllib.parse import quote
    req = urllib.request.Request(h["url"].rstrip("/") + "/api/exe-icon?paths=" + quote("|".join(paths)),
                                 headers={"X-DeckPad-Token": h.get("token", "")})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return _png(r.read())
    except Exception as e:  # noqa: BLE001
        raise HTTPException(404, "Sin icono") from e


@app.get("/api/exe-icon", dependencies=[Depends(auth)])
def exe_icon(paths: str):
    """La usa el hub para pedir a otro host el icono de uno de sus programas."""
    return _png(icons.icon_png(paths.split("|")))


app.mount("/", StaticFiles(directory=BASE / "web", html=True), name="web")


def print_qr() -> None:
    try:
        import qrcode
        q = qrcode.QRCode(border=2)
        q.add_data(pair_url())
        q.print_ascii(invert=True)
    except Exception:  # noqa: BLE001 - consolas sin Unicode
        pass


# ------------------------------------------------------------------ actualización y reinicio
NOWIN = {"creationflags": 0x08000000} if platform.system() == "Windows" else {}  # sin consolas


def ensure_requirements() -> None:
    """Instala dependencias nuevas si requirements.txt ha cambiado desde la última vez."""
    req = BASE / "requirements.txt"
    mark = BASE / ".requirements.sha1"
    try:
        digest = __import__("hashlib").sha1(req.read_bytes()).hexdigest()
        if mark.exists() and mark.read_text().strip() == digest:
            return
        print("  Instalando dependencias…")
        r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check",
                            "-r", str(req)], capture_output=True, text=True, timeout=900, **NOWIN)
        if r.returncode == 0:
            mark.write_text(digest)
        else:
            print(f"  pip falló: {(r.stderr or r.stdout).strip()[-300:]}")
    except Exception as e:  # noqa: BLE001
        print(f"  No se pudieron revisar las dependencias: {e}")


def git_update() -> bool:
    """Si la carpeta es un clon de git, se pone al día con GitHub (fetch + reset --hard).
    config.json, .venv, la caché de iconos y los logs no están en git y no se tocan.
    Devuelve True si ha cambiado algo."""
    root = BASE.parent
    if not cfg().get("auto_update", True) or not (root / ".git").exists() or not shutil.which("git"):
        return False

    def git(*args, timeout=30):
        return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, timeout=timeout, **NOWIN)

    try:
        f = git("fetch", "-q", "origin", timeout=60)
        if f.returncode != 0:
            print(f"  Actualización omitida: {(f.stderr or f.stdout).strip()[:200]}")
            return False
        local = git("rev-parse", "HEAD").stdout.strip()
        upstream = git("rev-parse", "@{u}").stdout.strip()
        if local and upstream and local != upstream:
            git("reset", "-q", "--hard", "@{u}")
            print(f"  Actualizado {local[:7]} -> {upstream[:7]}")
            return True
    except Exception as e:  # noqa: BLE001 - sin red, sin git… seguimos igual
        print(f"  Actualización omitida: {e}")
    return False


def restart() -> None:
    """Arranca una copia nueva del agente y termina esta (la nueva espera a que el puerto quede libre)."""
    print("  Reiniciando el agente…")
    args = [sys.executable] + sys.argv
    if platform.system() == "Windows":
        subprocess.Popen(args, cwd=BASE, close_fds=True, creationflags=0x00000008 | 0x00000200)
    else:
        subprocess.Popen(args, cwd=BASE, close_fds=True, start_new_session=True)
    os._exit(0)


def _code_stamp() -> tuple:
    files = sorted(BASE.glob("*.py")) + [BASE / "requirements.txt"]
    return tuple((f.name, f.stat().st_mtime_ns) for f in files if f.exists())


def maintenance() -> None:
    """Cada 5 s: si cambia el código del agente, se reinicia. Cada 15 min: busca versión nueva en GitHub."""
    stamp = _code_stamp()
    last_git = time.time()
    while True:
        time.sleep(5)
        if time.time() - last_git > 15 * 60:
            last_git = time.time()
            git_update()  # si cambia algún .py, la comprobación de abajo reinicia
        try:
            if _code_stamp() != stamp:
                time.sleep(2)  # deja terminar de copiar el resto de archivos
                ensure_requirements()  # instala con el servidor viejo aún respondiendo
                restart()
        except OSError:
            pass


def wait_port_free(host: str, port: int, seconds: int = 20) -> None:
    import socket
    end = time.time() + seconds
    while time.time() < end:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((host, port))
                return
            except OSError:
                time.sleep(0.5)


def system_report() -> dict:
    """Arranque (UEFI/Legacy) y tarjeta de red de la LAN: datos para Wake-on-LAN. Se escribe en el log."""
    info = {"firmware": None, "iface": None, "mac": None, "speed_mbps": None, "wol": None}
    if platform.system() == "Windows":
        try:
            import ctypes
            ft = ctypes.c_int(0)
            if ctypes.windll.kernel32.GetFirmwareType(ctypes.byref(ft)):
                info["firmware"] = {1: "Legacy (BIOS antigua/CSM)", 2: "UEFI"}.get(ft.value, f"desconocido ({ft.value})")
        except Exception:  # noqa: BLE001
            pass
    ip = lan_ip()
    try:
        for name, addrs in psutil.net_if_addrs().items():
            if any(a.family == 2 and a.address == ip for a in addrs):
                info["iface"] = name
                info["mac"] = next((a.address.replace("-", ":").upper() for a in addrs
                                    if a.family == getattr(psutil, "AF_LINK", -1)), None)
                st = psutil.net_if_stats().get(name)
                info["speed_mbps"] = st.speed if st else None
    except Exception:  # noqa: BLE001
        pass
    if platform.system() == "Windows" and info["iface"]:
        try:
            r = subprocess.run(["powershell", "-NoProfile", "-Command",
                                f"Get-NetAdapterPowerManagement -Name '{info['iface']}' | "
                                "Select-Object WakeOnMagicPacket,DeviceSleepOnDisconnect | ConvertTo-Json"],
                               capture_output=True, text=True, timeout=20, **NOWIN)
            info["wol"] = (r.stdout or r.stderr).strip()[:200] or None
        except Exception:  # noqa: BLE001
            pass
    return info


def discovery_responder() -> None:
    """Responde a la tableta cuando busca agentes DeckPad en la red (broadcast UDP)."""
    import socket
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        sock.bind(("", DISCOVERY_PORT))
    except OSError as e:
        print(f"  Descubrimiento desactivado (puerto UDP {DISCOVERY_PORT}): {e}")
        return
    while True:
        try:
            data, addr = sock.recvfrom(256)
            if data.strip() == b"DECKPAD_DISCOVER":
                c = cfg()
                reply = {"deckpad": VERSION, "name": c.get("name"), "port": int(c.get("port", 8765)),
                         "hub": bool(c.get("hosts"))}
                sock.sendto(json.dumps(reply).encode(), addr)
        except OSError:
            time.sleep(1)


def ensure_running(port: int) -> None:
    """Modo vigilante (tarea programada de Windows cada 5 min): si el agente no responde, lo arranca."""
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/ping", timeout=8) as r:
            if r.status == 200:
                return
    except Exception:  # noqa: BLE001
        pass
    print("  Vigilante: el agente no respondía; arrancándolo")
    args = [sys.executable, str(BASE / "deckpad.py")]
    if platform.system() == "Windows":
        subprocess.Popen(args, cwd=BASE, close_fds=True, creationflags=0x00000008 | 0x00000200)
    else:
        subprocess.Popen(args, cwd=BASE, close_fds=True, start_new_session=True)


if __name__ == "__main__":
    port = int(CFG.get("port", 8765))
    if "--ensure" in sys.argv:
        ensure_running(port)
        sys.exit(0)
    if "--qr" not in sys.argv:
        if git_update():
            ensure_requirements()
            os.execv(sys.executable, [sys.executable] + sys.argv)
        ensure_requirements()
    if "--qr" in sys.argv:  # p.ej. en la Pi por SSH:  python deckpad.py --qr
        print(pair_url())
        print_qr()
        sys.exit(0)
    print(f"\n  DeckPad '{CFG.get('name')}' escuchando en el puerto {port}")
    print(f"  En la tableta abre:  http://{lan_ip()}:{port}")
    print(f"  PIN:                 {CFG.get('pin')}")
    print(f"  (página con PIN y QR: http://localhost:{port}/pair)\n")
    import threading
    threading.Thread(target=lambda: print(f"  Sistema: {json.dumps(system_report(), ensure_ascii=False)}"),
                     daemon=True).start()
    threading.Thread(target=discovery_responder, daemon=True).start()
    threading.Thread(target=maintenance, daemon=True).start()
    if CFG.get("open_pair_page", True) and platform.system() == "Windows":
        import webbrowser
        threading.Timer(1.5, lambda: webbrowser.open(f"http://localhost:{port}/pair")).start()
    wait_port_free(CFG.get("bind", "0.0.0.0"), port)
    uvicorn.run(app, host=CFG.get("bind", "0.0.0.0"), port=port, log_level="warning", timeout_keep_alive=30)

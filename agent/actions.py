"""Ejecución de acciones de DeckPad.

Tipos soportados:
  app       -> abre un ejecutable, .lnk o app (Windows: os.startfile)
  url       -> abre una URL en el navegador por defecto
  shell     -> lanza un comando en la shell del host
  hotkey    -> pulsa una combinación de teclas (Windows), p.ej. "ctrl+shift+m"
  media     -> play_pause | next | prev | vol_up | vol_down | mute (Windows)
  wol       -> Wake-on-LAN: {"mac": "AA:BB:CC:DD:EE:FF", "broadcast": "192.168.1.255"}
  http      -> petición HTTP genérica: {"method","url","headers","body"}
  homeassistant -> {"service": "light.toggle", "data": {"entity_id": "light.salon"}}
"""
from __future__ import annotations

import json
import os
import platform
import shlex
import socket
import subprocess
import time
import urllib.request

IS_WINDOWS = platform.system() == "Windows"


class ActionError(Exception):
    pass


# ---------------------------------------------------------------- teclado (Windows)
VK = {
    "ctrl": 0x11, "control": 0x11, "shift": 0x10, "alt": 0x12, "win": 0x5B,
    "enter": 0x0D, "esc": 0x1B, "tab": 0x09, "space": 0x20, "backspace": 0x08,
    "delete": 0x2E, "home": 0x24, "end": 0x23, "pageup": 0x21, "pagedown": 0x22,
    "left": 0x25, "up": 0x26, "right": 0x27, "down": 0x28, "printscreen": 0x2C,
    "play_pause": 0xB3, "next": 0xB0, "prev": 0xB1, "stop": 0xB2,
    "mute": 0xAD, "vol_down": 0xAE, "vol_up": 0xAF,
}
VK.update({f"f{i}": 0x6F + i for i in range(1, 25)})
EXTENDED = {0x2E, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5B,
            0xB3, 0xB0, 0xB1, 0xB2, 0xAD, 0xAE, 0xAF}


def _vk(key: str) -> int:
    key = key.strip().lower()
    if key in VK:
        return VK[key]
    if len(key) == 1 and key.isalnum():
        return ord(key.upper())
    raise ActionError(f"Tecla desconocida: {key}")


def _press(codes: list[int]) -> None:
    if not IS_WINDOWS:
        raise ActionError("hotkey/media solo disponible en Windows")
    import ctypes
    user32 = ctypes.windll.user32
    for c in codes:
        user32.keybd_event(c, 0, 0x1 if c in EXTENDED else 0, 0)
        time.sleep(0.01)
    for c in reversed(codes):
        user32.keybd_event(c, 0, (0x1 if c in EXTENDED else 0) | 0x2, 0)
        time.sleep(0.01)


# ---------------------------------------------------------------- utilidades
def _http(method: str, url: str, headers: dict | None = None, body=None, timeout=8):
    data = None
    headers = dict(headers or {})
    if body is not None:
        data = json.dumps(body).encode() if not isinstance(body, (bytes, str)) else (
            body.encode() if isinstance(body, str) else body)
        headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, method=method.upper(), headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read().decode(errors="replace")[:2000]


def _wol(mac: str, broadcast: str = "255.255.255.255", port: int = 9) -> None:
    clean = mac.replace(":", "").replace("-", "").replace(".", "")
    if len(clean) != 12:
        raise ActionError("MAC no válida")
    packet = b"\xff" * 6 + bytes.fromhex(clean) * 16
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        s.sendto(packet, (broadcast, port))


# ---------------------------------------------------------------- micrófono (Windows)
# COM no tolera que sus objetos se creen en un hilo y se liberen en otro: todo lo del micrófono
# se hace siempre en el mismo hilo, inicializado una sola vez.
_MIC_POOL = None


def _mic_pool():
    global _MIC_POOL
    if _MIC_POOL is None:
        from concurrent.futures import ThreadPoolExecutor

        def init():
            import comtypes
            comtypes.CoInitialize()
        _MIC_POOL = ThreadPoolExecutor(max_workers=1, initializer=init, thread_name_prefix="mic")
    return _MIC_POOL


def _mic_job(toggle: bool) -> bool:
    import comtypes
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    mic = AudioUtilities.GetMicrophone()
    if mic is None:
        raise ActionError("No encuentro ningún micrófono")
    if hasattr(mic, "EndpointVolume"):  # pycaw moderno
        vol = mic.EndpointVolume
    else:
        from ctypes import POINTER, cast
        vol = cast(mic.Activate(IAudioEndpointVolume._iid_, comtypes.CLSCTX_ALL, None),
                   POINTER(IAudioEndpointVolume))
    muted = bool(vol.GetMute())
    if toggle:
        muted = not muted
        vol.SetMute(muted, None)
    del vol, mic  # se liberan aquí, en este mismo hilo
    return muted


def _mic(toggle: bool) -> bool:
    if not IS_WINDOWS:
        raise ActionError("Silenciar el micro solo está disponible en Windows")
    return _mic_pool().submit(_mic_job, toggle).result(timeout=10)


def mic_muted() -> bool:
    return _mic(False)


def mic_toggle() -> bool:
    return _mic(True)


def _shell_open(target: str) -> None:
    """Abre un programa, archivo o URL (steam://, https://…) con el «start» de Windows,
    en un proceso aparte: así no se usa COM dentro del agente."""
    subprocess.Popen(["cmd", "/c", "start", "", target], creationflags=0x08000000,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# ---------------------------------------------------------------- dispatcher
def run_action(action: dict, settings: dict | None = None) -> dict:
    settings = settings or {}
    kind = action.get("type")

    if kind == "app":
        path = os.path.expandvars(action["path"])
        args = action.get("args", [])
        if IS_WINDOWS and not args:
            if os.path.isabs(path) and not os.path.exists(path):
                raise ActionError(f"No encuentro {path}")
            _shell_open(path)  # vale para .exe, .lnk, shell:AppsFolder\..., carpetas
        else:
            flags = 0x00000008 if IS_WINDOWS else 0  # DETACHED_PROCESS
            subprocess.Popen([path, *args], creationflags=flags,
                             cwd=action.get("cwd") or None)
        return {"ok": True}

    if kind == "url":
        if IS_WINDOWS:
            _shell_open(action["url"])
        else:
            import webbrowser
            webbrowser.open(action["url"])
        return {"ok": True}

    if kind == "shell":
        cmd = action["command"]
        if action.get("wait"):
            r = subprocess.run(cmd, shell=True, capture_output=True, text=True,
                               timeout=action.get("timeout", 20))
            return {"ok": r.returncode == 0, "output": (r.stdout or r.stderr)[-1000:]}
        subprocess.Popen(cmd, shell=True)
        return {"ok": True}

    if kind == "hotkey":
        _press([_vk(k) for k in action["keys"].split("+")])
        return {"ok": True}

    if kind == "media":
        _press([_vk(action["key"])])
        return {"ok": True}

    if kind == "mic_mute":
        muted = mic_toggle()
        return {"ok": True, "muted": muted, "output": "Micrófono silenciado" if muted else "Micrófono activado"}

    if kind == "wol":
        _wol(action["mac"], action.get("broadcast", "255.255.255.255"))
        return {"ok": True}

    if kind == "http":
        status, text = _http(action.get("method", "GET"), action["url"],
                             action.get("headers"), action.get("body"))
        return {"ok": 200 <= status < 300, "status": status, "output": text}

    if kind == "homeassistant":
        ha = settings.get("homeassistant") or {}
        if not ha.get("url") or not ha.get("token"):
            raise ActionError("Configura homeassistant.url y homeassistant.token")
        domain, service = action["service"].split(".", 1)
        status, text = _http("POST", f"{ha['url'].rstrip('/')}/api/services/{domain}/{service}",
                             {"Authorization": f"Bearer {ha['token']}"}, action.get("data", {}))
        return {"ok": 200 <= status < 300, "status": status}

    raise ActionError(f"Tipo de acción desconocido: {kind}")

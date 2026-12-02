"""Spotify (Web API) para DeckPad: qué suena, en qué altavoz (Alexa incluidas) y controles.

Conexión una sola vez desde el propio PC en http://127.0.0.1:8765/spotify (OAuth con PKCE, sin
"client secret"). Requisitos de Spotify: cuenta Premium y una app propia en
developer.spotify.com con la redirect URI http://127.0.0.1:8765/spotify/callback.
El refresh token se guarda en config.json (clave "spotify"), que no se sube a git.
"""
from __future__ import annotations

import base64
import hashlib
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request

AUTH_URL = "https://accounts.spotify.com/authorize"
TOKEN_URL = "https://accounts.spotify.com/api/token"
API = "https://api.spotify.com/v1"
SCOPES = "user-read-playback-state user-modify-playback-state user-read-currently-playing"


class SpotifyError(Exception):
    pass


class Spotify:
    def __init__(self, get_cfg, save_cfg):
        self._get_cfg = get_cfg      # () -> dict de config.json
        self._save_cfg = save_cfg    # (clave, valor) -> guarda en config.json
        self._token = None
        self._token_exp = 0.0
        self._verifier = None
        self._state = None
        self._cache = {"t": 0.0, "data": None}
        self._devices = {"t": 0.0, "data": []}

    # ------------------------------------------------------------ configuración
    @property
    def conf(self) -> dict:
        return self._get_cfg().get("spotify") or {}

    def configured(self) -> bool:
        return bool(self.conf.get("client_id") and self.conf.get("refresh_token"))

    @staticmethod
    def redirect_uri(port: int) -> str:
        return f"http://127.0.0.1:{port}/spotify/callback"

    def auth_url(self, client_id: str, port: int) -> str:
        self._verifier = secrets.token_urlsafe(64)[:96]
        self._state = secrets.token_urlsafe(16)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(self._verifier.encode()).digest()).rstrip(b"=").decode()
        conf = dict(self.conf, client_id=client_id.strip())
        self._save_cfg("spotify", conf)
        q = {"client_id": conf["client_id"], "response_type": "code", "redirect_uri": self.redirect_uri(port),
             "code_challenge_method": "S256", "code_challenge": challenge, "scope": SCOPES, "state": self._state}
        return AUTH_URL + "?" + urllib.parse.urlencode(q)

    def finish_auth(self, code: str, state: str, port: int) -> None:
        if not self._verifier or state != self._state:
            raise SpotifyError("La sesión de conexión ha caducado: vuelve a empezar desde /spotify")
        data = self._post_token({"grant_type": "authorization_code", "code": code,
                                 "redirect_uri": self.redirect_uri(port),
                                 "client_id": self.conf["client_id"], "code_verifier": self._verifier})
        self._store_tokens(data)
        self._verifier = self._state = None

    # ------------------------------------------------------------ tokens
    def _post_token(self, form: dict) -> dict:
        req = urllib.request.Request(TOKEN_URL, data=urllib.parse.urlencode(form).encode(),
                                     headers={"Content-Type": "application/x-www-form-urlencoded"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")[:200]
            raise SpotifyError(f"Spotify rechazó la conexión ({e.code}): {body}") from e

    def _store_tokens(self, data: dict) -> None:
        self._token = data["access_token"]
        self._token_exp = time.time() + int(data.get("expires_in", 3600)) - 60
        if data.get("refresh_token"):  # con PKCE el refresh token puede rotar
            self._save_cfg("spotify", dict(self.conf, refresh_token=data["refresh_token"]))

    def _access_token(self) -> str:
        if not self.configured():
            raise SpotifyError("Spotify no está conectado")
        if not self._token or time.time() > self._token_exp:
            self._store_tokens(self._post_token({"grant_type": "refresh_token",
                                                 "refresh_token": self.conf["refresh_token"],
                                                 "client_id": self.conf["client_id"]}))
        return self._token

    # ------------------------------------------------------------ API
    @staticmethod
    def _json(raw: bytes):
        """Las órdenes de reproducción a veces devuelven texto en vez de JSON: no es un error."""
        if not raw:
            return None
        try:
            return json.loads(raw)
        except ValueError:
            return None

    def _call(self, method: str, path: str, body: dict | None = None, query: dict | None = None):
        url = API + path + ("?" + urllib.parse.urlencode(query) if query else "")
        data = json.dumps(body).encode() if body is not None else (b"" if method in ("PUT", "POST") else None)
        req = urllib.request.Request(url, data=data, method=method, headers={
            "Authorization": f"Bearer {self._access_token()}", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                raw = r.read()
                return self._json(raw)
        except urllib.error.HTTPError as e:
            if e.code == 401:  # token caducado antes de tiempo: renovar y reintentar una vez
                self._token = None
                req.headers["Authorization"] = f"Bearer {self._access_token()}"
                with urllib.request.urlopen(req, timeout=10) as r:
                    raw = r.read()
                    return self._json(raw)
            try:
                msg = json.loads(e.read()).get("error", {}).get("message", "")
            except Exception:  # noqa: BLE001
                msg = ""
            if e.code == 404:
                raise SpotifyError("No hay ningún altavoz activo: elige uno o pon música en Spotify") from e
            if e.code == 403:
                raise SpotifyError(f"Spotify no lo permite en este altavoz{': ' + msg if msg else ''}") from e
            raise SpotifyError(f"Spotify: error {e.code} {msg}".strip()) from e

    def devices(self, force: bool = False) -> list[dict]:
        if not force and time.time() - self._devices["t"] < 10:
            return self._devices["data"]
        data = self._call("GET", "/me/player/devices") or {}
        devs = [{"id": d.get("id"), "name": d.get("name"), "type": d.get("type"), "active": d.get("is_active"),
                 "volume": d.get("volume_percent"), "supports_volume": d.get("supports_volume", True)}
                for d in data.get("devices", []) if d.get("id")]
        self._devices = {"t": time.time(), "data": devs}
        return devs

    def state(self, force: bool = False) -> dict:
        if not self.configured():
            return {"ok": True, "configured": False}
        if not force and self._cache["data"] and time.time() - self._cache["t"] < 2:
            return self._cache["data"]
        try:
            p = self._call("GET", "/me/player", query={"additional_types": "episode"}) or {}
            item = p.get("item") or {}
            images = (item.get("album") or {}).get("images") or item.get("images") or []
            dev = p.get("device") or {}
            out = {
                "ok": True, "configured": True,
                "playing": bool(p.get("is_playing")),
                "title": item.get("name"),
                "artist": ", ".join(a.get("name", "") for a in item.get("artists", [])) or
                          (item.get("show") or {}).get("name", ""),
                "album": (item.get("album") or {}).get("name", ""),
                "art": images[0]["url"] if images else None,
                "progress_ms": p.get("progress_ms") or 0,
                "duration_ms": item.get("duration_ms") or 0,
                "device": {"id": dev.get("id"), "name": dev.get("name"), "volume": dev.get("volume_percent"),
                           "supports_volume": dev.get("supports_volume", True)} if dev else None,
                "devices": self.devices(force),
                "at": time.time(),
            }
        except SpotifyError as e:
            out = {"ok": False, "configured": True, "error": str(e)}
        self._cache = {"t": time.time(), "data": out}
        return out

    def command(self, action: str, value=None) -> dict:
        if action == "play":
            self._call("PUT", "/me/player/play")
        elif action == "pause":
            self._call("PUT", "/me/player/pause")
        elif action == "toggle":
            st = self.state(force=True)
            self._call("PUT", "/me/player/pause" if st.get("playing") else "/me/player/play")
        elif action == "next":
            self._call("POST", "/me/player/next")
        elif action == "prev":
            self._call("POST", "/me/player/previous")
        elif action in ("volume", "vol_up", "vol_down"):
            st = self.state(force=True)
            cur = ((st.get("device") or {}).get("volume")) or 0
            vol = int(value) if action == "volume" else cur + (10 if action == "vol_up" else -10)
            vol = max(0, min(100, vol))
            self._call("PUT", "/me/player/volume", query={"volume_percent": vol})
        elif action == "transfer":
            self._call("PUT", "/me/player", body={"device_ids": [value], "play": True})
        else:
            raise SpotifyError(f"Orden desconocida: {action}")
        self._cache["t"] = 0  # que el siguiente estado sea fresco
        self._devices["t"] = 0 if action == "transfer" else self._devices["t"]
        return {"ok": True}

"""Uso de Claude: límites del plan (5 h / 7 días) y tokens de Claude Code de hoy.

- Límites del plan: endpoint NO documentado que usa el propio Claude Code
  (GET https://api.anthropic.com/api/oauth/usage) con el token OAuth que Claude Code
  guarda en %USERPROFILE%\\.claude\\.credentials.json. Puede cambiar sin aviso.
  El token nunca sale del PC: la tableta solo recibe los porcentajes.
- Tokens de hoy: suma local de los .jsonl de %USERPROFILE%\\.claude\\projects.
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

USAGE_URL = "https://api.anthropic.com/api/oauth/usage"
CACHE_TTL = 120  # s; no machacar el endpoint

_cache: dict = {"t": 0, "data": None}
_local_cache: dict = {"t": 0, "data": None}


def claude_dir() -> Path:
    return Path(os.environ.get("CLAUDE_CONFIG_DIR") or (Path.home() / ".claude"))


def _read_credentials() -> dict:
    p = claude_dir() / ".credentials.json"
    if not p.exists():
        raise FileNotFoundError(f"No encuentro {p}. ¿Has iniciado sesión en Claude Code?")
    return json.loads(p.read_text(encoding="utf-8")).get("claudeAiOauth", {})


def _period(raw: dict | None):
    if not raw or raw.get("utilization") is None:
        return None
    return {"pct": round(float(raw["utilization"]), 1), "resets_at": raw.get("resets_at")}


_refresh = {"t": 0.0, "running": False}


def _refresh_with_cli() -> None:
    """Renueva la sesión de Claude Code usando su propia CLI: una consulta mínima en Haiku, sin guardar
    la conversación. La CLI renueva su token y lo guarda; DeckPad solo vuelve a leerlo después.
    Corre en segundo plano y como mucho una vez por hora."""
    import os
    import shutil
    import subprocess
    import threading
    if _refresh["running"] or time.time() - _refresh["t"] < 3600:
        return
    exe = shutil.which("claude") or os.path.join(os.path.expanduser("~"), ".local", "bin", "claude.exe")
    if not os.path.exists(exe):
        return
    _refresh.update(t=time.time(), running=True)

    def run():
        kw = {"creationflags": 0x08000000} if os.name == "nt" else {}
        try:
            r = subprocess.run([exe, "-p", "--model", "haiku", "--max-turns", "1", "--no-session-persistence",
                                "Responde solo: ok"], capture_output=True, text=True, timeout=180,
                               stdin=subprocess.DEVNULL, **kw)
            print(f"  Claude Code: sesión renovada con la CLI (código {r.returncode})")
        except Exception as e:  # noqa: BLE001
            print(f"  Claude Code: no se pudo renovar la sesión: {e}")
        finally:
            _refresh["running"] = False
            _cache["t"] = 0  # que la próxima consulta lea el token nuevo

    threading.Thread(target=run, daemon=True).start()


def plan_usage(force: bool = False) -> dict:
    now = time.time()
    if not force and _cache["data"] and now - _cache["t"] < CACHE_TTL:
        return _cache["data"]
    try:
        cred = _read_credentials()
        exp = cred.get("expiresAt")
        token = cred.get("accessToken")
        if exp and exp / 1000 < now:
            _refresh_with_cli()
            raise PermissionError("Renovando la sesión de Claude Code…" if _refresh["running"] else
                                  "Token caducado: abre Claude Code un momento para renovarlo")
        req = urllib.request.Request(USAGE_URL, headers={
            "Authorization": f"Bearer {token}",
            "anthropic-beta": "oauth-2025-04-20",
            "User-Agent": "deckpad/0.1",
        })
        with urllib.request.urlopen(req, timeout=10) as r:
            raw = json.loads(r.read())
        data = {
            "ok": True,
            "plan": cred.get("subscriptionType"),
            "five_hour": _period(raw.get("five_hour")),
            "seven_day": _period(raw.get("seven_day")),
            "seven_day_opus": _period(raw.get("seven_day_opus")),
            "seven_day_sonnet": _period(raw.get("seven_day_sonnet")),
            "fetched_at": datetime.now(timezone.utc).isoformat(),
        }
    except urllib.error.HTTPError as e:
        data = {"ok": False, "error": f"HTTP {e.code} del endpoint de uso"}
    except Exception as e:  # noqa: BLE001
        data = {"ok": False, "error": str(e)}
    if not data["ok"] and _cache["data"] and _cache["data"].get("ok"):
        data = {**_cache["data"], "stale": True, "error": data["error"]}
    _cache.update(t=now, data=data)
    return data


def code_today(force: bool = False) -> dict:
    """Tokens de Claude Code usados hoy (hora local), sumando los logs JSONL."""
    now = time.time()
    if not force and _local_cache["data"] and now - _local_cache["t"] < 60:
        return _local_cache["data"]
    root = claude_dir() / "projects"
    today = datetime.now().date()
    midnight = datetime.combine(today, datetime.min.time()).timestamp()
    totals = {"input": 0, "output": 0, "cache_write": 0, "cache_read": 0, "messages": 0}
    models: dict[str, int] = {}
    seen: set = set()
    if root.exists():
        for f in root.rglob("*.jsonl"):
            try:
                if f.stat().st_mtime < midnight:
                    continue
                with f.open(encoding="utf-8", errors="ignore") as fh:
                    for line in fh:
                        if '"usage"' not in line:
                            continue
                        try:
                            rec = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        msg = rec.get("message") or {}
                        usage = msg.get("usage")
                        ts = rec.get("timestamp")
                        if not usage or not ts:
                            continue
                        when = datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone()
                        if when.date() != today:
                            continue
                        key = (msg.get("id"), rec.get("requestId"))
                        if key != (None, None):
                            if key in seen:
                                continue
                            seen.add(key)
                        i = usage.get("input_tokens", 0) or 0
                        o = usage.get("output_tokens", 0) or 0
                        cw = usage.get("cache_creation_input_tokens", 0) or 0
                        cr = usage.get("cache_read_input_tokens", 0) or 0
                        totals["input"] += i
                        totals["output"] += o
                        totals["cache_write"] += cw
                        totals["cache_read"] += cr
                        totals["messages"] += 1
                        m = msg.get("model", "?")
                        models[m] = models.get(m, 0) + i + o + cw + cr
            except OSError:
                continue
    data = {"ok": True, **totals,
            "total": totals["input"] + totals["output"] + totals["cache_write"] + totals["cache_read"],
            "models": dict(sorted(models.items(), key=lambda kv: -kv[1]))}
    _local_cache.update(t=now, data=data)
    return data

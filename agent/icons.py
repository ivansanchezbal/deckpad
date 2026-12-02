"""Iconos originales de los programas: extrae el icono del .exe y lo devuelve como PNG.

Cada botón puede indicar `icon_exe` (una ruta o una lista de rutas candidatas). Si no lo indica
y la acción es de tipo `app`, se usa su `path`. El PNG se guarda en icons_cache/ y se regenera
solo si el .exe cambia (por ejemplo, tras una actualización del programa).
"""
from __future__ import annotations

import hashlib
import io
import os
import shutil
from pathlib import Path

CACHE = Path(__file__).resolve().parent / "icons_cache"


def candidates(button: dict) -> list[str]:
    raw = button.get("icon_exe")
    if not raw:
        action = button.get("action") or {}
        raw = action.get("path") if action.get("type") == "app" else None
    if not raw:
        return []
    return [raw] if isinstance(raw, str) else list(raw)


def resolve(paths: list[str]) -> str | None:
    for p in paths:
        p = os.path.expandvars(os.path.expanduser(p))
        if not os.path.isabs(p):
            p = shutil.which(p) or ""
        try:
            if p and os.path.isfile(p) and os.path.getsize(p) > 0:  # los alias de WindowsApps miden 0
                return p
        except OSError:
            continue
    return None


def icon_png(paths: list[str]) -> bytes | None:
    exe = resolve(paths)
    if not exe:
        return None
    st = os.stat(exe)
    key = hashlib.sha1(f"{exe}|{st.st_mtime_ns}|{st.st_size}".encode()).hexdigest()[:16]
    cached = CACHE / f"{key}.png"
    if cached.exists():
        return cached.read_bytes()
    if (CACHE / f"{key}.none").exists():  # ya se intentó y no tiene icono: no repetir el trabajo
        return None
    try:
        from icoextract import IconExtractor
        from PIL import Image

        ico = Image.open(IconExtractor(exe).get_icon(num=0))
        if hasattr(ico, "ico"):  # elegir el tamaño más grande del .ico (hasta 256 px)
            best = max(ico.ico.sizes(), key=lambda s: s[0] * s[1])
            ico = ico.ico.getimage(best)
        img = ico.convert("RGBA")
        if img.width > 256:
            img = img.resize((256, 256), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, "PNG")
    except Exception:  # noqa: BLE001 - sin icono, formato raro… la UI usa el emoji
        CACHE.mkdir(exist_ok=True)
        (CACHE / f"{key}.none").touch()
        return None
    CACHE.mkdir(exist_ok=True)
    cached.write_bytes(buf.getvalue())
    return buf.getvalue()

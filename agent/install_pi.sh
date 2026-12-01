#!/usr/bin/env bash
# Instala DeckPad en la Raspberry Pi como servicio systemd (hub siempre encendido).
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
[ -f config.json ] || cp config.pi.example.json config.json
sudo tee /etc/systemd/system/deckpad.service >/dev/null <<UNIT
[Unit]
Description=DeckPad hub
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$DIR
ExecStart=$DIR/.venv/bin/python $DIR/deckpad.py
Restart=always

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now deckpad
sleep 2

.venv/bin/python deckpad.py --qr   # escanéalo con la tableta

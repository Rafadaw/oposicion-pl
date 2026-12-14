#!/usr/bin/env python3
"""Abre la app Oposición PL en el navegador del PC.

Sirve la carpeta web/ en http://localhost:8765 (los service workers y la instalación
como app solo funcionan desde localhost o https, no abriendo el archivo directamente).
Solo usa la librería estándar de Python. No guarda nada: los datos viven en el navegador.
"""
import functools
import http.server
import socket
import sys
import threading
import webbrowser
from pathlib import Path

PUERTO = 8765
WEB = Path(__file__).resolve().parent / "web"
URL = f"http://localhost:{PUERTO}/"


class Manejador(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


def ya_abierto():
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", PUERTO)) == 0


if __name__ == "__main__":
    if ya_abierto():
        webbrowser.open(URL)
        sys.exit(0)
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", PUERTO), functools.partial(Manejador, directory=str(WEB)))
    if "--sin-navegador" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(URL)).start()
    print(f"Oposición PL en {URL}  (Ctrl+C para cerrar)")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass

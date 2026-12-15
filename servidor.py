#!/usr/bin/env python3
"""Abre la app Oposición PL en el navegador del PC.

Sirve la carpeta web/ en http://localhost:8790 (los service workers y la instalación
como app solo funcionan desde localhost o https, no abriendo el archivo directamente).
Solo usa la librería estándar de Python. No guarda nada: los datos viven en el navegador.
"""
import functools
import http.server
import socket
import sys
import threading
import urllib.request
import webbrowser
from pathlib import Path

PUERTO = 8790   # 8765 lo usa Gestor Jasper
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


def puerto_ocupado():
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", PUERTO)) == 0


def es_esta_app():
    """Comprueba que lo que responde en el puerto es Oposición PL y no otra aplicación."""
    try:
        with urllib.request.urlopen(URL + "manifest.webmanifest", timeout=2) as r:
            return "Oposición PL" in r.read().decode("utf-8", "replace")
    except Exception:
        return False


def avisar(texto):
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, texto, "Oposición PL", 0x30)
    except Exception:
        print(texto)


if __name__ == "__main__":
    if puerto_ocupado():
        if es_esta_app():
            webbrowser.open(URL)
        else:
            avisar(f"El puerto {PUERTO} lo está usando otra aplicación, así que no se puede abrir Oposición PL.\n\n"
                   "Cierra esa aplicación y vuelve a intentarlo.")
        sys.exit(0)
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", PUERTO), functools.partial(Manejador, directory=str(WEB)))
    if "--sin-navegador" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(URL)).start()
    print(f"Oposición PL en {URL}  (Ctrl+C para cerrar)")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass

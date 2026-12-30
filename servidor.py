#!/usr/bin/env python3
"""Abre la app Oposición PL en el navegador del PC.

Sirve la carpeta web/ en http://localhost:8790 (los service workers y la instalación
como app solo funcionan desde localhost o https, no abriendo el archivo directamente).
Solo usa la librería estándar de Python. No guarda nada: los datos viven en el navegador.

Además, cuando en la app se pulsa «Actualizar todo», pide a GitHub una búsqueda nueva de noticias y convocatorias sin
esperar a la programada. Lo hace el programa «gh» con la sesión de GitHub que ya haya en este PC: aquí no se lee ni se
guarda ninguna clave. Sin ese programa o sin sesión, la app ofrece hacerlo en la página de GitHub.
"""
import functools
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

PUERTO = 8790   # 8765 lo usa Gestor Jasper
WEB = Path(__file__).resolve().parent / "web"
URL = f"http://localhost:{PUERTO}/"

# El programa de GitHub: donde lo deja su instalador o, si no, donde diga el sistema
GH = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "GitHub CLI" / "gh.exe"
BUSCAR = [str(GH) if GH.exists() else shutil.which("gh") or "gh", "workflow", "run", "novedades.yml", "--repo", "Rafadaw/oposicion-pl", "--ref", "main"]
SIN_REPETIR = 120       # segundos: dos pulsaciones seguidas (o dos ventanas) piden una sola búsqueda
turno = threading.Lock()
pedida = None           # cuándo se pidió la última


class Manejador(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass

    def do_POST(self):
        """Lo único que se puede pedir es la búsqueda, y solo desde la propia app: la cabecera «X-Oposicion-PL» y el origen
        impiden que la lance otra web que esté abierta en el navegador."""
        anfitrion, puerto = self.headers.get("Host", ""), self.server.server_address[1]
        de_la_app = (anfitrion in (f"localhost:{puerto}", f"127.0.0.1:{puerto}")
                     and self.headers.get("Origin") == f"http://{anfitrion}" and self.headers.get("X-Oposicion-PL") == "1")
        if self.path != "/buscar-novedades" or not de_la_app:
            self.send_error(403)
            return
        fallo = pedir_busqueda()
        cuerpo = json.dumps({"ok": not fallo, "fallo": fallo}, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)


def pedir_busqueda():
    """Pone en marcha el buscador en GitHub. Devuelve por qué no se ha podido, o nada si ha ido bien."""
    global pedida
    with turno:
        if pedida and time.monotonic() - pedida < SIN_REPETIR:
            return None
        try:
            r = subprocess.run(BUSCAR, stdin=subprocess.DEVNULL, capture_output=True, timeout=40,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except FileNotFoundError:
            return "en este PC no está el programa de GitHub"
        except (OSError, subprocess.TimeoutExpired):
            return "GitHub no ha respondido"
        if r.returncode == 4:
            return "en este PC no hay ninguna sesión de GitHub abierta"
        if r.returncode:      # GitHub lo para solo si el repositorio pasa 60 días sin cambios
            return "el buscador está parado en GitHub (ábrelo y pulsa «Enable workflow»)" if b"disabled" in r.stderr else "GitHub ha contestado con un error"
        pedida = time.monotonic()
        return None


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

"""Arranque de Poda: `python -m poda` (o doble clic en Poda.pyw).

1. Crea el estado de la app y empieza a escanear tu carpeta personal (o la que pases con --carpeta).
2. Levanta el servidor local en un puerto libre.
3. Abre una ventana sin barras de navegador (Edge o Chrome en modo aplicación, que vienen con Windows) apuntando
   a la interfaz. Si no hay ninguno, usa el navegador por defecto.
4. Cuando cierras la ventana, el servidor se apaga solo.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import threading
import time
import webbrowser

from .servidor import HOME, Poda, crear_servidor

NAVEGADORES = [
    r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
    r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
    r"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
    r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe",
    r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe",
]
SIN_LATIDO = 180  # si no hay ventana propia que vigilar, se apaga tras 3 minutos sin peticiones


def abrir_ventana(url: str) -> subprocess.Popen | None:
    """Abre la interfaz como una app. Devuelve el proceso si es nuestro (para saber cuándo se cierra)."""
    for plantilla in NAVEGADORES:
        exe = os.path.expandvars(plantilla)
        if not os.path.isfile(exe):
            continue
        # Un perfil propio hace que la ventana sea un proceso aparte (no una pestaña más de tu navegador)
        # y que Poda no toque tu historial ni tus sesiones.
        perfil = os.path.join(os.environ.get("LOCALAPPDATA", HOME), "Poda", "ventana")
        return subprocess.Popen([exe, f"--app={url}", f"--user-data-dir={perfil}", "--window-size=1280,860",
                                 "--no-first-run", "--no-default-browser-check", "--disable-extensions"])
    webbrowser.open(url)
    return None


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(prog="poda", description="Gestor de almacenamiento con estética de terminal.")
    p.add_argument("--carpeta", default=HOME, help="carpeta que se analiza al abrir (por defecto, la tuya)")
    p.add_argument("--puerto", type=int, default=0, help="puerto del servidor local (0 = uno libre)")
    p.add_argument("--sin-ventana", action="store_true", help="no abre ventana: imprime la dirección y espera")
    args = p.parse_args(argv)

    app = Poda(os.path.abspath(args.carpeta))
    servidor = crear_servidor(app, args.puerto)
    url = f"http://127.0.0.1:{servidor.server_address[1]}/?t={app.token}"
    app.escaneo.empezar()
    threading.Thread(target=servidor.serve_forever, daemon=True).start()

    if args.sin_ventana:
        if sys.stdout:  # el .exe sin consola no tiene stdout
            print(f"Poda escuchando en {url}  (Ctrl+C para salir)", flush=True)
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            pass
        servidor.shutdown()
        return

    ventana = abrir_ventana(url)
    abierta = time.time()
    while True:
        time.sleep(1)
        propia = ventana is not None and ventana.poll() is None
        if ventana is not None and not propia and time.time() - abierta < 5:
            ventana = None  # el navegador devolvió el control al momento: no es un proceso que podamos vigilar
        if ventana is not None and not propia:
            break  # se cerró la ventana
        if ventana is None and time.time() - app.ultima_peticion > SIN_LATIDO:
            break
    servidor.shutdown()


if __name__ == "__main__":
    main(sys.argv[1:])

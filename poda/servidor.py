"""Servidor HTTP local: sirve la interfaz (carpeta web/) y una API JSON en /api/.

Seguridad, porque esta API puede borrar archivos:
- Solo escucha en 127.0.0.1: nadie de la red puede llegar.
- Cada arranque genera un token secreto que va en la URL de la ventana; toda llamada a /api/ debe traerlo en la
  cabecera X-Poda-Token. Una web cualquiera abierta en tu navegador no lo conoce, así que no puede usar la API.
- Se comprueba la cabecera Host (evita el truco de "DNS rebinding", que haría pasar otra web por 127.0.0.1).
- Solo se borra lo que el escaneo ha visto, dentro de la carpeta escaneada y fuera de la lista de rutas
  protegidas (Windows, Program Files, tu carpeta personal, Escritorio, Documentos...).
"""

from __future__ import annotations

import json
import mimetypes
import os
import secrets
import sys
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import limpieza, sistema
from .categorias import CATEGORIAS
from .duplicados import BusquedaDuplicados
from .escaner import Escaneo, clave

# En el .exe (PyInstaller) los archivos van dentro y se descomprimen en sys._MEIPASS.
_BASE = getattr(sys, "_MEIPASS", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WEB = os.path.join(_BASE, "web")
HOME = os.path.expanduser("~")
MIN_PROYECTO = 1024 * 1024  # las carpetas regenerables de menos de 1 MB no compensan


def _protegidas() -> set[str]:
    """Rutas que nunca se borran enteras aunque estén dentro de lo escaneado."""
    env = os.environ.get
    rutas = [HOME, env("SystemRoot", r"C:\Windows"), env("ProgramFiles", r"C:\Program Files"),
             env("ProgramFiles(x86)", r"C:\Program Files (x86)"), env("ProgramData", r"C:\ProgramData"),
             env("OneDrive", "")]
    for sub in ("Desktop", "Documents", "Downloads", "Pictures", "Videos", "Music", "OneDrive", "AppData",
                r"AppData\Local", r"AppData\Roaming", r"AppData\LocalLow"):
        rutas.append(os.path.join(HOME, sub))
    rutas += sistema.unidades()
    return {clave(r) for r in rutas if r}


PROTEGIDAS = _protegidas()


def corta(ruta: str) -> str:
    """C:\\Users\\pedro\\Desktop -> ~\\Desktop, como en una terminal."""
    if clave(ruta).startswith(clave(HOME)):
        return "~" + ruta[len(HOME):]
    return ruta


class Poda:
    """Estado de la aplicación: el escaneo actual, la búsqueda de duplicados y la medición de limpieza."""

    def __init__(self, raiz: str):
        self.token = secrets.token_urlsafe(24)
        self.escaneo = Escaneo(raiz)
        self.duplicados: BusquedaDuplicados | None = None
        self.limpieza: list[limpieza.Objetivo] = []
        self.limpieza_estado = "sin medir"  # sin medir | midiendo | listo
        self.apps: list[dict] = []
        self.apps_estado = "sin medir"
        self.ultima_peticion = time.time()
        self._cache_grandes: tuple | None = None

    def escanear(self, raiz: str) -> None:
        self.escaneo.cancelar()
        if self.duplicados:
            self.duplicados.cancelar()
        self.duplicados = None
        self._cache_grandes = None
        self.escaneo = Escaneo(raiz)
        self.escaneo.empezar()

    # Respuestas de la API -------------------------------------------------------------------------------------

    def estado(self) -> dict:
        e = self.escaneo
        try:
            disco = sistema.espacio_unidad(e.raiz)
        except OSError:
            disco = None
        return {
            "modo": "local",
            "raiz": e.raiz, "raiz_corta": corta(e.raiz), "estado": e.estado,
            "archivos": e.archivos, "carpetas": e.carpetas, "bytes": e.bytes, "nube": e.nube,
            "errores": e.errores, "actual": corta(e.actual), "duracion": round(e.duracion(), 1),
            "version": e.version, "disco": disco, "papelera": sistema.papelera_info()["bytes"],
            "categorias": [dict(c, bytes=b) for c, b in zip(CATEGORIAS, e.por_categoria)],
        }

    def _grandes_ordenados(self) -> list:
        e = self.escaneo
        firma = (id(e), e.version, len(e.grandes), e.estado)
        if not self._cache_grandes or self._cache_grandes[0] != firma:
            lista = sorted(list(e.grandes.values()), key=lambda a: a.bytes, reverse=True)
            self._cache_grandes = (firma, lista)
        return self._cache_grandes[1]

    def grandes(self, q: dict) -> dict:
        cats = set(filter(None, q.get("cat", [""])[0].split(",")))
        texto = q.get("q", [""])[0].lower()
        orden = q.get("orden", ["tamano"])[0]
        limite = min(int(q.get("limite", ["400"])[0]), 2000)
        lista = self._grandes_ordenados()
        if cats:
            lista = [a for a in lista if a.cat in cats]
        if texto:
            lista = [a for a in lista if texto in a.ruta.lower()]
        if orden == "fecha":
            lista = sorted(lista, key=lambda a: a.mtime)
        elif orden == "nombre":
            lista = sorted(lista, key=lambda a: a.nombre.lower())
        return {
            "total": len(lista), "bytes_total": sum(a.bytes for a in lista),
            "elementos": [_archivo(a) for a in lista[:limite]],
        }

    def carpeta(self, ruta: str | None) -> dict:
        e = self.escaneo
        if e.estado != "listo":
            return {"pendiente": True}
        c = e.carpetas_por_ruta.get(clave(ruta)) if ruta else e.raiz_carpeta
        if c is None:
            c = e.raiz_carpeta
        hijos = [{"tipo": "carpeta", "ruta": h.ruta, "nombre": h.nombre, "bytes": h.total,
                  "archivos": h.archivos_total, "mtime": h.mtime, "cat": _cat_dominante(h)} for h in c.hijos]
        sueltos = [a for a in e.grandes.values() if a.carpeta is c]
        hijos += [dict(_archivo(a), tipo="archivo") for a in sueltos]
        resto = c.propio - sum(a.bytes for a in sueltos)
        if resto > 0:
            hijos.append({"tipo": "resto", "nombre": f"{c.archivos - len(sueltos)} archivos pequeños",
                          "bytes": resto, "ruta": None})
        hijos.sort(key=lambda h: h["bytes"], reverse=True)
        migas = []
        m = c
        while m is not None:
            migas.append({"nombre": m.nombre if m.padre else corta(m.ruta), "ruta": m.ruta})
            m = m.padre
        return {"ruta": c.ruta, "corta": corta(c.ruta), "bytes": c.total, "archivos": c.archivos_total,
                "migas": migas[::-1], "hijos": hijos}

    def proyectos(self) -> dict:
        e = self.escaneo
        if e.estado != "listo":
            return {"pendiente": True, "elementos": []}
        visibles = [r for r in e.regenerables if r.total >= MIN_PROYECTO]
        return {
            "ocultos": len(e.regenerables) - len(visibles),
            "elementos": [{
                "ruta": r.ruta, "corta": corta(r.ruta), "nombre": r.nombre,
                "proyecto": r.padre.nombre if r.padre else r.nombre,
                "tipo": r.regenerable[0], "como": r.regenerable[1],
                "bytes": r.total, "archivos": r.archivos_total,
                "mtime": r.padre.mtime if r.padre else r.mtime,
            } for r in visibles],
        }

    def medir_limpieza(self, forzar: bool = False) -> None:
        if self.limpieza_estado == "midiendo" or (self.limpieza_estado == "listo" and not forzar):
            return
        self.limpieza_estado = "midiendo"

        def medir():
            objetivos = limpieza.objetivos()
            for o in objetivos:
                limpieza.medir(o)
            self.limpieza = objetivos
            self.limpieza_estado = "listo"

        threading.Thread(target=medir, daemon=True).start()

    def limpieza_json(self) -> dict:
        self.medir_limpieza()
        return {
            "estado": self.limpieza_estado,
            "papelera": sistema.papelera_info(),
            "objetivos": [{"id": o.id, "nombre": o.nombre, "detalle": o.detalle, "grupo": o.grupo,
                           "aviso": o.aviso, "bytes": o.bytes, "archivos": o.archivos, "admin": o.admin,
                           "rutas": [corta(r) for r in o.rutas]} for o in self.limpieza],
        }

    def limpiar(self, ids: list[str], papelera: bool) -> dict:
        resultados = []
        liberado = 0
        for o in self.limpieza:
            if o.id in ids:
                r = limpieza.vaciar(o)
                liberado += r["liberado"]
                resultados.append(r)
        if papelera:
            antes = sistema.papelera_info()["bytes"]
            sistema.vaciar_papelera()
            vaciado = antes - sistema.papelera_info()["bytes"]
            liberado += vaciado
            resultados.append({"id": "papelera", "liberado": vaciado, "borrados": 0, "en_uso": 0})
        self.medir_limpieza(forzar=True)
        return {"liberado": liberado, "resultados": resultados}

    def apps_json(self) -> dict:
        """Programas instalados. Los que no dicen su tamaño pero sí su carpeta se miden en segundo plano."""
        if self.apps_estado == "sin medir":
            self.apps_estado = "midiendo"

            def medir():
                apps = sistema.programas_instalados()
                self.apps = apps
                for p in apps:
                    if not p["bytes"] and p["ubicacion"] and clave(p["ubicacion"]) not in PROTEGIDAS:
                        p["bytes"] = sum(tam for tam, _ in limpieza._recorrer(p["ubicacion"]))
                        p["medido"] = True
                apps.sort(key=lambda p: p["bytes"], reverse=True)
                self.apps_estado = "listo"

            threading.Thread(target=medir, daemon=True).start()
        return {"estado": self.apps_estado,
                "elementos": [dict(p, ubicacion=corta(p["ubicacion"])) for p in self.apps]}

    def duplicados_json(self) -> dict:
        d = self.duplicados
        if d is None:
            return {"estado": "sin buscar"}
        vivos = self.escaneo.grandes
        grupos = []
        for g in d.grupos:  # descuenta lo que se haya borrado desde que se buscó
            archivos = [a for a in g["archivos"] if clave(a.ruta) in vivos]
            if len(archivos) > 1:
                grupos.append({"bytes": g["bytes"], "sobra": g["bytes"] * (len(archivos) - 1),
                               "archivos": [_archivo(a) for a in archivos]})
        return {"estado": d.estado, "fase": d.fase, "leidos": d.leidos, "por_leer": d.por_leer,
                "grupos": grupos[:300], "sobra": sum(g["sobra"] for g in grupos)}

    def buscar_duplicados(self) -> dict:
        if self.escaneo.estado != "listo":
            return {"error": "Espera a que termine el escaneo."}
        if self.duplicados and self.duplicados.estado == "buscando":
            return self.duplicados_json()
        self.duplicados = BusquedaDuplicados(list(self.escaneo.grandes.values()))
        self.duplicados.empezar()
        return self.duplicados_json()

    # Borrar ------------------------------------------------------------------------------------------------------

    def _validar(self, ruta: str) -> str | None:
        """Devuelve el motivo por el que no se puede borrar, o None si se puede."""
        e = self.escaneo
        if e.estado != "listo":
            return "el escaneo no ha terminado"
        if clave(ruta) in PROTEGIDAS:
            return "es una carpeta del sistema o de tu usuario"
        if not e.contiene(ruta):
            return "está fuera de la carpeta analizada"
        if e.buscar(ruta) is None:
            return "Poda no la ha visto en el escaneo"
        if not os.path.lexists(ruta):
            return "ya no existe"
        return None

    def a_la_papelera(self, rutas: list[str]) -> dict:
        validas, rechazadas = [], []
        for r in rutas:
            motivo = self._validar(r)
            (rechazadas.append({"ruta": r, "motivo": motivo}) if motivo else validas.append(r))
        movidas = sistema.a_la_papelera(validas)
        liberado = sum(self.escaneo.quitar(r) for r in movidas)
        no_movidas = [{"ruta": r, "motivo": "Windows no la dejó mover (¿está abierta?)"}
                      for r in validas if r not in movidas]
        return {"movidas": movidas, "liberado": liberado, "rechazadas": rechazadas + no_movidas}

    def borrar_regenerables(self, rutas: list[str]) -> dict:
        regenerables = {clave(r.ruta) for r in self.escaneo.regenerables}
        borradas, rechazadas = [], []
        liberado = 0
        for r in rutas:
            motivo = self._validar(r) or (None if clave(r) in regenerables else "no es una carpeta regenerable")
            if motivo:
                rechazadas.append({"ruta": r, "motivo": motivo})
                continue
            resultado = limpieza.borrar_carpeta(r)
            if resultado["completo"]:
                liberado += self.escaneo.quitar(r)
                borradas.append(r)
            else:
                liberado += resultado["liberado"]
                rechazadas.append({"ruta": r, "motivo": f"{resultado['en_uso']} archivos en uso se quedaron"})
        return {"borradas": borradas, "liberado": liberado, "rechazadas": rechazadas}


def _archivo(a) -> dict:
    return {"ruta": a.ruta, "corta": corta(os.path.dirname(a.ruta)), "nombre": a.nombre, "bytes": a.bytes,
            "mtime": a.mtime, "cat": a.cat}


def _cat_dominante(c) -> str | None:
    """Categoría con más bytes propios de una carpeta (solo sus archivos directos, para no recorrer el árbol)."""
    mejor, mejor_b = None, 0
    pendientes, vistos = [c], 0
    suma = [0] * len(CATEGORIAS)
    while pendientes and vistos < 400:  # mira hasta 400 subcarpetas: basta para el color de la fila
        x = pendientes.pop()
        vistos += 1
        if x.cats:
            for i, b in enumerate(x.cats):
                suma[i] += b
        pendientes.extend(x.hijos)
    for cat, b in zip(CATEGORIAS, suma):
        if b > mejor_b:
            mejor, mejor_b = cat["id"], b
    return mejor


# HTTP --------------------------------------------------------------------------------------------------------------

class Manejador(BaseHTTPRequestHandler):
    app: Poda  # se asigna al crear el servidor
    puerto: int

    def log_message(self, *args):  # sin consola (pythonw) sys.stderr es None: no se registra nada
        pass

    def _json(self, datos, codigo=HTTPStatus.OK):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(cuerpo)

    def _host_valido(self) -> bool:
        return self.headers.get("Host") in (f"127.0.0.1:{self.puerto}", f"localhost:{self.puerto}")

    def _autorizado(self) -> bool:
        return secrets.compare_digest(self.headers.get("X-Poda-Token", ""), self.app.token)

    def do_GET(self):
        if not self._host_valido():
            return self.send_error(HTTPStatus.FORBIDDEN)
        url = urlparse(self.path)
        if url.path.startswith("/api/"):
            if not self._autorizado():
                return self._json({"error": "token no válido"}, HTTPStatus.FORBIDDEN)
            self.app.ultima_peticion = time.time()
            q = parse_qs(url.query)
            ruta = url.path[5:]
            app = self.app
            rutas = {
                "estado": lambda: app.estado(),
                "grandes": lambda: app.grandes(q),
                "carpeta": lambda: app.carpeta(q.get("ruta", [None])[0]),
                "proyectos": lambda: app.proyectos(),
                "limpieza": lambda: app.limpieza_json(),
                "duplicados": lambda: app.duplicados_json(),
                "apps": lambda: app.apps_json(),
                "unidades": lambda: {"unidades": sistema.unidades(), "home": HOME,
                                     "accesos": [{"nombre": n, "ruta": os.path.join(HOME, n)}
                                                 for n in ("Desktop", "Documents", "Downloads", "Pictures",
                                                           "Videos") if os.path.isdir(os.path.join(HOME, n))]},
            }
            if ruta not in rutas:
                return self._json({"error": "no existe"}, HTTPStatus.NOT_FOUND)
            return self._json(rutas[ruta]())
        self._estatico(url.path)

    def do_POST(self):
        if not self._host_valido() or not self._autorizado():
            return self._json({"error": "no autorizado"}, HTTPStatus.FORBIDDEN)
        self.app.ultima_peticion = time.time()
        largo = int(self.headers.get("Content-Length") or 0)
        try:
            datos = json.loads(self.rfile.read(largo) or b"{}")
        except json.JSONDecodeError:
            return self._json({"error": "JSON no válido"}, HTTPStatus.BAD_REQUEST)
        app = self.app
        ruta = urlparse(self.path).path[5:]
        if ruta == "escanear":
            destino = datos.get("ruta") or app.escaneo.raiz
            if not os.path.isdir(destino):
                return self._json({"error": "Esa carpeta no existe."}, HTTPStatus.BAD_REQUEST)
            app.escanear(destino)
            return self._json(app.estado())
        if ruta == "papelera":
            return self._json(app.a_la_papelera(list(datos.get("rutas", []))))
        if ruta == "borrar":
            return self._json(app.borrar_regenerables(list(datos.get("rutas", []))))
        if ruta == "limpiar":
            return self._json(app.limpiar(list(datos.get("ids", [])), bool(datos.get("papelera"))))
        if ruta == "duplicados":
            return self._json(app.buscar_duplicados())
        if ruta == "desinstalar":
            sistema.abrir_aplicaciones_instaladas()
            return self._json({"ok": True})
        if ruta == "mostrar":
            destino = datos.get("ruta", "")
            if app.escaneo.contiene(destino) and os.path.lexists(destino):
                sistema.mostrar_en_explorador(destino)
                return self._json({"ok": True})
            return self._json({"error": "ruta no válida"}, HTTPStatus.BAD_REQUEST)
        return self._json({"error": "no existe"}, HTTPStatus.NOT_FOUND)

    def _estatico(self, ruta: str):
        if ruta in ("", "/"):
            ruta = "/index.html"
        archivo = os.path.normpath(os.path.join(WEB, ruta.lstrip("/")))
        if not archivo.startswith(WEB) or not os.path.isfile(archivo):
            return self.send_error(HTTPStatus.NOT_FOUND)
        with open(archivo, "rb") as f:
            cuerpo = f.read()
        tipo = mimetypes.guess_type(archivo)[0] or "application/octet-stream"
        if tipo.startswith("text/") or tipo.endswith("javascript"):
            tipo += "; charset=utf-8"
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; "
                         "connect-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(cuerpo)


def crear_servidor(app: Poda, puerto: int = 0) -> ThreadingHTTPServer:
    mimetypes.add_type("font/woff2", ".woff2")
    mimetypes.add_type("text/javascript", ".js")
    servidor = ThreadingHTTPServer(("127.0.0.1", puerto), Manejador)
    servidor.daemon_threads = True
    Manejador.app = app
    Manejador.puerto = servidor.server_address[1]
    return servidor

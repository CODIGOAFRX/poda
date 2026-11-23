"""Recorre una carpeta entera y deja en memoria lo que hace falta para las pestañas de Poda.

Cómo funciona, en corto:
1. Una cola de carpetas pendientes (empezando por la raíz) que vacían 8 hilos a la vez. Cada hilo saca una,
   la lista con os.scandir y mete sus subcarpetas en la cola. Sin recursión, así no hay límite de niveles.
2. En Windows, os.scandir ya trae tamaño, fecha y atributos de cada entrada (salen de FindFirstFile), así que
   no hace falta una llamada extra por archivo: por eso es rápido.
3. Cada carpeta suma solo sus propios archivos durante el recorrido. Al terminar se suman los totales de abajo
   arriba (los hijos siempre se crean después que su padre, así que basta recorrer la lista al revés).
4. Los archivos de 1 MB o más se guardan uno a uno (pestañas Grandes y Duplicados); los pequeños solo cuentan.

Se salta: accesos directos a carpetas (junctions y enlaces simbólicos, que harían contar dos veces lo mismo o
dar vueltas sin fin) y archivos de OneDrive que solo están en la nube (no ocupan disco).
"""

from __future__ import annotations

import os
import queue
import threading
import time

from .categorias import CATEGORIAS, Contexto, categoria

UMBRAL_GRANDE = 1024 * 1024  # a partir de 1 MB, el archivo se guarda con nombre y apellidos
HILOS = 8  # medido en un portátil con SSD: 8 hilos tardan un tercio que 1; 16 ya no mejoran

FILE_ATTRIBUTE_REPARSE_POINT = 0x400
# Atributos de archivos de OneDrive (y similares) que no están descargados.
ATRIBUTOS_NUBE = 0x1000 | 0x40000 | 0x400000  # OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS
# Etiquetas de reparse que son "otra carpeta disfrazada": se saltan. Las de OneDrive (CLOUD) sí se recorren.
ETIQUETAS_ENLACE = {0xA0000003, 0xA000000C}  # MOUNT_POINT (junction), SYMLINK

INDICE_CATEGORIA = {c["id"]: i for i, c in enumerate(CATEGORIAS)}

# Carpetas que se pueden borrar porque se regeneran solas. nombre -> (tipo, cómo se recupera, comprobación)
REGENERABLES = {
    "node_modules": ("npm", "npm install", None),
    ".venv": ("python", "pip install -r requirements.txt", "pyvenv.cfg"),
    "venv": ("python", "pip install -r requirements.txt", "pyvenv.cfg"),
    "__pycache__": ("pycache", "Python la recrea al ejecutar", None),
    ".next": ("next", "npm run build", None),
    ".nuxt": ("nuxt", "npm run build", None),
    ".turbo": ("turbo", "se recrea al compilar", None),
    ".parcel-cache": ("parcel", "se recrea al compilar", None),
    ".angular": ("angular", "se recrea al compilar", None),
    ".gradle": ("gradle", "gradle build", None),
    "target": ("rust", "cargo build", "../Cargo.toml"),
}


class Carpeta:
    __slots__ = ("ruta", "nombre", "padre", "propio", "total", "archivos", "archivos_total", "hijos", "mtime",
                 "cats", "regenerable")

    def __init__(self, ruta: str, nombre: str, padre: "Carpeta | None", mtime: float):
        self.ruta, self.nombre, self.padre, self.mtime = ruta, nombre, padre, mtime
        self.propio = 0  # bytes de los archivos que están directamente aquí
        self.total = 0  # bytes de todo lo de dentro (se calcula al terminar)
        self.archivos = 0
        self.archivos_total = 0
        self.hijos: list[Carpeta] = []
        self.cats: list[int] | None = None  # bytes propios por categoría, para restar bien si se borra
        self.regenerable: tuple | None = None


class Archivo:
    __slots__ = ("ruta", "nombre", "bytes", "mtime", "cat", "carpeta")

    def __init__(self, ruta: str, nombre: str, tam: int, mtime: float, cat: str, carpeta: Carpeta):
        self.ruta, self.nombre, self.bytes, self.mtime, self.cat, self.carpeta = ruta, nombre, tam, mtime, cat, carpeta


def clave(ruta: str) -> str:
    """Las rutas de Windows no distinguen mayúsculas: se comparan normalizadas."""
    return os.path.normcase(os.path.normpath(ruta))


class Escaneo:
    def __init__(self, raiz: str):
        self.raiz = os.path.abspath(raiz)
        self.estado = "esperando"  # esperando | escaneando | listo | cancelado
        self.archivos = 0
        self.carpetas = 0
        self.bytes = 0
        self.nube = 0  # bytes de archivos que están solo en la nube
        self.errores = 0  # carpetas que no se pudieron abrir (permisos)
        self.por_categoria = [0] * len(CATEGORIAS)
        self.actual = ""
        self.inicio = 0.0
        self.fin = 0.0
        self.grandes: dict[str, Archivo] = {}
        self.carpetas_por_ruta: dict[str, Carpeta] = {}
        self.regenerables: list[Carpeta] = []
        self.version = 0  # sube cada vez que algo se borra, para invalidar listas ordenadas en caché
        self.raiz_carpeta: Carpeta | None = None
        self._cancelar = threading.Event()
        self._hilo: threading.Thread | None = None
        self.bloqueo = threading.Lock()

    # Arranque y parada -------------------------------------------------------------------------------------------

    def empezar(self) -> None:
        self._hilo = threading.Thread(target=self._recorrer, name="escaneo", daemon=True)
        self._hilo.start()

    def cancelar(self) -> None:
        self._cancelar.set()

    def esperar(self, timeout: float | None = None) -> None:
        if self._hilo:
            self._hilo.join(timeout)

    # Recorrido ---------------------------------------------------------------------------------------------------

    def _recorrer(self) -> None:
        """Reparte las carpetas entre varios hilos. Mientras un hilo espera al disco (os.scandir suelta el GIL de
        Python), otro procesa lo que ya ha leído: con 8 hilos el recorrido va unas tres veces más rápido."""
        self.estado = "escaneando"
        self.inicio = time.time()
        home = os.path.expanduser("~")
        self._appdata = clave(os.path.join(home, "AppData"))
        self._home = clave(home)

        raiz = Carpeta(self.raiz, os.path.basename(self.raiz.rstrip("\\/")) or self.raiz, None, _mtime(self.raiz))
        self.raiz_carpeta = raiz
        self._orden = [raiz]  # todas las carpetas en el orden en que se crean (list.append es atómico)
        self._cola: queue.SimpleQueue = queue.SimpleQueue()
        self._cola.put((raiz, Contexto(appdata=clave(self.raiz).startswith(self._appdata)), False))
        self._pendientes = 1  # carpetas en la cola o en proceso; cuando llega a 0, se acabó
        self._terminado = threading.Event()

        hilos = [threading.Thread(target=self._trabajar, daemon=True) for _ in range(HILOS)]
        for h in hilos:
            h.start()
        for h in hilos:
            h.join()
        if self._cancelar.is_set():
            self.estado = "cancelado"
            return
        orden = self._orden

        # Totales de abajo arriba: cada carpeta se suma a su padre después de haber recibido a todos sus hijos.
        for c in orden:
            c.total += c.propio
            c.archivos_total += c.archivos
        for c in reversed(orden):
            if c.padre is not None:
                c.padre.total += c.total
                c.padre.archivos_total += c.archivos_total
        self.carpetas_por_ruta = {clave(c.ruta): c for c in orden}
        self.regenerables.sort(key=lambda c: c.total, reverse=True)
        self.actual = ""
        self.fin = time.time()
        self.estado = "listo"

    def _trabajar(self) -> None:
        while not self._terminado.is_set():
            if self._cancelar.is_set():
                self._terminado.set()
                return
            try:
                tarea = self._cola.get(timeout=0.05)
            except queue.Empty:
                continue
            nuevas = self._leer_carpeta(*tarea)
            with self.bloqueo:
                self._pendientes += nuevas - 1
                if self._pendientes == 0:
                    self._terminado.set()

    def _leer_carpeta(self, carpeta: Carpeta, ctx: Contexto, dentro_regenerable: bool) -> int:
        """Lista una carpeta: apunta sus archivos y encola sus subcarpetas. Devuelve cuántas ha encolado."""
        self.actual = carpeta.ruta
        try:
            entradas = os.scandir(carpeta.ruta)
        except OSError:
            with self.bloqueo:
                self.errores += 1
            return 0
        appdata = self._appdata
        bytes_aqui = archivos_aqui = nube = 0
        cats = [0] * len(CATEGORIAS)
        subcarpetas = []
        with entradas:
            for e in entradas:
                try:
                    if e.is_dir(follow_symlinks=False):
                        st = e.stat(follow_symlinks=False)
                        if st_attrs(st) & FILE_ATTRIBUTE_REPARSE_POINT and \
                                getattr(st, "st_reparse_tag", 0) in ETIQUETAS_ENLACE:
                            continue
                        hija = Carpeta(e.path, e.name, carpeta, st.st_mtime)
                        carpeta.hijos.append(hija)  # solo este hilo toca los hijos de esta carpeta
                        self._orden.append(hija)
                        regen = dentro_regenerable or self._marcar_regenerable(hija)
                        subcarpetas.append((hija, ctx.hijo(e.name, e.path, appdata), regen))
                    elif e.is_file(follow_symlinks=False):
                        st = e.stat(follow_symlinks=False)
                        if st_attrs(st) & ATRIBUTOS_NUBE:
                            nube += st.st_size
                            continue
                        tam = st.st_size
                        cat = categoria(e.name, ctx)
                        cats[INDICE_CATEGORIA[cat]] += tam
                        bytes_aqui += tam
                        archivos_aqui += 1
                        if tam >= UMBRAL_GRANDE:
                            self.grandes[clave(e.path)] = Archivo(e.path, e.name, tam, st.st_mtime, cat, carpeta)
                except OSError:
                    continue
        carpeta.propio = bytes_aqui
        carpeta.archivos = archivos_aqui
        if archivos_aqui:
            carpeta.cats = cats
        with self.bloqueo:  # los contadores globales se suman de una vez por carpeta
            self.archivos += archivos_aqui
            self.bytes += bytes_aqui
            self.nube += nube
            self.carpetas += 1
            for i, b in enumerate(cats):
                self.por_categoria[i] += b
        for s in subcarpetas:
            self._cola.put(s)
        return len(subcarpetas)

    def _marcar_regenerable(self, carpeta: Carpeta) -> bool:
        regla = REGENERABLES.get(carpeta.nombre.lower())
        if not regla:
            return False
        # Solo cuentan las de tus proyectos: las de AppData o de carpetas ocultas de herramientas (~/.claude,
        # ~/.vscode...) son de programas instalados y borrarlas los rompería.
        k = clave(carpeta.ruta)
        if os.path.dirname(k) == self._home:  # ~/.gradle es la caché global de Gradle: va a Limpieza
            return False
        partes = k[len(clave(self.raiz)):].strip("\\/").split(os.sep)[:-1]
        if any(p.startswith(".") or p == "appdata" for p in partes):
            return False
        tipo, como, comprobar = regla
        if comprobar:
            ruta = os.path.normpath(os.path.join(carpeta.ruta, comprobar))
            if not os.path.exists(ruta):
                return False
        carpeta.regenerable = (tipo, como)
        self.regenerables.append(carpeta)
        return True

    # Consultas ---------------------------------------------------------------------------------------------------

    def duracion(self) -> float:
        return (self.fin or time.time()) - self.inicio if self.inicio else 0.0

    def buscar(self, ruta: str) -> "Archivo | Carpeta | None":
        k = clave(ruta)
        return self.grandes.get(k) or self.carpetas_por_ruta.get(k)

    def contiene(self, ruta: str) -> bool:
        """¿Está la ruta dentro de la carpeta escaneada (y no es la raíz misma)?"""
        raiz = clave(self.raiz)
        k = clave(ruta)
        return k != raiz and k.startswith(raiz.rstrip("\\/") + os.sep)

    # Actualizar tras borrar ----------------------------------------------------------------------------------------

    def quitar(self, ruta: str) -> int:
        """Descuenta del modelo un archivo o carpeta que ya no existe. Devuelve los bytes descontados."""
        with self.bloqueo:
            k = clave(ruta)
            archivo = self.grandes.pop(k, None)
            if archivo:
                tam = archivo.bytes
                i = INDICE_CATEGORIA[archivo.cat]
                self.por_categoria[i] -= tam
                c = archivo.carpeta
                c.propio -= tam
                c.archivos -= 1
                if c.cats:
                    c.cats[i] -= tam
                self._restar_hacia_arriba(c, tam, 1)
                self.version += 1
                return tam

            carpeta = self.carpetas_por_ruta.get(k)
            if not carpeta:
                return 0
            tam, archivos = carpeta.total, carpeta.archivos_total
            pendientes = [carpeta]
            while pendientes:  # quitar todo lo de dentro: categorías, archivos grandes y rutas conocidas
                c = pendientes.pop()
                pendientes.extend(c.hijos)
                if c.cats:
                    for i, b in enumerate(c.cats):
                        self.por_categoria[i] -= b
                self.carpetas_por_ruta.pop(clave(c.ruta), None)
            prefijo = k.rstrip("\\/") + os.sep
            for kg in [kg for kg in self.grandes if kg.startswith(prefijo)]:
                del self.grandes[kg]
            if carpeta in self.regenerables:
                self.regenerables.remove(carpeta)
            self.regenerables = [r for r in self.regenerables if not clave(r.ruta).startswith(prefijo)]
            if carpeta.padre:
                carpeta.padre.hijos.remove(carpeta)
                self._restar_hacia_arriba(carpeta.padre, tam, archivos)
            self.version += 1
            return tam

    def _restar_hacia_arriba(self, carpeta: Carpeta, tam: int, archivos: int) -> None:
        self.bytes -= tam
        self.archivos -= archivos
        c: Carpeta | None = carpeta
        while c is not None:
            c.total -= tam
            c.archivos_total -= archivos
            c = c.padre


def st_attrs(st: os.stat_result) -> int:
    return getattr(st, "st_file_attributes", 0)


def _mtime(ruta: str) -> float:
    try:
        return os.stat(ruta).st_mtime
    except OSError:
        return 0.0

"""Temporales y cachés de Windows y de programas comunes: medir cuánto ocupan y vaciarlos.

Todo lo de aquí se borra de verdad (no va a la Papelera, donde seguiría ocupando). Por eso la lista es cerrada:
solo carpetas que el propio programa vuelve a crear cuando le hacen falta. Lo que está en uso (un navegador
abierto, un temporal que un programa tiene abierto) no se puede borrar y se salta sin dar error.
"""

from __future__ import annotations

import glob
import os
import time
from dataclasses import dataclass, field

HORAS_TEMP = 2  # los temporales más nuevos que esto se dejan: puede que un instalador los esté usando


@dataclass
class Objetivo:
    id: str
    nombre: str
    detalle: str
    grupo: str  # sistema | navegadores | desarrollo | apps
    patrones: list[str]  # rutas con %VARIABLES% y comodines; si es carpeta se vacía su contenido
    aviso: str = ""  # se enseña junto al tamaño: "cierra Chrome antes", "vuelve a descargarse"...
    edad_minima_h: float = 0
    rutas: list[str] = field(default_factory=list)
    bytes: int = 0
    archivos: int = 0
    admin: bool = False  # alguna ruta existe pero no se puede leer sin permisos de administrador


def _navegador(id_, nombre, base, aviso):
    perfiles = os.path.join(base, "*")
    return Objetivo(id_, f"Caché de {nombre}", "Copias de páginas e imágenes ya visitadas. Se vuelven a descargar.",
                    "navegadores",
                    [os.path.join(perfiles, n) for n in ("Cache", "Code Cache", "GPUCache", "DawnCache",
                                                          "DawnWebGPUCache", "ShaderCache")]
                    + [os.path.join(base, n) for n in ("ShaderCache", "GrShaderCache", "GraphiteDawnCache")],
                    aviso)


def objetivos() -> list[Objetivo]:
    local = "%LOCALAPPDATA%"
    roaming = "%APPDATA%"
    home = "%USERPROFILE%"
    lista = [
        Objetivo("temp", "Temporales de tu usuario", "Archivos que dejan instaladores y programas al trabajar.",
                 "sistema", [rf"{local}\Temp"], edad_minima_h=HORAS_TEMP),
        Objetivo("temp-windows", "Temporales de Windows", "La carpeta Temp del sistema.", "sistema",
                 [r"%SystemRoot%\Temp"], edad_minima_h=HORAS_TEMP),
        Objetivo("miniaturas", "Miniaturas e iconos", "Vistas previas del Explorador. Windows las vuelve a crear.",
                 "sistema", [rf"{local}\Microsoft\Windows\Explorer\thumbcache_*.db",
                             rf"{local}\Microsoft\Windows\Explorer\iconcache_*.db"]),
        Objetivo("errores", "Informes de errores", "Volcados de memoria e informes de cierres inesperados.",
                 "sistema", [rf"{local}\CrashDumps", rf"{local}\Microsoft\Windows\WER\ReportArchive",
                             rf"{local}\Microsoft\Windows\WER\ReportQueue", r"%ProgramData%\Microsoft\Windows\WER"]),
        Objetivo("sombreadores", "Caché de gráficos", "Sombreadores compilados de DirectX y de la tarjeta gráfica.",
                 "sistema", [rf"{local}\D3DSCache", rf"{local}\NVIDIA\DXCache", rf"{local}\NVIDIA\GLCache",
                             rf"{local}\AMD\DxCache", rf"{local}\AMD\DxcCache"],
                 "los juegos tardan un poco más en el primer arranque"),
        Objetivo("windows-update", "Descargas de Windows Update", "Actualizaciones ya instaladas.", "sistema",
                 [r"%SystemRoot%\SoftwareDistribution\Download"]),
        _navegador("chrome", "Chrome", rf"{local}\Google\Chrome\User Data", "cierra Chrome antes"),
        _navegador("edge", "Edge", rf"{local}\Microsoft\Edge\User Data", "cierra Edge antes"),
        _navegador("brave", "Brave", rf"{local}\BraveSoftware\Brave-Browser\User Data", "cierra Brave antes"),
        Objetivo("opera", "Caché de Opera", "Copias de páginas ya visitadas.", "navegadores",
                 [rf"{local}\Opera Software\Opera Stable\Cache", rf"{local}\Opera Software\Opera GX Stable\Cache"],
                 "cierra Opera antes"),
        Objetivo("firefox", "Caché de Firefox", "Copias de páginas ya visitadas.", "navegadores",
                 [rf"{local}\Mozilla\Firefox\Profiles\*\cache2"], "cierra Firefox antes"),
        Objetivo("npm", "Caché de npm", "Paquetes descargados alguna vez. npm los baja de nuevo si hacen falta.",
                 "desarrollo", [rf"{local}\npm-cache"]),
        Objetivo("pip", "Caché de pip y uv", "Paquetes de Python descargados.", "desarrollo",
                 [rf"{local}\pip\Cache", rf"{local}\uv\cache"]),
        Objetivo("yarn", "Caché de Yarn", "Paquetes descargados por Yarn.", "desarrollo", [rf"{local}\Yarn\Cache"]),
        Objetivo("gradle", "Caché de Gradle", "Dependencias de proyectos Java y Android.", "desarrollo",
                 [rf"{home}\.gradle\caches", rf"{home}\.gradle\wrapper\dists"],
                 "la próxima compilación las vuelve a descargar"),
        Objetivo("maven", "Repositorio de Maven", "Dependencias de proyectos Java.", "desarrollo",
                 [rf"{home}\.m2\repository"], "la próxima compilación las vuelve a descargar"),
        Objetivo("nuget", "Paquetes de NuGet", "Dependencias de proyectos .NET.", "desarrollo",
                 [rf"{home}\.nuget\packages", rf"{local}\NuGet\v3-cache"],
                 "la próxima compilación las vuelve a descargar"),
        Objetivo("vscode", "Caché de VS Code", "Caché, registros y extensiones descargadas.", "apps",
                 [rf"{roaming}\Code\{n}" for n in ("Cache", "CachedData", "CachedExtensionVSIXs", "Code Cache",
                                                    "GPUCache", "logs")], "cierra VS Code antes"),
        Objetivo("discord", "Caché de Discord", "Imágenes y vídeos de chats ya vistos.", "apps",
                 [rf"{roaming}\discord\{n}" for n in ("Cache", "Code Cache", "GPUCache")], "cierra Discord antes"),
        Objetivo("spotify", "Caché de Spotify", "Canciones guardadas para no volver a bajarlas.", "apps",
                 [rf"{local}\Spotify\Data"], "las descargas sin conexión se conservan"),
        Objetivo("teams", "Caché de Teams", "Datos temporales de Microsoft Teams.", "apps",
                 [rf"{local}\Packages\MSTeams_8wekyb3d8bbwe\LocalCache\Microsoft\MSTeams\EBWebView\Default\Cache"],
                 "cierra Teams antes"),
    ]
    for o in lista:
        o.rutas = _resolver(o.patrones)
    return [o for o in lista if o.rutas]


def _resolver(patrones: list[str]) -> list[str]:
    """Expande %VARIABLES% y comodines; se queda con las rutas que existen."""
    rutas = []
    for p in patrones:
        p = os.path.expandvars(p)
        if "%" in p:  # variable que no existe en este equipo
            continue
        rutas.extend(glob.glob(p) if any(c in p for c in "*?[") else ([p] if os.path.exists(p) else []))
    return sorted(set(rutas))


def medir(o: Objetivo) -> Objetivo:
    """Suma lo que se borraría (respetando la edad mínima de los temporales)."""
    limite = time.time() - o.edad_minima_h * 3600
    o.bytes = o.archivos = 0
    cerradas = 0  # rutas que ni siquiera se pueden abrir sin ser administrador
    for ruta in o.rutas:
        if os.path.isfile(ruta):
            try:
                st = os.stat(ruta)
                o.bytes += st.st_size
                o.archivos += 1
            except OSError:
                pass
            continue
        try:
            os.scandir(ruta).close()
        except PermissionError:
            cerradas += 1
            continue
        except OSError:
            continue
        # Subcarpetas sin permiso dentro de una ruta legible son normales (Temp las tiene): se saltan sin más.
        for tam, mtime in _recorrer(ruta):
            if mtime <= limite:
                o.bytes += tam
                o.archivos += 1
    o.admin = cerradas > 0 and cerradas == len(o.rutas)
    return o


def _recorrer(raiz: str):
    """Genera (tamaño, fecha) de cada archivo bajo raiz, sin seguir enlaces."""
    pila = [raiz]
    while pila:
        d = pila.pop()
        try:
            with os.scandir(d) as it:
                for e in it:
                    try:
                        if e.is_dir(follow_symlinks=False):
                            if not _es_enlace(e):
                                pila.append(e.path)
                        elif e.is_file(follow_symlinks=False):
                            st = e.stat(follow_symlinks=False)
                            yield st.st_size, st.st_mtime
                    except OSError:
                        continue
        except OSError:
            continue


def vaciar(o: Objetivo) -> dict:
    """Borra el contenido de cada ruta del objetivo (la carpeta en sí se queda). Devuelve lo liberado."""
    limite = time.time() - o.edad_minima_h * 3600
    total = Recuento()
    for ruta in o.rutas:
        if os.path.isfile(ruta):
            _borrar_archivo(ruta, limite, total)
        else:
            _vaciar(ruta, limite, total, borrar_raiz=False)
    return {"id": o.id, "liberado": total.liberado, "borrados": total.borrados, "en_uso": total.fallidos}


def borrar_carpeta(ruta: str) -> dict:
    """Borra definitivamente una carpeta entera (node_modules, .venv...). Lo bloqueado se queda."""
    total = Recuento()
    _vaciar(ruta, float("inf"), total, borrar_raiz=True)
    return {"liberado": total.liberado, "en_uso": total.fallidos, "completo": not os.path.lexists(ruta)}


class Recuento:
    __slots__ = ("liberado", "borrados", "fallidos")

    def __init__(self):
        self.liberado = self.borrados = self.fallidos = 0


def _es_enlace(entrada: os.DirEntry) -> bool:
    """Junction o enlace simbólico. os.walk de Python 3.10 entra en las junctions (pnpm las usa en
    node_modules) y borraría archivos de otra carpeta. Aquí se borra el enlace, nunca lo que hay detrás."""
    if entrada.is_symlink():
        return True
    try:
        return bool(getattr(entrada.stat(follow_symlinks=False), "st_file_attributes", 0) & 0x400)
    except OSError:
        return True


def _vaciar(raiz: str, limite: float, total: Recuento, borrar_raiz: bool) -> None:
    # Recorrido en dos fases sin recursión: se listan las carpetas de arriba abajo y se vacían de abajo arriba.
    carpetas = [raiz]
    i = 0
    while i < len(carpetas):
        d = carpetas[i]
        i += 1
        try:
            with os.scandir(d) as it:
                for e in it:
                    try:
                        if e.is_dir(follow_symlinks=False) and not _es_enlace(e):
                            carpetas.append(e.path)
                        elif e.is_dir(follow_symlinks=False):
                            os.rmdir(e.path)  # quita el enlace; lo enlazado queda intacto
                        else:
                            _borrar_archivo(e.path, limite, total)
                    except OSError:
                        total.fallidos += 1
        except OSError:
            total.fallidos += 1
    for d in reversed(carpetas):
        if d == raiz and not borrar_raiz:
            continue
        try:
            os.rmdir(d)  # solo funciona si ya está vacía
        except OSError:
            pass


def _borrar_archivo(ruta: str, limite: float, total: Recuento) -> None:
    try:
        st = os.lstat(ruta)
        if st.st_mtime > limite:
            return
        try:
            os.remove(ruta)
        except PermissionError:  # archivos de solo lectura, habituales en .git y en paquetes
            os.chmod(ruta, 0o666)
            os.remove(ruta)
        total.liberado += st.st_size
        total.borrados += 1
    except OSError:  # en uso, sin permiso o ya no está
        total.fallidos += 1

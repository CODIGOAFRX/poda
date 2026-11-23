"""Lo que depende de Windows: Papelera de reciclaje, abrir el Explorador y espacio de la unidad.

Se habla con shell32.dll mediante ctypes, la forma de llamar a funciones de C desde Python sin instalar nada.
"""

from __future__ import annotations

import ctypes
import os
import shutil
import subprocess
import sys
from ctypes import wintypes

ES_WINDOWS = sys.platform == "win32"

# Constantes de SHFileOperationW (shellapi.h).
FO_DELETE = 3
FOF_SILENT = 0x0004  # sin barra de progreso
FOF_NOCONFIRMATION = 0x0010  # sin "¿seguro?" de Windows: ya lo pregunta Poda
FOF_ALLOWUNDO = 0x0040  # a la Papelera en vez de borrar
FOF_NOERRORUI = 0x0400  # los fallos se devuelven, no salen en ventanas
FOF_WANTNUKEWARNING = 0x4000  # si algo no cabe en la Papelera, Windows avisa antes de borrarlo del todo

SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND = 0x1, 0x2, 0x4


class _SHFILEOPSTRUCTW(ctypes.Structure):
    _fields_ = [
        ("hwnd", wintypes.HWND),
        ("wFunc", wintypes.UINT),
        ("pFrom", wintypes.LPCWSTR),
        ("pTo", wintypes.LPCWSTR),
        ("fFlags", ctypes.c_ushort),
        ("fAnyOperationsAborted", wintypes.BOOL),
        ("hNameMappings", ctypes.c_void_p),
        ("lpszProgressTitle", wintypes.LPCWSTR),
    ]


class _SHQUERYRBINFO(ctypes.Structure):
    _fields_ = [("cbSize", wintypes.DWORD), ("i64Size", ctypes.c_longlong), ("i64NumItems", ctypes.c_longlong)]


def a_la_papelera(rutas: list[str]) -> list[str]:
    """Manda archivos o carpetas a la Papelera. Devuelve las rutas que ya no existen (las que se movieron)."""
    if not rutas:
        return []
    if not ES_WINDOWS:
        raise OSError("La Papelera solo está disponible en Windows")
    # pFrom es una lista de rutas separadas por \0 y terminada en \0\0.
    origen = "\0".join(os.path.abspath(r) for r in rutas) + "\0\0"
    op = _SHFILEOPSTRUCTW(
        hwnd=None,
        wFunc=FO_DELETE,
        pFrom=origen,
        pTo=None,
        fFlags=FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI | FOF_WANTNUKEWARNING,
    )
    ctypes.windll.shell32.SHFileOperationW(ctypes.byref(op))
    # El código de vuelta de SHFileOperationW es poco fiable; lo que cuenta es qué rutas ya no están.
    return [r for r in rutas if not os.path.lexists(r)]


def papelera_info() -> dict:
    """Tamaño y número de elementos de la Papelera de todas las unidades."""
    if not ES_WINDOWS:
        return {"bytes": 0, "elementos": 0}
    info = _SHQUERYRBINFO(cbSize=ctypes.sizeof(_SHQUERYRBINFO))
    if ctypes.windll.shell32.SHQueryRecycleBinW(None, ctypes.byref(info)) != 0:
        return {"bytes": 0, "elementos": 0}
    return {"bytes": info.i64Size, "elementos": info.i64NumItems}


def vaciar_papelera() -> bool:
    if not ES_WINDOWS:
        return False
    flags = SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND
    # Devuelve S_OK (0), o un error si ya estaba vacía; en ambos casos la papelera queda vacía.
    ctypes.windll.shell32.SHEmptyRecycleBinW(None, None, flags)
    return True


def mostrar_en_explorador(ruta: str) -> None:
    """Abre el Explorador con el archivo seleccionado (o la carpeta abierta)."""
    if not ES_WINDOWS:
        return
    if os.path.isdir(ruta):
        subprocess.Popen(["explorer", os.path.normpath(ruta)])
    else:
        subprocess.Popen(f'explorer /select,"{os.path.normpath(ruta)}"')


def espacio_unidad(ruta: str) -> dict:
    uso = shutil.disk_usage(ruta)
    unidad = os.path.splitdrive(os.path.abspath(ruta))[0] or "/"
    return {"unidad": unidad, "total": uso.total, "usado": uso.used, "libre": uso.free}


def unidades() -> list[str]:
    """Letras de unidad presentes (C:, D:...)."""
    if not ES_WINDOWS:
        return ["/"]
    mascara = ctypes.windll.kernel32.GetLogicalDrives()
    return [f"{chr(65 + i)}:\\" for i in range(26) if mascara & (1 << i)]


# Programas instalados -----------------------------------------------------------------------------------------------

_CLAVES_DESINSTALAR = [
    ("HKEY_LOCAL_MACHINE", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ("HKEY_LOCAL_MACHINE", r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
    ("HKEY_CURRENT_USER", r"Software\Microsoft\Windows\CurrentVersion\Uninstall"),
]


def programas_instalados() -> list[dict]:
    """Lee del registro lo mismo que enseña Windows en "Aplicaciones instaladas".

    Cada programa deja una subclave en ...\\Uninstall con su nombre, editor, versión, fecha y tamaño estimado (en KB,
    y a veces falta o es inexacto). Se saltan actualizaciones y componentes del sistema, como hace Windows.
    """
    if not ES_WINDOWS:
        return []
    import winreg

    programas: dict[str, dict] = {}
    for raiz_nombre, ruta in _CLAVES_DESINSTALAR:
        raiz = getattr(winreg, raiz_nombre)
        try:
            clave = winreg.OpenKey(raiz, ruta)
        except OSError:
            continue
        with clave:
            for i in range(winreg.QueryInfoKey(clave)[0]):
                try:
                    sub = winreg.OpenKey(clave, winreg.EnumKey(clave, i))
                except OSError:
                    continue
                with sub:
                    def valor(n):
                        try:
                            return winreg.QueryValueEx(sub, n)[0]
                        except OSError:
                            return None

                    nombre = valor("DisplayName")
                    if not nombre or valor("SystemComponent") == 1 or valor("ParentKeyName") or \
                            valor("ReleaseType") in ("Update", "Hotfix", "Security Update"):
                        continue
                    ubicacion = (valor("InstallLocation") or "").strip().strip('"')
                    p = {
                        "nombre": str(nombre).strip(), "editor": str(valor("Publisher") or "").strip(),
                        "version": str(valor("DisplayVersion") or "").strip(),
                        "bytes": int(valor("EstimatedSize") or 0) * 1024,
                        "fecha": _fecha_instalacion(valor("InstallDate")),
                        "ubicacion": ubicacion if ubicacion and os.path.isdir(ubicacion) else "",
                    }
                    previo = programas.get(p["nombre"].lower())
                    if not previo or p["bytes"] > previo["bytes"]:
                        programas[p["nombre"].lower()] = p
    return sorted(programas.values(), key=lambda p: p["bytes"], reverse=True)


def _fecha_instalacion(texto) -> float:
    """InstallDate viene como "20251231". Devuelve segundos desde 1970, o 0 si no hay."""
    try:
        import datetime
        return datetime.datetime.strptime(str(texto)[:8], "%Y%m%d").timestamp()
    except (TypeError, ValueError):
        return 0.0


def abrir_aplicaciones_instaladas() -> None:
    """Poda no desinstala nada por su cuenta: abre la página de Windows que lo hace bien."""
    if ES_WINDOWS:
        os.startfile("ms-settings:appsfeatures")

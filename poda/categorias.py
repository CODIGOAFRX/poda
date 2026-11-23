"""Clasifica cada archivo en una categoría a partir de su ruta y su extensión.

El orden importa: primero se mira si es un modelo de IA (por extensión), luego si vive dentro de una carpeta de
desarrollo (node_modules, .git, .venv...), luego si está en AppData, y por último la extensión. Así un .png
dentro de node_modules cuenta como "Desarrollo" y no como "Imágenes", que es lo que el usuario espera.
"""

from __future__ import annotations

import os

# Orden fijo: la interfaz pinta las categorías en este orden y con estos colores (validados para daltonismo).
CATEGORIAS = [
    {"id": "video", "nombre": "Vídeo y audio", "color": "#8b5cf6"},
    {"id": "dev", "nombre": "Desarrollo", "color": "#16a34a"},
    {"id": "imagen", "nombre": "Imágenes", "color": "#ec4899"},
    {"id": "appdata", "nombre": "Datos de apps", "color": "#3b82f6"},
    {"id": "ia", "nombre": "Modelos IA", "color": "#ea580c"},
    {"id": "docs", "nombre": "Documentos", "color": "#0d9488"},
    {"id": "apps", "nombre": "Instaladores", "color": "#b98900"},
    {"id": "otros", "nombre": "Otros", "color": "#6b655e"},
]

_EXTENSIONES = {
    "video": "mp4 mkv mov avi wmv webm m4v flv mpg mpeg 3gp ts mts m2ts screenflow prproj mp3 wav flac aac ogg m4a "
             "wma opus aiff alac mid",
    "imagen": "jpg jpeg png gif bmp tif tiff webp heic heif raw cr2 cr3 nef arw dng orf rw2 psd psb xcf ai svg ico "
              "avif jxl kra procreate blend fbx obj",
    "docs": "pdf doc docx xls xlsx ppt pptx odt ods odp rtf txt md epub mobi csv pages numbers key one",
    "apps": "exe msi msix appx appxbundle iso img dmg vhd vhdx vmdk zip rar 7z tar gz tgz bz2 xz zst cab apk",
    "dev": "py pyc pyd js mjs cjs ts tsx jsx java class jar war c h cpp hpp cs go rs rb php kt swift o obj lib pdb "
           "ilk dll so wasm map lock sqlite db",
    "ia": "gguf safetensors ckpt pt pth onnx tflite h5 mlmodel pb",
}
EXTENSION_A_CATEGORIA = {ext: cat for cat, exts in _EXTENSIONES.items() for ext in exts.split()}
# "dll" y "db" son ambiguos: dentro de AppData ganan "Datos de apps" por el orden de reglas de abajo.

# Carpetas cuyo contenido entero es de desarrollo, aunque dentro haya imágenes o vídeos.
CARPETAS_DEV = {
    "node_modules", ".git", ".venv", "venv", "__pycache__", "site-packages", ".gradle", ".m2", ".cargo", ".rustup",
    ".npm", ".pnpm-store", ".next", ".nuxt", ".angular", ".turbo", ".parcel-cache", ".nuget", ".vscode-server",
    ".android", "android sdk",
}
# Pistas de que un .bin es un modelo y no un binario cualquiera.
CARPETAS_IA = {".ollama", "huggingface", "lm studio", ".lmstudio", "models", "llm", "comfyui", "stable-diffusion"}


class Contexto:
    """Lo que una carpeta hereda de sus padres: si es de desarrollo, si está en AppData, si guarda modelos.

    Se calcula una vez por carpeta (no por archivo), y así clasificar dos millones de archivos sale barato.
    """

    __slots__ = ("dev", "appdata", "ia")

    def __init__(self, dev: bool = False, appdata: bool = False, ia: bool = False):
        self.dev, self.appdata, self.ia = dev, appdata, ia

    def hijo(self, nombre: str, ruta: str, appdata: str | None) -> "Contexto":
        n = nombre.lower()
        return Contexto(
            dev=self.dev or n in CARPETAS_DEV,
            appdata=self.appdata or (appdata is not None and os.path.normcase(ruta) == appdata),
            ia=self.ia or n in CARPETAS_IA,
        )


def categoria(nombre: str, ctx: Contexto) -> str:
    """Devuelve el id de categoría de un archivo por su nombre y el contexto de su carpeta."""
    punto = nombre.rfind(".")
    ext = nombre[punto + 1:].lower() if punto > 0 else ""
    por_ext = EXTENSION_A_CATEGORIA.get(ext)

    if por_ext == "ia" or (ext == "bin" and ctx.ia):
        return "ia"
    if ctx.dev:
        return "dev"
    if ctx.appdata:
        return "appdata"
    return por_ext or "otros"

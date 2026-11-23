"""Encuentra archivos repetidos entre los de 1 MB o más que ya vio el escaneo.

Leer todos los archivos enteros sería lentísimo, así que se descarta por fases, de lo barato a lo caro:
1. Tamaño: dos archivos con distinto tamaño no pueden ser iguales. Esto ya lo da el escaneo, sin leer nada.
2. Huella rápida: se leen 64 KB del principio y 64 KB del final. Casi todos los falsos parecidos caen aquí.
3. Huella completa: solo los que siguen empatados se leen enteros (BLAKE2b, rápido y sin colisiones prácticas).
Antes de leer, se descartan los enlaces duros: el mismo archivo con dos nombres no es una copia que sobre.
"""

from __future__ import annotations

import hashlib
import os
import threading
from collections import defaultdict

TROZO = 64 * 1024
BLOQUE = 1024 * 1024


class BusquedaDuplicados:
    def __init__(self, archivos: list):
        self.archivos = archivos  # objetos Archivo del escaneo
        self.estado = "esperando"  # esperando | buscando | listo | cancelado
        self.fase = ""
        self.leidos = 0  # bytes leídos para calcular huellas
        self.por_leer = 0
        self.grupos: list[dict] = []
        self._cancelar = threading.Event()

    def empezar(self) -> None:
        threading.Thread(target=self._buscar, name="duplicados", daemon=True).start()

    def cancelar(self) -> None:
        self._cancelar.set()

    def _buscar(self) -> None:
        self.estado = "buscando"
        self.fase = "tamaños"
        por_tamano = defaultdict(list)
        for a in self.archivos:
            por_tamano[a.bytes].append(a)
        candidatos = [g for g in por_tamano.values() if len(g) > 1]

        self.fase = "enlaces"
        candidatos = [g for g in (_sin_enlaces_duros(g) for g in candidatos) if len(g) > 1]

        self.fase = "huella rápida"
        self.por_leer = sum(min(a.bytes, 2 * TROZO) for g in candidatos for a in g)
        tras_rapida = self._agrupar(candidatos, _huella_rapida, lambda a: min(a.bytes, 2 * TROZO))
        if tras_rapida is None:
            return

        self.fase = "huella completa"
        self.leidos = 0
        self.por_leer = sum(a.bytes for g in tras_rapida for a in g)
        iguales = self._agrupar(tras_rapida, self._huella_completa, lambda a: 0)
        if iguales is None:
            return

        grupos = []
        for g in iguales:
            g.sort(key=lambda a: (a.mtime, len(a.ruta)))  # el más antiguo primero: es el que se propone conservar
            grupos.append({"bytes": g[0].bytes, "sobra": g[0].bytes * (len(g) - 1), "archivos": g})
        grupos.sort(key=lambda x: x["sobra"], reverse=True)
        self.grupos = grupos
        self.fase = ""
        self.estado = "listo"

    def _agrupar(self, grupos: list[list], huella, coste) -> list[list] | None:
        resultado = []
        for g in grupos:
            por_huella = defaultdict(list)
            for a in g:
                if self._cancelar.is_set():
                    self.estado = "cancelado"
                    return None
                h = huella(a)
                self.leidos += coste(a)
                if h is not None:
                    por_huella[h].append(a)
            resultado.extend(x for x in por_huella.values() if len(x) > 1)
        return resultado

    def _huella_completa(self, a) -> bytes | None:
        h = hashlib.blake2b(digest_size=20)
        try:
            with open(a.ruta, "rb") as f:
                while bloque := f.read(BLOQUE):
                    if self._cancelar.is_set():
                        return None
                    h.update(bloque)
                    self.leidos += len(bloque)
        except OSError:
            return None
        return h.digest()


def _huella_rapida(a) -> bytes | None:
    try:
        with open(a.ruta, "rb") as f:
            inicio = f.read(TROZO)
            if a.bytes > 2 * TROZO:
                f.seek(-TROZO, os.SEEK_END)
            final = f.read(TROZO)
    except OSError:
        return None
    return hashlib.blake2b(inicio + final, digest_size=16).digest()


def _sin_enlaces_duros(grupo: list) -> list:
    vistos = set()
    unicos = []
    for a in grupo:
        try:
            st = os.stat(a.ruta)
        except OSError:
            continue
        identidad = (st.st_dev, st.st_ino)
        if st.st_ino and identidad in vistos:
            continue
        vistos.add(identidad)
        unicos.append(a)
    return unicos

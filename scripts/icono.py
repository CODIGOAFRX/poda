"""Dibuja el icono del .exe (scripts/poda.ico) con Pillow: el mismo de web/icono.svg, a varios tamaños.

    py -3 scripts/icono.py
"""

import os

from PIL import Image, ImageDraw

ARCILLA = (224, 135, 95, 255)
TINTA = (26, 15, 10, 255)
SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "poda.ico")


def dibujar(lado: int) -> Image.Image:
    f = 8  # se dibuja a 8x y se reduce: bordes suaves
    s = lado * f / 32  # el diseño original mide 32
    img = Image.new("RGBA", (lado * f, lado * f), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, lado * f - 1, lado * f - 1], radius=7 * s, fill=ARCILLA)
    g = round(2.6 * s)
    d.line([(7 * s, 7 * s), (19 * s, 19 * s)], fill=TINTA, width=g)
    d.line([(7 * s, 25 * s), (19 * s, 13 * s)], fill=TINTA, width=g)
    for cy in (9.5, 22.5):
        r = 3.6 * s
        d.ellipse([22.5 * s - r, cy * s - r, 22.5 * s + r, cy * s + r], outline=TINTA, width=g)
    return img.resize((lado, lado), Image.LANCZOS)


if __name__ == "__main__":
    grande = dibujar(256)
    grande.save(SALIDA, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print(SALIDA)

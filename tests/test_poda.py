"""Pruebas del motor sobre una carpeta temporal con archivos inventados. Nada toca tus archivos reales.

    py -3 -m unittest discover -s tests -v

La prueba de la Papelera manda un archivo de prueba de 5 bytes a tu Papelera real: solo corre si defines
PODA_PRUEBA_PAPELERA=1.
"""

import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from poda import limpieza, sistema  # noqa: E402
from poda.categorias import Contexto, categoria  # noqa: E402
from poda.duplicados import BusquedaDuplicados  # noqa: E402
from poda.escaner import Escaneo  # noqa: E402
from poda.servidor import Poda, crear_servidor  # noqa: E402

MB = 1024 * 1024
TMP = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".tmp")


def escribir(ruta, tam, relleno=b"x"):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "wb") as f:
        f.write(relleno * tam)


class Base(unittest.TestCase):
    def setUp(self):
        # Fuera de AppData (donde vive el Temp de Windows): ahí todo contaría como "Datos de apps".
        os.makedirs(TMP, exist_ok=True)
        self.dir = tempfile.mkdtemp(prefix="poda-prueba-", dir=TMP)
        d = self.dir
        escribir(os.path.join(d, "videos", "viaje.mp4"), 3 * MB)
        escribir(os.path.join(d, "videos", "copia viaje.mp4"), 3 * MB)  # duplicado exacto
        escribir(os.path.join(d, "videos", "otro.mp4"), 3 * MB, b"y")  # mismo tamaño, distinto contenido
        escribir(os.path.join(d, "fotos", "playa.jpg"), 2 * MB)
        escribir(os.path.join(d, "fotos", "nota.txt"), 10)
        escribir(os.path.join(d, "modelos", "llama.gguf"), 2 * MB, b"z")
        escribir(os.path.join(d, "web", "package.json"), 20)
        escribir(os.path.join(d, "web", "node_modules", "react", "index.js"), MB + 5)
        escribir(os.path.join(d, "web", "node_modules", "react", "logo.png"), 100)
        escribir(os.path.join(d, "web", "node_modules", "dep", "node_modules", "x.js"), 50)

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def escanear(self):
        e = Escaneo(self.dir)
        e.empezar()
        e.esperar(30)
        self.assertEqual(e.estado, "listo")
        return e


class Categorias(unittest.TestCase):
    def test_extension_y_contexto(self):
        normal = Contexto()
        self.assertEqual(categoria("peli.MKV", normal), "video")
        self.assertEqual(categoria("modelo.safetensors", Contexto(dev=True)), "ia")
        self.assertEqual(categoria("logo.png", Contexto(dev=True)), "dev")
        self.assertEqual(categoria("datos.bin", Contexto(ia=True)), "ia")
        self.assertEqual(categoria("datos.bin", normal), "otros")
        self.assertEqual(categoria("cache.png", Contexto(appdata=True)), "appdata")
        self.assertEqual(categoria("sin_extension", normal), "otros")


class Escaner(Base):
    def test_totales_y_grandes(self):
        e = self.escanear()
        self.assertEqual(e.archivos, 10)
        self.assertEqual(e.raiz_carpeta.total, e.bytes)
        self.assertEqual(sum(e.por_categoria), e.bytes)
        nombres = sorted(a.nombre for a in e.grandes.values())
        self.assertEqual(nombres, ["copia viaje.mp4", "index.js", "llama.gguf", "otro.mp4", "playa.jpg", "viaje.mp4"])
        cats = {a.nombre: a.cat for a in e.grandes.values()}
        self.assertEqual(cats["index.js"], "dev")
        self.assertEqual(cats["llama.gguf"], "ia")

    def test_regenerables_solo_el_de_arriba(self):
        e = self.escanear()
        self.assertEqual([r.nombre for r in e.regenerables], ["node_modules"])  # el anidado no cuenta aparte
        self.assertEqual(e.regenerables[0].regenerable[0], "npm")

    def test_quitar_descuenta_en_todo_el_arbol(self):
        e = self.escanear()
        total = e.bytes
        video = os.path.join(self.dir, "videos", "viaje.mp4")
        self.assertEqual(e.quitar(video), 3 * MB)
        self.assertEqual(e.raiz_carpeta.total, total - 3 * MB)
        self.assertEqual(sum(e.por_categoria), e.bytes)
        nm = os.path.join(self.dir, "web", "node_modules")
        e.quitar(nm)
        self.assertEqual(e.regenerables, [])
        self.assertEqual(sum(e.por_categoria), e.bytes)
        self.assertEqual(e.raiz_carpeta.total, e.bytes)
        self.assertNotIn("index.js", [a.nombre for a in e.grandes.values()])

    def test_contiene(self):
        e = self.escanear()
        self.assertFalse(e.contiene(self.dir))
        self.assertTrue(e.contiene(os.path.join(self.dir, "fotos")))
        self.assertFalse(e.contiene(self.dir + "-otra"))

    @unittest.skipUnless(sys.platform == "win32", "las junctions son de Windows")
    def test_no_entra_en_junctions(self):
        import _winapi
        fuera = tempfile.mkdtemp(prefix="poda-fuera-")
        try:
            escribir(os.path.join(fuera, "enorme.mp4"), 2 * MB)
            _winapi.CreateJunction(fuera, os.path.join(self.dir, "enlace"))
            e = self.escanear()
            self.assertNotIn("enorme.mp4", [a.nombre for a in e.grandes.values()])
        finally:
            shutil.rmtree(fuera, ignore_errors=True)


class Duplicados(Base):
    def test_encuentra_solo_copias_reales(self):
        e = self.escanear()
        b = BusquedaDuplicados(list(e.grandes.values()))
        b.empezar()
        for _ in range(100):
            if b.estado == "listo":
                break
            time.sleep(0.05)
        self.assertEqual(len(b.grupos), 1)
        self.assertEqual(sorted(a.nombre for a in b.grupos[0]["archivos"]), ["copia viaje.mp4", "viaje.mp4"])
        self.assertEqual(b.grupos[0]["sobra"], 3 * MB)


class Limpieza(Base):
    def test_vaciar_respeta_la_edad_minima(self):
        viejo = os.path.join(self.dir, "tmp", "viejo.tmp")
        nuevo = os.path.join(self.dir, "tmp", "sub", "nuevo.tmp")
        escribir(viejo, 100)
        escribir(nuevo, 100)
        hace_un_dia = time.time() - 86400
        os.utime(viejo, (hace_un_dia, hace_un_dia))
        o = limpieza.Objetivo("t", "t", "", "sistema", [], edad_minima_h=2, rutas=[os.path.join(self.dir, "tmp")])
        self.assertEqual(limpieza.medir(o).bytes, 100)
        r = limpieza.vaciar(o)
        self.assertEqual(r["liberado"], 100)
        self.assertFalse(os.path.exists(viejo))
        self.assertTrue(os.path.exists(nuevo))
        self.assertTrue(os.path.isdir(os.path.join(self.dir, "tmp")))  # la carpeta raíz se queda

    @unittest.skipUnless(sys.platform == "win32", "las junctions son de Windows")
    def test_borrar_carpeta_no_cruza_junctions(self):
        import _winapi
        fuera = tempfile.mkdtemp(prefix="poda-fuera-")
        try:
            importante = os.path.join(fuera, "importante.txt")
            escribir(importante, 10)
            nm = os.path.join(self.dir, "web", "node_modules")
            _winapi.CreateJunction(fuera, os.path.join(nm, ".pnpm-enlace"))
            r = limpieza.borrar_carpeta(nm)
            self.assertTrue(r["completo"])
            self.assertFalse(os.path.exists(nm))
            self.assertTrue(os.path.exists(importante), "borró algo al otro lado de la junction")
        finally:
            shutil.rmtree(fuera, ignore_errors=True)

    @unittest.skipUnless(sys.platform == "win32", "el registro es de Windows")
    def test_programas_instalados(self):
        apps = sistema.programas_instalados()
        self.assertTrue(apps, "no se leyó ningún programa del registro")
        for p in apps:
            self.assertTrue(p["nombre"])
            self.assertGreaterEqual(p["bytes"], 0)
        self.assertEqual([p["bytes"] for p in apps], sorted((p["bytes"] for p in apps), reverse=True))

    def test_objetivos_existen_en_este_equipo(self):
        for o in limpieza.objetivos():
            self.assertTrue(o.rutas)


class Api(Base):
    def setUp(self):
        super().setUp()
        self.app = Poda(self.dir)
        self.app.escaneo.empezar()
        self.app.escaneo.esperar(30)
        self.srv = crear_servidor(self.app)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.srv.server_address[1]}"

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        super().tearDown()

    def pedir(self, ruta, datos=None, token=True):
        req = urllib.request.Request(self.base + ruta, data=json.dumps(datos).encode() if datos is not None else None)
        if token:
            req.add_header("X-Poda-Token", self.app.token)
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as err:
            return err.code, None

    def test_sin_token_no_hay_api(self):
        self.assertEqual(self.pedir("/api/estado", token=False)[0], 403)
        self.assertEqual(self.pedir("/api/papelera", {"rutas": [self.dir]}, token=False)[0], 403)

    def test_estado_grandes_carpeta(self):
        _, est = self.pedir("/api/estado")
        self.assertEqual(est["estado"], "listo")
        _, g = self.pedir("/api/grandes?cat=video")
        self.assertEqual(g["total"], 3)
        _, c = self.pedir("/api/carpeta")
        self.assertEqual(c["bytes"], est["bytes"])
        _, p = self.pedir("/api/proyectos")
        self.assertEqual(p["elementos"][0]["proyecto"], "web")

    def test_no_borra_fuera_ni_la_raiz(self):
        _, r = self.pedir("/api/papelera", {"rutas": [self.dir, r"C:\Windows", os.path.expanduser("~")]})
        self.assertEqual(r["movidas"], [])
        self.assertEqual(len(r["rechazadas"]), 3)
        self.assertTrue(os.path.isdir(self.dir))

    def test_borrar_regenerable(self):
        nm = os.path.join(self.dir, "web", "node_modules")
        _, r = self.pedir("/api/borrar", {"rutas": [nm, os.path.join(self.dir, "fotos")]})
        self.assertEqual(r["borradas"], [nm])
        self.assertEqual(len(r["rechazadas"]), 1)  # fotos no es regenerable
        self.assertFalse(os.path.exists(nm))
        self.assertTrue(os.path.exists(os.path.join(self.dir, "fotos")))

    @unittest.skipUnless(os.environ.get("PODA_PRUEBA_PAPELERA") == "1", "manda un archivo a tu Papelera real")
    def test_papelera_real(self):
        foto = os.path.join(self.dir, "fotos", "playa.jpg")
        _, r = self.pedir("/api/papelera", {"rutas": [foto]})
        self.assertEqual(r["movidas"], [foto])
        self.assertEqual(r["liberado"], 2 * MB)
        self.assertFalse(os.path.exists(foto))


if __name__ == "__main__":
    unittest.main()

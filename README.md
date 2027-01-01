# Poda

Gestor de almacenamiento para Windows con estética de terminal. Te enseña qué ocupa tu disco, qué sobra y te deja
soltarlo desde la misma ventana: archivos grandes, carpetas, temporales y cachés, dependencias de proyectos y
copias repetidas.

- **App de escritorio:** `Poda.exe` (no hace falta instalar Python) o `py -3 -m poda` desde esta carpeta.
- **Demostración:** [pedrogomez.dev/proyecto/poda](https://pedrogomez.dev/proyecto/poda), con un disco inventado.

## Qué hace

| Pestaña | Para qué |
|---|---|
| `1` Grandes | Todos los archivos de 1 MB o más, del más pesado al más ligero. Filtra por tipo pulsando la leyenda (vídeo, fotos, modelos de IA, instaladores...) o escribiendo con `/`. `g` agrupa la lista por tipo. |
| `2` Carpetas | El árbol con el tamaño real de cada carpeta. `↵` entra, `⌫` sube. |
| `3` Limpieza | Temporales de Windows, cachés de navegadores, npm, pip, Gradle, VS Code, Discord, Spotify... y vaciar la Papelera. |
| `4` Proyectos | `node_modules`, `.venv`, `target`, `.next`... de tus proyectos: se regeneran con un comando. |
| `5` Duplicados | Archivos idénticos aunque tengan otro nombre. Se marcan todos menos el más antiguo. |
| `6` Apps | Programas instalados por tamaño (del registro de Windows; si un programa no declara su tamaño, Poda mide su carpeta). Para desinstalar abre Configuración de Windows: Poda no desinstala por su cuenta. |

Arriba, la **rejilla**: el disco entero en 400 celdas. Cada color es una categoría, el gris es lo que queda fuera
de la carpeta analizada (Windows, programas), el marrón es lo que ya está en la Papelera y lo oscuro es espacio
libre. Lo que marcas se ve como hueco de color arcilla antes de borrarlo.

**Qué pasa al borrar.** Tus archivos (Grandes, Carpetas, Duplicados) van a la **Papelera** y se pueden recuperar;
por eso no liberan espacio hasta que la vacías desde Limpieza. Cachés, temporales y dependencias se **borran de
verdad**, porque en la Papelera seguirían ocupando. Siempre hay un diálogo de confirmación que dice qué y cuánto.

## Atajos

`1`…`6` pestañas · `↑` `↓` (o `j` `k`) moverse · `espacio` marcar · `ctrl` `a` marcar todo · `↵` mostrar en el
Explorador o entrar en la carpeta · `⌫` subir · `supr` soltar lo marcado · `/` filtrar · `g` agrupar · `esc` desmarcar · `?` ayuda

## Cómo funciona por dentro

```
Poda.exe / python -m poda
   │
   ├─ poda/__main__.py   arranca todo y abre la ventana (Edge en modo app)
   ├─ poda/servidor.py   servidor HTTP en 127.0.0.1 + API JSON (/api/...)
   │     ├─ poda/escaner.py      recorre el disco (8 hilos)
   │     ├─ poda/categorias.py   decide si un archivo es vídeo, foto, desarrollo...
   │     ├─ poda/limpieza.py     mide y vacía temporales y cachés
   │     ├─ poda/duplicados.py   busca copias por tamaño y huella
   │     └─ poda/sistema.py      Papelera, Explorador y programas instalados (ctypes, winreg)
   └─ web/               la interfaz: HTML, CSS y JavaScript sin frameworks
```

**Por qué Python y no Java.** Para recorrer el disco, Python trae `os.scandir`, que en Windows devuelve tamaño, fecha
y atributos de cada archivo en la misma llamada que lista la carpeta (sale de la función `FindFirstFile` de
Windows). No hace falta preguntar archivo por archivo, y eso es lo que lo hace rápido. Con `ctypes` se llama
directamente a `shell32.dll` para usar la Papelera de verdad. Todo con la biblioteca estándar: cero dependencias.

**El escaneo** (`escaner.py`). Una cola de carpetas pendientes que vacían 8 hilos a la vez. Mientras un hilo espera
al disco, Python suelta el candado global (GIL) y otro trabaja: en un portátil con SSD pasó de 70 s a 17 s para
926.000 archivos. Cada carpeta suma solo sus archivos; al terminar, los totales se suman de abajo arriba
recorriendo la lista de carpetas al revés (un hijo siempre se crea después que su padre). Se saltan las
*junctions* y enlaces simbólicos (contarían dos veces lo mismo o darían vueltas sin fin) y los archivos de OneDrive
que solo están en la nube.

**Las categorías** (`categorias.py`). Se decide por la ruta y luego por la extensión: un `.png` dentro de
`node_modules` es Desarrollo, no Imágenes; lo de `AppData` es Datos de apps; un `.gguf` o `.safetensors` es un
modelo de IA esté donde esté. El contexto se calcula una vez por carpeta, no por archivo.

**Los duplicados** (`duplicados.py`). De lo barato a lo caro: primero agrupa por tamaño (no lee nada), luego lee
64 KB del principio y 64 KB del final, y solo lo que sigue empatado se lee entero con BLAKE2b. Los enlaces duros
(el mismo archivo con dos nombres) no cuentan como copia.

**La limpieza** (`limpieza.py`). Una lista cerrada de carpetas que los programas recrean solos. Lo que está en uso
se salta. Los temporales de menos de 2 horas se dejan (puede que un instalador los esté usando). Al borrar
carpetas no se cruzan *junctions*: `os.walk` de Python 3.10 sí entra en ellas y podría borrar archivos de otra
carpeta (pnpm las usa en `node_modules`); Poda borra el enlace, nunca lo que hay detrás. Hay un test para eso.

**La seguridad** (`servidor.py`). La API puede borrar archivos, así que:
- solo escucha en `127.0.0.1` (nadie de tu red llega);
- cada arranque genera un token secreto que va en la URL de la ventana y en cada llamada; otra web abierta en tu
  navegador no lo conoce;
- comprueba la cabecera `Host` (evita el *DNS rebinding*);
- solo borra lo que el escaneo ha visto, dentro de la carpeta analizada y fuera de una lista de rutas protegidas
  (Windows, Program Files, tu carpeta personal, Escritorio, Documentos...).

**La interfaz** (`web/`). `api.js` elige la fuente de datos: con token en la URL habla con Python; sin token (en el
portfolio) carga `demo.js`, un portátil inventado que imita la misma API en memoria. `rejilla.js` reparte las 400
celdas por el método del mayor resto, para que siempre sumen 400. Tipografía JetBrains Mono alojada junto a la app
y colores de categoría comprobados para daltonismo.

## Desarrollo

```bash
py -3 -m poda                 # la app con tu disco
py -3 -m poda --carpeta D:\   # analizar otra carpeta o unidad
py -3 -m poda --sin-ventana   # solo el servidor; imprime la dirección
npm test                      # tests del motor (carpeta temporal, no toca tus archivos)
npm run exe                   # compila build/dist/Poda.exe (necesita: py -3 -m pip install pyinstaller)
npm run dev                   # la demo del portfolio en http://127.0.0.1:8096/proyecto/poda/
npm run deploy                # tests, build y Cloudflare (pedrogomez.dev/proyecto/poda)
```

Requisitos: Windows 10 u 11 y Python 3.10 o superior (solo para desarrollar; el `.exe` lo lleva dentro).

`Poda.exe` no está firmado: la primera vez Windows SmartScreen puede avisar. «Más información» y «Ejecutar de
todas formas».

© 2027 Pedro Gómez

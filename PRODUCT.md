# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (interfaz HTML/CSS/JS dentro de una ventana de escritorio en Windows; el motor es Python)

## Stack

Delegado en la entrevista, elegido "Python + ventana web":

- Motor en Python 3.10+ solo con la biblioteca estándar: recorre el disco con `os.scandir`, calcula tamaños,
  clasifica archivos, manda a la Papelera de Windows por `ctypes` (shell32) y limpia cachés.
- Servidor HTTP local (`127.0.0.1`, puerto aleatorio, token por sesión) que sirve la interfaz y una API JSON.
- Interfaz en HTML, CSS y JavaScript sin frameworks, abierta en una ventana de Edge en modo aplicación.
- La misma interfaz se publica en pedrogomez.dev/proyecto/poda como escaparate con datos de ejemplo
  (Cloudflare Worker de assets estáticos, como el resto de piezas del portfolio).

## Users

Pedro Gómez, desarrollador, en sus propios equipos: el portátil y el ordenador de la escuela, que se quedan sin
espacio muy rápido. Abre la app cuando el disco está lleno y quiere ver en segundos qué ocupa y soltarlo.
Segunda audiencia: quien visita su portfolio y quiere ver la herramienta funcionando y descargarla.

## Product Purpose

Gestor de almacenamiento para Windows: ver qué ocupa el disco, encontrar lo más pesado, filtrar por tipo
(vídeo, fotos, modelos, instaladores...), localizar temporales, cachés y dependencias regenerables, y liberarlo
desde la misma interfaz. Éxito: liberar varios GB en un par de minutos sin miedo a romper nada.

## Positioning

Las herramientas de limpieza conocidas son antiguas, feas, con pruebas de 7 días y opacas sobre qué borran. Poda
es gratuita, de código abierto, sin instalador obligatorio, con estética de terminal de programador y explica qué
es cada cosa antes de tocarla.

## Operating Context

- Windows 10/11, sin permisos de administrador (equipos de la escuela). Lo que pida administrador se marca y se
  salta.
- Se maneja con teclado (pestañas con números, flechas, espacio para marcar) y con ratón.
- Escaneo por defecto de la carpeta personal; se puede elegir otra carpeta o una unidad.

## Capabilities and Constraints

- Seis pestañas: 1 Grandes (con filtro por tipo y `g` para agrupar), 2 Carpetas, 3 Limpieza, 4 Proyectos
  (dependencias regenerables), 5 Duplicados, 6 Apps (programas instalados por tamaño; desinstalar lo hace
  Configuración de Windows, no Poda). Orden y Duplicados elegidos al construir; Apps viene de la captura de referencia.

- Borrado: los archivos del usuario (fotos, vídeos, grandes, duplicados) van a la Papelera y se pueden recuperar.
  Cachés y temporales se borran definitivamente, porque en la papelera no liberan espacio. Siempre con
  confirmación que dice cuánto y qué.
- Nunca toca rutas del sistema (Windows, Program Files, raíces de unidad, la carpeta personal entera).
- Los archivos de OneDrive que solo están en la nube no cuentan como espacio ocupado.
- No sube nada a ningún sitio ni tiene analítica.

## Brand Commitments

- Nombre: Poda. Textos en español de España.
- Estética fijada por Pedro: la de una terminal tipo Claude Code, de programador, con colores vivos. Referencia
  aportada: captura de un gestor de disco con pestañas numeradas, una cifra grande de espacio usado, una
  cuadrícula de cuadrados por categoría, lista de archivos con etiqueta de color y barra fina de tamaño, y una
  barra inferior de atajos de teclado.

## Evidence on Hand

No hay capturas, usuarios ni cifras reales todavía. El escaparate del portfolio usa datos de ejemplo y lo dice.

## Product Principles

1. Que se vea antes de borrar: cada cosa dice qué es, cuánto ocupa y si se recupera.
2. Lo recuperable por defecto; lo definitivo solo donde no hay otra forma de liberar espacio.
3. Rápido con teclado, cómodo con ratón.
4. Entendible por dentro: código corto y comentado, porque Pedro quiere comprender cómo funciona.

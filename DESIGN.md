---
name: Poda
description: Gestor de almacenamiento para Windows con estética de terminal de programador
colors:
  fondo: "#0f0e0d"
  superficie: "#161514"
  superficie-2: "#1c1a18"
  linea: "#2a2724"
  linea-fuerte: "#3b3733"
  tinta: "#ece6dc"
  tinta-2: "#b7afa4"
  tinta-3: "#8f877d"
  arcilla: "#e0875f"
  arcilla-tinta: "#f2b393"
  arcilla-hover: "#ec9a74"
  tinta-sobre-arcilla: "#1a0f0a"
  tinta-sobre-arcilla-suave: "#1a0f0a55"
  aviso: "#e3b341"
  libre: "#1e1c1a"
  resto: "#4a4540"
  video: "#8b5cf6"
  dev: "#16a34a"
  imagen: "#ec4899"
  appdata: "#3b82f6"
  ia: "#ea580c"
  docs: "#0d9488"
  apps: "#b98900"
  otros: "#6b655e"
typography:
  display:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "clamp(36px, 5vw, 52px)"
    fontWeight: 650
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\" 1, \"calt\" 0"
  meta:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "12.5px"
    fontWeight: 400
  label:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
rounded:
  punto: "1px"
  celda: "2px"
  sm: "4px"
  md: "6px"
  aviso: "8px"
  lg: "12px"
spacing:
  hueco: "16px"
  hueco-movil: "14px"
  fila: "8px 16px"
components:
  button-primary:
    backgroundColor: "{colors.arcilla}"
    textColor: "{colors.tinta-sobre-arcilla}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  button-primary-hover:
    backgroundColor: "{colors.arcilla-hover}"
  button:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  button-hover:
    backgroundColor: "{colors.superficie-2}"
  row-active:
    backgroundColor: "{colors.superficie-2}"
  tag:
    rounded: "{rounded.sm}"
    padding: "0 6px"
    typography: "{typography.label}"
  cell:
    rounded: "{rounded.celda}"
    size: "13px"
  dialog:
    backgroundColor: "{colors.superficie}"
    rounded: "{rounded.lg}"
---

# Design System: Poda

## Overview

**Creative North Star: "El terreno en celdas"** (propuesta del documentador, no confirmada con Pedro)

Poda dibuja el disco entero como un campo de 400 celdas que se ven encoger. Todo lo demás está al servicio de esa
lectura: una terminal oscura y densa, monoespaciada de arriba abajo porque la pantalla entera son datos (tamaños,
rutas, recuentos), con una sola voz de marca, la arcilla, que señala a Poda y a lo que se va a soltar. Los
colores vivos de categoría (la parte "colorinchis" que pidió Pedro) solo aparecen donde identifican algo: celdas,
muestras de la leyenda, iconos, etiquetas y la barra fina de tamaño de cada fila.

Es una herramienta, no un escaparate: pestañas, casillas, botones y diálogo son los estándar de la web, y la
estética de terminal entra por tipo, paleta, densidad y la barra de atajos del pie, que el brief fijó.

**Key Characteristics:**
- Fondo negro cálido (`#0f0e0d`), sin tarjetas ni sombras; la profundidad la dan dos escalones de superficie y líneas de 1px.
- JetBrains Mono alojada junto a la app, cifras tabulares, sin ligaduras.
- La rejilla del disco como pieza propia: marcar algo lo convierte en hueco de arcilla; liberar espacio redibuja en cascada y la cifra grande baja contando.
- Teclado primero (1 a 6, flechas, espacio, supr, /, g) sin perder el ratón.

## Colors

Neutros cálidos tintados hacia el marrón, una arcilla de marca y siete colores de categoría con orden fijo.

### Primary
- **Arcilla** (#e0875f, hover #ec9a74, texto encima #1a0f0a): logo, pestaña activa, foco, botón principal, casillas marcadas, celdas y filas "a soltar". Tinta clara de arcilla (#f2b393) para texto sobre su fondo tenue (#e0875f1f).

### Neutral
- **Fondo** (#0f0e0d): suelo de toda la ventana.
- **Superficie** (#161514) y **Superficie 2** (#1c1a18): botones, diálogos, fila activa.
- **Línea** (#2a2724) y **Línea fuerte** (#3b3733): separadores de 1px y bordes de controles.
- **Tinta** (#ece6dc), **Tinta 2** (#b7afa4), **Tinta 3** (#8f877d): texto principal, secundario y rutas o notas.
- **Libre** (#1e1c1a) y **Resto** (#4a4540): celdas de espacio libre y de lo que queda fuera del análisis.
- **En la Papelera**: arcilla al 45 % sobre el fondo; lo enviado a la Papelera que aún ocupa.

### Categorías (datos)
Vídeo y audio #8b5cf6 · Desarrollo #16a34a · Imágenes #ec4899 · Datos de apps #3b82f6 · Modelos IA #ea580c ·
Documentos #0d9488 · Instaladores #b98900 · Otros #6b655e. Validadas con el script de dataviz sobre fondo oscuro
(banda de luminosidad, croma, separación CVD ≥ 8 entre vecinas, contraste ≥ 3:1).

### Named Rules
**The Una Sola Voz Rule.** La arcilla es de Poda y de "soltar". Ningún dato, categoría ni estado la toma prestada.

**The Orden Fijo Rule.** Las categorías se pintan siempre en el mismo orden y color, en celdas, leyenda, iconos y etiquetas. Un filtro atenúa las demás; nunca las repinta.

**The El Texto Lleva Tinta Rule.** Tamaños y nombres van en tinta, nunca en color de categoría. Las etiquetas mezclan el color de categoría con blanco (55 %) sobre su propio tinte al 18 % para cumplir contraste.

## Typography

**Display, cuerpo y etiquetas:** JetBrains Mono (variable 100-800), con Cascadia Mono, Consolas y ui-monospace detrás.

**Character:** una sola familia monoespaciada en cinco tamaños; la jerarquía sale del tamaño y el peso, no de mezclar letras.

### Hierarchy
- **Display** (650, clamp(36px, 5vw, 52px), 1, -0.035em): la cifra de espacio analizado; la unidad va a la mitad y en Tinta 3.
- **Title** (600, 15px): logo, títulos de diálogo y de estado vacío.
- **Body** (400, 13px, 1.45): nombres de fila, botones de pestaña, texto general.
- **Meta** (400, 12.5px): rutas, fechas, notas de la barra de herramientas, leyenda, pie.
- **Label** (400, 12px): etiquetas de categoría, teclas `kbd`, recuentos de pestaña.

### Named Rules
**The Cifras Alineadas Rule.** `font-variant-numeric: tabular-nums` en todo el documento: los tamaños de la columna derecha se leen en columna.

## Layout

Ventana de altura fija en escritorio: barra superior (44px), resumen (cifra, estado, rejilla y leyenda), panel con
herramientas y lista que se desplaza por dentro, y pie de atajos o de acción. El cuerpo es una rejilla de una
columna `minmax(0, 1fr)`; margen lateral de 16px (`--hueco`).

Fila de lista: `16px 16px minmax(0, 1fr) 128px 84px` (casilla, icono, texto, fecha, tamaño), 8px de alto de relleno.

Por debajo de 760px se desplaza la página entera, el pie de acción queda pegado abajo, las pestañas ocupan su
propia fila con el borde derecho difuminado, la leyenda pasa a dos columnas, se ocultan fecha, etiqueta de
categoría y teclas, y las celdas bajan a 8px.

## Elevation & Depth

Plano. No hay sombras: la profundidad viene de los escalones Fondo → Superficie → Superficie 2 y de bordes de 1px
en Línea fuerte. El diálogo se separa con su telón (#0a0908c0).

### Named Rules
**The Plano Por Norma Rule.** Nada lleva `box-shadow`, tampoco diálogos ni avisos. Si algo necesita destacar, sube un escalón de superficie.

## Shapes

Esquinas pequeñas y constantes: 1px en los puntos del latido, 2px en celdas, 4px en etiquetas, casillas y teclas, 6px en botones, campos y
elementos de leyenda, 8px en el aviso y 12px en diálogos. Iconos dibujados en SVG de 16px, trazo 1,5, puntas
redondas, sin relleno.

## Components

### Buttons
- **Shape:** 6px, 32px de alto, 12px de relleno lateral.
- **Primary:** fondo Arcilla, texto #1a0f0a, peso 600; hover #ec9a74.
- **Secondary:** Superficie con borde Línea fuerte; hover Superficie 2 y borde Tinta 3.
- **Toggle (Agrupar):** secundario que, pulsado, toma borde Arcilla y fondo arcilla tenue.
- **Link:** sin caja, Tinta 2 subrayado en Línea fuerte a 3px.

### Tabs
- Texto Tinta 3 con su tecla en `kbd`; la activa pasa a Tinta, con barra inferior de 2px en Arcilla y la tecla en arcilla.

### List rows
- Sin tarjetas: separador de 1px casi invisible entre filas. Activa en Superficie 2; marcada con fondo arcilla tenue y el tamaño en Arcilla tinta.
- **Barra de tamaño:** línea de 2px en el color de categoría bajo el texto, ancho proporcional al mayor de la lista.

### Inputs / Fields
- Fondo, borde Línea fuerte, 6px; foco con borde Arcilla. El filtro lleva su tecla `/` dentro.

### Rejilla del disco (componente propio)
- 400 celdas de 13px (8px en móvil) con 2px de hueco, repartidas por el método del mayor resto en orden: categorías, Papelera, resto del disco, libre.
- "A soltar": la celda se vacía a arcilla tenue con borde interior de 1,5px en Arcilla.
- Al liberar espacio, las celdas cambian en cascada (6ms de retraso entre celdas, máximo 600ms) y la cifra grande baja en 600ms con frenada cúbica. Ninguna de las dos animaciones corre con `prefers-reduced-motion`.
- Pasar el ratón o filtrar atenúa al 28 % las demás categorías.

## Do's and Don'ts

### Do:
- **Do** usar los tokens de `:root` en `web/poda.css`; los valores dinámicos van con `style.setProperty` (la CSP no admite estilos en línea).
- **Do** acompañar cada color de categoría de un nombre o un icono: el color solo no identifica.
- **Do** decir en cada acción si se puede recuperar (Papelera) o no (limpieza, dependencias).

### Don't:
- **Don't** añadir tarjetas, sombras, degradados ni brillos de neón.
- **Don't** usar la arcilla para datos o estados que no sean "Poda" o "soltar".
- **Don't** usar emoji o caracteres Unicode como iconos; los iconos son los símbolos SVG de `index.html`.
- **Don't** cambiar el orden o el color de una categoría sin volver a pasar el validador de paleta.

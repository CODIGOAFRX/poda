# Poda (app de escritorio + pedrogomez.dev/proyecto/poda)

Gestor de almacenamiento para Windows. Motor en Python 3.10+ solo con la biblioteca estándar; interfaz en HTML, CSS
y JavaScript sin frameworks (`web/`), servida por un servidor local y abierta en una ventana de Edge en modo app.
La misma interfaz, sin token, es la demo del portfolio con datos inventados (`web/js/demo.js`). Textos en español
de España, sin rayas.

- Producto: [PRODUCT.md](PRODUCT.md). Contrato de diseño: `.impeccable/surfaces/web-index-html.md`. Sistema visual: DESIGN.md.
- Cómo funciona por dentro: [README.md](README.md).
- App: `py -3 -m poda` (o `--sin-ventana --puerto 8095`, que es lo que usa `.claude/launch.json` → "poda").
- Demo: `npm run dev` (launch.json → "poda-demo", http://127.0.0.1:8096/proyecto/poda/). Sirve `dist/`: reconstruye.
- Tests: `npm test` (unittest). La prueba de la Papelera real solo corre con `PODA_PRUEBA_PAPELERA=1`.
- `.exe`: `npm run exe` (PyInstaller). `web/` va dentro: recompila tras cambiar la interfaz y antes de `npm run build`.
- Despliegue: `npm run deploy`. Pregunta antes de desplegar o crear el repo público.

Reglas:
- Nunca borrar de verdad archivos del usuario: van a la Papelera (`sistema.a_la_papelera`). Lo definitivo es solo
  para la lista cerrada de `limpieza.py` y las carpetas regenerables del escaneo.
- Toda ruta que llega a la API pasa por `Poda._validar` (dentro de lo escaneado, vista por el escaneo, no protegida).
- No recorrer ni borrar a través de junctions o enlaces (ver `limpieza._es_enlace` y el test que lo comprueba).
- Para probar borrados usa `tests/.tmp/`, nunca carpetas reales.
- La CSP no admite estilos ni scripts en línea: valores dinámicos con `element.style.setProperty`.
- `demo.js` debe imitar la forma exacta de las respuestas de `servidor.py`. Si cambias una, cambia la otra.

## Skills de este proyecto

| Herramienta | Dónde | Cuándo usarla |
| --- | --- | --- |
| `impeccable` | `CODE/.claude/skills` | Cambios de interfaz: `critique`, `audit`, `polish`. Ya hay PRODUCT.md y contrato de diseño. |
| `python-pro` (subagente) | `poda/.claude/agents` | Trabajo serio en el motor de Python. Se carga si Claude Code arranca desde `poda/`. |
| `code-reviewer`, `accessibility-tester` | `CODE/.claude/agents` | Revisar un cambio antes de subirlo; teclado y lector de pantalla. |
| `dataviz` | incluida en Claude Code | Si se toca la rejilla o los colores: validar la paleta con su script. |
| `break-ui` | `CODE/.claude/skills` | Probar la lista con nombres larguísimos, rutas sin espacios, cifras enormes. |
| `untangle-codebase` | `CODE/.claude/skills` | Refactor sin cambios visibles; compara capturas antes y después. |

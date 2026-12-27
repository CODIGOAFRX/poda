// Interfaz de Poda: pestañas, lista con teclado, marcas y confirmación. Los datos llegan de api.js.

import { crearApi } from './api.js';
import { crearRejilla } from './rejilla.js';
import { duracion, haceCuanto, numero, partes, tamano } from './formato.js';
import { mirar, repintarFilas } from './transiciones.js';

const $ = (sel, raiz = document) => raiz.querySelector(sel);

const api = await crearApi();

const CATS = {}; // id -> { nombre, color }, llega con el estado
const VISTAS = ['grandes', 'carpetas', 'limpieza', 'proyectos', 'duplicados', 'apps'];
const MARCAS_DE = { grandes: 'papelera', carpetas: 'papelera', duplicados: 'papelera', proyectos: 'borrar', limpieza: 'limpiar', apps: 'ninguna' };
const NOMBRES_ACCESO = { Desktop: 'Escritorio', Documents: 'Documentos', Downloads: 'Descargas', Pictures: 'Imágenes', Videos: 'Vídeos' };
const GRUPOS_LIMPIEZA = { sistema: 'Windows', navegadores: 'Navegadores', desarrollo: 'Desarrollo', apps: 'Programas' };
const TIPOS_PROYECTO = { npm: 'node_modules', python: 'entorno Python', pycache: '__pycache__', next: '.next', nuxt: '.nuxt',
  turbo: '.turbo', parcel: '.parcel-cache', angular: '.angular', gradle: '.gradle', rust: 'target' };

const S = {
  vista: 'grandes',
  estado: null,
  version: -1,
  filtroCats: new Set(),
  texto: '',
  orden: 'tamano',
  limite: 400,
  ruta: null, // carpeta abierta en la pestaña Carpetas
  marcas: { papelera: new Map(), borrar: new Map(), limpiar: new Map(), ninguna: new Map() },
  agrupar: false, // Grandes agrupado por categoría (tecla g)
  items: [], // filas pintadas (sin las cabeceras de grupo)
  foco: 0,
  datos: {},
  duplicadosVistos: new Set(), // grupos ya premarcados una vez
};

const el = {
  lista: $('[data-lista]'),
  marco: $('[data-marco]'),
  vacio: $('[data-vacio]'),
  mas: $('[data-mas]'),
  herramientas: $('[data-herramientas]'),
  plantilla: $('[data-plantilla-fila]'),
  leyenda: $('[data-leyenda]'),
  estado: $('[data-estado]'),
  latido: $('[data-latido]'),
  cifra: $('[data-cifra]'),
  raiz: $('[data-raiz]'),
  disco: $('[data-disco]'),
  reanalizar: $('[data-reanalizar]'),
  atajos: $('[data-atajos]'),
  accion: $('[data-accion]'),
  accionCuenta: $('[data-accion-cuenta]'),
  accionNota: $('[data-accion-nota]'),
  soltar: $('[data-soltar]'),
  aviso: $('[data-aviso]'),
  confirmar: $('[data-dialogo-confirmar]'),
  dialogoCarpeta: $('[data-dialogo-carpeta]'),
  ayuda: $('[data-dialogo-ayuda]'),
};

const rejilla = crearRejilla($('[data-rejilla]'), $('[data-bocadillo]'));

// Estado del escaneo (cabecera, cifra, rejilla, leyenda) ---------------------------------------------------------

function pintarEstado(cascada = false) {
  const e = S.estado;
  for (const c of e.categorias) CATS[c.id] = c;
  const escaneando = e.estado === 'escaneando';

  el.raiz.textContent = e.raiz_corta === '~' ? '~  tu carpeta personal' : e.raiz_corta;
  pintarCifra(e.bytes, cascada);
  el.latido.hidden = !escaneando;
  el.reanalizar.hidden = escaneando;

  const b = (t) => Object.assign(document.createElement('b'), { textContent: t });
  if (escaneando) {
    el.estado.replaceChildren('Analizando · ', b(numero(e.archivos)), ' archivos · ', b(tamano(e.bytes)), ` · ${e.actual}`);
  } else {
    const extra = [];
    if (e.nube > 0) extra.push(`${tamano(e.nube)} solo en la nube`);
    if (e.errores > 0) extra.push(`${numero(e.errores)} carpetas sin permiso`);
    el.estado.replaceChildren(b(numero(e.archivos)), ' archivos en ', b(numero(e.carpetas)), ` carpetas · ${duracion(e.duracion)}`,
      ...(extra.length ? [` · ${extra.join(' · ')}`] : []));
  }

  if (e.disco) {
    const fuerte = Object.assign(document.createElement('strong'), { textContent: tamano(e.disco.libre) });
    el.disco.replaceChildren(`${e.disco.unidad} · `, fuerte, ` libres de ${tamano(e.disco.total)}`);
  }
  pintarRejilla(cascada);
}

// La cifra grande. Al liberar espacio baja contando (600 ms, frena al final) en vez de saltar.
let cifraActual = 0;
let cifraAnimacion = 0;
function pintarCifra(bytes, animar) {
  const poner = (b) => {
    const { valor, unidad } = partes(b);
    el.cifra.replaceChildren(`${valor} `, Object.assign(document.createElement('span'), { textContent: unidad }));
  };
  cancelAnimationFrame(cifraAnimacion);
  const desde = cifraActual;
  cifraActual = bytes;
  if (!animar || desde <= bytes || matchMedia('(prefers-reduced-motion: reduce)').matches) return poner(bytes);
  const inicio = performance.now();
  const paso = (t) => {
    const k = Math.min(1, (t - inicio) / 600);
    poner(desde + (bytes - desde) * (1 - (1 - k) ** 3));
    if (k < 1) cifraAnimacion = requestAnimationFrame(paso);
  };
  cifraAnimacion = requestAnimationFrame(paso);
}

function soltarPorCategoria() {
  const porCat = {};
  const sumar = (cat, b) => { porCat[cat] = (porCat[cat] || 0) + b; };
  for (const m of S.marcas.papelera.values()) sumar(m.cat || 'otros', m.bytes);
  for (const m of S.marcas.borrar.values()) sumar('dev', m.bytes);
  for (const m of S.marcas.limpiar.values()) sumar(m.cat || 'appdata', m.bytes);
  return porCat;
}

function pintarRejilla(cascada = false) {
  const e = S.estado;
  if (!e) return; // aún no ha llegado el primer estado
  const segmentos = e.categorias.filter((c) => c.bytes > 0).map((c) => ({ cat: c.id, nombre: c.nombre, bytes: c.bytes }));
  if (e.disco) {
    // Lo que se manda a la Papelera sigue ocupando hasta vaciarla: tiene su propio tramo.
    const papelera = Math.min(e.papelera || 0, Math.max(0, e.disco.usado - e.bytes));
    const fuera = Math.max(0, e.disco.usado - e.bytes - papelera);
    if (papelera > 0) segmentos.push({ cat: 'papelera', nombre: 'En la Papelera', bytes: papelera });
    segmentos.push({ cat: 'resto', nombre: e.estado === 'escaneando' ? 'Sin analizar todavía' : 'Resto del disco', bytes: fuera });
    segmentos.push({ cat: 'libre', nombre: 'Libre', bytes: e.disco.libre });
  }
  const soltar = soltarPorCategoria();
  rejilla.pintar(segmentos, soltar, cascada);
  // Con un filtro activo en Grandes, la rejilla enciende solo esas categorías.
  rejilla.resaltar(S.vista === 'grandes' && S.filtroCats.size ? S.filtroCats : null);
  pintarLeyenda(segmentos, soltar);
}

function pintarLeyenda(segmentos, soltar) {
  const items = segmentos.map((s) => {
    const li = document.createElement('li');
    const filtrable = !['resto', 'libre', 'papelera'].includes(s.cat);
    const caja = document.createElement(filtrable ? 'button' : 'span');
    caja.className = filtrable ? '' : 'fija';
    caja.dataset.cat = s.cat;
    if (filtrable) {
      caja.type = 'button';
      caja.setAttribute('aria-pressed', S.vista === 'grandes' && S.filtroCats.has(s.cat)); // el filtro solo aplica en Grandes
      caja.title = `Ver solo ${s.nombre.toLowerCase()} en Grandes`;
      caja.addEventListener('click', () => alternarFiltro(s.cat));
    }
    const muestra = Object.assign(document.createElement('i'), { className: 'muestra' });
    const tam = Object.assign(document.createElement('span'), { className: 'tam', textContent: tamano(s.bytes) });
    caja.append(muestra, Object.assign(document.createElement('span'), { className: 'nombre-cat', textContent: s.nombre }), tam);
    li.append(caja);
    return li;
  });
  const totalSoltar = Object.values(soltar).reduce((a, b) => a + b, 0);
  if (totalSoltar > 0) {
    const li = document.createElement('li');
    const caja = Object.assign(document.createElement('span'), { className: 'fija soltar-item' });
    caja.append(Object.assign(document.createElement('i'), { className: 'muestra soltar-muestra' }), 'A soltar',
      Object.assign(document.createElement('span'), { className: 'tam', textContent: tamano(totalSoltar) }));
    li.append(caja);
    items.push(li);
  }
  el.leyenda.replaceChildren(...items);
}

function alternarFiltro(cat) {
  S.filtroCats.has(cat) ? S.filtroCats.delete(cat) : S.filtroCats.add(cat);
  S.limite = 400;
  if (S.vista !== 'grandes') return cambiarVista('grandes');
  pintarRejilla();
  cargarVista();
}

// Bucle de estado: rápido mientras se analiza, lento cuando no (sirve también de "sigo aquí" para el servidor).

let ultimaRecarga = 0;
let temporizador;
function latirYa() { clearTimeout(temporizador); latir(); }
async function latir() {
  clearTimeout(temporizador);
  try {
    const anterior = S.estado?.estado;
    S.estado = await api.estado();
    pintarEstado();
    const escaneando = S.estado.estado === 'escaneando';
    const termino = anterior === 'escaneando' && !escaneando;
    if (termino || S.estado.version !== S.version || (escaneando && Date.now() - ultimaRecarga > 1500 && S.vista === 'grandes')) {
      S.version = S.estado.version;
      ultimaRecarga = Date.now();
      cargarVista({ conservarFoco: true });
      if (termino) cargarCuentas();
    }
    temporizador = setTimeout(latir, escaneando ? 400 : 4000);
  } catch (err) {
    el.estado.textContent = `Sin conexión con Poda: ${err.message}. ¿Se cerró la app?`;
    el.latido.hidden = true;
    temporizador = setTimeout(latir, 5000);
  }
}

// Pestañas ----------------------------------------------------------------------------------------------------

const pestanas = [...document.querySelectorAll('[role="tab"]')];
pestanas.forEach((t) => t.addEventListener('click', () => cambiarVista(t.dataset.vista)));

function cambiarVista(vista) {
  S.vista = vista;
  S.foco = 0;
  S.limite = 400;
  for (const t of pestanas) {
    const activa = t.dataset.vista === vista;
    t.setAttribute('aria-selected', activa);
    t.tabIndex = activa ? 0 : -1;
  }
  $('#panel').setAttribute('aria-labelledby', `tab-${vista}`);
  // El pie solo enseña los atajos que hacen algo en esta pestaña.
  const intro = { carpetas: 'entrar', limpieza: '', apps: 'abrir' }[vista] ?? 'mostrar';
  $('[data-atajo-intro]').lastChild.textContent = intro;
  $('[data-atajo-intro]').hidden = !intro;
  const visibles = { marcar: vista !== 'apps', soltar: vista !== 'apps', filtrar: vista === 'grandes', agrupar: vista === 'grandes' };
  for (const [atajo, ver] of Object.entries(visibles)) $(`[data-atajo="${atajo}"]`).hidden = !ver;
  pintarRejilla();
  pintarAccion();
  cargarVista();
}

async function cargarCuentas() {
  const poner = (vista, texto) => { $(`[data-cuenta="${vista}"]`).textContent = texto; };
  try {
    const [g, p] = await Promise.all([api.grandes({ limite: 1 }), api.proyectos()]);
    poner('grandes', numero(g.total));
    const sumaP = (p.elementos || []).reduce((s, x) => s + x.bytes, 0);
    poner('proyectos', sumaP ? tamano(sumaP) : '');
  } catch { /* las cuentas son un extra: si fallan, la pestaña sigue funcionando */ }
}

// Carga y pintado de cada vista ---------------------------------------------------------------------------------

let peticion = 0;
async function cargarVista({ conservarFoco = false } = {}) {
  const id = ++peticion;
  const vista = S.vista;
  try {
    const datos = await CARGAR[vista]();
    if (id !== peticion || vista !== S.vista) return; // llegó tarde: el usuario ya cambió de vista
    S.datos[vista] = datos;
    PINTAR[vista](datos);
    if (!conservarFoco) el.marco.scrollTop = 0;
    pintarFoco(false);
  } catch (err) {
    mostrarVacio('Algo ha fallado', err.message);
  }
}

const CARGAR = {
  grandes: () => api.grandes({ cat: [...S.filtroCats].join(','), q: S.texto, orden: S.orden, limite: S.limite }),
  carpetas: () => api.carpeta(S.ruta),
  limpieza: () => api.limpieza(),
  proyectos: () => api.proyectos(),
  duplicados: () => api.duplicados(),
  apps: () => api.apps(),
};

const PINTAR = {
  grandes(d) {
    herramientas(
      titulo('Archivos grandes'),
      nota(S.estado?.estado === 'escaneando' ? 'Aparecen según se encuentran' : `${numero(d.total)} de 1 MB o más · ${tamano(d.bytes_total)}`),
      ...(S.filtroCats.size ? [enlace('Quitar filtro', () => { S.filtroCats.clear(); pintarRejilla(); cargarVista(); })] : []),
      filtro(),
      selector([['tamano', 'Más pesados'], ['fecha', 'Más antiguos'], ['nombre', 'Por nombre']], S.orden, (v) => { S.orden = v; cargarVista(); }),
      interruptor('Agrupar', S.agrupar, alternarAgrupar),
    );
    const max = d.elementos[0]?.bytes || 1;
    const maxOrden = S.orden === 'tamano' ? max : Math.max(...d.elementos.map((a) => a.bytes), 1);
    if (S.agrupar) {
      // Agrupado: una cabecera por categoría, en el orden de la leyenda, con lo que suma lo que se ve.
      const items = [];
      for (const id of Object.keys(CATS)) {
        const grupo = d.elementos.filter((a) => a.cat === id);
        if (!grupo.length) continue;
        items.push({ grupo: CATS[id].nombre, nota: `${numero(grupo.length)} · ${tamano(grupo.reduce((s, a) => s + a.bytes, 0))}` });
        items.push(...grupo.map((a) => itemArchivo(a, maxOrden)));
      }
      pintarFilas(items);
    } else {
      pintarFilas(d.elementos.map((a) => itemArchivo(a, maxOrden)));
    }
    if (!d.elementos.length) {
      mostrarVacio(S.estado?.estado === 'escaneando' ? 'Buscando archivos grandes…' : 'Nada por aquí',
        S.texto || S.filtroCats.size ? 'Ningún archivo de 1 MB o más coincide con el filtro.' : 'No hay archivos de 1 MB o más en esta carpeta.');
    }
    botonMas(d.total > d.elementos.length ? `Ver más (${numero(d.total - d.elementos.length)} restantes)` : '');
  },

  carpetas(d) {
    if (d.pendiente) {
      herramientas(titulo('Carpetas'));
      pintarFilas([]);
      return mostrarVacio('Analizando…', 'El árbol de carpetas aparece cuando termina el análisis, con el tamaño real de cada una.');
    }
    S.ruta = d.ruta;
    const migas = document.createElement('nav');
    migas.className = 'migas';
    migas.setAttribute('aria-label', 'Ruta');
    d.migas.forEach((m, i) => {
      if (i) migas.append(icono('i-flecha'));
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: m.nombre });
      if (i === d.migas.length - 1) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', () => abrirCarpeta(m.ruta));
      migas.append(b);
    });
    herramientas(migas, nota(`${tamano(d.bytes)} · ${numero(d.archivos)} archivos`),
      ...(d.migas.length > 1 ? [Object.assign(enlace('Subir', subirCarpeta), { className: 'enlace empuja' })] : []));
    const max = d.hijos[0]?.bytes || 1;
    pintarFilas(d.hijos.map((h) => {
      if (h.tipo === 'archivo') return itemArchivo(h, max, true);
      if (h.tipo === 'resto') {
        return { clave: `resto:${d.ruta}`, nombre: h.nombre, ruta: 'Por debajo de 1 MB cada uno', icono: 'i-resto', bytes: h.bytes, p: h.bytes / max, marcable: false };
      }
      return {
        clave: h.ruta, nombre: h.nombre, ruta: `${numero(h.archivos)} archivos`, cat: h.cat, icono: 'i-carpeta',
        fecha: haceCuanto(h.mtime), bytes: h.bytes, p: h.bytes / max, marcable: true, abre: true,
        marca: { bytes: h.bytes, nombre: h.nombre, cat: h.cat },
      };
    }));
    if (!d.hijos.length) mostrarVacio('Carpeta vacía', 'Aquí no hay nada que ocupe espacio.');
  },

  limpieza(d) {
    const midiendo = d.estado !== 'listo';
    const suma = d.objetivos.reduce((s, o) => s + (o.admin ? 0 : o.bytes), 0) + (d.papelera?.bytes || 0);
    $('[data-cuenta="limpieza"]').textContent = midiendo ? '' : tamano(suma);
    herramientas(titulo('Limpieza'), nota('Temporales y cachés que los programas vuelven a crear. Se borran para siempre: en la Papelera seguirían ocupando.'));
    const items = [];
    if (d.papelera) {
      items.push({ grupo: 'Papelera de reciclaje', nota: `${numero(d.papelera.elementos)} elementos` });
      items.push({
        clave: 'papelera', nombre: 'Vaciar la Papelera', ruta: 'Lo que ya mandaste a la Papelera, de todas las unidades',
        icono: 'i-papelera', bytes: d.papelera.bytes, fecha: `${numero(d.papelera.elementos)} elementos`,
        marcable: d.papelera.bytes > 0, apagada: !d.papelera.bytes,
        etiqueta: 'no se recupera', etiquetaClase: 'atencion', marca: { bytes: d.papelera.bytes, nombre: 'Papelera de reciclaje', cat: 'resto' },
      });
    }
    let grupo = '';
    const orden = Object.keys(GRUPOS_LIMPIEZA);
    for (const o of [...d.objetivos].sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo) || b.bytes - a.bytes)) {
      if (o.grupo !== grupo) {
        grupo = o.grupo;
        items.push({ grupo: GRUPOS_LIMPIEZA[grupo] || grupo });
      }
      items.push({
        clave: o.id, nombre: o.nombre, ruta: o.detalle, icono: 'i-limpiar', bytes: o.bytes,
        fecha: midiendo ? 'midiendo…' : o.admin ? 'sin permiso' : `${numero(o.archivos)} archivos`,
        tamTexto: o.admin ? '—' : null, // no se pudo leer: no es lo mismo que 0 B
        marcable: !o.admin && o.bytes > 0, apagada: o.admin || !o.bytes,
        etiqueta: o.admin ? 'requiere administrador' : o.aviso, etiquetaClase: o.admin || o.aviso ? 'atencion' : '',
        etiquetaIcono: o.admin ? 'i-candado' : o.aviso ? 'i-aviso' : null,
        titulo: o.rutas.join('\n'),
        marca: { bytes: o.bytes, nombre: o.nombre, cat: o.grupo === 'sistema' && o.id !== 'temp' ? 'resto' : 'appdata' },
      });
    }
    const max = Math.max(...items.filter((i) => !i.grupo).map((i) => i.bytes), 1);
    items.forEach((i) => { if (!i.grupo) i.p = i.bytes / max; });
    pintarFilas(items);
    if (midiendo) {
      if (!d.objetivos.length) mostrarVacio('Midiendo cachés y temporales…', 'Se recorren las carpetas de caché de Windows, navegadores y herramientas de desarrollo.');
      setTimeout(() => { if (S.vista === 'limpieza') cargarVista({ conservarFoco: true }); }, 800);
    }
  },

  proyectos(d) {
    herramientas(titulo('Proyectos'), nota('Dependencias y compilados que se regeneran con un comando. Se borran para siempre.'),
      ...(d.ocultos ? [nota(`${numero(d.ocultos)} más pequeñas de 1 MB no se muestran`)] : []));
    if (d.pendiente) {
      pintarFilas([]);
      return mostrarVacio('Analizando…', 'Los node_modules, entornos de Python y carpetas de compilación aparecen al terminar el análisis.');
    }
    const max = d.elementos[0]?.bytes || 1;
    pintarFilas(d.elementos.map((r) => ({
      clave: r.ruta, nombre: r.proyecto, etiqueta: TIPOS_PROYECTO[r.tipo] || r.nombre, cat: 'dev', icono: 'i-dev',
      ruta: `${r.corta} · se recupera con ${r.como}`, fecha: `tocado ${haceCuanto(r.mtime)}`, bytes: r.bytes, p: r.bytes / max,
      marcable: true, mostrar: r.ruta, marca: { bytes: r.bytes, nombre: `${r.proyecto} · ${r.nombre}`, cat: 'dev' },
    })));
    if (!d.elementos.length) mostrarVacio('Ningún proyecto que adelgazar', 'No hay node_modules, entornos virtuales ni carpetas de compilación de 1 MB o más.');
  },

  apps(d) {
    const total = d.elementos.reduce((s, p) => s + p.bytes, 0);
    $('[data-cuenta="apps"]').textContent = total ? tamano(total) : '';
    const abrir = Object.assign(document.createElement('button'), { type: 'button', className: 'boton empuja' });
    abrir.append(icono('i-apps'), 'Abrir Aplicaciones instaladas');
    abrir.addEventListener('click', abrirDesinstalar);
    herramientas(titulo('Apps'), nota(`${numero(d.elementos.length)} programas instalados. Poda no los desinstala: abre la página de Windows que lo hace bien.`), abrir);
    const max = d.elementos[0]?.bytes || 1;
    pintarFilas(d.elementos.map((p, i) => ({
      clave: `app:${i}`, nombre: p.nombre, etiqueta: p.version ? `v${p.version}` : '', etiquetaClase: 'neutra', icono: 'i-apps', cat: 'apps',
      ruta: [p.editor, p.ubicacion].filter(Boolean).join(' · '), fecha: p.fecha ? `instalada ${haceCuanto(p.fecha)}` : '',
      bytes: p.bytes, tamTexto: p.bytes ? null : 'sin dato', p: p.bytes / max, marcable: false, desinstalar: true,
      titulo: p.medido ? 'Tamaño medido por Poda: el programa no lo declara' : '',
    })));
    if (d.estado !== 'listo') {
      if (!d.elementos.length) mostrarVacio('Leyendo programas instalados…', 'Del mismo registro que usa Windows en Aplicaciones instaladas.');
      setTimeout(() => { if (S.vista === 'apps') cargarVista({ conservarFoco: true }); }, 800);
    }
  },

  duplicados(d) {
    $('[data-cuenta="duplicados"]').textContent = d.estado === 'listo' && d.sobra ? tamano(d.sobra) : '';
    if (d.estado === 'sin buscar' || d.estado === 'cancelado') {
      herramientas(titulo('Duplicados'));
      pintarFilas([]);
      const listo = S.estado?.estado === 'listo';
      return mostrarVacio('Copias repetidas', `Compara los archivos de 1 MB o más: primero por tamaño y luego por una huella de su contenido, así que dos fotos con distinto nombre pero idénticas también salen. No se toca nada hasta que marques.`,
        boton(listo ? 'Buscar duplicados' : 'Espera a que termine el análisis', buscarDuplicados, !listo));
    }
    if (d.estado === 'buscando') {
      herramientas(titulo('Duplicados'), nota(`Comparando · ${d.fase}`));
      pintarFilas([]);
      const barra = Object.assign(document.createElement('div'), { className: 'progreso' });
      const relleno = document.createElement('i');
      relleno.style.setProperty('--p', d.por_leer ? d.leidos / d.por_leer : 0);
      barra.append(relleno);
      mostrarVacio('Buscando copias…', `${tamano(d.leidos)} leídos de ${tamano(d.por_leer)}`, barra);
      setTimeout(() => { if (S.vista === 'duplicados') cargarVista(); }, 500);
      return;
    }
    herramientas(titulo('Duplicados'), nota(`${numero(d.grupos.length)} grupos · sobran ${tamano(d.sobra)}`),
      Object.assign(enlace('Buscar otra vez', buscarDuplicados), { className: 'enlace empuja' }));
    const items = [];
    for (const g of d.grupos) {
      const clave = g.archivos.map((a) => a.ruta).join('|');
      items.push({ grupo: `${g.archivos.length} copias`, nota: `de ${tamano(g.bytes)} · sobran ${tamano(g.sobra)}` });
      g.archivos.forEach((a, i) => {
        const item = itemArchivo(a, g.bytes);
        if (i === 0) Object.assign(item, { etiqueta: 'la más antigua', etiquetaClase: 'neutra' });
        items.push(item);
        // La primera vez que se ve un grupo, se marcan todas menos la más antigua.
        if (i > 0 && !S.duplicadosVistos.has(clave)) S.marcas.papelera.set(a.ruta, item.marca);
      });
      S.duplicadosVistos.add(clave);
    }
    pintarFilas(items);
    pintarAccion();
    pintarRejilla();
    if (!d.grupos.length) mostrarVacio('Sin copias', 'No hay archivos repetidos de 1 MB o más. Bien.');
  },
};

function itemArchivo(a, max, enCarpeta = false) {
  return {
    clave: a.ruta, nombre: a.nombre, etiqueta: CATS[a.cat]?.nombre, etiquetaClase: 'de-categoria', cat: a.cat, icono: `i-${a.cat}`,
    ruta: enCarpeta ? '' : a.corta, fecha: haceCuanto(a.mtime), bytes: a.bytes, p: a.bytes / max,
    marcable: true, mostrar: a.ruta, marca: { bytes: a.bytes, nombre: a.nombre, cat: a.cat },
  };
}

// Piezas de la barra de herramientas -----------------------------------------------------------------------------

function herramientas(...hijos) { el.herramientas.replaceChildren(...hijos); }
function titulo(t) { return Object.assign(document.createElement('h2'), { className: 'titulo', textContent: t }); }
function nota(t) { return Object.assign(document.createElement('span'), { className: 'nota', textContent: t }); }
function icono(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}
function enlace(texto, accion) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'enlace', textContent: texto });
  b.addEventListener('click', accion);
  return b;
}
function boton(texto, accion, desactivado = false) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'boton boton-primario', textContent: texto, disabled: desactivado });
  b.addEventListener('click', accion);
  return b;
}

let campoFiltro = null;
let esperaFiltro;
function filtro() {
  if (!campoFiltro) {
    const caja = Object.assign(document.createElement('label'), { className: 'filtro empuja' });
    caja.append(Object.assign(document.createElement('kbd'), { textContent: '/' }));
    campoFiltro = Object.assign(document.createElement('input'), { type: 'search', placeholder: 'filtrar por nombre o ruta', spellcheck: false });
    campoFiltro.setAttribute('aria-label', 'Filtrar por nombre o ruta');
    campoFiltro.addEventListener('input', () => {
      clearTimeout(esperaFiltro);
      esperaFiltro = setTimeout(() => { S.texto = campoFiltro.value.trim(); S.limite = 400; cargarVista(); }, 180);
    });
    caja.append(campoFiltro);
    campoFiltro.caja = caja;
  }
  return campoFiltro.caja;
}

function interruptor(texto, activo, accion) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'boton interruptor' });
  b.setAttribute('aria-pressed', activo);
  b.append(texto, Object.assign(document.createElement('kbd'), { textContent: 'g' }));
  b.addEventListener('click', accion);
  return b;
}

function alternarAgrupar() {
  S.agrupar = !S.agrupar;
  if (S.vista === 'grandes' && S.datos.grandes) PINTAR.grandes(S.datos.grandes);
  pintarFoco(false);
}

function selector(opciones, valor, alCambiar) {
  const s = Object.assign(document.createElement('select'), { className: 'selector' });
  s.setAttribute('aria-label', 'Orden');
  for (const [v, t] of opciones) s.append(new Option(t, v, false, v === valor));
  s.addEventListener('change', () => alCambiar(s.value));
  return s;
}

function mostrarVacio(titular, texto, ...extra) {
  const h = Object.assign(document.createElement('h2'), { textContent: titular });
  const p = Object.assign(document.createElement('p'), { textContent: texto });
  el.vacio.replaceChildren(h, p, ...extra);
  el.vacio.hidden = false;
}

function botonMas(texto) {
  el.mas.textContent = texto;
  el.mas.hidden = !texto;
}
el.mas.addEventListener('click', () => { S.limite += 400; cargarVista({ conservarFoco: true }); });

// Filas ----------------------------------------------------------------------------------------------------------

function pintarFilas(items) {
  el.vacio.hidden = true;
  botonMas('');
  const conjunto = S.marcas[MARCAS_DE[S.vista]];
  S.items = [];
  const nodos = items.map((it) => {
    if (it.grupo) {
      const li = Object.assign(document.createElement('li'), { className: 'grupo' });
      li.setAttribute('role', 'presentation');
      li.append(Object.assign(document.createElement('b'), { textContent: it.grupo }));
      if (it.nota) li.append(nota(it.nota));
      return li;
    }
    const li = el.plantilla.content.firstElementChild.cloneNode(true);
    const indice = S.items.push(it) - 1;
    li.dataset.indice = indice;
    li.dataset.fila = `${S.vista}|${it.clave ?? it.ruta ?? it.nombre}`;
    li.tabIndex = -1;
    if (it.cat) li.dataset.cat = it.cat;
    li.classList.toggle('abre', !!it.abre);
    li.classList.toggle('apagada', !!it.apagada);
    li.querySelector('use').setAttribute('href', `#${it.icono || 'i-otros'}`);
    li.querySelector('.nombre').textContent = it.nombre;
    if (it.titulo) li.title = it.titulo;
    const etiqueta = li.querySelector('.etiqueta');
    if (it.etiqueta) {
      if (it.etiquetaIcono) etiqueta.append(icono(it.etiquetaIcono));
      etiqueta.append(it.etiqueta);
      if (it.etiquetaClase) etiqueta.classList.add(it.etiquetaClase);
    }
    li.querySelector('.fila-ruta').textContent = it.ruta || '';
    li.querySelector('.fila-fecha').textContent = it.fecha || '';
    li.querySelector('.fila-tam').textContent = it.tamTexto || tamano(it.bytes);
    li.querySelector('.medida').style.setProperty('--p', Math.max(it.p || 0, 0.004));
    const casilla = li.querySelector('.marca');
    if (it.marcable) {
      casilla.checked = conjunto.has(it.clave);
      casilla.setAttribute('aria-label', `Marcar ${it.nombre}`);
      li.classList.toggle('marcada', casilla.checked);
    } else {
      casilla.disabled = true;
      casilla.classList.add('invisible');
      casilla.setAttribute('aria-hidden', 'true');
    }
    return li;
  });
  repintarFilas(el.lista, () => el.lista.replaceChildren(...nodos));
  S.foco = Math.min(S.foco, Math.max(0, S.items.length - 1));
}

function filaDe(indice) { return el.lista.querySelector(`.fila[data-indice="${indice}"]`); }

function pintarFoco(enfocar = true) {
  el.lista.querySelectorAll('.fila.activa').forEach((f) => { f.classList.remove('activa'); f.tabIndex = -1; });
  const fila = filaDe(S.foco);
  if (!fila) return;
  fila.classList.add('activa');
  fila.tabIndex = 0;
  if (enfocar) {
    fila.focus({ preventScroll: true });
    fila.scrollIntoView({ block: 'nearest' });
  }
}

function alternarMarca(indice) {
  const it = S.items[indice];
  if (!it?.marcable) return;
  const conjunto = S.marcas[MARCAS_DE[S.vista]];
  conjunto.has(it.clave) ? conjunto.delete(it.clave) : conjunto.set(it.clave, it.marca);
  const fila = filaDe(indice);
  const marcada = conjunto.has(it.clave);
  fila.classList.toggle('marcada', marcada);
  fila.querySelector('.marca').checked = marcada;
  pintarAccion();
  pintarRejilla();
}

el.lista.addEventListener('click', (e) => {
  const fila = e.target.closest('.fila');
  if (!fila) return;
  S.foco = Number(fila.dataset.indice);
  pintarFoco(false); // con el ratón la fila ya está a la vista: no desplazar
  fila.focus({ preventScroll: true });
  if (e.target.classList.contains('marca')) {
    // Sin preventDefault: en una casilla, cancelar el clic deshace el cambio de estado después de este código.
    return alternarMarca(S.foco);
  }
  if (S.items[S.foco]?.abre) abrirCarpeta(S.items[S.foco].clave);
});
el.lista.addEventListener('dblclick', (e) => {
  if (e.target.closest('.fila') && !e.target.classList.contains('marca')) intro();
});

// Carpetas ------------------------------------------------------------------------------------------------------

function abrirCarpeta(ruta) {
  S.ruta = ruta;
  S.foco = 0;
  cargarVista();
}
function subirCarpeta() {
  const migas = S.datos.carpetas?.migas;
  if (migas && migas.length > 1) {
    const actual = S.ruta;
    S.ruta = migas[migas.length - 2].ruta;
    cargarVista().then(() => {
      const i = S.items.findIndex((it) => it.clave === actual);
      if (i >= 0) { S.foco = i; pintarFoco(); }
    });
  }
}

async function intro() {
  const it = S.items[S.foco];
  if (!it) return;
  if (it.abre) return abrirCarpeta(it.clave);
  if (it.desinstalar) return abrirDesinstalar();
  if (it.mostrar) {
    try {
      await api.mostrar(it.mostrar);
      if (api.modo === 'demo') avisar('En la app de escritorio, esto abre el Explorador con el archivo seleccionado.');
    } catch (err) {
      avisar(`No se pudo abrir: ${err.message}`);
    }
  }
}

async function abrirDesinstalar() {
  try {
    await api.desinstalar();
    avisar(api.modo === 'demo'
      ? 'En la app de escritorio, esto abre Configuración de Windows › Aplicaciones instaladas.'
      : 'Abierto Configuración › Aplicaciones instaladas. Desinstala desde ahí y vuelve a analizar.');
  } catch (err) {
    avisar(`No se pudo abrir: ${err.message}`);
  }
}

async function buscarDuplicados() {
  try {
    await api.buscarDuplicados();
    S.duplicadosVistos.clear();
    cargarVista();
  } catch (err) {
    avisar(err.message);
  }
}

// Acción sobre lo marcado ---------------------------------------------------------------------------------------

const TEXTOS = {
  papelera: { boton: 'Mandar a la papelera', nota: 'se pueden recuperar desde la Papelera', titulo: (n) => `¿Mandar ${n} a la Papelera?`,
    aviso: 'Podrás recuperarlos desde la Papelera de reciclaje. El espacio se libera de verdad al vaciarla (pestaña Limpieza).' },
  borrar: { boton: 'Borrar', nota: 'se borran para siempre y se regeneran con su comando', titulo: (n) => `¿Borrar ${n} para siempre?`,
    aviso: 'No van a la Papelera. Cada proyecto las recupera con su comando (npm install, pip install…).' },
  limpiar: { boton: 'Limpiar', nota: 'se borra para siempre', titulo: (n) => `¿Limpiar ${n}?`,
    aviso: 'Se borra para siempre. Lo que esté en uso se salta sin problema; cierra los navegadores antes para liberar más.' },
};

function pintarAccion() {
  const tipo = MARCAS_DE[S.vista];
  const conjunto = S.marcas[tipo];
  const hay = conjunto.size > 0;
  el.accion.hidden = !hay;
  el.atajos.hidden = hay;
  if (!hay) return;
  const total = [...conjunto.values()].reduce((s, m) => s + m.bytes, 0);
  el.accionCuenta.textContent = `${numero(conjunto.size)} ${conjunto.size === 1 ? 'marcado' : 'marcados'} · ${tamano(total)}`;
  el.accionNota.textContent = TEXTOS[tipo].nota;
  el.soltar.replaceChildren(`${TEXTOS[tipo].boton} `, Object.assign(document.createElement('kbd'), { textContent: 'supr' }));
}

function desmarcar() {
  S.marcas[MARCAS_DE[S.vista]].clear();
  el.lista.querySelectorAll('.fila.marcada').forEach((f) => { f.classList.remove('marcada'); f.querySelector('.marca').checked = false; });
  pintarAccion();
  pintarRejilla();
}
$('[data-desmarcar]').addEventListener('click', desmarcar);
el.soltar.addEventListener('click', confirmarSoltar);

function confirmarSoltar() {
  const tipo = MARCAS_DE[S.vista];
  const conjunto = S.marcas[tipo];
  if (!conjunto.size || el.confirmar.open) return;
  const total = [...conjunto.values()].reduce((s, m) => s + m.bytes, 0);
  const n = conjunto.size === 1 ? `1 elemento (${tamano(total)})` : `${numero(conjunto.size)} elementos (${tamano(total)})`;
  $('[data-confirmar-titulo]').textContent = TEXTOS[tipo].titulo(n);
  const filas = [...conjunto.values()].sort((a, b) => b.bytes - a.bytes);
  const lista = filas.slice(0, 8).map((m) => {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('span'), { textContent: m.nombre }), Object.assign(document.createElement('span'), { textContent: tamano(m.bytes) }));
    return li;
  });
  if (filas.length > 8) lista.push(Object.assign(document.createElement('li'), { textContent: `y ${numero(filas.length - 8)} más` }));
  $('[data-confirmar-lista]').replaceChildren(...lista);
  $('[data-confirmar-nota]').replaceChildren(icono('i-aviso'), Object.assign(document.createElement('span'), { textContent: TEXTOS[tipo].aviso }));
  $('[data-confirmar-si]').textContent = tipo === 'papelera' ? 'Mandar a la papelera' : tipo === 'borrar' ? 'Borrar para siempre' : 'Limpiar';
  el.confirmar.returnValue = '';
  el.confirmar.showModal();
}

el.confirmar.addEventListener('close', async () => {
  if (el.confirmar.returnValue !== 'si') return;
  const tipo = MARCAS_DE[S.vista];
  const conjunto = S.marcas[tipo];
  const claves = [...conjunto.keys()];
  el.soltar.disabled = true;
  try {
    let r;
    if (tipo === 'papelera') {
      r = await api.papelera(claves);
      r.movidas.forEach((k) => conjunto.delete(k));
    } else if (tipo === 'borrar') {
      r = await api.borrar(claves);
      r.borradas.forEach((k) => conjunto.delete(k));
    } else {
      r = await api.limpiar(claves.filter((k) => k !== 'papelera'), claves.includes('papelera'));
      r.rechazadas = (r.resultados || []).filter((x) => x.en_uso > 0).map((x) => ({ ruta: x.id, motivo: `${numero(x.en_uso)} archivos en uso se quedaron` }));
      conjunto.clear();
    }
    const fallos = r.rechazadas || [];
    const b = Object.assign(document.createElement('b'), { textContent: `Liberados ${tamano(r.liberado)}.` });
    const extra = fallos.length ? ` ${fallos.length === 1 ? 'Uno' : numero(fallos.length)} no se pudo: ${fallos[0].motivo}.` : '';
    avisar(b, extra);
    S.estado = await api.estado();
    S.version = S.estado.version;
    pintarEstado(true); // espacio liberado: las celdas cambian en cascada
    cargarVista({ conservarFoco: true });
    cargarCuentas();
  } catch (err) {
    avisar(`No se pudo completar: ${err.message}`);
  } finally {
    el.soltar.disabled = false;
    pintarAccion();
    pintarRejilla();
  }
});

let esperaAviso;
function avisar(...contenido) {
  el.aviso.replaceChildren(...contenido);
  el.aviso.hidden = false;
  clearTimeout(esperaAviso);
  esperaAviso = setTimeout(() => { el.aviso.hidden = true; }, 6000);
}

// Elegir qué analizar -----------------------------------------------------------------------------------------------

$('[data-cambiar]').addEventListener('click', async () => {
  const datos = await api.unidades();
  const opciones = [{ nombre: 'Tu carpeta personal', ruta: datos.home }]
    .concat(datos.accesos.map((a) => ({ nombre: NOMBRES_ACCESO[a.nombre] || a.nombre, ruta: a.ruta })))
    .concat(datos.unidades.map((u) => ({ nombre: `Unidad ${u.replace(/\\$/, '')}`, ruta: u, nota: 'tarda más' })));
  $('[data-accesos]').replaceChildren(...opciones.map((o) => {
    const li = document.createElement('li');
    const b = Object.assign(document.createElement('button'), { type: 'button' });
    b.append(icono('i-carpeta'), o.nombre, Object.assign(document.createElement('small'), { textContent: o.nota || o.ruta }));
    b.addEventListener('click', () => { el.dialogoCarpeta.close(); analizar(o.ruta); });
    li.append(b);
    return li;
  }));
  $('[data-ruta-libre]').value = '';
  el.dialogoCarpeta.showModal();
});

$('[data-form-carpeta]').addEventListener('submit', (e) => {
  const ruta = $('[data-ruta-libre]').value.trim();
  if (e.submitter?.value === 'si' && ruta) analizar(ruta);
});

el.reanalizar.addEventListener('click', () => analizar(S.estado.raiz));

async function analizar(ruta) {
  try {
    S.estado = await api.escanear(ruta);
    for (const m of Object.values(S.marcas)) m.clear();
    S.ruta = null;
    S.duplicadosVistos.clear();
    document.querySelectorAll('[data-cuenta]').forEach((c) => { c.textContent = ''; });
    pintarEstado();
    pintarAccion();
    cargarVista();
    latirYa();
  } catch (err) {
    avisar(err.message);
  }
}

// Teclado --------------------------------------------------------------------------------------------------------

$('[data-ayuda]').addEventListener('click', () => el.ayuda.showModal());

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const escribiendo = e.target.matches('input, select, textarea');
  if (escribiendo) {
    if (e.key === 'Escape' || e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      e.target.blur();
      pintarFoco();
    }
    return;
  }
  if (e.altKey || e.metaKey) return;
  if (e.ctrlKey) {
    if (e.key.toLowerCase() === 'a') {
      e.preventDefault();
      const conjunto = S.marcas[MARCAS_DE[S.vista]];
      S.items.filter((it) => it.marcable).forEach((it) => conjunto.set(it.clave, it.marca));
      PINTAR[S.vista](S.datos[S.vista]);
      pintarFoco(false);
      pintarAccion();
      pintarRejilla();
    }
    return;
  }
  const mover = (d) => { e.preventDefault(); S.foco = Math.max(0, Math.min(S.items.length - 1, S.foco + d)); pintarFoco(); };
  switch (e.key) {
    case '1': case '2': case '3': case '4': case '5': case '6':
      cambiarVista(VISTAS[Number(e.key) - 1]);
      break;
    case 'ArrowDown': case 'j': mover(1); break;
    case 'ArrowUp': case 'k': mover(-1); break;
    case 'PageDown': mover(12); break;
    case 'PageUp': mover(-12); break;
    case 'Home': mover(-S.items.length); break;
    case 'End': mover(S.items.length); break;
    case ' ':
      if (e.target.closest('button') && !e.target.closest('.fila')) return;
      e.preventDefault();
      alternarMarca(S.foco);
      break;
    case 'Enter':
      if (e.target.closest('button, a') && !e.target.closest('.fila')) return;
      e.preventDefault();
      intro();
      break;
    case 'Backspace': case 'ArrowLeft':
      if (S.vista === 'carpetas') { e.preventDefault(); subirCarpeta(); }
      break;
    case 'ArrowRight':
      if (S.vista === 'carpetas' && S.items[S.foco]?.abre) { e.preventDefault(); intro(); }
      break;
    case 'Delete':
      e.preventDefault();
      confirmarSoltar();
      break;
    case '/':
      if (S.vista === 'grandes') { e.preventDefault(); filtro().querySelector('input').focus(); }
      break;
    case 'g':
      if (S.vista === 'grandes') alternarAgrupar();
      break;
    case '?':
      el.ayuda.showModal();
      break;
    case 'Escape':
      desmarcar();
      break;
    default:
  }
});

// Arranque --------------------------------------------------------------------------------------------------------

if (api.modo === 'demo') {
  const aviso = $('[data-demo]');
  aviso.hidden = false;
  const url = document.querySelector('meta[name="poda-descarga"]').content;
  const enlaceDescarga = $('[data-descarga]');
  if (url) enlaceDescarga.href = url; else $('[data-descarga-caja]').hidden = true;
  document.body.classList.add('demo');
}
cambiarVista('grandes');
mirar($('.pestanas'));
latir();

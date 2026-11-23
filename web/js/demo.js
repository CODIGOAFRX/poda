// Demostración para el portfolio: un portátil inventado (y casi lleno) con la misma API que la app de escritorio.
// Todo vive en memoria: "borrar" solo cambia estos datos. Los nombres y tamaños son ficticios.

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;
const HOME = 'C:\\Users\\ana';
const AHORA = Date.now() / 1000;
const DIA = 86400;
const DURACION_ESCANEO = 3.2; // segundos que tarda el escaneo simulado

const CATEGORIAS = [
  ['video', 'Vídeo y audio', '#8b5cf6'], ['dev', 'Desarrollo', '#16a34a'], ['imagen', 'Imágenes', '#ec4899'],
  ['appdata', 'Datos de apps', '#3b82f6'], ['ia', 'Modelos IA', '#ea580c'], ['docs', 'Documentos', '#0d9488'],
  ['apps', 'Instaladores', '#b98900'], ['otros', 'Otros', '#6b655e'],
].map(([id, nombre, color]) => ({ id, nombre, color }));

const DISCO_TOTAL = 476.9 * GiB;
const FUERA_DEL_ANALISIS = 131 * GiB; // Windows, Program Files...

// Generador pseudoaleatorio con semilla: la demo sale igual en cada visita.
function semilla(n) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = semilla(20261123);
const entre = (a, b) => a + azar() * (b - a);

function construir() {
  const archivos = []; // { ruta, nombre, bytes, mtime, cat, dup? }
  const pequenos = []; // bloques de archivos pequeños: { carpeta, bytes, archivos, cat }
  const regenerables = []; // { ruta, tipo, como }

  const archivo = (carpeta, nombre, bytes, dias, cat, dup) =>
    archivos.push({ ruta: `${HOME}\\${carpeta}\\${nombre}`, nombre, bytes: Math.round(bytes), mtime: AHORA - dias * DIA, cat, dup });
  const bloque = (carpeta, bytes, n, cat) => pequenos.push({ carpeta: `${HOME}\\${carpeta}`, bytes: Math.round(bytes), archivos: n, cat });

  // Vídeo y audio
  for (let i = 1; i <= 12; i++) archivo('Videos\\Grabaciones de pantalla', `clase-programacion-${String(i).padStart(2, '0')}.mp4`, entre(1.2, 3.8) * GiB, 4 + i * 6, 'video');
  for (let i = 1; i <= 6; i++) archivo('Videos\\OBS', `directo-2026-0${i}-1${i}.mkv`, entre(5.5, 9) * GiB, 30 + i * 25, 'video');
  archivo('Desktop\\edicion', 'corto-final-v3.mp4', 8.4 * GiB, 12, 'video', 'corto');
  archivo('Downloads', 'corto-final-v3 (1).mp4', 8.4 * GiB, 11, 'video', 'corto');
  archivo('Desktop\\edicion', 'corto-final.prproj', 640 * MiB, 12, 'video');
  archivo('Videos\\Cursos', 'curso-java-completo.mp4', 3.2 * GiB, 210, 'video', 'java');
  archivo('Downloads', 'curso-java-completo.mp4', 3.2 * GiB, 214, 'video', 'java');
  for (let i = 1; i <= 40; i++) archivo('Music\\Vinilos digitalizados', `cara-${i % 2 ? 'a' : 'b'}-${String(i).padStart(2, '0')}.flac`, entre(25, 48) * MiB, 400, 'video');

  // Imágenes
  for (let i = 0; i < 220; i++) {
    const nombre = `IMG_2026${String(1000 + i * 7).slice(-4)}.jpg`;
    const bytes = entre(2.2, 6.5) * MiB;
    archivo('Pictures\\Camera Roll', nombre, bytes, 20 + i, 'imagen', i % 9 === 0 ? `foto${i}` : undefined);
    if (i % 9 === 0) archivo('Downloads\\fotos-whatsapp', nombre.replace('.jpg', ' (1).jpg'), bytes, 18 + i, 'imagen', `foto${i}`);
  }
  for (let i = 0; i < 180; i++) archivo('Pictures\\Lisboa 2025', `DSC_${4200 + i}.NEF`, entre(22, 31) * MiB, 380, 'imagen');
  archivo('Desktop\\diseño', 'cartel-festival.psd', 1.3 * GiB, 64, 'imagen');
  archivo('Desktop\\diseño', 'portfolio-maqueta.psd', 860 * MiB, 120, 'imagen');
  bloque('Pictures\\Capturas de pantalla', 1.9 * GiB, 2300, 'imagen');

  // Desarrollo: proyectos con dependencias que se regeneran
  const proyectos = [
    ['tienda-react', 'node_modules', 'npm', 'npm install', 1.4, 40],
    ['api-reservas', 'node_modules', 'npm', 'npm install', 0.62, 95],
    ['portfolio', 'node_modules', 'npm', 'npm install', 0.48, 3],
    ['bot-discord', 'node_modules', 'npm', 'npm install', 0.31, 260],
    ['scraper-precios', '.venv', 'python', 'pip install -r requirements.txt', 1.1, 150],
    ['tfg-android', '.gradle', 'gradle', 'gradle build', 0.9, 70],
    ['juego-rust', 'target', 'rust', 'cargo build', 2.6, 330],
    ['blog-next', '.next', 'next', 'npm run build', 0.42, 45],
  ];
  for (const [p, carpeta, tipo, como, gb, dias] of proyectos) {
    bloque(`Desktop\\proyectos\\${p}\\${carpeta}`, gb * GiB, Math.round(gb * 30000), 'dev');
    bloque(`Desktop\\proyectos\\${p}`, entre(4, 40) * MiB, 120, 'dev');
    bloque(`Desktop\\proyectos\\${p}\\.git`, entre(20, 300) * MiB, 900, 'dev');
    regenerables.push({ ruta: `${HOME}\\Desktop\\proyectos\\${p}\\${carpeta}`, tipo, como, mtime: AHORA - dias * DIA });
  }
  archivo('.android\\avd\\Pixel_8_API_35.avd', 'userdata-qemu.img.qcow2', 6.1 * GiB, 70, 'dev');
  archivo('.android\\avd\\Pixel_8_API_35.avd', 'ram.img', 2 * GiB, 70, 'dev');
  bloque('.vscode\\extensions', 1.8 * GiB, 41000, 'dev');
  bloque('.gradle\\caches', 4.1 * GiB, 52000, 'dev');

  // Datos de apps
  archivo('AppData\\Local\\Docker\\wsl\\disk', 'docker_data.vhdx', 24.6 * GiB, 1, 'appdata');
  archivo('AppData\\Local\\Packages\\CanonicalGroupLimited.Ubuntu\\LocalState', 'ext4.vhdx', 11.2 * GiB, 9, 'appdata');
  bloque('AppData\\Local\\Android\\Sdk', 9.4 * GiB, 64000, 'appdata');
  bloque('AppData\\Local\\Google\\Chrome\\User Data', 4.3 * GiB, 38000, 'appdata');
  bloque('AppData\\Local\\Temp', 6.3 * GiB, 21000, 'appdata');
  bloque('AppData\\Roaming\\Code', 1.2 * GiB, 9000, 'appdata');
  bloque('AppData\\Roaming\\Spotify', 3.1 * GiB, 1400, 'appdata');
  bloque('AppData\\Local\\npm-cache', 3.4 * GiB, 60000, 'appdata');
  bloque('AppData\\Local\\Microsoft', 7.9 * GiB, 30000, 'appdata');

  // Modelos de IA
  archivo('.ollama\\models\\blobs', 'sha256-6a0746a1ec1a', 4.7 * GiB, 40, 'ia');
  archivo('.ollama\\models\\blobs', 'sha256-dde5aa3fc5ff', 8.1 * GiB, 18, 'ia');
  archivo('Downloads', 'llama-3.1-8b-instruct-Q4_K_M.gguf', 4.9 * GiB, 55, 'ia', 'llama');
  archivo('Documents\\modelos', 'llama-3.1-8b-instruct-Q4_K_M.gguf', 4.9 * GiB, 54, 'ia', 'llama');
  archivo('Documents\\stable-diffusion\\models', 'sd_xl_base_1.0.safetensors', 6.9 * GiB, 140, 'ia');

  // Documentos
  archivo('Documents\\Universidad\\TFG', 'memoria-final-DEFINITIVA.docx', 84 * MiB, 30, 'docs');
  archivo('Documents\\Universidad\\TFG', 'presentacion-defensa.pptx', 212 * MiB, 28, 'docs');
  for (let i = 1; i <= 14; i++) archivo('Documents\\Universidad\\Apuntes', `tema-${i}-escaneado.pdf`, entre(12, 60) * MiB, 300 + i, 'docs');
  bloque('Documents\\Universidad', 2.4 * GiB, 5200, 'docs');

  // Instaladores
  archivo('Downloads', 'Win11_24H2_Spanish_x64.iso', 5.8 * GiB, 190, 'apps');
  archivo('Downloads', 'android-studio-2025.2.1-windows.exe', 1.3 * GiB, 120, 'apps');
  archivo('Downloads', 'Docker Desktop Installer.exe', 610 * MiB, 30, 'apps');
  archivo('Downloads', 'OfficeSetup.img', 4.1 * GiB, 400, 'apps');
  archivo('Downloads', 'proyecto-clase-entrega.zip', 870 * MiB, 80, 'apps');
  archivo('Downloads', 'VSCodeUserSetup-x64.exe', 98 * MiB, 60, 'apps');

  // Otros
  bloque('Downloads', 3.2 * GiB, 900, 'otros');
  bloque('Desktop', 1.1 * GiB, 600, 'otros');
  bloque('OneDrive', 2.6 * GiB, 4300, 'otros');

  return { archivos, pequenos, regenerables };
}

const clave = (r) => r.toLowerCase();
const dentro = (ruta, carpeta) => clave(ruta).startsWith(`${clave(carpeta)}\\`);
const corta = (r) => (dentro(r, HOME) ? `~${r.slice(HOME.length)}` : r === HOME ? '~' : r);
const padre = (r) => r.slice(0, r.lastIndexOf('\\'));
const nombreDe = (r) => r.slice(r.lastIndexOf('\\') + 1);

export function apiDemo() {
  const datos = construir();
  let inicio = performance.now();
  let version = 0;
  let papelera = 2.7 * GiB;
  let liberadoLimpieza = 0;
  let duplicados = { estado: 'sin buscar' };
  const limpieza = [
    ['temp', 'Temporales de tu usuario', 'Archivos que dejan instaladores y programas al trabajar.', 'sistema', 6.1, 20500, ''],
    ['miniaturas', 'Miniaturas e iconos', 'Vistas previas del Explorador. Windows las vuelve a crear.', 'sistema', 0.38, 30, ''],
    ['errores', 'Informes de errores', 'Volcados de memoria e informes de cierres inesperados.', 'sistema', 1.1, 140, ''],
    ['sombreadores', 'Caché de gráficos', 'Sombreadores compilados de DirectX y de la tarjeta gráfica.', 'sistema', 0.52, 800, 'los juegos tardan un poco más en el primer arranque'],
    ['windows-update', 'Descargas de Windows Update', 'Actualizaciones ya instaladas.', 'sistema', 0, 0, '', true],
    ['chrome', 'Caché de Chrome', 'Copias de páginas e imágenes ya visitadas. Se vuelven a descargar.', 'navegadores', 2.1, 9800, 'cierra Chrome antes'],
    ['edge', 'Caché de Edge', 'Copias de páginas e imágenes ya visitadas. Se vuelven a descargar.', 'navegadores', 0.64, 3100, 'cierra Edge antes'],
    ['npm', 'Caché de npm', 'Paquetes descargados alguna vez. npm los baja de nuevo si hacen falta.', 'desarrollo', 3.4, 60000, ''],
    ['pip', 'Caché de pip y uv', 'Paquetes de Python descargados.', 'desarrollo', 1.2, 4100, ''],
    ['gradle', 'Caché de Gradle', 'Dependencias de proyectos Java y Android.', 'desarrollo', 4.1, 52000, 'la próxima compilación las vuelve a descargar'],
    ['vscode', 'Caché de VS Code', 'Caché, registros y extensiones descargadas.', 'apps', 0.9, 7000, 'cierra VS Code antes'],
    ['discord', 'Caché de Discord', 'Imágenes y vídeos de chats ya vistos.', 'apps', 0.45, 3000, 'cierra Discord antes'],
    ['spotify', 'Caché de Spotify', 'Canciones guardadas para no volver a bajarlas.', 'apps', 3.1, 1400, 'las descargas sin conexión se conservan'],
  ].map(([id, nombre, detalle, grupo, gb, archivos, aviso, admin]) =>
    ({ id, nombre, detalle, grupo, aviso, admin: !!admin, bytes: Math.round(gb * GiB), archivos, rutas: [] }));

  const progreso = () => Math.min(1, (performance.now() - inicio) / 1000 / DURACION_ESCANEO);
  const vivos = () => {
    const f = progreso();
    if (f >= 1) return datos.archivos;
    return datos.archivos.filter((_, i) => ((i * 7919) % datos.archivos.length) / datos.archivos.length < f);
  };
  const totales = () => {
    const porCat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, 0]));
    let bytes = 0;
    let n = 0;
    for (const a of datos.archivos) { porCat[a.cat] += a.bytes; bytes += a.bytes; n++; }
    for (const p of datos.pequenos) { porCat[p.cat] += p.bytes; bytes += p.bytes; n += p.archivos; }
    return { porCat, bytes, n };
  };
  const archivoJson = (a) => ({ ruta: a.ruta, corta: corta(padre(a.ruta)), nombre: a.nombre, bytes: a.bytes, mtime: a.mtime, cat: a.cat });
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  function quitar(ruta) {
    let liberado = 0;
    datos.archivos = datos.archivos.filter((a) => {
      const fuera = clave(a.ruta) === clave(ruta) || dentro(a.ruta, ruta);
      if (fuera) liberado += a.bytes;
      return !fuera;
    });
    datos.pequenos = datos.pequenos.filter((p) => {
      const fuera = clave(p.carpeta) === clave(ruta) || dentro(p.carpeta, ruta);
      if (fuera) liberado += p.bytes;
      return !fuera;
    });
    datos.regenerables = datos.regenerables.filter((r) => !(clave(r.ruta) === clave(ruta) || dentro(r.ruta, ruta)));
    version++;
    return liberado;
  }

  // Árbol de carpetas: se calcula al vuelo a partir de los archivos y bloques que quedan.
  function carpeta(ruta) {
    ruta = ruta || HOME;
    const hijos = new Map();
    let bytes = 0;
    let n = 0;
    const sumar = (rutaElemento, b, archivos, cat, mtime) => {
      bytes += b;
      n += archivos;
      const resto = rutaElemento.slice(ruta.length + 1);
      const corte = resto.indexOf('\\');
      if (corte < 0) return false;
      const hija = `${ruta}\\${resto.slice(0, corte)}`;
      const h = hijos.get(hija) || { tipo: 'carpeta', ruta: hija, nombre: nombreDe(hija), bytes: 0, archivos: 0, mtime: 0, porCat: {} };
      h.bytes += b;
      h.archivos += archivos;
      h.mtime = Math.max(h.mtime, mtime);
      h.porCat[cat] = (h.porCat[cat] || 0) + b;
      hijos.set(hija, h);
      return true;
    };
    const sueltos = [];
    let resto = 0;
    let restoN = 0;
    for (const a of datos.archivos) {
      if (!dentro(a.ruta, ruta)) continue;
      if (!sumar(a.ruta, a.bytes, 1, a.cat, a.mtime)) sueltos.push({ ...archivoJson(a), tipo: 'archivo' });
    }
    for (const p of datos.pequenos) {
      if (clave(p.carpeta) === clave(ruta)) { resto += p.bytes; restoN += p.archivos; bytes += p.bytes; n += p.archivos; continue; }
      if (dentro(p.carpeta, ruta)) sumar(`${p.carpeta}\\x`, p.bytes, p.archivos, p.cat, AHORA - 40 * DIA);
    }
    const lista = [...hijos.values()].map((h) => {
      const cat = Object.entries(h.porCat).sort((a, b) => b[1] - a[1])[0]?.[0];
      return { tipo: 'carpeta', ruta: h.ruta, nombre: h.nombre, bytes: h.bytes, archivos: h.archivos, mtime: h.mtime, cat };
    }).concat(sueltos);
    if (resto) lista.push({ tipo: 'resto', nombre: `${restoN} archivos pequeños`, bytes: resto, ruta: null });
    lista.sort((a, b) => b.bytes - a.bytes);
    const migas = [{ nombre: '~', ruta: HOME }];
    if (ruta !== HOME) {
      let acumulada = HOME;
      for (const parte of ruta.slice(HOME.length + 1).split('\\')) {
        acumulada += `\\${parte}`;
        migas.push({ nombre: parte, ruta: acumulada });
      }
    }
    return { ruta, corta: corta(ruta), bytes, archivos: n, migas, hijos: lista };
  }

  function tamanoRegenerable(r) {
    return datos.pequenos.filter((p) => clave(p.carpeta) === clave(r.ruta) || dentro(p.carpeta, r.ruta)).reduce((s, p) => s + p.bytes, 0);
  }

  return {
    modo: 'demo',

    async estado() {
      const f = progreso();
      const t = totales();
      const escaneando = f < 1;
      const usado = t.bytes + papelera + FUERA_DEL_ANALISIS - liberadoLimpieza;
      const muestra = vivos();
      return {
        modo: 'demo', raiz: HOME, raiz_corta: '~', estado: escaneando ? 'escaneando' : 'listo',
        archivos: Math.round(t.n * f), carpetas: Math.round(41250 * f), bytes: Math.round(t.bytes * f), nube: 0, errores: 0,
        actual: escaneando ? corta(padre(muestra[muestra.length - 1]?.ruta || HOME)) : '', duracion: Math.min(f, 1) * DURACION_ESCANEO,
        version, papelera,
        disco: { unidad: 'C:', total: DISCO_TOTAL, usado, libre: DISCO_TOTAL - usado },
        categorias: CATEGORIAS.map((c) => ({ ...c, bytes: Math.round(t.porCat[c.id] * f) })),
      };
    },

    async grandes({ cat = '', q = '', orden = 'tamano', limite = 400 }) {
      const cats = new Set(cat.split(',').filter(Boolean));
      let lista = [...vivos()].sort((a, b) => b.bytes - a.bytes);
      if (cats.size) lista = lista.filter((a) => cats.has(a.cat));
      if (q) lista = lista.filter((a) => a.ruta.toLowerCase().includes(q.toLowerCase()));
      if (orden === 'fecha') lista.sort((a, b) => a.mtime - b.mtime);
      if (orden === 'nombre') lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      return { total: lista.length, bytes_total: lista.reduce((s, a) => s + a.bytes, 0), elementos: lista.slice(0, Number(limite)).map(archivoJson) };
    },

    async carpeta(ruta) {
      if (progreso() < 1) return { pendiente: true };
      return carpeta(ruta);
    },

    async proyectos() {
      if (progreso() < 1) return { pendiente: true, elementos: [] };
      const elementos = datos.regenerables.map((r) => ({
        ruta: r.ruta, corta: corta(r.ruta), nombre: nombreDe(r.ruta), proyecto: nombreDe(padre(r.ruta)),
        tipo: r.tipo, como: r.como, bytes: tamanoRegenerable(r), archivos: 0, mtime: r.mtime,
      })).sort((a, b) => b.bytes - a.bytes);
      return { ocultos: 23, elementos };
    },

    async limpieza() {
      return { estado: 'listo', papelera: { bytes: papelera, elementos: papelera ? 143 : 0 }, objetivos: limpieza };
    },

    async limpiar(ids, vaciarPapelera) {
      await esperar(500);
      let liberado = 0;
      const resultados = [];
      for (const o of limpieza) {
        if (!ids.includes(o.id)) continue;
        // Como en la app real, algo queda en uso: el 4 % de los navegadores y temporales.
        const queda = ['chrome', 'edge', 'temp'].includes(o.id) ? Math.round(o.bytes * 0.04) : 0;
        liberado += o.bytes - queda;
        resultados.push({ id: o.id, liberado: o.bytes - queda, borrados: o.archivos, en_uso: queda ? 12 : 0 });
        o.bytes = queda;
        o.archivos = queda ? 12 : 0;
      }
      if (vaciarPapelera) {
        liberado += papelera;
        resultados.push({ id: 'papelera', liberado: papelera, borrados: 0, en_uso: 0 });
        papelera = 0;
      }
      liberadoLimpieza += liberado;
      version++;
      return { liberado, resultados };
    },

    async duplicados() {
      if (duplicados.estado !== 'buscando') return duplicados;
      const f = Math.min(1, (performance.now() - duplicados.inicio) / 2600);
      if (f < 1) return { ...duplicados, leidos: duplicados.por_leer * f, fase: f < 0.3 ? 'huella rápida' : 'huella completa' };
      const grupos = new Map();
      for (const a of datos.archivos) if (a.dup) grupos.set(a.dup, [...(grupos.get(a.dup) || []), a]);
      const lista = [...grupos.values()].filter((g) => g.length > 1).map((g) => {
        g.sort((a, b) => a.mtime - b.mtime);
        return { bytes: g[0].bytes, sobra: g[0].bytes * (g.length - 1), archivos: g.map(archivoJson) };
      }).sort((a, b) => b.sobra - a.sobra);
      duplicados = { estado: 'listo', fase: '', leidos: 0, por_leer: 0, grupos: lista, sobra: lista.reduce((s, g) => s + g.sobra, 0) };
      return duplicados;
    },

    async buscarDuplicados() {
      if (progreso() < 1) throw new Error('Espera a que termine el escaneo.');
      const por_leer = datos.archivos.filter((a) => a.dup).reduce((s, a) => s + a.bytes, 0);
      duplicados = { estado: 'buscando', fase: 'tamaños', leidos: 0, por_leer, grupos: [], inicio: performance.now() };
      return duplicados;
    },

    async papelera(rutas) {
      await esperar(350);
      const movidas = [];
      let liberado = 0;
      for (const r of rutas) {
        const b = quitar(r);
        if (b) { movidas.push(r); liberado += b; }
      }
      papelera += liberado; // como en Windows: sigue ocupando hasta vaciar la Papelera
      return { movidas, liberado, rechazadas: [] };
    },

    async borrar(rutas) {
      await esperar(500);
      let liberado = 0;
      for (const r of rutas) liberado += quitar(r);
      return { borradas: rutas, liberado, rechazadas: [] };
    },

    async mostrar() { return { ok: true }; },

    async apps() {
      const lista = [
        ['Adobe Premiere Pro 2025', 'Adobe Inc.', '25.1', 7.6, 240], ['Android Studio', 'Google LLC', '2025.2.1', 3.4, 120],
        ['Docker Desktop', 'Docker Inc.', '4.38.0', 3.1, 30], ['Microsoft Office Hogar y Estudiantes', 'Microsoft Corporation', '16.0', 2.9, 400],
        ['Steam', 'Valve Corporation', '2.10', 1.2, 600], ['Unity Hub', 'Unity Technologies', '3.10', 0.9, 300],
        ['Visual Studio Code', 'Microsoft Corporation', '1.96', 0.42, 60], ['Discord', 'Discord Inc.', '1.0.9', 0.39, 500],
        ['Spotify', 'Spotify AB', '1.2.53', 0.35, 450], ['OBS Studio', 'OBS Project', '31.0', 0.31, 200],
        ['Python 3.13', 'Python Software Foundation', '3.13.1', 0.21, 90], ['Node.js', 'Node.js Foundation', '24.14.0', 0.11, 45],
        ['Git', 'The Git Development Community', '2.47.0', 0.33, 210], ['7-Zip 24.09', 'Igor Pavlov', '24.09', 0.006, 700],
      ];
      return {
        estado: 'listo',
        elementos: lista.map(([nombre, editor, version, gb, dias]) => ({
          nombre, editor, version, bytes: Math.round(gb * GiB), fecha: AHORA - dias * DIA, ubicacion: '',
        })),
      };
    },

    async desinstalar() { return { ok: true }; },

    async escanear() {
      inicio = performance.now();
      return this.estado();
    },

    async unidades() {
      return {
        home: HOME, unidades: ['C:\\', 'D:\\'],
        accesos: ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Videos'].map((n) => ({ nombre: n, ruta: `${HOME}\\${n}` })),
      };
    },
  };
}

// Dos fuentes de datos con la misma forma:
// - local: la app de escritorio. El servidor de Python pone un token en la URL (?t=...) y cada llamada lo lleva.
// - demo: la web del portfolio. Sin token, se cargan datos inventados en memoria y nada sale del navegador.

export async function crearApi() {
  const token = new URLSearchParams(location.search).get('t');
  if (token) return apiLocal(token);
  const { apiDemo } = await import('./demo.js');
  return apiDemo();
}

function apiLocal(token) {
  async function pedir(ruta, datos) {
    const respuesta = await fetch(`/api/${ruta}`, {
      method: datos === undefined ? 'GET' : 'POST',
      headers: { 'X-Poda-Token': token, 'Content-Type': 'application/json' },
      body: datos === undefined ? undefined : JSON.stringify(datos),
    });
    const cuerpo = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) throw new Error(cuerpo.error || `El servidor respondió ${respuesta.status}`);
    return cuerpo;
  }

  return {
    modo: 'local',
    estado: () => pedir('estado'),
    grandes: (p) => pedir(`grandes?${new URLSearchParams(p)}`),
    carpeta: (ruta) => pedir(ruta ? `carpeta?ruta=${encodeURIComponent(ruta)}` : 'carpeta'),
    proyectos: () => pedir('proyectos'),
    limpieza: () => pedir('limpieza'),
    duplicados: () => pedir('duplicados'),
    apps: () => pedir('apps'),
    desinstalar: () => pedir('desinstalar', {}),
    buscarDuplicados: () => pedir('duplicados', {}),
    papelera: (rutas) => pedir('papelera', { rutas }),
    borrar: (rutas) => pedir('borrar', { rutas }),
    limpiar: (ids, papelera) => pedir('limpiar', { ids, papelera }),
    mostrar: (ruta) => pedir('mostrar', { ruta }),
    escanear: (ruta) => pedir('escanear', { ruta }),
    unidades: () => pedir('unidades'),
  };
}

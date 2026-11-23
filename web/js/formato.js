// Números, tamaños y fechas en español de España.

const entero = new Intl.NumberFormat('es-ES');
const decimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

export const numero = (n) => entero.format(Math.round(n));

const UNIDADES = ['B', 'KB', 'MB', 'GB', 'TB'];

// Base 1024 y siglas de Windows: así las cifras coinciden con las del Explorador.
export function partes(bytes) {
  let valor = Math.max(0, bytes);
  let i = 0;
  while (valor >= 1024 && i < UNIDADES.length - 1) {
    valor /= 1024;
    i++;
  }
  const texto = i <= 1 || valor >= 100 ? entero.format(Math.round(valor)) : decimal.format(valor);
  return { valor: texto, unidad: UNIDADES[i] };
}

export function tamano(bytes) {
  const { valor, unidad } = partes(bytes);
  return `${valor} ${unidad}`;
}

const PASOS = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['week', 7 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
];

export function haceCuanto(segundosEpoch) {
  if (!segundosEpoch || segundosEpoch < 631152000) return ''; // antes de 1990: fecha rota (algunos programas ponen 1970)
  const diferencia = segundosEpoch - Date.now() / 1000;
  const abs = Math.abs(diferencia);
  if (abs < 86400 && new Date(segundosEpoch * 1000).toDateString() === new Date().toDateString()) return 'hoy';
  for (const [unidad, seg] of PASOS) {
    if (abs >= seg) return relativo.format(Math.round(diferencia / seg), unidad);
  }
  return 'ahora';
}

export function duracion(seg) {
  if (seg < 60) return `${numero(seg)} s`;
  return `${Math.floor(seg / 60)} min ${numero(seg % 60)} s`;
}

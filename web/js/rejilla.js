// La rejilla: el disco entero dibujado como CELDAS cuadrados. Cada celda es la misma porción del disco.
// Se reparten por categoría con el método del mayor resto (así la suma siempre da CELDAS justas), luego lo que
// está fuera del análisis y por último el espacio libre. Lo marcado para soltar se pinta como hueco de arcilla.

import { tamano } from './formato.js';

const CELDAS = 400;

export function crearRejilla(contenedor, bocadillo) {
  const celdas = [];
  const fragmento = document.createDocumentFragment();
  for (let i = 0; i < CELDAS; i++) {
    const c = document.createElement('i');
    c.className = 'celda';
    c.dataset.cat = 'libre';
    celdas.push(c);
    fragmento.append(c);
  }
  contenedor.append(fragmento);

  let segmentos = [];
  let porCelda = 0;

  // cascada: solo al liberar espacio. Mientras se analiza llegan cambios cada 400 ms y el retraso los emborronaría.
  function pintar(nuevos, soltarPorCat, cascada = false) {
    segmentos = nuevos;
    const total = segmentos.reduce((s, x) => s + x.bytes, 0) || 1;
    porCelda = total / CELDAS;

    // Mayor resto: parte entera para todos y las celdas sobrantes a los restos más grandes.
    const exactos = segmentos.map((s) => (s.bytes / total) * CELDAS);
    const cuenta = exactos.map(Math.floor);
    let faltan = CELDAS - cuenta.reduce((a, b) => a + b, 0);
    exactos
      .map((x, i) => [x - Math.floor(x), i])
      .sort((a, b) => b[0] - a[0])
      .forEach(([, i]) => { if (faltan-- > 0) cuenta[i]++; });

    let i = 0;
    let cambiadas = 0;
    segmentos.forEach((s, k) => {
      const soltar = Math.min(cuenta[k], Math.round((soltarPorCat[s.cat] || 0) / porCelda) || (soltarPorCat[s.cat] ? 1 : 0));
      for (let j = 0; j < cuenta[k]; j++, i++) {
        const celda = celdas[i];
        if (celda.dataset.cat !== s.cat) {
          // Al liberar espacio las celdas cambian en cascada, de izquierda a derecha.
          celda.style.setProperty('--retraso', cascada ? `${Math.min(cambiadas++ * 6, 600)}ms` : '0ms');
          celda.dataset.cat = s.cat;
        }
        celda.classList.toggle('soltar', j >= cuenta[k] - soltar);
      }
    });
  }

  // Bocadillo al pasar por encima: qué es, cuánto ocupa y cuánto vale cada celda.
  contenedor.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return; // en pantallas táctiles no hay "salir", y la rejilla se quedaría atenuada
    const celda = e.target.closest('.celda');
    if (!celda) return;
    const s = segmentos.find((x) => x.cat === celda.dataset.cat);
    if (!s) return;
    const marco = contenedor.parentElement.getBoundingClientRect();
    const r = celda.getBoundingClientRect();
    bocadillo.replaceChildren();
    const nombre = document.createElement('b');
    nombre.textContent = s.nombre;
    bocadillo.append(nombre, ` · ${tamano(s.bytes)} · cada celda ≈ ${tamano(porCelda)}`);
    bocadillo.style.left = `${Math.min(Math.max(r.left + r.width / 2 - marco.left, 140), marco.width - 140)}px`;
    bocadillo.style.top = `${r.top - marco.top}px`;
    bocadillo.hidden = false;
    contenedor.classList.add('atenua');
    celdas.forEach((c) => c.classList.toggle('foco', c.dataset.cat === s.cat));
  });
  let resaltadas = null; // categorías encendidas por el filtro de la leyenda (o null)
  function resaltar(cats) {
    resaltadas = cats && cats.size ? new Set(cats) : null;
    contenedor.classList.toggle('atenua', !!resaltadas);
    celdas.forEach((c) => c.classList.toggle('foco', !!resaltadas && resaltadas.has(c.dataset.cat)));
  }

  contenedor.addEventListener('pointerleave', () => {
    bocadillo.hidden = true;
    resaltar(resaltadas); // vuelve al estado del filtro, si lo hay
  });

  return { pintar, resaltar };
}

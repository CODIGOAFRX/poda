// Genera dist/proyecto/poda (pedrogomez.dev/proyecto/poda): la misma interfaz de web/ en modo demostración,
// con versión en las URL de CSS y JS (hash del contenido) y el Poda.exe para descargar si ya se ha compilado
// (npm run exe). Deja _headers en la raíz de dist, donde lo lee el Worker de archivos estáticos.
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = '/proyecto/poda';
const dist = resolve(repo, 'dist');
const out = resolve(dist, base.slice(1));
const exe = resolve(repo, 'build', 'dist', 'Poda.exe');

await rm(dist, { recursive: true, force: true });
await cp(resolve(repo, 'web'), out, { recursive: true });

// Una sola versión para todo: si cambia cualquier archivo, cambian todas las URL y nadie mezcla versiones.
async function archivos(dir) {
  const lista = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name);
    lista.push(...(e.isDirectory() ? await archivos(ruta) : [ruta]));
  }
  return lista.sort();
}
const huella = createHash('sha256');
for (const f of await archivos(out)) huella.update(await readFile(f));
const v = huella.digest('hex').slice(0, 10);

for (const f of (await archivos(resolve(out, 'js'))).filter((x) => x.endsWith('.js'))) {
  const texto = await readFile(f, 'utf8');
  await writeFile(f, texto.replace(/(from |import\()'(\.\/[^']+\.js)'/g, `$1'$2?v=${v}'`));
}

let html = await readFile(resolve(out, 'index.html'), 'utf8');
html = html.replace(/href="(poda|transiciones)\.css"/g, `href="$1.css?v=${v}"`).replace('src="js/app.js"', `src="js/app.js?v=${v}"`);

let tamExe = 0;
try {
  tamExe = (await stat(exe)).size;
  await mkdir(resolve(out, 'descargar'), { recursive: true });
  await cp(exe, resolve(out, 'descargar', 'Poda.exe'));
  html = html.replace('<meta name="poda-descarga" content="">', '<meta name="poda-descarga" content="descargar/Poda.exe">');
} catch {
  console.warn('Aviso: no hay build/dist/Poda.exe (npm run exe). La demo sale sin botón de descarga.');
}
await writeFile(resolve(out, 'index.html'), html);

await writeFile(resolve(dist, '_headers'), `${base}/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; style-src 'self'; font-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=()

${base}/fonts/*
  Cache-Control: public, max-age=31536000, immutable

${base}/descargar/*
  Content-Disposition: attachment
  Cache-Control: public, max-age=3600
`);

console.log(`Generado ${out} (v=${v}${tamExe ? `, Poda.exe ${(tamExe / 1048576).toFixed(1)} MB` : ''})`);

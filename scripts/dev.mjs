// Vista local de dist/ (la demo del portfolio) con las cabeceras de _headers: http://127.0.0.1:8096/proyecto/poda/
// Para la app de verdad, con tu disco: py -3 -m poda
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.env.PORT || 8096);
const csp = (await readFile(resolve(dist, '_headers'), 'utf8')).match(/Content-Security-Policy: (.+)/)[1];
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.exe': 'application/octet-stream' };

http.createServer(async (req, res) => {
  let ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (ruta === '/' || ruta === '/proyecto/poda') return res.writeHead(302, { Location: '/proyecto/poda/' }).end();
  if (ruta.endsWith('/')) ruta += 'index.html';
  const archivo = resolve(dist, `.${ruta}`);
  if (!archivo.startsWith(dist)) return res.writeHead(403).end();
  try {
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] || 'application/octet-stream', 'Content-Security-Policy': csp });
    res.end(cuerpo);
  } catch {
    res.writeHead(404).end('No encontrado');
  }
}).listen(port, '127.0.0.1', () => console.log(`Demo de Poda: http://127.0.0.1:${port}/proyecto/poda/`));

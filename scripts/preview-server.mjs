import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');
const port = Number(process.env.PORT || 8081);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const rel = clean.replace(/^\/+/, '');
  const candidates = rel
    ? [
        path.join(distDir, rel),
        path.join(distDir, rel + '.html'),
        path.join(distDir, rel, 'index.html'),
      ]
    : [path.join(distDir, 'index.html')];

  for (const c of candidates) {
    if (!c.startsWith(distDir)) continue;
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return path.join(distDir, 'index.html');
}

const server = http.createServer((req, res) => {
  const filePath = resolveFile(req.url || '/');
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not Found — run npx.cmd expo export --platform web first.');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`OUTSY web preview listening at http://localhost:${port}`);
});

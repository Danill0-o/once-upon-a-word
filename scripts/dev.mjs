import { readFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Prévia local. A lista também define quais arquivos desta etapa o servidor expõe.
const routes = new Map([
  ['', ['index.html', 'text/html; charset=utf-8']],
  ['index.html', ['index.html', 'text/html; charset=utf-8']],
  ['reader.html', ['reader.html', 'text/html; charset=utf-8']],
  ['manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json; charset=utf-8']],
  ['assets/icons/app-192.png', ['assets/icons/app-192.png', 'image/png']],
  ['assets/icons/app-512.png', ['assets/icons/app-512.png', 'image/png']],
  ['assets/icons/app-maskable-512.png', ['assets/icons/app-maskable-512.png', 'image/png']],
  ['assets/icons/apple-touch-180.png', ['assets/icons/apple-touch-180.png', 'image/png']],
  ['js/reader.mjs', ['js/reader.mjs', 'text/javascript; charset=utf-8']],
  ['js/register-sw.mjs', ['js/register-sw.mjs', 'text/javascript; charset=utf-8']],
  ['js/offline.mjs', ['js/offline.mjs', 'text/javascript; charset=utf-8']],
  ['js/immersive.mjs', ['js/immersive.mjs', 'text/javascript; charset=utf-8']],
  ['js/page-swipe.mjs', ['js/page-swipe.mjs', 'text/javascript; charset=utf-8']],
  ['js/reader-layout.mjs', ['js/reader-layout.mjs', 'text/javascript; charset=utf-8']],
  ['js/narration.mjs', ['js/narration.mjs', 'text/javascript; charset=utf-8']],
  ['js/glossary.mjs', ['js/glossary.mjs', 'text/javascript; charset=utf-8']],
  ['js/storage.mjs', ['js/storage.mjs', 'text/javascript; charset=utf-8']],
  ['js/speech.mjs', ['js/speech.mjs', 'text/javascript; charset=utf-8']],
  ['js/audio-player.mjs', ['js/audio-player.mjs', 'text/javascript; charset=utf-8']],
  ['js/media-session.mjs', ['js/media-session.mjs', 'text/javascript; charset=utf-8']],
  ['js/sleep-timer.mjs', ['js/sleep-timer.mjs', 'text/javascript; charset=utf-8']],
  ['css/base.css', ['css/base.css', 'text/css; charset=utf-8']],
  ['assets/profile/avatar.png', ['assets/profile/avatar.png', 'image/png']],
]);
const base = '/once-upon-a-word/';
const contentDir = fileURLToPath(new URL('../content/', import.meta.url));
const contentTypes = { '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const contentPath = /^content\/(?:library\.json|books\/[a-z0-9-]+\/(?:(?:book|terminology)\.json|cover\.webp|chapters\/ch-\d+\.json|illustrations\/[a-z0-9-]+\.webp|audio\/[a-z0-9-]+\.mp3))$/;

async function localWorker() {
  const files = new Set([...routes.values()].map(([file]) => file));
  files.add('sw.js');
  const bytes = await Promise.all([...files].map(file => readFile(new URL('../' + file, import.meta.url))));
  const hash = createHash('sha256');
  for (const buffer of bytes) hash.update(createHash('sha256').update(buffer).digest());
  const build = hash.digest('hex');
  return bytes.at(-1).toString('utf8').replace('__APP_BUILD__', build);
}

const server = createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  if (path === '/' || path === base.slice(0, -1)) {
    response.writeHead(302, { Location: base }).end();
    return;
  }
  const name = path.startsWith(base) ? path.slice(base.length) : null;
  const route = routes.get(name);
  if (!route && name !== 'sw.js' && !contentPath.test(name ?? '')) {
    response.writeHead(404).end();
    return;
  }
  try {
    if (name === 'sw.js') {
      const worker = await localWorker();
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }).end(worker);
      return;
    }
    if (route) {
      const body = await readFile(new URL('../' + route[0], import.meta.url));
      response.writeHead(200, { 'Content-Type': route[1] }).end(body);
      return;
    }
    const file = await realpath(resolve(contentDir, name.slice('content/'.length)));
    const local = relative(contentDir, file);
    if (isAbsolute(local) || local === '..' || local.startsWith('..' + sep)) {
      response.writeHead(404).end();
      return;
    }
    const body = await readFile(file);
    const type = contentTypes[extname(name)];
    const rangeHeader = request.headers.range;
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startText, endText] = rangeHeader.slice(6).split('-');
      const start = startText === '' ? Math.max(0, body.length - Number(endText)) : Number(startText);
      const end = endText === '' || startText === '' ? body.length - 1 : Math.min(body.length - 1, Number(endText));
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end >= body.length) {
        response.writeHead(416, { 'Content-Range': `bytes */${body.length}` }).end();
        return;
      }
      const chunk = body.subarray(start, end + 1);
      response.writeHead(206, {
        'Content-Type': type,
        'Content-Length': chunk.length,
        'Content-Range': `bytes ${start}-${end}/${body.length}`,
        'Accept-Ranges': 'bytes'
      }).end(chunk);
      return;
    }
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': body.length,
      'Accept-Ranges': 'bytes'
    }).end(body);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});

function listen(port) {
  server.listen(port, '127.0.0.1', () => {
    console.log(`Leitor em http://127.0.0.1:${server.address().port}${base}reader.html`);
  });
}

const port = Number(process.env.PORT ?? 4173);
server.on('error', error => {
  if (error.code === 'EADDRINUSE' && process.env.PORT === undefined) {
    console.log('Porta 4173 ocupada. Usando uma porta livre.');
    listen(0);
    return;
  }
  console.error('Falha ao iniciar o leitor:', error.message);
  process.exitCode = 1;
});
listen(port);

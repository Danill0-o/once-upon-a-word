import { audioRange, createDownloads, downloadHeader } from './js/offline.mjs';

const build = '__APP_BUILD__';
const scope = self.registration.scope;
const scopePath = new URL(scope).pathname;
const namespace = 'once-upon-a-word:' + scope + ':';
const shellPrefix = namespace + 'shell:';
const shellCache = shellPrefix + build;
const contentCache = namespace + 'content:v1';
const downloads = createDownloads(scope);
const shell = new Set([
  'index.html', 'reader.html', 'manifest.webmanifest', 'css/base.css',
  'js/register-sw.mjs', 'js/reader.mjs', 'js/storage.mjs', 'js/glossary.mjs',
  'js/speech.mjs', 'js/audio-player.mjs', 'js/narration.mjs', 'js/offline.mjs', 'js/immersive.mjs',
  'js/sleep-timer.mjs', 'js/media-session.mjs',
  'js/page-swipe.mjs', 'js/reader-layout.mjs',
  'assets/icons/app-192.png', 'assets/icons/app-512.png',
  'assets/icons/app-maskable-512.png', 'assets/icons/apple-touch-180.png'
]);
const contentPattern = /^content\/(?:library\.json|books\/[a-z0-9-]+\/(?:(?:book|terminology)\.json|chapters\/ch-\d+\.json))$/;
const mediaPattern = /^content\/books\/[a-z0-9-]+\/(?:illustrations\/[a-z0-9-]+\.webp|audio\/[a-z0-9-]+\.mp3)$/;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellCache);
    await cache.addAll([...shell].map(file => new Request(new URL(file, scope), { cache: 'reload' })));
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(shellPrefix) && key !== shellCache)
      .map(key => caches.delete(key)));
  })());
});

async function fromShell(path, request) {
  const cached = await caches.open(shellCache)
    .then(cache => cache.match(new URL(path, scope))).catch(() => undefined);
  return cached ?? fetch(request);
}

async function loadContent(request, path) {
  let response;
  try {
    response = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(4500) });
  } catch {
    // A cópia local só é consultada após falha da rede ou timeout.
  }
  if (response?.ok && response.headers.get('content-type')?.includes('application/json')) {
    await caches.open(contentCache)
      .then(cache => cache.put(request, response.clone())).catch(() => {});
    return response;
  }
  if (response && response.status < 500) {
    if (response.status === 404 || response.status === 410) {
      await caches.open(contentCache).then(cache => cache.delete(request)).catch(() => {});
    }
    return response;
  }
  const chapter = path.includes('/chapters/');
  const explicit = () => downloads.match(request, { allowOlderChapter: chapter }).catch(() => undefined);
  if (chapter) {
    const saved = await explicit();
    if (saved) return saved;
  }
  const cached = await caches.open(contentCache).then(cache => cache.match(request)).catch(() => undefined);
  return cached ?? (!chapter ? await explicit() : undefined) ?? response ??
    new Response('Conteúdo indisponível sem conexão.', { status: 503 });
}

async function loadMedia(request) {
  const cached = await downloads.match(request).catch(() => undefined);
  if (!cached) return fetch(request);
  return request.headers.has('Range') && new URL(request.url).pathname.endsWith('.mp3')
    ? audioRange(cached, request.headers.get('Range')) : cached;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.headers.has(downloadHeader)) return;
  const url = new URL(request.url);
  const path = url.pathname.slice(scopePath.length);
  const file = path || 'index.html';
  if (mediaPattern.test(path)) event.respondWith(loadMedia(request));
  else if (request.headers.has('Range')) return;
  else if (shell.has(file)) event.respondWith(fromShell(file, request));
  else if (contentPattern.test(path)) event.respondWith(loadContent(request, path));
});

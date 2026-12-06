import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { audioRange, createDownloads, downloadHeader } from '../js/offline.mjs';

const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/once-upon-a-word/';
const prefix = 'once-upon-a-word:' + scope + ':';
const json = payload => Response.json(payload);

function setup() {
  const listeners = new Map();
  const storage = new Map();
  const url = key => typeof key === 'string' ? key : key.url ?? key.href;
  const requests = [];
  let activationRequests = 0;
  let network = request => new Response('online: ' + request.url);
  const fetch = (request, options) => {
    requests.push({ request, options });
    return Promise.resolve().then(() => network(request));
  };
  const caches = {
    keys: async () => [...storage.keys()],
    delete: async name => storage.delete(name),
    has: async name => storage.has(name),
    match: async (key, { cacheName }) => storage.get(cacheName)?.get(url(key))?.clone(),
    open: async name => {
      if (!storage.has(name)) storage.set(name, new Map());
      const entries = storage.get(name);
      return {
        addAll: async keys => {
          const results = await Promise.all(keys.map(fetchRequest => fetch(fetchRequest)));
          if (results.some(item => !item.ok)) throw new Error('Falha no pré-cache');
          keys.forEach((key, i) => entries.set(url(key), results[i]));
        },
        put: async (key, value) => entries.set(url(key), value),
        keys: async () => [...entries.keys()].map(key => new Request(key)),
        match: async key => entries.get(url(key))?.clone(),
        delete: async key => entries.delete(url(key))
      };
    }
  };
  const self = {
    registration: { scope },
    async skipWaiting() { activationRequests++; },
    addEventListener: (name, callback) => listeners.set(name, callback)
  };
  const executable = source.replace(/^import .+\r?\n/, '').replace('__APP_BUILD__', 'versao-atual');
  runInNewContext(executable, {
    self, caches, URL, Request, Response, AbortSignal, fetch, audioRange, downloadHeader,
    createDownloads: scope => createDownloads(scope, { storage: caches, network: fetch })
  });
  function fire(name, request, data) {
    let result;
    const handle = promise => { result = promise; };
    listeners.get(name)({ request, data, waitUntil: handle, respondWith: handle });
    return result;
  }
  return { requests, caches, fire, network: fetch, get activationRequests() { return activationRequests; },
    setNetwork: implementation => { network = implementation; } };
}

test('o worker aguarda até que a leitora peça a ativação da atualização', async () => {
  const app = setup();
  await app.fire('install');
  await app.fire('message', null, 'outra mensagem');
  assert.equal(app.activationRequests, 0);
  await app.fire('message', null, 'ACTIVATE_UPDATE');
  assert.equal(app.activationRequests, 1);
});

test('o worker prepara apenas a interface e mantém o escopo no subcaminho', async () => {
  const app = setup();
  await app.fire('install');
  const precache = app.requests.map(({ request }) => request.url);
  assert.ok(precache.includes(scope + 'reader.html'));
  assert.ok(precache.includes(scope + 'manifest.webmanifest'));
  assert.ok(precache.includes(scope + 'js/sleep-timer.mjs'));
  assert.ok(precache.includes(scope + 'js/media-session.mjs'));
  assert.ok(precache.every(url => url.startsWith(scope) && !url.startsWith(scope + 'content/')));
  assert.ok(app.requests.every(({ request }) => request.cache === 'reload'));
  app.setNetwork(() => { throw new Error('offline'); });
  assert.equal(await (await app.fire('fetch', new Request(scope))).text(), 'online: ' + scope + 'index.html');
  for (const request of [
    new Request('https://example.test/outro/reader.html'),
    new Request('https://example.test/once-upon-a-word-extra/reader.html'),
    new Request(scope + 'content/library.json', { method: 'POST' }),
    new Request(scope + 'content/library.json', { headers: { [downloadHeader]: '1' } })
  ]) assert.equal(app.fire('fetch', request), undefined);
});

test('narração baixada atende a faixa Range sem pedir o MP3 à rede', async () => {
  const app = setup();
  const root = scope + 'content/books/demo/';
  const url = new URL(root + 'book.json');
  const entry = { id: 'ch-001', path: 'chapters/ch-001.json' };
  const book = { url, data: { id: 'demo', contentRevision: 2, chapters: [entry] } };
  const audio = 'audio/ch-001-p001-simple.mp3';
  const clip = new Uint8Array([0, 1, 2, 3, 4]);
  let audioAvailable = true;
  const serve = request => {
    const address = new URL(request.url ?? request);
    if (address.href === url.href) return json(book.data);
    if (address.pathname.endsWith('/library.json')) return json({ books: [{ id: 'demo', path: 'books/demo/book.json' }] });
    if (address.pathname.endsWith('/ch-001.json')) return json({
      id: entry.id, bookId: 'demo', contentRevision: 3,
      pages: [{ illustrations: [], audio: { simple: { src: '../' + audio } } }]
    });
    return audioAvailable ? new Response(clip, { headers: { 'Content-Type': 'audio/mpeg' } })
      : new Response(null, { status: 503 });
  };
  app.setNetwork(serve);
  const downloads = createDownloads(scope, {
    storage: app.caches,
    network: (url, options) => app.fire('fetch', new Request(url, options)) ??
      // O cabeçalho de download passa direto à rede.
      app.network(url, options)
  });
  await downloads.download({ book, entry, levels: ['simple'] });
  const available = await downloads.info('demo', 'ch-001');
  const cachesBeforeFailure = await app.caches.keys();
  let completed = 0;
  audioAvailable = false;
  await assert.rejects(downloads.download({ book, entry, levels: ['simple'], onProgress: ({ done }) => {
    completed = done;
  } }), /baixar/);
  assert.equal(completed, 3);
  assert.deepEqual(await downloads.info('demo', 'ch-001'), available);
  assert.deepEqual(await app.caches.keys(), cachesBeforeFailure);
  app.setNetwork(() => { throw new Error('offline'); });
  const request = new Request(root + audio + '?rev=3', { headers: { Range: 'bytes=1-3' } });
  const response = await app.fire('fetch', request);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 1-3/5');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), clip.slice(1, 4));
  const suffix = await app.fire('fetch', new Request(request.url, { headers: { Range: 'bytes=-2' } }));
  assert.equal(suffix.headers.get('content-range'), 'bytes 3-4/5');
  const invalid = await app.fire('fetch', new Request(request.url, { headers: { Range: 'bytes=7-' } }));
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get('content-range'), 'bytes */5');
  await assert.rejects(downloads.download({ book, entry, levels: ['simple'] }), /offline/);
  assert.deepEqual(await downloads.info('demo', 'ch-001'), available);
  const chapter = await app.fire('fetch', new Request(root + entry.path + '?rev=4'));
  assert.equal((await chapter.json()).contentRevision, 3);
  await downloads.remove('demo', 'ch-001');
  await assert.rejects(app.fire('fetch', request), /offline/);
});

test('uma ativação limpa apenas interfaces antigas do próprio escopo', async () => {
  const app = setup();
  const keep = [prefix + 'shell:versao-atual', prefix + 'content:v1', prefix + 'downloads:v1', 'once-upon-a-word:https://example.test/outro/:shell:old'];
  for (const name of [prefix + 'shell:antigo', ...keep]) await app.caches.open(name);
  await app.fire('activate');
  assert.deepEqual(await app.caches.keys(), keep);
});

test('catálogo atualizado chega pela rede e o capítulo offline exige a revisão exata', async () => {
  const app = setup();
  const catalog = new Request(scope + 'content/library.json');
  const chapter = scope + 'content/books/demo/chapters/ch-001.json';
  const first = new Request(chapter + '?rev=1');
  const second = new Request(chapter + '?rev=2');
  app.setNetwork(() => json({ revision: 1 }));
  assert.deepEqual(await (await app.fire('fetch', catalog)).json(), { revision: 1 });
  await app.fire('fetch', first);
  app.setNetwork(() => json({ revision: 2 }));
  assert.deepEqual(await (await app.fire('fetch', catalog)).json(), { revision: 2 });
  await app.fire('fetch', second);
  assert.equal(app.requests.at(-1).options.cache, 'no-cache');
  assert.ok(app.requests.at(-1).options.signal instanceof AbortSignal);
  app.setNetwork(() => { throw new Error('offline'); });
  for (const [request, revision] of [[catalog, 2], [first, 1], [second, 2]]) {
    assert.deepEqual(await (await app.fire('fetch', request)).json(), { revision });
  }
  assert.equal((await app.fire('fetch', new Request(chapter + '?rev=3'))).status, 503);
  app.setNetwork(() => new Response(null, { status: 404 }));
  assert.equal((await app.fire('fetch', second)).status, 404);
  app.setNetwork(() => new Response(null, { status: 503 }));
  assert.equal((await app.fire('fetch', second)).status, 503);
});

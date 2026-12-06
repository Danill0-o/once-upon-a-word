export const offlineLevels = {
  simple: 'Simples', intermediate: 'Intermediário', literal: 'Integral'
};

export const downloadHeader = 'X-Once-Download';

export function chapterDownloadUrl(book, chapter) {
  const url = new URL(chapter.path, book.url);
  url.searchParams.set('rev', book.data.contentRevision);
  return url;
}

export function chapterMedia(chapter, chapterUrl, levels) {
  const files = new Map();
  function add(src, type) {
    const url = new URL(src, chapterUrl);
    const folder = new URL(type === 'audio' ? '../audio/' : '../illustrations/', chapterUrl);
    const extension = type === 'audio' ? '.mp3' : '.webp';
    if (!url.href.startsWith(folder.href) || !url.pathname.endsWith(extension) || url.search || url.hash) {
      throw new Error('Referência de mídia inválida no capítulo.');
    }
    url.searchParams.set('rev', chapter.contentRevision);
    files.set(url.href, type);
  }
  for (const page of chapter.pages) {
    for (const image of page.illustrations) add(image.src, 'image');
    for (const level of levels) {
      const track = page.audio[level];
      if (track) add(track.src, 'audio');
    }
  }
  return files;
}

export function createDownloads(scope, { storage = globalThis.caches, network = globalThis.fetch } = {}) {
  const prefix = 'once-upon-a-word:' + scope + ':downloads:';
  const index = prefix + 'index:v1';
  const recordUrl = (bookId, chapterId) => new URL(
    '.offline/' + encodeURIComponent(bookId) + '/' + encodeURIComponent(chapterId), scope
  ).href;

  async function info(bookId, chapterId) {
    const response = await (await storage.open(index)).match(recordUrl(bookId, chapterId));
    const record = await response?.json();
    return record && (await storage.has(record.cache)) ? record : null;
  }

  async function match(request, { allowOlderChapter = false } = {}) {
    const key = typeof request === 'string' ? request : request.url;
    const registry = await storage.open(index);
    const records = await Promise.all((await registry.keys()).map(async entry => (await registry.match(entry))?.json()));
    const pathname = new URL(key).pathname;
    for (const record of records.filter(Boolean).sort((a, b) => b.savedAt - a.savedAt)) {
      const candidate = record.urls.includes(key) ? key : allowOlderChapter &&
        new URL(record.chapterUrl).pathname === pathname ? record.chapterUrl : null;
      if (!candidate) continue;
      const response = await storage.match(candidate, { cacheName: record.cache });
      if (response) return response;
    }
  }

  function exclusive(key, action) {
    return globalThis.navigator?.locks?.request(prefix + key, action) ?? action();
  }

  async function download({ book, entry, levels, onProgress = () => {} }) {
    const key = recordUrl(book.data.id, entry.id);
    return exclusive(key, async () => {
      const registry = await storage.open(index);
      const cacheName = prefix + 'chapter:' + crypto.randomUUID();
      const staging = await storage.open(cacheName);
      const urls = [];
      let bytes = 0;
      async function fetchFile(url, type) {
        if (!url.href.startsWith(scope)) throw new Error('Arquivo fora do aplicativo.');
        const response = await network(url, { cache: 'no-store', headers: { [downloadHeader]: '1' } });
        const mime = response.headers.get('content-type') ?? '';
        const expected = { json: /^application\/json\b/i, audio: /^audio\/(?:mpeg|mp3)\b/i, image: /^image\/webp\b/i };
        if (response.status !== 200 || !expected[type].test(mime)) {
          throw new Error('Não foi possível baixar ' + decodeURIComponent(url.pathname.split('/').at(-1)) + '.');
        }
        return response;
      }
      async function save(url, response) {
        const size = (await response.clone().arrayBuffer()).byteLength;
        if (!size) throw new Error('O servidor enviou um arquivo vazio.');
        await staging.put(url.href, response);
        bytes += size;
        urls.push(url.href);
      }
      async function readBook() {
        const url = new URL(book.url);
        const response = await fetchFile(url, 'json');
        const data = await response.clone().json();
        if (data.id !== book.data.id || data.contentRevision !== book.data.contentRevision ||
            !data.chapters.some(item => item.id === entry.id && item.path === entry.path)) {
          throw new Error('A obra foi atualizada. Recarregue a biblioteca antes de baixar.');
        }
        return response;
      }

      let record;
      let previous;
      try {
        const chapterUrl = chapterDownloadUrl(book, entry);
        const bookResponse = await readBook();
        const chapterResponse = await fetchFile(chapterUrl, 'json');
        const chapter = await chapterResponse.clone().json();
        if (chapter.id !== entry.id || chapter.bookId !== book.data.id) throw new Error('Capítulo divergente.');
        const media = chapterMedia(chapter, chapterUrl, levels);
        const catalogUrl = new URL('content/library.json', scope);
        const terminology = book.data.terminology ? new URL(book.data.terminology, book.url) : null;
        terminology?.searchParams.set('rev', book.data.contentRevision);
        const total = 3 + Number(Boolean(terminology)) + media.size;
        const progress = () => onProgress({ done: urls.length, total, bytes });
        progress();
        const catalog = await fetchFile(catalogUrl, 'json');
        if (!(await catalog.clone().json()).books.some(item => item.id === book.data.id &&
          new URL(item.path, catalogUrl).href === book.url.href)) throw new Error('Obra ausente no catálogo.');
        await save(catalogUrl, catalog);
        await save(book.url, bookResponse);
        await save(chapterUrl, chapterResponse);
        if (terminology) await save(terminology, await fetchFile(terminology, 'json'));
        progress();
        for (const [href, type] of media) {
          const url = new URL(href);
          await save(url, await fetchFile(url, type));
          progress();
        }
        // Consulta novamente o índice antes de expor os arquivos de uma só revisão.
        await (await readBook()).body?.cancel();
        const selected = levels.filter(level => chapter.pages.some(page => page.audio[level]));
        record = {
          cache: cacheName, chapterUrl: chapterUrl.href, urls, bytes,
          bookRevision: book.data.contentRevision, chapterRevision: chapter.contentRevision,
          levels: selected, savedAt: Date.now()
        };
        previous = await info(book.data.id, entry.id);
        await registry.put(key, Response.json(record));
      } catch (error) {
        await storage.delete(cacheName).catch(() => {});
        throw error;
      }
      if (previous) await storage.delete(previous.cache).catch(() => {});
      return record;
    });
  }

  async function remove(bookId, chapterId) {
    const key = recordUrl(bookId, chapterId);
    return exclusive(key, async () => {
      const record = await info(bookId, chapterId);
      await (await storage.open(index)).delete(key);
      if (record) await storage.delete(record.cache);
    });
  }

  return { info, match, download, remove };
}

export async function audioRange(response, range) {
  if (!range) return response;
  const bytes = await response.arrayBuffer();
  const length = bytes.byteLength;
  const parts = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const [, first, last] = parts ?? [];
  const start = first ? Number(first) : Math.max(0, length - Number(last));
  const end = first && last ? Math.min(Number(last), length - 1) : length - 1;
  if (!parts || (!first && !last) || !Number.isSafeInteger(start) || start >= length || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + length } });
  }
  return new Response(bytes.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
    'Content-Range': `bytes ${start}-${end}/${length}`
  } });
}

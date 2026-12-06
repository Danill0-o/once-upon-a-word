const PREFIX = 'ouaw:v1:';
const PREFS_KEY = PREFIX + 'prefs';
const PROGRESS_KEY = PREFIX + 'progress';
const AUDIO_KEY = PREFIX + 'audio:';
const PAGE_FAVORITES_KEY = PREFIX + 'page-favorites';
const BLOCK_FAVORITES_KEY = PREFIX + 'block-favorites';

const VALID_THEMES = new Set(['light', 'sepia', 'dark']);
const VALID_LEVELS = new Set(['simple', 'intermediate', 'literal']);
const VALID_RATES = [0.75, 0.9, 1, 1.15];

export const DEFAULT_PREFS = Object.freeze({
  theme: 'light',
  fontSize: 20,
  level: 'simple',
  showTranslation: false,
  rate: 1,
  followCues: false,
  autoAdvance: false
});

function clampFontSize(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_PREFS.fontSize;
  return Math.min(28, Math.max(16, Math.round(num)));
}

function normalizeRate(value) {
  const num = Number(value);
  return VALID_RATES.includes(num) ? num : DEFAULT_PREFS.rate;
}

function sanitizePrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: VALID_THEMES.has(src.theme) ? src.theme : DEFAULT_PREFS.theme,
    fontSize: clampFontSize(src.fontSize),
    level: VALID_LEVELS.has(src.level) ? src.level : DEFAULT_PREFS.level,
    showTranslation: Boolean(src.showTranslation),
    rate: normalizeRate(src.rate),
    followCues: Boolean(src.followCues),
    autoAdvance: src.autoAdvance === true
  };
}

function sanitizeProgressEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.bookId !== 'string' || !raw.bookId
      || typeof raw.chapterId !== 'string' || !raw.chapterId
      || typeof raw.pageId !== 'string' || !raw.pageId) {
    return null;
  }
  return {
    bookId: raw.bookId,
    chapterId: raw.chapterId,
    pageId: raw.pageId,
    ...(Number.isSafeInteger(raw.pageNumber) && raw.pageNumber > 0 ? { pageNumber: raw.pageNumber } : {}),
    blockId: typeof raw.blockId === 'string' ? raw.blockId : '',
    level: VALID_LEVELS.has(raw.level) ? raw.level : DEFAULT_PREFS.level,
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0
  };
}

function sanitizeFavorite(raw) {
  const { bookId, chapterId, pageId } = raw ?? {};
  if (typeof bookId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(bookId)
      || typeof chapterId !== 'string' || !/^ch-\d{3,}$/.test(chapterId)
      || typeof pageId !== 'string' || !/^p\d{3,}$/.test(pageId)) return null;
  return { bookId, chapterId, pageId };
}

function sanitizeBlockFavorite(raw) {
  const page = sanitizeFavorite(raw);
  const blockId = raw?.blockId;
  if (!page || typeof blockId !== 'string' || !/^b[0-9]{3,}$/.test(blockId)) return null;
  return { ...page, blockId };
}

function favoriteKey({ bookId, chapterId, pageId, blockId }) {
  return [bookId, chapterId, blockId || pageId].join('/');
}

function probeStorage(storage) {
  if (!storage) return false;
  try {
    const key = PREFIX + 'probe';
    storage.setItem(key, '1');
    const ok = storage.getItem(key) === '1';
    storage.removeItem(key);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Create a resilient local storage adapter for preferences and reading progress.
 * Never throws when storage is unavailable, blocked, full, or corrupted.
 */
export function createStore(storage) {
  if (arguments.length === 0) {
    try { storage = globalThis.localStorage; } catch { /* Usa apenas a sessão. */ }
  }
  const available = probeStorage(storage);
  const memoryAudio = new Map();
  let memoryPrefs = { ...DEFAULT_PREFS };
  let memoryProgress = { schemaVersion: 1, lastBookId: '', books: {} };

  function readJson(key) {
    if (!available) return null;
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeJson(key, value) {
    if (!available) return false;
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function getPreferences() {
    const stored = readJson(PREFS_KEY);
    if (!stored) return { ...memoryPrefs };
    memoryPrefs = sanitizePrefs(stored);
    return { ...memoryPrefs };
  }

  function savePreferences(patch) {
    const merged = sanitizePrefs({ ...getPreferences(), ...(patch && typeof patch === 'object' ? patch : {}) });
    memoryPrefs = merged;
    writeJson(PREFS_KEY, merged);
    return { ...merged };
  }

  function getProgress() {
    const stored = readJson(PROGRESS_KEY);
    if (!stored || typeof stored !== 'object') {
      return {
        schemaVersion: 1,
        lastBookId: memoryProgress.lastBookId,
        books: { ...memoryProgress.books }
      };
    }
    const books = {};
    if (stored.books && typeof stored.books === 'object') {
      for (const [bookId, entry] of Object.entries(stored.books)) {
        const clean = sanitizeProgressEntry(entry);
        if (clean) books[bookId] = clean;
      }
    }
    const lastBookId = typeof stored.lastBookId === 'string' && books[stored.lastBookId]
      ? stored.lastBookId
      : '';
    memoryProgress = { schemaVersion: 1, lastBookId, books };
    return {
      schemaVersion: 1,
      lastBookId,
      books: { ...books }
    };
  }

  function getBookProgress(bookId) {
    if (!bookId) return null;
    return getProgress().books[bookId] ?? null;
  }

  function getLastProgress() {
    const progress = getProgress();
    if (progress.lastBookId && progress.books[progress.lastBookId]) {
      return progress.books[progress.lastBookId];
    }
    const entries = Object.values(progress.books).sort((a, b) => b.updatedAt - a.updatedAt);
    return entries[0] ?? null;
  }

  function saveProgress(entry) {
    const current = getProgress();
    const clean = sanitizeProgressEntry({ ...entry, updatedAt: Date.now() });
    if (!clean) return current;
    const next = {
      schemaVersion: 1,
      lastBookId: clean.bookId,
      books: {
        ...current.books,
        [clean.bookId]: clean
      }
    };
    memoryProgress = next;
    writeJson(PROGRESS_KEY, next);
    return next;
  }

  function getAudioPosition(trackId) {
    if (memoryAudio.has(trackId)) return memoryAudio.get(trackId);
    const seconds = readJson(AUDIO_KEY + trackId);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  }

  function saveAudioPosition(trackId, seconds) {
    if (!trackId || !Number.isFinite(seconds) || seconds < 0) return;
    const key = AUDIO_KEY + trackId;
    const saved = seconds === 0 && available
      ? clearAudioPosition(key) : writeJson(key, seconds);
    if (saved) memoryAudio.delete(trackId);
    else memoryAudio.set(trackId, seconds);
  }

  function clearAudioPosition(key) {
    try {
      storage.removeItem(key);
      return true;
    } catch { return false; }
  }

  function favoriteCollection(key, sanitize) {
    let memory = [];
    let sessionOnly = !available;

    function list() {
      if (!sessionOnly) {
        const stored = readJson(key);
        const entries = new Map();
        for (const raw of Array.isArray(stored) ? stored : []) {
          const entry = sanitize(raw);
          if (entry) entries.set(favoriteKey(entry), entry);
        }
        memory = [...entries.values()];
      }
      return memory.map(entry => ({ ...entry }));
    }

    function has(ref) {
      const entry = sanitize(ref);
      return Boolean(entry && list().some(item => favoriteKey(item) === favoriteKey(entry)));
    }

    function set(ref, favorite) {
      const entry = sanitize(ref);
      if (!entry) return false;
      const entryKey = favoriteKey(entry);
      const existing = list();
      const withoutEntry = existing.filter(item => favoriteKey(item) !== entryKey);
      if (Boolean(favorite) === (existing.length !== withoutEntry.length)) return !sessionOnly;
      memory = favorite ? [entry, ...withoutEntry] : withoutEntry;
      sessionOnly = !writeJson(key, memory);
      return !sessionOnly;
    }

    return { list, has, set };
  }

  const pages = favoriteCollection(PAGE_FAVORITES_KEY, sanitizeFavorite);
  const blocks = favoriteCollection(BLOCK_FAVORITES_KEY, sanitizeBlockFavorite);
  return {
    available,
    getPreferences,
    savePreferences,
    getProgress,
    getBookProgress,
    getLastProgress,
    saveProgress,
    getPageFavorites: pages.list,
    isPageFavorite: pages.has,
    setPageFavorite: pages.set,
    getBlockFavorites: blocks.list,
    isBlockFavorite: blocks.has,
    setBlockFavorite: blocks.set,
    getAudioPosition,
    saveAudioPosition
  };
}

export function resolveFavoriteTarget({ pageId, blockId }, chapter) {
  if (blockId) {
    for (const [pageIndex, page] of chapter.pages.entries()) {
      const blockIndex = page.blocks.findIndex(block => block.id === blockId);
      if (blockIndex >= 0) return { pageIndex, blockIndex };
    }
  }
  return { pageIndex: chapter.pages.findIndex(page => page.id === pageId), blockIndex: -1 };
}

/**
 * Resolve a saved page/block ID safely against a chapter that may have been edited.
 */
export function resolveSavedPosition(saved, chapter) {
  if (!chapter || !Array.isArray(chapter.pages) || !chapter.pages.length) {
    return { pageIndex: 0, blockId: '' };
  }
  const matchedIndex = saved?.pageId
    ? chapter.pages.findIndex(page => page.id === saved.pageId)
    : -1;
  const pageIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const page = chapter.pages[pageIndex];
  const hasBlock = saved?.blockId && page.blocks.some(block => block.id === saved.blockId);
  const blockId = hasBlock ? saved.blockId : (page.blocks[0]?.id ?? '');
  return { pageIndex, blockId };
}

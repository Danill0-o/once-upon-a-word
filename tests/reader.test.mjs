import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findGlossaryAtOffset,
  lookupSelection,
  pageGlossaryTerms,
  resolveAnchor,
  resolveSentenceGlossary,
  segmentSentence
} from '../js/glossary.mjs';
import { createStore, DEFAULT_PREFS, resolveSavedPosition } from '../js/storage.mjs';

test('resolveAnchor resolve ocorrências repetidas, emojis UTF-16 e apóstrofos', () => {
  const phrase = '🌙 She left the note on the left.';
  assert.deepEqual(resolveAnchor(phrase, { surface: 'left', occurrence: 2 }), { start: 28, end: 32 });
  assert.deepEqual(resolveAnchor("She won’t go.", { surface: 'won’t', start: 4, end: 9 }), { start: 4, end: 9 });
  assert.equal(resolveAnchor(phrase, { surface: 'left', occurrence: 3 }), null);
  assert.equal(resolveAnchor(phrase, { surface: 'left', occurrence: 1, start: 28, end: 32 }), null);
});

test('segmentSentence preserva texto literal com ênfases e glossário sobrepostos', () => {
  const text = 'She said every time was a new beginning.';
  const emphasis = [{ start: 9, end: 19 }];
  const glossary = resolveSentenceGlossary(
    { id: 's01', text },
    [
      { sentenceId: 's01', surface: 'every time', occurrence: 1, pt: 'toda vez' },
      { sentenceId: 's01', surface: 'time', occurrence: 1, pt: 'vez' }
    ]
  );
  const slices = segmentSentence(text, emphasis, glossary);
  assert.equal(slices.map(s => s.text).join(''), text);
  const overlap = slices.find(s => s.text === 'time');
  assert.equal(overlap.italic, true);
  assert.deepEqual(overlap.glossaryIndexes, [0, 1]);
  const hits = findGlossaryAtOffset(glossary, 15);
  assert.deepEqual(hits.map(h => h.surface), ['every time', 'time']);
});

test('lookupSelection prioriza expressão multivocabular, bloco, terminologia e frase honesta', () => {
  const page = {
    id: 'p001',
    blocks: [
      {
        id: 'b001',
        originalPt: 'Texto original.',
        versions: {
          simple: {
            sentences: [
              { id: 's01', text: 'Every time she looked away, Chaos waited.', pt: 'Toda vez que ela desviava o olhar, Caos esperava.' },
              { id: 's02', text: 'She looked back at the gate.', pt: 'Ela olhou de volta para o portão.' }
            ],
            glossary: [
              { sentenceId: 's01', surface: 'Every time', occurrence: 1, pt: 'toda vez que' },
              { sentenceId: 's01', surface: 'looked away', occurrence: 1, pt: 'desviava o olhar' },
              { sentenceId: 's01', surface: 'away', occurrence: 1, pt: 'para longe' }
            ]
          },
          intermediate: { sentences: [], glossary: [] },
          literal: { sentences: [], glossary: [] }
        }
      }
    ]
  };
  const terminology = [{ pt: 'Caos', en: 'Chaos', note: 'Nome provisório', status: 'provisional' }];

  const multi = lookupSelection({
    page,
    level: 'simple',
    selection: { text: 'looked away', hits: [{ blockId: 'b001', sentenceId: 's01', start: 15, end: 26 }] },
    terminology
  });
  assert.equal(multi.kind, 'glossary');
  assert.equal(multi.matches[0].pt, 'desviava o olhar');

  const tapOverlap = lookupSelection({
    page,
    level: 'simple',
    selection: { text: 'away', hits: [{ blockId: 'b001', sentenceId: 's01', start: 22, end: 22 }] },
    terminology
  });
  assert.equal(tapOverlap.kind, 'glossary');
  assert.deepEqual(tapOverlap.matches.map(m => m.surface), ['looked away', 'away']);

  const term = lookupSelection({
    page,
    level: 'simple',
    selection: { text: 'Chaos', hits: [{ blockId: 'b001', sentenceId: 's01', start: 28, end: 33 }] },
    terminology
  });
  assert.equal(term.kind, 'terminology');
  assert.match(term.label, /Terminologia/);

  const fullSentence = lookupSelection({
    page,
    level: 'simple',
    selection: { text: 'She looked back at the gate.', hits: [{ blockId: 'b001', sentenceId: 's02', start: 0, end: 28 }] },
    terminology
  });
  assert.equal(fullSentence.kind, 'sentences');
  assert.equal(fullSentence.sentences.length, 1);

  const partial = lookupSelection({
    page,
    level: 'simple',
    selection: { text: 'gate', hits: [{ blockId: 'b001', sentenceId: 's02', start: 23, end: 27 }] },
    terminology
  });
  assert.equal(partial.kind, 'partial');
  assert.equal(partial.label, 'Tradução da frase completa');
  assert.match(partial.notice, /ainda não preparada/);

  const multiSentencePartial = lookupSelection({
    page,
    level: 'simple',
    selection: {
      text: 'waited. She looked',
      hits: [
        { blockId: 'b001', sentenceId: 's01', start: 34, end: 41 },
        { blockId: 'b001', sentenceId: 's02', start: 0, end: 10 }
      ]
    },
    terminology
  });
  assert.equal(multiSentencePartial.kind, 'partial');
  assert.equal(multiSentencePartial.sentences.length, 2);

  assert.equal(pageGlossaryTerms(page, 'simple').length, 3);
});

test('createStore persiste preferências e progresso e sobrevive a armazenamento bloqueado ou inválido', () => {
  const map = new Map();
  const mockStorage = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
  const store = createStore(mockStorage);
  assert.equal(store.available, true);

  const savedPrefs = store.savePreferences({ theme: 'dark', fontSize: 40, level: 'intermediate', rate: 0.9 });
  assert.equal(savedPrefs.theme, 'dark');
  assert.equal(savedPrefs.fontSize, 28);
  assert.equal(savedPrefs.level, 'intermediate');
  assert.equal(savedPrefs.rate, 0.9);

  store.saveProgress({ bookId: 'fanfic', chapterId: 'ch-001', pageId: 'p003', blockId: 'b005', level: 'intermediate' });
  assert.equal(store.getBookProgress('fanfic').pageId, 'p003');
  assert.equal(store.getLastProgress().blockId, 'b005');
  store.saveProgress({ bookId: 'fanfic', chapterId: 'ch-002', pageId: 'p025', pageNumber: 14 });
  assert.equal(createStore(mockStorage).getBookProgress('fanfic').pageNumber, 14);
  store.saveProgress({ bookId: 'demo', chapterId: 'ch-001', pageId: 'p001', pageNumber: 0 });
  assert.equal(store.getBookProgress('demo').pageNumber, undefined);

  const brokenStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); }
  };
  const fallbackStore = createStore(brokenStorage);
  assert.equal(fallbackStore.available, false);
  assert.deepEqual(fallbackStore.getPreferences(), DEFAULT_PREFS);
  fallbackStore.savePreferences({ theme: 'sepia' });
  assert.equal(fallbackStore.getPreferences().theme, 'sepia');

  const corruptedStorage = {
    getItem: () => '{broken json',
    setItem: () => {},
    removeItem: () => {}
  };
  const safeStore = createStore(corruptedStorage);
  assert.deepEqual(safeStore.getPreferences(), DEFAULT_PREFS);
  assert.equal(safeStore.getLastProgress(), null);
});

test('resolveSavedPosition faz fallback seguro quando página ou bloco não existe mais', () => {
  const chapter = {
    pages: [
      { id: 'p001', blocks: [{ id: 'b001' }, { id: 'b002' }] },
      { id: 'p002', blocks: [{ id: 'b003' }] }
    ]
  };
  assert.deepEqual(resolveSavedPosition({ pageId: 'p002', blockId: 'b003' }, chapter), { pageIndex: 1, blockId: 'b003' });
  assert.deepEqual(resolveSavedPosition({ pageId: 'p002', blockId: 'b999' }, chapter), { pageIndex: 1, blockId: 'b003' });
  assert.deepEqual(resolveSavedPosition({ pageId: 'p999', blockId: 'b999' }, chapter), { pageIndex: 0, blockId: 'b001' });
});

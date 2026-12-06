import { createAudioPlayer } from './audio-player.mjs';
import { createImmersiveMode } from './immersive.mjs';
import { chapterDownloadUrl, createDownloads, offlineLevels } from './offline.mjs';
import { bindPageSwipe } from './page-swipe.mjs';
import { observeReaderLayout } from './reader-layout.mjs';
import {
  lookupSelection,
  pageGlossaryTerms,
  resolveSentenceGlossary,
  segmentSentence
} from './glossary.mjs';
import { createSpeechController } from './speech.mjs';
import { createStore, resolveSavedPosition } from './storage.mjs';

const el = id => document.getElementById(id);
const RATES = [0.75, 0.9, 1, 1.15];

const store = createStore();
let prefs = store.getPreferences();

const books = [];
const bookMap = new Map();
const terminologyCache = new Map();
const chapterCache = new Map();

let currentBook = null;
let currentChapter = null;
let currentChapterUrl = null;
let pageIndex = 0;
let routeLoadId = 0;
let activeSelection = null;
let selectionTimer = null;
let scrollTimer = null;
let openPtBlocks = new Set();
let openOriginalBlocks = new Set();

const immersive = createImmersiveMode({
  root: document.body,
  enterButton: el('enter-immersive'),
  exitButton: el('exit-immersive'),
  getAnchor: getTopVisibleBlock
});

const layout = observeReaderLayout({
  root: document.documentElement,
  header: document.querySelector('.app-bar'),
  toolbar: document.querySelector('.immersive-toolbar'),
  dock: el('audio-bar')
});

const speech = createSpeechController({
  onStateChange: state => player?.updateSpeechControls(state),
  onVoicesChange: () => populateVoiceSelect(),
  onError: message => player?.setStatusMessage(message)
});

const player = createAudioPlayer({
  audioEl: el('track'),
  speech,
  positionStore: store,
  elements: {
    mp3Box: el('mp3-controls'),
    playPauseBtn: el('mp3-play'),
    backBtn: el('mp3-back'),
    forwardBtn: el('mp3-forward'),
    replayBtn: el('mp3-replay'),
    seekInput: el('mp3-seek'),
    timeLabel: el('mp3-time'),
    followCuesWrap: el('follow-cues-wrap'),
    followCuesInput: el('follow-cues'),
    speechBox: el('speech-controls'),
    speakBtn: el('speak'),
    speechPauseBtn: el('speech-pause'),
    stopBtn: el('stop'),
    pronounceBtn: el('pronounce'),
    statusEl: el('audio-status')
  },
  onPageEnd: page => {
    if (!prefs.autoAdvance || el('view-reader').hidden || currentChapter?.pages[pageIndex] !== page) return;
    const route = `#/read/${currentBook.data.id}/${currentChapter.id}/${page.id}`;
    if (location.hash === route) movePage(1, { autoPlay: () => prefs.autoAdvance });
  },
  onCueChange: blockId => {
    for (const section of el('passage').querySelectorAll('.reading-block')) {
      const isMatch = Boolean(blockId) && section.dataset.blockId === blockId;
      section.classList.toggle('is-cue-active', isMatch);
      if (isMatch && prefs.followCues) {
        section.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }
});

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Falha ao carregar o conteúdo.');
  return response.json();
}

function formatRateLabel(rate) {
  return String(rate).replace('.', ',') + '×';
}

function applyPreferences() {
  document.documentElement.dataset.theme = prefs.theme;
  const themeColor = prefs.theme === 'dark' ? '#120d11' : prefs.theme === 'sepia' ? '#2a1d18' : '#261a20';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
  document.documentElement.style.setProperty('--reader-font-size', prefs.fontSize + 'px');
  el('font-size-label').textContent = prefs.fontSize + ' px';
  el('font-dec').disabled = prefs.fontSize <= 16;
  el('font-inc').disabled = prefs.fontSize >= 28;
  for (const btn of document.querySelectorAll('[data-theme-choice]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.themeChoice === prefs.theme));
  }
  for (const btn of document.querySelectorAll('[data-level]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.level === prefs.level));
  }
  el('translation').checked = prefs.showTranslation;
  el('toggle-translation').setAttribute('aria-pressed', String(prefs.showTranslation));
  el('toggle-translation-label').textContent = prefs.showTranslation ? 'Ocultar tradução' : 'Mostrar tradução';
  el('rate-select').value = String(prefs.rate);
  const rateText = formatRateLabel(prefs.rate);
  el('audio-rate-btn').textContent = rateText;
  el('audio-rate-speech-btn').textContent = rateText;
  el('follow-cues').checked = prefs.followCues;
  el('auto-advance').checked = prefs.autoAdvance;
  el('storage-notice').hidden = store.available;
}

function populateVoiceSelect() {
  const select = el('voice-select');
  const voices = speech.getVoices();
  select.replaceChildren();
  if (!speech.supported) {
    select.add(new Option('Indisponível neste aparelho', ''));
    select.disabled = true;
    return;
  }
  select.disabled = false;
  select.add(new Option('Automática (inglês)', ''));
  for (const v of voices) {
    const suffix = v.localService ? ' · local' : '';
    select.add(new Option(`${v.name} (${v.lang})${suffix}`, v.voiceURI));
  }
  if (prefs.voiceURI && voices.some(v => v.voiceURI === prefs.voiceURI)) {
    select.value = prefs.voiceURI;
  } else {
    select.value = '';
  }
}

function updateTopBar(viewId) {
  const backLink = el('nav-back');
  const titleText = el('header-title-text');
  const pagePill = el('header-page-pill');
  const settingsBtn = el('toggle-settings');

  if (viewId === 'view-reader' && currentBook && currentChapter) {
    backLink.href = `#/book/${currentBook.data.id}`;
    backLink.textContent = '← Sumário';
    titleText.textContent = currentChapter.title;
    titleText.removeAttribute('lang');
    pagePill.hidden = false;
    settingsBtn.hidden = false;
  } else if (viewId === 'view-book') {
    backLink.href = '#/';
    backLink.textContent = '← Biblioteca';
    titleText.textContent = 'Once Upon a Word';
    titleText.lang = 'en';
    pagePill.hidden = true;
    settingsBtn.hidden = true;
  } else {
    backLink.href = './index.html';
    backLink.textContent = '← Perfil';
    titleText.textContent = 'Once Upon a Word';
    titleText.lang = 'en';
    pagePill.hidden = true;
    settingsBtn.hidden = true;
  }
}

function showView(viewId) {
  for (const id of ['view-library', 'view-book', 'view-reader']) {
    el(id).hidden = id !== viewId;
  }
  el('audio-bar').hidden = viewId !== 'view-reader';
  updateTopBar(viewId);
  if (viewId !== 'view-reader') {
    immersive.setActive(false, { preservePosition: false, focus: false });
    el('settings-panel').hidden = true;
    el('toggle-settings').setAttribute('aria-expanded', 'false');
    player.stopAll();
    closeHelp();
    clearSelectionState();
  }
  layout.update();
}

function setStatus(message = '') {
  el('status').textContent = message;
}

function formattedRanges(text, ranges = []) {
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const { start, end } of ranges) {
    if (start > cursor) fragment.append(text.slice(cursor, start));
    const em = document.createElement('em');
    em.textContent = text.slice(start, end);
    fragment.append(em);
    cursor = end;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  return fragment;
}

function createFigure(img, baseUrl, rev) {
  const figure = document.createElement('figure');
  figure.className = 'page-illustration';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'illustration-btn';
  btn.setAttribute('aria-label', 'Ampliar ilustração: ' + img.alt);

  const imageUrl = new URL(img.src, baseUrl);
  imageUrl.searchParams.set('rev', rev);

  const image = document.createElement('img');
  image.src = imageUrl.href;
  image.alt = img.alt;
  image.loading = 'lazy';
  image.onerror = () => figure.remove();

  const hint = document.createElement('span');
  hint.className = 'illustration-zoom-hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = 'Ampliar';

  btn.onclick = () => openLightbox(imageUrl.href, img.alt);
  btn.append(image, hint);
  figure.append(btn);
  return figure;
}

function openLightbox(src, alt) {
  const dialog = el('lightbox');
  el('lightbox-img').src = src;
  el('lightbox-img').alt = alt;
  el('lightbox-caption').textContent = alt;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeLightbox() {
  const dialog = el('lightbox');
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
}

function renderSentenceNode(sentence, glossary, level, blockId) {
  const span = document.createElement('span');
  span.className = 'sentence';
  span.dataset.blockId = blockId;
  span.dataset.sentenceId = sentence.id;
  span.dataset.level = level;

  const resolved = resolveSentenceGlossary(sentence, glossary);
  const slices = segmentSentence(sentence.text, sentence.emphasis, resolved);
  for (const slice of slices) {
    let content;
    if (slice.italic) {
      content = document.createElement('em');
      content.textContent = slice.text;
    } else {
      content = document.createTextNode(slice.text);
    }

    if (slice.glossaryIndexes.length) {
      const hit = document.createElement('span');
      hit.className = 'glossary-hit';
      hit.dataset.glossaryIndexes = slice.glossaryIndexes.join(',');
      hit.append(content);
      span.append(hit);
    } else {
      span.append(content);
    }
  }
  return span;
}

function drawPassage() {
  const passage = el('passage');
  passage.replaceChildren();
  const page = currentChapter.pages[pageIndex];
  const level = prefs.level;

  for (const img of page.illustrations || []) {
    if (img.placement === 'before') {
      passage.append(createFigure(img, currentChapterUrl, currentChapter.contentRevision));
    }
  }

  for (const block of page.blocks) {
    const version = block.versions[level];
    const section = document.createElement('section');
    section.className = 'reading-block';
    section.dataset.blockId = block.id;

    const pEn = document.createElement('p');
    pEn.className = 'block-en';
    pEn.lang = 'en';
    version.sentences.forEach((sentence, index) => {
      if (index > 0) pEn.append(' ');
      pEn.append(renderSentenceNode(sentence, version.glossary, level, block.id));
    });
    section.append(pEn);

    const ptVisible = prefs.showTranslation || openPtBlocks.has(block.id);
    const pPt = document.createElement('p');
    pPt.className = 'block-pt';
    pPt.lang = 'pt-BR';
    pPt.hidden = !ptVisible;
    version.sentences.forEach((sentence, index) => {
      if (index > 0) pPt.append(' ');
      pPt.append(formattedRanges(sentence.pt, sentence.ptEmphasis));
    });
    section.append(pPt);

    const origVisible = openOriginalBlocks.has(block.id);
    const origWrap = document.createElement('div');
    origWrap.className = 'block-original';
    origWrap.lang = 'pt-BR';
    origWrap.hidden = !origVisible;
    const origLabel = document.createElement('span');
    origLabel.className = 'original-label';
    origLabel.textContent = 'Original da autora';
    const origText = document.createElement('p');
    origText.append(formattedRanges(block.originalPt, block.originalEmphasis));
    origWrap.append(origLabel, origText);
    section.append(origWrap);

    const actions = document.createElement('div');
    actions.className = 'block-actions';

    const btnListen = document.createElement('button');
    btnListen.type = 'button';
    btnListen.className = 'block-action-btn';
    btnListen.textContent = 'Ouvir bloco';
    btnListen.disabled = !speech.supported;
    btnListen.onclick = () => player.speakSentences(version.sentences.map(s => s.text));

    const btnPt = document.createElement('button');
    btnPt.type = 'button';
    btnPt.className = 'block-action-btn';
    btnPt.textContent = 'Tradução';
    btnPt.setAttribute('aria-expanded', String(ptVisible));
    btnPt.onclick = () => {
      const next = pPt.hidden;
      pPt.hidden = !next;
      if (next) openPtBlocks.add(block.id);
      else openPtBlocks.delete(block.id);
      btnPt.setAttribute('aria-expanded', String(next));
    };

    const btnOrig = document.createElement('button');
    btnOrig.type = 'button';
    btnOrig.className = 'block-action-btn';
    btnOrig.textContent = 'Original PT';
    btnOrig.setAttribute('aria-expanded', String(origVisible));
    btnOrig.onclick = () => {
      const next = origWrap.hidden;
      origWrap.hidden = !next;
      if (next) openOriginalBlocks.add(block.id);
      else openOriginalBlocks.delete(block.id);
      btnOrig.setAttribute('aria-expanded', String(next));
    };

    const btnSentences = document.createElement('button');
    btnSentences.type = 'button';
    btnSentences.className = 'block-action-btn';
    btnSentences.dataset.action = 'sentences';
    btnSentences.textContent = 'Ajuda por frase';
    btnSentences.onclick = () => openBlockSentenceHelp(block);

    actions.append(btnListen, btnPt, btnOrig, btnSentences);
    section.append(actions);
    passage.append(section);

    for (const img of page.illustrations || []) {
      if (img.placement === 'afterBlock' && img.afterBlockId === block.id) {
        passage.append(createFigure(img, currentChapterUrl, currentChapter.contentRevision));
      }
    }
  }

  renderPageGlossary(page, level);
}

function renderPageGlossary(page, level) {
  const terms = pageGlossaryTerms(page, level);
  const section = el('page-glossary');
  const container = el('glossary-pills');
  container.replaceChildren();
  if (!terms.length) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  for (const item of terms) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'glossary-pill';
    btn.textContent = item.entry.surface;
    btn.onclick = () => openHelpResult({
      kind: 'glossary',
      label: 'Significado neste contexto',
      surface: item.entry.surface,
      matches: [item.entry],
      sentence: item.sentence
    });
    container.append(btn);
  }
}

function closeHelp() {
  el('help-panel').hidden = true;
}

function createSpeakButton(text, label = 'Ouvir') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'help-speak-btn';
  btn.textContent = label;
  btn.disabled = !speech.supported;
  btn.onclick = () => player.speakSnippet(text);
  return btn;
}

function openHelpResult(result) {
  if (!result) return;
  el('help-badge').textContent = result.label;
  el('help-title').textContent = result.surface;
  const body = el('help-body');
  body.replaceChildren();

  if (result.notice) {
    const notice = document.createElement('p');
    notice.className = 'help-notice';
    notice.textContent = result.notice;
    body.append(notice);
  }

  if (result.matches?.length) {
    for (const match of result.matches) {
      const card = document.createElement('div');
      card.className = 'help-match';
      const titleRow = document.createElement('div');
      titleRow.className = 'help-match-head';
      const headWord = document.createElement('strong');
      headWord.lang = 'en';
      headWord.textContent = match.surface || match.en || result.surface;
      titleRow.append(headWord, createSpeakButton(match.surface || match.en || result.surface, 'Ouvir expressão'));
      card.append(titleRow);

      const meaning = document.createElement('p');
      meaning.className = 'help-meaning';
      meaning.textContent = match.pt;
      card.append(meaning);

      if (match.lemma) {
        const lemma = document.createElement('p');
        lemma.className = 'help-extra';
        lemma.textContent = 'Forma base: ' + match.lemma;
        card.append(lemma);
      }
      if (match.pronunciation) {
        const pron = document.createElement('p');
        pron.className = 'help-extra';
        pron.textContent = 'Pronúncia: ' + match.pronunciation;
        card.append(pron);
      }
      if (match.note) {
        const note = document.createElement('p');
        note.className = 'help-extra';
        note.textContent = match.note;
        card.append(note);
      }
      if (match.example) {
        const ex = document.createElement('p');
        ex.className = 'help-example';
        ex.lang = 'en';
        ex.textContent = match.example;
        card.append(ex);
        if (match.examplePt) {
          const exPt = document.createElement('p');
          exPt.className = 'help-example-pt';
          exPt.textContent = match.examplePt;
          card.append(exPt);
        }
      }
      body.append(card);
    }
  }

  if (result.sentence) {
    const context = document.createElement('div');
    context.className = 'help-sentence';
    const ctxHead = document.createElement('div');
    ctxHead.className = 'help-match-head';
    const ctxLabel = document.createElement('span');
    ctxLabel.className = 'help-sublabel';
    ctxLabel.textContent = 'Frase no texto';
    ctxHead.append(ctxLabel, createSpeakButton(result.sentence.text, 'Ouvir frase'));
    const en = document.createElement('p');
    en.lang = 'en';
    en.textContent = result.sentence.text;
    const pt = document.createElement('p');
    pt.className = 'help-meaning';
    pt.textContent = result.sentence.pt;
    context.append(ctxHead, en, pt);
    body.append(context);
  } else if (result.sentences?.length) {
    const head = document.createElement('div');
    head.className = 'help-match-head';
    const sub = document.createElement('span');
    sub.className = 'help-sublabel';
    sub.textContent = result.sentences.length > 1 ? 'Frases selecionadas' : 'Frase correspondente';
    head.append(sub, createSpeakButton(result.surface, 'Ouvir trecho'));
    body.append(head);

    for (const s of result.sentences) {
      const item = document.createElement('div');
      item.className = 'help-sentence';
      const enRow = document.createElement('div');
      enRow.className = 'help-match-head';
      const en = document.createElement('p');
      en.lang = 'en';
      en.textContent = s.text;
      enRow.append(en, createSpeakButton(s.text, 'Ouvir frase'));
      const pt = document.createElement('p');
      pt.className = 'help-meaning';
      pt.textContent = s.pt;
      item.append(enRow, pt);
      body.append(item);
    }
  }

  el('help-panel').hidden = false;
  el('help-close').focus();
}

function openBlockSentenceHelp(block) {
  const version = block.versions[prefs.level];
  el('help-badge').textContent = 'Ajuda por frase';
  el('help-title').textContent = 'Frases do parágrafo';
  const body = el('help-body');
  body.replaceChildren();

  for (const s of version.sentences) {
    const item = document.createElement('div');
    item.className = 'help-sentence';
    const row = document.createElement('div');
    row.className = 'help-match-head';
    const en = document.createElement('p');
    en.lang = 'en';
    en.textContent = s.text;
    row.append(en, createSpeakButton(s.text, 'Ouvir frase'));
    const pt = document.createElement('p');
    pt.className = 'help-meaning';
    pt.textContent = s.pt;
    item.append(row, pt);

    const terms = resolveSentenceGlossary(s, version.glossary);
    if (terms.length) {
      const list = document.createElement('ul');
      list.className = 'help-term-list';
      for (const t of terms) {
        const li = document.createElement('li');
        const strong = document.createElement('strong');
        strong.lang = 'en';
        strong.textContent = t.surface;
        li.append(strong, ' — ', t.pt);
        list.append(li);
      }
      item.append(list);
    }
    body.append(item);
  }

  el('help-panel').hidden = false;
  el('help-close').focus();
}

function getTopVisibleBlock() {
  const blocks = [...el('passage').querySelectorAll('.reading-block')];
  const { top } = layout.measure();
  return blocks.find(b => b.getBoundingClientRect().bottom > top) || blocks[0];
}

function saveCurrentProgress(blockIdOverride) {
  if (!currentBook || !currentChapter) return;
  const page = currentChapter.pages[pageIndex];
  if (!page) return;
  const blockId = blockIdOverride || getTopVisibleBlock()?.dataset.blockId || page.blocks[0]?.id || '';
  store.saveProgress({
    bookId: currentBook.data.id,
    chapterId: currentChapter.id,
    pageId: page.id,
    blockId,
    level: prefs.level
  });
}

function updateChapterEnd() {
  const isLast = pageIndex === currentChapter.pages.length - 1;
  const endBox = el('chapter-end');
  if (!isLast) {
    endBox.hidden = true;
    return;
  }
  endBox.hidden = false;
  const chapters = currentBook.data.chapters;
  const idx = chapters.findIndex(c => c.id === currentChapter.id);
  const nextChapter = idx >= 0 ? chapters[idx + 1] : null;
  const nextBtn = el('next-chapter');

  if (nextChapter) {
    el('chapter-end-text').textContent = `Fim de "${currentChapter.title}".`;
    nextBtn.hidden = false;
    nextBtn.textContent = `Próximo: ${nextChapter.title}`;
    nextBtn.onclick = () => {
      location.hash = `#/read/${currentBook.data.id}/${nextChapter.id}`;
    };
  } else {
    el('chapter-end-text').textContent = `Você chegou ao fim de "${currentChapter.title}".`;
    nextBtn.hidden = true;
  }
}

function movePage(step, options) {
  const target = pageIndex + step;
  if (!currentChapter || target < 0 || target >= currentChapter.pages.length) return;
  pageIndex = target;
  return showPage(options);
}

async function showPage({ preserveBlockId = '', scrollToBlockId = '', syncHash = true, autoPlay } = {}) {
  closeHelp();
  clearSelectionState();
  const page = currentChapter.pages[pageIndex];
  if (!page) return;

  if (syncHash) {
    const targetHash = `#/read/${currentBook.data.id}/${currentChapter.id}/${page.id}`;
    if (location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
  }

  el('chapter-eyebrow').textContent = `CAPÍTULO ${currentChapter.number} · PÁGINA ${pageIndex + 1} DE ${currentChapter.pages.length}`;
  el('chapter-heading').textContent = currentChapter.title;
  el('header-page-pill').textContent = `${pageIndex + 1} / ${currentChapter.pages.length}`;
  el('position').textContent = `Página ${pageIndex + 1} de ${currentChapter.pages.length}`;
  el('prev').disabled = pageIndex === 0;
  el('next').disabled = pageIndex === currentChapter.pages.length - 1;

  drawPassage();
  updateChapterEnd();
  layout.update();

  const focusBlockId = preserveBlockId || scrollToBlockId;
  if (focusBlockId) {
    const target = el('passage').querySelector(`.reading-block[data-block-id="${CSS.escape(focusBlockId)}"]`);
    if (target) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  } else {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  saveCurrentProgress(focusBlockId);

  await player.loadPage({
    chapter: currentChapter,
    chapterUrl: currentChapterUrl,
    page,
    level: prefs.level,
    rate: prefs.rate,
    voiceURI: prefs.voiceURI,
    followCues: prefs.followCues,
    autoPlay
  });
}

async function ensureTerminology(book) {
  if (terminologyCache.has(book.data.id)) return terminologyCache.get(book.data.id);
  if (!book.data.terminology) {
    terminologyCache.set(book.data.id, []);
    return [];
  }
  try {
    const url = new URL(book.data.terminology, book.url);
    url.searchParams.set('rev', book.data.contentRevision);
    const data = await fetchJson(url);
    const terms = Array.isArray(data.terms) ? data.terms : [];
    terminologyCache.set(book.data.id, terms);
    return terms;
  } catch {
    terminologyCache.set(book.data.id, []);
    return [];
  }
}

async function loadChapterData(book, chapterEntry) {
  const key = `${book.data.id}/${chapterEntry.id}@${book.data.contentRevision}`;
  if (chapterCache.has(key)) return chapterCache.get(key);
  const url = chapterDownloadUrl(book, chapterEntry);
  const data = await fetchJson(url);
  const record = { data, url };
  chapterCache.set(key, record);
  return record;
}

function createBookCoverOrEmblem(book) {
  if (book.data.cover) {
    const coverUrl = new URL(book.data.cover, book.url);
    coverUrl.searchParams.set('rev', book.data.contentRevision);
    const img = document.createElement('img');
    img.className = 'book-cover';
    img.src = coverUrl.href;
    img.alt = `Capa de ${book.data.title}`;
    img.onerror = () => img.replaceWith(createMonogram(book.data.title));
    return img;
  }
  return createMonogram(book.data.title);
}

function createMonogram(title) {
  const wrap = document.createElement('div');
  wrap.className = 'book-monogram';
  wrap.setAttribute('aria-hidden', 'true');
  const mark = document.createElement('span');
  mark.className = 'book-monogram-letter';
  mark.textContent = (title || 'O').trim().charAt(0).toUpperCase();
  const star = document.createElement('span');
  star.className = 'book-monogram-star';
  star.textContent = '✦';
  wrap.append(star, mark);
  return wrap;
}

function renderLibraryView() {
  showView('view-library');
  setStatus('');

  const last = store.getLastProgress();
  const resumeCard = el('resume-card');
  const resumeBook = last ? bookMap.get(last.bookId) : null;
  const resumeChapter = resumeBook?.data.chapters.find(c => c.id === last.chapterId);

  if (resumeBook && resumeChapter) {
    resumeCard.hidden = false;
    el('resume-meta').textContent = `${resumeBook.data.title} · ${resumeChapter.title}`;
    el('resume-btn').onclick = () => {
      location.hash = `#/read/${resumeBook.data.id}/${resumeChapter.id}/${last.pageId}`;
    };
  } else {
    resumeCard.hidden = true;
  }

  const list = el('book-list');
  list.replaceChildren();
  for (const book of books) {
    const card = document.createElement('article');
    card.className = 'book-card';
    card.append(createBookCoverOrEmblem(book));

    const body = document.createElement('div');
    body.className = 'book-card-body';
    const title = document.createElement('h2');
    title.textContent = book.data.title;
    body.append(title);

    if (book.data.author) {
      const author = document.createElement('p');
      author.className = 'book-author';
      author.textContent = book.data.author;
      body.append(author);
    }
    if (book.data.description) {
      const desc = document.createElement('p');
      desc.className = 'book-desc';
      desc.textContent = book.data.description;
      body.append(desc);
    }

    const meta = document.createElement('p');
    meta.className = 'book-chapters-count';
    const count = book.data.chapters.length;
    meta.textContent = count === 1 ? '1 capítulo disponível' : `${count} capítulos disponíveis`;
    body.append(meta);

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'primary-btn';
    openBtn.textContent = 'Abrir obra';
    openBtn.onclick = () => {
      location.hash = `#/book/${book.data.id}`;
    };
    body.append(openBtn);
    card.append(body);
    list.append(card);
  }
}

function createDownloadControls(book, entry) {
  let storage;
  try { storage = window.caches; } catch { return null; }
  if (!window.isSecureContext || !storage || !navigator.serviceWorker) return null;
  const downloads = createDownloads(new URL('./', location.href).href, { storage });
  const controls = document.createElement('div');
  controls.className = 'chapter-download';
  const options = document.createElement('button');
  options.type = 'button';
  options.textContent = 'Baixar capítulo';
  options.setAttribute('aria-expanded', 'false');
  const form = document.createElement('form');
  form.className = 'download-options';
  form.hidden = true;
  const fieldset = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Incluir narração';
  fieldset.append(legend);
  for (const [level, label] of Object.entries(offlineLevels)) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'level';
    input.value = level;
    const choice = document.createElement('label');
    choice.append(input, ' ' + label);
    fieldset.append(choice);
  }
  const hint = document.createElement('p');
  hint.textContent = 'Texto e ilustrações sempre incluídos. A narração inclui as faixas disponíveis nos níveis marcados.';
  const save = document.createElement('button');
  save.type = 'submit';
  save.textContent = 'Salvar para uso offline';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remover download';
  remove.hidden = true;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const readingSize = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const formatSize = bytes => bytes < 1048576 ? readingSize.format(bytes / 1024) + ' KiB'
    : readingSize.format(bytes / 1048576) + ' MiB';
  let record;
  const update = saved => {
    record = saved;
    options.textContent = saved ? 'Opções do download' : 'Baixar capítulo';
    remove.hidden = !saved;
    for (const input of fieldset.querySelectorAll('input')) input.checked = saved?.levels.includes(input.value) ?? false;
    if (!saved) { status.textContent = ''; return; }
    const audio = saved.levels.map(level => offlineLevels[level]).join(', ');
    const version = saved.bookRevision === book.data.contentRevision ? 'Disponível offline' : 'Revisão anterior disponível offline';
    status.textContent = version + ' · ' + formatSize(saved.bytes) + (audio ? ' · Narração: ' + audio : '');
  };
  options.onclick = () => {
    form.hidden = !form.hidden;
    options.setAttribute('aria-expanded', String(!form.hidden));
  };
  const busy = value => {
    fieldset.disabled = value;
    save.disabled = value;
    remove.disabled = value;
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!navigator.serviceWorker.controller) {
      status.textContent = 'Recarregue a página com conexão para ativar os downloads.';
      return;
    }
    const levels = new FormData(form).getAll('level');
    busy(true);
    status.textContent = 'Preparando o download…';
    try {
      update(await downloads.download({ book, entry, levels, onProgress: ({ done, total, bytes }) => {
        status.textContent = `Baixando ${done} de ${total} arquivos · ${formatSize(bytes)}`;
      } }));
    } catch (error) {
      status.textContent = (error.name === 'QuotaExceededError' ? 'Espaço insuficiente no navegador.' :
        'Falha no download. ' + (navigator.onLine ? error.message : 'Verifique a conexão.')) +
        (record ? ' A cópia anterior foi preservada.' : '');
    } finally {
      busy(false);
    }
  };
  remove.onclick = async () => {
    busy(true);
    try {
      await downloads.remove(book.data.id, entry.id);
      update(null);
      status.textContent = 'Download removido.';
    } catch {
      status.textContent = 'Não foi possível remover o download.';
    } finally {
      busy(false);
    }
  };
  form.append(fieldset, hint, save, remove);
  controls.append(options, form, status);
  downloads.info(book.data.id, entry.id).then(update).catch(() => {
    status.textContent = 'Armazenamento offline indisponível.';
    options.disabled = true;
  });
  return controls;
}

function renderBookView(bookId) {
  const book = bookMap.get(bookId) || books[0];
  if (!book) {
    setStatus('Obra não encontrada.');
    return;
  }
  currentBook = book;
  showView('view-book');
  setStatus('');

  const header = el('book-header');
  header.replaceChildren();
  header.append(createBookCoverOrEmblem(book));

  const info = document.createElement('div');
  info.className = 'book-header-info';
  const h1 = document.createElement('h1');
  h1.textContent = book.data.title;
  info.append(h1);
  if (book.data.author) {
    const author = document.createElement('p');
    author.className = 'book-author';
    author.textContent = book.data.author;
    info.append(author);
  }
  if (book.data.description) {
    const desc = document.createElement('p');
    desc.className = 'book-desc';
    desc.textContent = book.data.description;
    info.append(desc);
  }

  const saved = store.getBookProgress(book.data.id);
  const firstChapter = book.data.chapters[0];
  if (firstChapter) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'primary-btn';
    const savedChap = saved && book.data.chapters.find(c => c.id === saved.chapterId);
    if (savedChap) {
      action.textContent = `Continuar · ${savedChap.title}`;
      action.onclick = () => {
        location.hash = `#/read/${book.data.id}/${savedChap.id}/${saved.pageId}`;
      };
    } else {
      action.textContent = 'Começar leitura';
      action.onclick = () => {
        location.hash = `#/read/${book.data.id}/${firstChapter.id}`;
      };
    }
    info.append(action);
  }
  header.append(info);

  const list = el('chapter-list');
  list.replaceChildren();
  if (!book.data.chapters.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Esta obra ainda não tem capítulos.';
    list.append(empty);
    return;
  }

  book.data.chapters.forEach((chapterEntry, index) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-row';

    const title = document.createElement('span');
    title.className = 'chapter-row-title';
    title.textContent = `${index + 1}. ${chapterEntry.title}`;
    btn.append(title);

    if (saved?.chapterId === chapterEntry.id) {
      const badge = document.createElement('span');
      badge.className = 'chapter-badge';
      badge.textContent = 'Última posição';
      btn.append(badge);
    }

    btn.onclick = () => {
      const pagePart = saved?.chapterId === chapterEntry.id && saved.pageId ? `/${saved.pageId}` : '';
      location.hash = `#/read/${book.data.id}/${chapterEntry.id}${pagePart}`;
    };
    li.append(btn);
    const offline = createDownloadControls(book, chapterEntry);
    if (offline) li.append(offline);
    list.append(li);
  });
}

async function renderReadView(bookId, chapterId, pageId) {
  const request = ++routeLoadId;
  player.stopAll();
  const book = bookMap.get(bookId) || books[0];
  if (!book) {
    setStatus('Obra não encontrada.');
    return;
  }
  const chapterEntry = book.data.chapters.find(c => c.id === chapterId) || book.data.chapters[0];
  if (!chapterEntry) {
    setStatus('Este livro ainda não tem capítulos.');
    return;
  }

  currentBook = book;
  openPtBlocks = new Set();
  openOriginalBlocks = new Set();
  setStatus('Carregando capítulo…');

  try {
    const [{ data, url }] = await Promise.all([
      loadChapterData(book, chapterEntry),
      ensureTerminology(book)
    ]);
    if (request !== routeLoadId) return;

    currentChapter = data;
    currentChapterUrl = url;

    const saved = store.getBookProgress(book.data.id);
    if (pageId) {
      const idx = currentChapter.pages.findIndex(p => p.id === pageId);
      pageIndex = idx >= 0 ? idx : 0;
    } else if (saved?.chapterId === currentChapter.id) {
      const pos = resolveSavedPosition(saved, currentChapter);
      pageIndex = pos.pageIndex;
    } else {
      pageIndex = 0;
    }

    const scrollToBlockId = !pageId && saved?.chapterId === currentChapter.id
      ? resolveSavedPosition(saved, currentChapter).blockId
      : '';

    setStatus('');
    showView('view-reader');
    await showPage({ scrollToBlockId, syncHash: true });
  } catch (error) {
    if (request === routeLoadId) {
      setStatus(error.message || 'Falha ao carregar o capítulo.');
    }
  }
}

async function syncRoute() {
  const hash = location.hash || '#/';
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'read' && parts[1]) {
    await renderReadView(parts[1], parts[2], parts[3]);
    return;
  }
  routeLoadId++;
  if (parts[0] === 'book' && parts[1]) {
    renderBookView(parts[1]);
    return;
  }
  renderLibraryView();
}

function textLengthUpTo(sentenceEl, container, offset) {
  if (container === sentenceEl) {
    let total = 0;
    const limit = Math.min(offset, sentenceEl.childNodes.length);
    for (let i = 0; i < limit; i++) {
      total += sentenceEl.childNodes[i].textContent.length;
    }
    return total;
  }
  const walker = document.createTreeWalker(sentenceEl, NodeFilter.SHOW_TEXT);
  let total = 0;
  let node;
  while ((node = walker.nextNode())) {
    if (node === container) {
      return total + Math.min(offset, node.nodeValue.length);
    }
    total += node.nodeValue.length;
  }
  return total;
}

function elementStartOffsetInSentence(sentenceEl, targetEl) {
  const walker = document.createTreeWalker(sentenceEl, NodeFilter.SHOW_TEXT);
  let total = 0;
  let node;
  while ((node = walker.nextNode())) {
    if (targetEl.contains(node)) return total;
    total += node.nodeValue.length;
  }
  return null;
}

function extractSelectionPayload(selection) {
  if (!selection || !selection.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const passage = el('passage');
  if (!passage.contains(range.commonAncestorContainer)) return null;

  for (const forbidden of passage.querySelectorAll('.block-pt, .block-original, .block-actions')) {
    if (range.intersectsNode(forbidden)) return null;
  }

  const hits = [];
  for (const sentenceEl of passage.querySelectorAll('.sentence')) {
    if (!range.intersectsNode(sentenceEl)) continue;
    const totalLen = sentenceEl.textContent.length;
    const start = sentenceEl.contains(range.startContainer)
      ? textLengthUpTo(sentenceEl, range.startContainer, range.startOffset)
      : 0;
    const end = sentenceEl.contains(range.endContainer)
      ? textLengthUpTo(sentenceEl, range.endContainer, range.endOffset)
      : totalLen;
    if (end > start) {
      hits.push({
        blockId: sentenceEl.dataset.blockId,
        sentenceId: sentenceEl.dataset.sentenceId,
        start,
        end
      });
    }
  }
  const text = selection.toString().trim();
  if (!hits.length || !text) return null;
  return { text, hits };
}

function clearSelectionState() {
  activeSelection = null;
  el('pronounce').disabled = true;
  el('selection-bar').hidden = true;
}

function refreshSelectionSnapshot() {
  if (document.activeElement === el('pronounce') || document.activeElement === el('help-selection') || document.activeElement === el('speak-selection')) {
    return;
  }
  const payload = extractSelectionPayload(window.getSelection());
  activeSelection = payload;
  el('pronounce').disabled = !speech.supported || !payload;
  el('selection-bar').hidden = !payload;
  el('speak-selection').disabled = !speech.supported || !payload;
}

function scheduleSelectionSnapshot() {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(refreshSelectionSnapshot, 120);
}

function openSelectionHelp() {
  if (!activeSelection || !currentBook || !currentChapter) return;
  const page = currentChapter.pages[pageIndex];
  const terminology = terminologyCache.get(currentBook.data.id) || [];
  const result = lookupSelection({
    page,
    level: prefs.level,
    selection: activeSelection,
    terminology
  });
  if (result) openHelpResult(result);
}

function handlePassageClick(event) {
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed) return;
  const hitEl = event.target.closest('.glossary-hit');
  if (!hitEl) return;
  const sentenceEl = hitEl.closest('.sentence');
  if (!sentenceEl) return;
  const offset = elementStartOffsetInSentence(sentenceEl, hitEl);
  if (offset === null) return;
  const page = currentChapter.pages[pageIndex];
  const terminology = terminologyCache.get(currentBook.data.id) || [];
  const result = lookupSelection({
    page,
    level: prefs.level,
    selection: {
      text: hitEl.textContent,
      hits: [{
        blockId: sentenceEl.dataset.blockId,
        sentenceId: sentenceEl.dataset.sentenceId,
        start: offset,
        end: offset
      }]
    },
    terminology
  });
  if (result) openHelpResult(result);
}

async function switchLevel(nextLevel) {
  if (nextLevel === prefs.level || !currentChapter) return;
  const preserveBlockId = getTopVisibleBlock()?.dataset.blockId;
  prefs = store.savePreferences({ level: nextLevel });
  applyPreferences();
  await showPage({ preserveBlockId, syncHash: false });
}

function cycleRate() {
  const idx = RATES.indexOf(prefs.rate);
  const next = RATES[(idx + 1) % RATES.length];
  prefs = store.savePreferences({ rate: next });
  applyPreferences();
  player.setRate(prefs.rate);
}

function bindEvents() {
  bindPageSwipe(el('view-reader'), {
    getPage: () => el('view-reader').hidden || !el('help-panel').hidden || el('lightbox').open
      ? null : currentChapter?.pages[pageIndex],
    onNavigate: movePage
  });
  el('toggle-settings').onclick = () => {
    const panel = el('settings-panel');
    const next = panel.hidden;
    panel.hidden = !next;
    el('toggle-settings').setAttribute('aria-expanded', String(next));
  };

  for (const btn of document.querySelectorAll('[data-theme-choice]')) {
    btn.onclick = () => {
      prefs = store.savePreferences({ theme: btn.dataset.themeChoice });
      applyPreferences();
    };
  }

  el('font-dec').onclick = () => {
    prefs = store.savePreferences({ fontSize: prefs.fontSize - 2 });
    applyPreferences();
  };

  el('font-inc').onclick = () => {
    prefs = store.savePreferences({ fontSize: prefs.fontSize + 2 });
    applyPreferences();
  };

  const onTranslationToggle = checked => {
    prefs = store.savePreferences({ showTranslation: checked });
    openPtBlocks.clear();
    applyPreferences();
    if (currentChapter) drawPassage();
  };

  el('translation').onchange = () => onTranslationToggle(el('translation').checked);
  el('toggle-translation').onclick = () => onTranslationToggle(!prefs.showTranslation);

  el('voice-select').onchange = () => {
    prefs = store.savePreferences({ voiceURI: el('voice-select').value });
    player.setVoice(prefs.voiceURI);
  };

  el('rate-select').onchange = () => {
    prefs = store.savePreferences({ rate: Number(el('rate-select').value) });
    applyPreferences();
    player.setRate(prefs.rate);
  };

  el('audio-rate-btn').onclick = cycleRate;
  el('audio-rate-speech-btn').onclick = cycleRate;

  el('follow-cues').onchange = () => {
    prefs = store.savePreferences({ followCues: el('follow-cues').checked });
    player.setFollowCues(prefs.followCues);
  };
  el('auto-advance').onchange = () => {
    prefs = store.savePreferences({ autoAdvance: el('auto-advance').checked });
  };

  for (const btn of document.querySelectorAll('[data-level]')) {
    btn.onclick = () => switchLevel(btn.dataset.level);
  }

  el('prev').onclick = () => movePage(-1);
  el('next').onclick = () => movePage(1);

  el('end-to-book').onclick = () => {
    if (currentBook) location.hash = `#/book/${currentBook.data.id}`;
  };
  el('end-to-library').onclick = () => { location.hash = '#/'; };

  el('passage').addEventListener('click', handlePassageClick);
  el('passage').addEventListener('pointerup', scheduleSelectionSnapshot);
  document.addEventListener('selectionchange', scheduleSelectionSnapshot);

  for (const btn of [el('pronounce'), el('help-selection'), el('speak-selection')]) {
    btn.onpointerdown = event => event.preventDefault();
  }
  el('pronounce').onclick = () => {
    if (activeSelection) player.speakSnippet(activeSelection.text);
  };
  el('speak-selection').onclick = () => {
    if (activeSelection) player.speakSnippet(activeSelection.text);
  };
  el('help-selection').onclick = openSelectionHelp;

  el('help-close').onclick = closeHelp;
  el('lightbox-close').onclick = closeLightbox;
  el('lightbox').addEventListener('click', event => {
    if (event.target === el('lightbox')) closeLightbox();
  });

  document.addEventListener('pointerdown', event => {
    const panel = el('help-panel');
    if (panel.hidden) return;
    if (panel.contains(event.target)) return;
    if (event.target.closest('.glossary-hit, .glossary-pill, #help-selection, [data-action="sentences"]')) return;
    closeHelp();
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (el('lightbox').open) closeLightbox();
      else if (!el('help-panel').hidden) closeHelp();
      else if (immersive.isActive()) immersive.setActive(false);
      return;
    }
    if (el('view-reader').hidden || !el('help-panel').hidden || el('lightbox').open) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;

    if (event.key === 'ArrowLeft') movePage(-1);
    else if (event.key === 'ArrowRight') movePage(1);
  });

  window.addEventListener('scroll', () => {
    if (el('view-reader').hidden || !currentChapter) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => saveCurrentProgress(), 250);
  }, { passive: true });

  window.addEventListener('hashchange', () => { syncRoute(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') player.savePosition();
  });
  window.addEventListener('pagehide', () => {
    saveCurrentProgress();
    player.stopAll();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && currentChapter && !el('view-reader').hidden) {
      showPage({ syncHash: false });
    }
  });
}

async function start() {
  applyPreferences();
  populateVoiceSelect();
  bindEvents();

  setStatus('Carregando biblioteca…');
  const catalogUrl = new URL('./content/library.json', location.href);
  const catalog = await fetchJson(catalogUrl);
  const missing = [];
  for (const entry of catalog.books) {
    const bookUrl = new URL(entry.path, catalogUrl);
    let data;
    try {
      data = await fetchJson(bookUrl);
    } catch (error) {
      missing.push(error);
      continue;
    }
    const record = { data, url: bookUrl };
    books.push(record);
    bookMap.set(data.id, record);
  }
  if (!books.length) {
    if (missing.length) throw missing[0];
    setStatus('A biblioteca ainda não tem obras.');
    return;
  }
  await syncRoute();
}

if (location.protocol !== 'file:') {
  start().catch(error => setStatus(error.message || 'Falha ao abrir a biblioteca.'));
}

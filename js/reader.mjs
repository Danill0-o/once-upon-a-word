import { createAudioPlayer } from './audio-player.mjs';
import { createImmersiveMode } from './immersive.mjs';
import { createAudiobookMediaSession } from './media-session.mjs';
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
import { createSleepTimer } from './sleep-timer.mjs';
import { createStore, resolveFavoriteTarget, resolveSavedPosition } from './storage.mjs';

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
let monogramCounter = 0;
let pageTurnAnimation = null;
let lastDragOffset = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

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
  onTrackChange: updateAudiobookMedia,
  onPageEnd: page => {
    if (currentChapter?.pages[pageIndex] !== page || !mayContinueAudio()) return;
    if (matchesPageRoute(isAudiobook() ? 'listen' : 'read', page)) {
      movePage(1, { autoPlay: mayContinueAudio });
    }
  },
  onCueChange: blockId => {
    if (el('view-reader').hidden) return;
    for (const section of el('passage').querySelectorAll('.reading-block')) {
      const isMatch = Boolean(blockId) && section.dataset.blockId === blockId;
      section.classList.toggle('is-cue-active', isMatch);
      if (isMatch && prefs.followCues && !readingDialogOpen()) {
        section.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }
});

const sleepTimer = createSleepTimer(() => {
  player.pausePlayback();
  el('sleep-timer').value = '0';
  el('sleep-timer-status').textContent = 'Tempo encerrado. Narração pausada.';
});

const audiobookMedia = createAudiobookMediaSession({
  audio: el('track'),
  player,
  canControl: () => {
    const page = currentChapter?.pages[pageIndex];
    return isAudiobook() && page && matchesPageRoute('listen', page) && !sleepTimer.check();
  },
  navigate: step => {
    const wasPlaying = !el('track').paused && !el('track').ended;
    movePage(step, { autoPlay: () => wasPlaying && isAudiobook() && !sleepTimer.check() });
  }
});

function updateAudiobookMedia(page) {
  if (!page || !isAudiobook() || currentChapter?.pages[pageIndex] !== page) {
    audiobookMedia.setTrack(null);
    return;
  }
  audiobookMedia.setTrack({
    hasPrevious: pageIndex > 0,
    hasNext: pageIndex < currentChapter.pages.length - 1,
    metadata: {
      title: `${currentChapter.title} · Página ${pageIndex + 1} de ${currentChapter.pages.length}`,
      album: currentBook.data.title,
      artist: currentBook.data.author || '',
      artwork: [{ src: new URL('./assets/icons/app-512.png', location.href).href, sizes: '512x512', type: 'image/png' }]
    }
  });
}

function isAudiobook() {
  return !el('view-audiobook').hidden;
}

function mayContinueAudio() {
  if (isAudiobook()) return !sleepTimer.check();
  return !el('view-reader').hidden && !readingDialogOpen() && prefs.autoAdvance;
}

function readingDialogOpen() {
  return el('compare-dialog').open || el('page-picker').open;
}

function pageRoute(mode, page, blockId) {
  const route = `#/${mode}/${currentBook.data.id}/${currentChapter.id}/${page.id}`;
  return blockId ? route + '/' + blockId : route;
}

function matchesPageRoute(mode, page) {
  const route = pageRoute(mode, page);
  return location.hash === route
    || (mode === 'read' && location.hash.startsWith(route + '/'));
}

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
  const toggleBtn = el('toggle-translation');
  toggleBtn.setAttribute('aria-pressed', String(prefs.showTranslation));
  const translationTitle = prefs.showTranslation ? 'Ocultar tradução em português' : 'Mostrar tradução em português';
  toggleBtn.setAttribute('aria-label', translationTitle);
  toggleBtn.title = translationTitle;
  el('toggle-translation-label').textContent = 'Tradução';
  el('rate-select').value = String(prefs.rate);
  const rateText = formatRateLabel(prefs.rate);
  el('audio-rate-btn').textContent = rateText;
  el('audio-rate-speech-btn').textContent = rateText;
  el('follow-cues').checked = prefs.followCues;
  el('auto-advance').checked = prefs.autoAdvance;
  el('storage-notice').hidden = store.available;
}

function setSettingsOpen(open, { focus = true } = {}) {
  const panel = el('settings-panel');
  const button = el('toggle-settings');
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (!focus) return;
  if (open) {
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'start', behavior: 'instant' });
  } else {
    button.focus({ preventScroll: true });
  }
}

function updateTopBar(viewId) {
  const backLink = el('nav-back');
  const titleText = el('header-title-text');
  const pagePill = el('header-page-pill');
  const settingsBtn = el('toggle-settings');

  if ((viewId === 'view-reader' || viewId === 'view-audiobook') && currentBook && currentChapter) {
    backLink.href = `#/book/${currentBook.data.id}`;
    backLink.textContent = '← Sumário';
    titleText.textContent = currentChapter.title;
    titleText.removeAttribute('lang');
    pagePill.hidden = false;
    settingsBtn.hidden = viewId !== 'view-reader';
  } else if (viewId === 'view-book' || viewId === 'view-favorites') {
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
  el('compare-dialog').close?.();
  el('page-picker').close?.();
  const listening = viewId === 'view-audiobook';
  if (!listening) audiobookMedia.setTrack(null);
  if (isAudiobook() && !listening) {
    sleepTimer.clear();
    el('sleep-timer').value = '0';
    el('sleep-timer-status').textContent = '';
  }
  const dock = el('audio-bar');
  const slot = el('audiobook-player');
  if (listening && dock.parentElement !== slot) slot.append(dock);
  else if (!listening && dock.parentElement === slot) el('help-panel').before(dock);
  for (const id of ['view-library', 'view-book', 'view-favorites', 'view-reader', 'view-audiobook']) {
    el(id).hidden = id !== viewId;
  }
  dock.hidden = !listening && viewId !== 'view-reader';
  el('chapter-progress').hidden = viewId !== 'view-reader';
  document.title = `${listening ? 'Audiolivro' : 'Leitura'} · Once Upon a Word`;
  updateTopBar(viewId);
  if (viewId !== 'view-reader') {
    const passage = el('passage');
    passage.classList.remove('is-swiping');
    passage.style.transform = '';
    passage.style.opacity = '';
    lastDragOffset = 0;
    immersive.setActive(false, { preservePosition: false, focus: false });
    setSettingsOpen(false, { focus: false });
    if (!listening) player.stopAll();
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

function renderComparisonVersion(target, version) {
  target.replaceChildren();
  version.sentences.forEach((sentence, index) => {
    if (index) target.append(' ');
    target.append(formattedRanges(sentence.text, sentence.emphasis));
  });
}

function openComparison(block, trigger) {
  const currentLevel = prefs.level;
  const select = el('compare-level');
  select.replaceChildren(...Object.entries(offlineLevels)
    .filter(([level]) => level !== currentLevel)
    .map(([level, label]) => new Option(label, level)));
  select.value = currentLevel === 'intermediate' ? 'simple' : 'intermediate';

  el('compare-current-level').textContent = offlineLevels[currentLevel];
  renderComparisonVersion(el('compare-current-text'), block.versions[currentLevel]);
  select.onchange = () => {
    el('compare-other-level').textContent = offlineLevels[select.value];
    renderComparisonVersion(el('compare-other-text'), block.versions[select.value]);
  };
  select.onchange();

  closeHelp();
  trigger.focus({ preventScroll: true });
  const dialog = el('compare-dialog');
  dialog.showModal();
  dialog.scrollTop = 0;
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
  pageTurnAnimation?.cancel();
  pageTurnAnimation = null;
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
    actions.lang = 'pt-BR';

    const btnListen = document.createElement('button');
    btnListen.type = 'button';
    btnListen.className = 'block-action-btn';
    btnListen.textContent = 'Ouvir bloco';
    const hasCue = page.audio?.[level]?.cues?.some(cue => cue.blockId === block.id);
    btnListen.disabled = !hasCue && !speech.supported;
    if (hasCue) btnListen.title = 'Iniciar a narração neste bloco';
    btnListen.onclick = () => player.playBlock(block.id);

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

    const btnFavorite = document.createElement('button');
    btnFavorite.type = 'button';
    btnFavorite.className = 'block-action-btn';
    btnFavorite.textContent = 'Favoritar trecho';
    const ref = { bookId: currentChapter.bookId, chapterId: currentChapter.id, pageId: page.id, blockId: block.id };
    btnFavorite.setAttribute('aria-pressed', String(store.isBlockFavorite(ref)));
    btnFavorite.onclick = () => {
      if (!currentPageFavorite() || currentChapter.pages[pageIndex] !== page) return;
      const favorite = !store.isBlockFavorite(ref);
      const persisted = store.setBlockFavorite(ref, favorite);
      btnFavorite.setAttribute('aria-pressed', String(favorite));
      el('favorite-feedback').textContent = (favorite ? 'Trecho adicionado aos favoritos.' : 'Trecho removido dos favoritos.')
        + (persisted ? '' : ' Alteração salva apenas nesta sessão.');
    };

    const btnCompare = document.createElement('button');
    btnCompare.type = 'button';
    btnCompare.className = 'block-action-btn';
    btnCompare.textContent = 'Comparar níveis';
    btnCompare.setAttribute('aria-haspopup', 'dialog');
    btnCompare.hidden = typeof el('compare-dialog').showModal !== 'function';
    btnCompare.onclick = () => openComparison(block, btnCompare);

    actions.append(btnListen, btnPt, btnOrig, btnSentences, btnFavorite, btnCompare);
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
  if (el('view-reader').hidden && !isAudiobook()) return;
  let blockId = blockIdOverride;
  if (isAudiobook()) {
    const saved = store.getBookProgress(currentBook.data.id);
    if (saved?.chapterId === currentChapter.id && saved.pageId === page.id) blockId = saved.blockId;
  } else {
    blockId ||= getTopVisibleBlock()?.dataset.blockId;
  }
  store.saveProgress({
    bookId: currentBook.data.id,
    chapterId: currentChapter.id,
    pageId: page.id,
    pageNumber: pageIndex + 1,
    blockId: blockId || page.blocks[0]?.id || '',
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

function goToPage(target, options) {
  if (!currentChapter || !Number.isInteger(target) || target < 0 || target >= currentChapter.pages.length || target === pageIndex) {
    return;
  }
  const direction = Math.sign(target - pageIndex);
  pageIndex = target;
  return showPage({ ...options, direction });
}

function movePage(step, options) {
  return goToPage(pageIndex + step, options);
}

function currentPageFavorite() {
  const page = currentChapter?.pages[pageIndex];
  if (!currentBook || !page || currentBook.data.id !== currentChapter.bookId) return null;
  const { bookId, id: chapterId } = currentChapter;
  const pageId = page.id;
  if (!matchesPageRoute('read', page)) return null;
  return { bookId, chapterId, pageId };
}

function updateFavoritePage() {
  const isFav = store.isPageFavorite(currentPageFavorite());
  const btn = el('favorite-page');
  btn.setAttribute('aria-pressed', String(isFav));
  const label = isFav ? 'Remover página dos favoritos' : 'Favoritar página';
  btn.setAttribute('aria-label', label);
  btn.title = label;
}

function populatePageSelectors(chapter) {
  const total = chapter?.pages?.length ?? 0;
  const headerSelect = el('header-page-pill');
  const bottomSelect = el('page-select');
  headerSelect.replaceChildren();
  bottomSelect.replaceChildren();
  for (let i = 0; i < total; i++) {
    headerSelect.add(new Option(`${i + 1} / ${total}`, String(i)));
    bottomSelect.add(new Option(`Pág. ${i + 1} de ${total}`, String(i)));
  }
  const single = total <= 1;
  headerSelect.disabled = single;
  bottomSelect.disabled = single;
  el('open-page-picker').hidden = single || typeof el('page-picker').showModal !== 'function';
}

function openPagePicker() {
  const dialog = el('page-picker');
  const list = el('page-picker-list');
  list.replaceChildren();
  currentChapter.pages.forEach((page, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    const label = 'Página ' + (index + 1);
    if (index === pageIndex) button.setAttribute('aria-current', 'page');
    const preview = page.illustrations.find(item => item.preview === true);
    if (preview) {
      const image = document.createElement('img');
      const url = new URL(preview.src, currentChapterUrl);
      url.searchParams.set('rev', currentChapter.contentRevision);
      image.src = url.href;
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      button.append(image);
    }
    button.append(label);
    button.onclick = () => {
      dialog.close();
      goToPage(index);
    };
    list.append(button);
  });
  el('open-page-picker').focus({ preventScroll: true });
  dialog.showModal();
  const active = list.querySelector('[aria-current]');
  active?.focus({ preventScroll: true });
  active?.scrollIntoView({ block: 'nearest' });
}

function updateAudiobookPage(page) {
  const pages = currentChapter.pages.length;
  el('audiobook-book').textContent = currentBook.data.title;
  el('audiobook-chapter').textContent = currentChapter.title;
  el('audiobook-page').textContent = `Página ${pageIndex + 1} de ${pages} · ${offlineLevels[prefs.level]}`;
  el('audiobook-read').href = pageRoute('read', page);
  el('audiobook-prev').disabled = pageIndex === 0;
  el('audiobook-next').disabled = pageIndex === pages - 1;
  const chapters = currentBook.data.chapters;
  const nextChapter = chapters[chapters.findIndex(chapter => chapter.id === currentChapter.id) + 1];
  const nextLink = el('audiobook-next-chapter');
  nextLink.hidden = pageIndex !== pages - 1 || !nextChapter;
  if (!nextLink.hidden) nextLink.href = `#/listen/${currentBook.data.id}/${nextChapter.id}`;
  saveCurrentProgress();
}

function updateReadingPage(page, { focusBlockId, focusAnchor, direction, fromSwipe }) {
  el('chapter-eyebrow').textContent = `CAPÍTULO ${currentChapter.number} · PÁGINA ${pageIndex + 1} DE ${currentChapter.pages.length}`;
  el('chapter-heading').textContent = currentChapter.title;
  el('chapter-progress-bar').style.width = `${((pageIndex + 1) / currentChapter.pages.length) * 100}%`;
  el('open-audiobook').href = pageRoute('listen', page);
  el('page-select').value = String(pageIndex);
  el('prev').disabled = pageIndex === 0;
  el('next').disabled = pageIndex === currentChapter.pages.length - 1;
  el('favorite-feedback').textContent = '';
  updateFavoritePage();

  drawPassage();
  updateChapterEnd();
  layout.update();

  if (focusBlockId) {
    const target = el('passage').querySelector(`.reading-block[data-block-id="${CSS.escape(focusBlockId)}"]`);
    if (target) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (focusAnchor) {
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    }
  } else {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  saveCurrentProgress(focusBlockId);
  const passage = el('passage');
  passage.classList.remove('is-swiping');
  passage.style.transform = '';
  passage.style.opacity = '';
  pageTurnAnimation?.cancel();
  if (direction && !reducedMotion.matches) {
    const entryX = fromSwipe
      ? (lastDragOffset > 0 ? -46 : 46)
      : direction * 36;
    pageTurnAnimation = passage.animate?.([
      { opacity: 0.12, transform: `translate3d(${entryX}px, 0, 0) scale(0.99)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
    ], { duration: fromSwipe ? 300 : 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  }
  lastDragOffset = 0;
}

async function showPage({ preserveBlockId = '', scrollToBlockId = '', anchorBlockId = '', syncHash = true,
  autoPlay, direction = 0, fromSwipe = false } = {}) {
  el('compare-dialog').close?.();
  el('page-picker').close?.();
  closeHelp();
  clearSelectionState();
  const page = currentChapter.pages[pageIndex];
  if (!page) return;
  const listening = isAudiobook();
  if (syncHash) {
    const targetHash = pageRoute(listening ? 'listen' : 'read', page, anchorBlockId);
    if (location.hash !== targetHash) history.replaceState(null, '', targetHash);
  }
  el('header-page-pill').value = String(pageIndex);
  if (listening) updateAudiobookPage(page);
  else updateReadingPage(page, {
    focusBlockId: anchorBlockId || preserveBlockId || scrollToBlockId,
    focusAnchor: Boolean(anchorBlockId), direction, fromSwipe
  });

  await player.loadPage({
    chapter: currentChapter,
    chapterUrl: currentChapterUrl,
    page,
    level: prefs.level,
    rate: prefs.rate,
    followCues: !listening && prefs.followCues,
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
    img.onerror = () => img.replaceWith(createMonogram(book.data));
    return img;
  }
  return createMonogram(book.data);
}

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child !== undefined && child !== null) node.append(child);
  }
  return node;
}

function createStarSpark(cx, cy, r, fill, opacity = 1) {
  const inner = (r * 0.28).toFixed(2);
  const d = [
    `M ${cx} ${cy - r}`,
    `L ${cx + Number(inner)} ${cy - Number(inner)}`,
    `L ${cx + r} ${cy}`,
    `L ${cx + Number(inner)} ${cy + Number(inner)}`,
    `L ${cx} ${cy + r}`,
    `L ${cx - Number(inner)} ${cy + Number(inner)}`,
    `L ${cx - r} ${cy}`,
    `L ${cx - Number(inner)} ${cy - Number(inner)}`,
    'Z'
  ].join(' ');
  return svgEl('path', { d, fill, 'fill-opacity': opacity });
}

function createMonogram(bookData) {
  const bookId = bookData?.id || '';
  const initial = (bookData?.title || 'O').trim().charAt(0).toUpperCase();
  const uid = 'bm-' + (++monogramCounter);

  const wrap = document.createElement('div');
  wrap.className = 'book-monogram';
  if (bookId) wrap.dataset.bookId = bookId;
  wrap.setAttribute('aria-hidden', 'true');

  const palette = bookId === 'fanfic'
    ? ['#4b182c', '#2b1120', '#160b14']
    : bookId === 'demo'
      ? ['#22383c', '#16262a', '#0f171a']
      : ['#342128', '#22161c', '#140d11'];

  const defs = svgEl('defs', {},
    svgEl('linearGradient', { id: `${uid}-bg`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
      svgEl('stop', { offset: '0%', 'stop-color': palette[0] }),
      svgEl('stop', { offset: '55%', 'stop-color': palette[1] }),
      svgEl('stop', { offset: '100%', 'stop-color': palette[2] })
    ),
    svgEl('linearGradient', { id: `${uid}-gold`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
      svgEl('stop', { offset: '0%', 'stop-color': '#f5dca4' }),
      svgEl('stop', { offset: '50%', 'stop-color': '#cfa45e' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#9b7134' })
    ),
    svgEl('linearGradient', { id: `${uid}-spine`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
      svgEl('stop', { offset: '0%', 'stop-color': '#090507', 'stop-opacity': '0.52' }),
      svgEl('stop', { offset: '70%', 'stop-color': '#ffffff', 'stop-opacity': '0.07' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#000000', 'stop-opacity': '0' })
    )
  );

  const goldStroke = `url(#${uid}-gold)`;
  const frame = [
    svgEl('rect', { x: 0, y: 0, width: 120, height: 160, fill: `url(#${uid}-bg)` }),
    svgEl('rect', { x: 0, y: 0, width: 14, height: 160, fill: `url(#${uid}-spine)` }),
    svgEl('line', { x1: 14, y1: 0, x2: 14, y2: 160, stroke: '#e2be7f', 'stroke-opacity': 0.45, 'stroke-width': 1 }),
    svgEl('rect', { x: 19, y: 8, width: 93, height: 144, rx: 4, fill: 'none', stroke: goldStroke, 'stroke-opacity': 0.65, 'stroke-width': 1 }),
    svgEl('rect', { x: 23, y: 12, width: 85, height: 136, rx: 2, fill: 'none', stroke: '#e2be7f', 'stroke-opacity': 0.3, 'stroke-width': 0.8 }),
    createStarSpark(26, 16, 2.5, '#f2d394', 0.85),
    createStarSpark(105, 16, 2.5, '#f2d394', 0.85),
    createStarSpark(26, 144, 2.5, '#f2d394', 0.85),
    createStarSpark(105, 144, 2.5, '#f2d394', 0.85)
  ];

  const art = [];
  if (bookId === 'fanfic') {
    art.push(
      // Pointed Valory Arch framing a starry night & crescent moon
      svgEl('path', {
        d: 'M 36 112 L 36 62 Q 36 35 65.5 22 Q 95 35 95 62 L 95 112 Z',
        fill: '#120810', 'fill-opacity': 0.68, stroke: goldStroke, 'stroke-width': 1.35
      }),
      svgEl('path', {
        d: 'M 40 109 L 40 63 Q 40 40 65.5 28 Q 91 40 91 63 L 91 109',
        fill: 'none', stroke: '#e2be7f', 'stroke-opacity': 0.32, 'stroke-width': 0.8
      }),
      svgEl('path', {
        d: 'M 66.5 34 A 6.5 6.5 0 1 0 71.5 44.5 A 5.2 5.2 0 0 1 63.5 35.5 A 6.5 6.5 0 0 0 66.5 34 Z',
        fill: '#f5dca4', 'fill-opacity': 0.9
      }),
      svgEl('circle', { cx: 49, cy: 46, r: 0.9, fill: '#f5dca4', 'fill-opacity': 0.75 }),
      svgEl('circle', { cx: 82, cy: 48, r: 1, fill: '#f5dca4', 'fill-opacity': 0.8 }),
      svgEl('circle', { cx: 52, cy: 96, r: 0.8, fill: '#f5dca4', 'fill-opacity': 0.6 }),
      svgEl('circle', { cx: 80, cy: 94, r: 0.8, fill: '#f5dca4', 'fill-opacity': 0.6 }),
      // Four glowing stones flanking the arch
      createStarSpark(29, 50, 3.6, '#f5dca4', 0.95),
      createStarSpark(102, 50, 3.6, '#f5dca4', 0.95),
      createStarSpark(29, 92, 3.6, '#f5dca4', 0.95),
      createStarSpark(102, 92, 3.6, '#f5dca4', 0.95),
      // Enchanted broken-and-mended gilded heart
      svgEl('path', {
        d: 'M 65.5 92 C 65.5 92 46.5 79.5 46.5 66.5 C 46.5 58.8 52.4 54 58.6 54 C 62.3 54 64.5 56.2 65.5 58.6 C 66.5 56.2 68.7 54 72.4 54 C 78.6 54 84.5 58.8 84.5 66.5 C 84.5 79.5 65.5 92 65.5 92 Z',
        fill: '#5e1c34', 'fill-opacity': 0.82, stroke: goldStroke, 'stroke-width': 1.5, 'stroke-linejoin': 'round'
      }),
      svgEl('path', {
        d: 'M 66.2 59.5 L 62.5 66.5 L 68.2 73.5 L 64.8 87.5',
        fill: 'none', stroke: '#fbe6b6', 'stroke-width': 1.25, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }),
      createStarSpark(65.5, 70, 4.4, '#fff1cc', 0.95),
      // Rose & thorn base flourish + monogram
      svgEl('path', {
        d: 'M 42 120 Q 54 115 65.5 120 Q 77 115 89 120',
        fill: 'none', stroke: '#e2be7f', 'stroke-opacity': 0.55, 'stroke-width': 0.95
      }),
      svgEl('circle', { cx: 65.5, cy: 120, r: 2.3, fill: '#9f344d', stroke: '#f5dca4', 'stroke-width': 0.7 })
    );
  } else if (bookId === 'demo') {
    art.push(
      // Tall arched library window
      svgEl('path', {
        d: 'M 39 102 L 39 55 Q 39 28 65.5 24 Q 92 28 92 55 L 92 102 Z',
        fill: '#0b1316', 'fill-opacity': 0.85, stroke: goldStroke, 'stroke-width': 1.35
      }),
      svgEl('line', { x1: 65.5, y1: 24, x2: 65.5, y2: 102, stroke: '#e2be7f', 'stroke-opacity': 0.42, 'stroke-width': 0.9 }),
      svgEl('line', { x1: 39, y1: 66, x2: 92, y2: 66, stroke: '#e2be7f', 'stroke-opacity': 0.42, 'stroke-width': 0.9 }),
      // Two bright flashes ("Dois clarões") outside the window
      createStarSpark(54, 46, 5.2, '#ffe8a8', 0.98),
      createStarSpark(78, 53, 4.0, '#ffd980', 0.9),
      // Open book silhouette on the sill
      svgEl('path', {
        d: 'M 40 111 Q 53 105 65.5 111 Q 78 105 91 111 L 91 119 Q 78 113 65.5 119 Q 53 113 40 119 Z',
        fill: '#f5dca4', 'fill-opacity': 0.16, stroke: goldStroke, 'stroke-width': 1.15, 'stroke-linejoin': 'round'
      })
    );
  } else {
    art.push(
      svgEl('path', {
        d: 'M 66.5 34 A 8 8 0 1 0 73 46.5 A 6.4 6.4 0 0 1 63 35.8 A 8 8 0 0 0 66.5 34 Z',
        fill: '#f5dca4', 'fill-opacity': 0.9
      }),
      createStarSpark(45, 48, 3.2, '#f5dca4', 0.85),
      createStarSpark(86, 46, 3.2, '#f5dca4', 0.85),
      svgEl('path', {
        d: 'M 38 92 Q 52 84 65.5 92 Q 79 84 93 92 L 93 106 Q 79 98 65.5 106 Q 52 98 38 106 Z',
        fill: '#f5dca4', 'fill-opacity': 0.16, stroke: goldStroke, 'stroke-width': 1.25, 'stroke-linejoin': 'round'
      })
    );
  }

  const monogramText = svgEl('text', {
    x: 65.5,
    y: 140,
    'text-anchor': 'middle',
    fill: '#f5dca4',
    'font-family': 'Georgia, "Times New Roman", serif',
    'font-size': 15,
    'letter-spacing': 1.5
  }, initial);

  const svg = svgEl('svg', {
    class: 'book-monogram-art',
    viewBox: '0 0 120 160',
    role: 'presentation',
    'aria-hidden': 'true'
  }, defs, ...frame, ...art, monogramText);

  wrap.append(svg);
  return wrap;
}

function createBookLastRead(book) {
  const saved = store.getBookProgress(book.data.id);
  const chapter = book.data.chapters.find(entry => entry.id === saved?.chapterId);
  if (!chapter) return null;

  const meta = document.createElement('p');
  meta.className = 'book-last-read';
  const label = 'Última leitura · ' + chapter.title;
  meta.textContent = saved.pageNumber ? label + ' · Página ' + saved.pageNumber : label;
  loadChapterData(book, chapter).then(({ data }) => {
    const index = data.pages.findIndex(page => page.id === saved.pageId);
    meta.textContent = index >= 0 ? `${label} · Página ${index + 1} de ${data.pages.length}`
      : label + ' · Página indisponível nesta edição';
  }).catch(() => {
    if (!saved.pageNumber) meta.textContent = label + ' · Página indisponível';
  });
  return meta;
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
    const lastRead = createBookLastRead(book);
    if (lastRead) body.append(lastRead);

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

function renderFavoritesView() {
  showView('view-favorites');
  setStatus('');
  const heading = el('favorites-heading');
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
  const list = el('favorites-list');
  const status = el('favorites-status');
  list.replaceChildren();
  const favorites = [...store.getBlockFavorites(), ...store.getPageFavorites()];
  const emptyMessage = 'Você ainda não tem favoritos.';
  status.textContent = favorites.length ? '' : emptyMessage;
  const chapters = new Map();

  for (const favorite of favorites) {
    const { bookId, chapterId, pageId, blockId } = favorite;
    const book = bookMap.get(bookId);
    const entry = book?.data.chapters.find(chapter => chapter.id === chapterId);
    const card = document.createElement('li');
    card.className = 'favorite-card';
    const title = document.createElement('h2');
    title.textContent = entry?.title ?? 'Capítulo indisponível';
    const bookTitle = document.createElement('p');
    bookTitle.className = 'favorite-meta';
    bookTitle.textContent = book?.data.title ?? 'Obra indisponível';
    const preview = document.createElement('p');
    preview.textContent = entry ? 'Carregando trecho…' : 'O capítulo não está disponível na biblioteca.';
    const actions = document.createElement('div');
    actions.className = 'favorite-actions';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remover dos favoritos';
    remove.setAttribute('aria-label', `Remover dos favoritos · ${title.textContent} · ${blockId || pageId}`);
    remove.onclick = () => {
      const persisted = blockId ? store.setBlockFavorite(favorite, false) : store.setPageFavorite(favorite, false);
      card.remove();
      status.textContent = !list.children.length ? emptyMessage
        : blockId ? 'Trecho removido dos favoritos.' : 'Página removida dos favoritos.';
      if (!persisted) status.textContent += ' Alteração salva apenas nesta sessão.';
      heading.focus({ preventScroll: true });
    };
    actions.append(remove);
    card.append(title, bookTitle, preview, actions);
    list.append(card);
    if (!entry) continue;

    const key = bookId + '/' + chapterId;
    if (!chapters.has(key)) chapters.set(key, loadChapterData(book, entry));
    chapters.get(key).then(({ data }) => {
      if (!card.isConnected) return;
      const { pageIndex: index, blockIndex } = resolveFavoriteTarget(favorite, data);
      const page = data.pages[index];
      if (!page) {
        preview.textContent = 'Este favorito está indisponível nesta edição.';
        return;
      }
      const position = blockIndex >= 0 ? `página ${index + 1}, trecho ${blockIndex + 1}` : `página ${index + 1}`;
      bookTitle.textContent += ` · Página ${index + 1} de ${data.pages.length}`;
      if (blockIndex >= 0) bookTitle.textContent += ` · Trecho ${blockIndex + 1}`;
      if (blockId && blockIndex < 0) {
        preview.textContent = 'O trecho está indisponível nesta edição. A página ainda pode ser aberta.';
      } else {
        const sentences = page.blocks[Math.max(0, blockIndex)]?.versions[prefs.level]?.sentences ?? [];
        const text = sentences.map(sentence => sentence.text).join(' ');
        const characters = Array.from(text);
        preview.lang = 'en';
        preview.textContent = characters.length > 180 ? characters.slice(0, 179).join('').trimEnd() + '…' : text;
      }
      const link = document.createElement('a');
      link.className = 'favorites-link';
      const target = `#/read/${bookId}/${chapterId}/${page.id}`;
      link.href = blockIndex >= 0 ? target + '/' + blockId : target;
      link.textContent = blockIndex >= 0 ? 'Abrir trecho' : 'Abrir página';
      link.setAttribute('aria-label', `Abrir ${position} de ${entry.title}`);
      remove.setAttribute('aria-label', `Remover dos favoritos · ${entry.title} · ${position}`);
      actions.prepend(link);
    }).catch(() => {
      if (card.isConnected) preview.textContent = 'Abra com conexão para consultar esta página.';
    });
  }
}

function createDownloadControls(book, entry) {
  let storage;
  try { storage = window.caches; } catch { return null; }
  if (!window.isSecureContext || !storage || !navigator.serviceWorker) return null;
  const downloads = createDownloads(new URL('./', location.href).href, { storage });
  const options = document.createElement('button');
  options.type = 'button';
  options.className = 'icon-action-btn chapter-download-btn';
  options.dataset.downloaded = 'false';
  options.setAttribute('aria-expanded', 'false');
  options.setAttribute('aria-label', `Baixar ${entry.title}`);
  options.title = 'Baixar capítulo';

  const iconDownload = svgEl('svg', {
    class: 'icon-svg icon-download', viewBox: '0 0 24 24', 'aria-hidden': 'true',
    fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  },
    svgEl('path', { d: 'M12 4v11m0 0-4-4m4 4 4-4' }),
    svgEl('path', { d: 'M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17' })
  );
  const iconDownloaded = svgEl('svg', {
    class: 'icon-svg icon-downloaded', viewBox: '0 0 24 24', 'aria-hidden': 'true',
    fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  },
    svgEl('circle', { cx: 12, cy: 12, r: 9 }),
    svgEl('path', { d: 'm8.5 12.2 2.4 2.4 4.6-4.8' })
  );
  options.append(iconDownload, iconDownloaded);

  const drawer = document.createElement('div');
  drawer.className = 'chapter-download-drawer';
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
  save.className = 'primary-btn';
  save.textContent = 'Salvar offline';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remover';
  remove.hidden = true;
  const status = document.createElement('p');
  status.className = 'chapter-download-status';
  status.setAttribute('role', 'status');
  const readingSize = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const formatSize = bytes => bytes < 1048576 ? readingSize.format(bytes / 1024) + ' KiB'
    : readingSize.format(bytes / 1048576) + ' MiB';
  let record;
  const update = saved => {
    record = saved;
    options.dataset.downloaded = String(Boolean(saved));
    const label = saved ? `Opções do download · ${entry.title}` : `Baixar ${entry.title}`;
    options.setAttribute('aria-label', label);
    options.title = saved ? 'Opções do download offline' : 'Baixar capítulo';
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
    options.dataset.busy = String(value);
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
      form.hidden = true;
      options.setAttribute('aria-expanded', 'false');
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
  drawer.append(form);
  downloads.info(book.data.id, entry.id).then(update).catch(() => {
    status.textContent = 'Armazenamento offline indisponível.';
    options.disabled = true;
  });
  return { trigger: options, drawer, status };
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
    const listening = document.createElement('a');
    listening.className = 'action-chip audiobook-chip';
    listening.href = `#/listen/${book.data.id}/${(savedChap || firstChapter).id}`;
    listening.setAttribute('aria-label', 'Ouvir no modo audiolivro');
    const headphones = svgEl('svg', {
      class: 'icon-svg', viewBox: '0 0 24 24', 'aria-hidden': 'true',
      fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    },
      svgEl('path', { d: 'M4 13a8 8 0 0 1 16 0' }),
      svgEl('rect', { x: 3, y: 13, width: 4, height: 7, rx: 1.5 }),
      svgEl('rect', { x: 17, y: 13, width: 4, height: 7, rx: 1.5 })
    );
    const listeningLabel = document.createElement('span');
    listeningLabel.textContent = 'Audiolivro';
    listening.append(headphones, listeningLabel);
    const actions = document.createElement('div');
    actions.className = 'book-header-actions';
    actions.append(action, listening);
    info.append(actions);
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
    li.className = 'chapter-card';
    const mainRow = document.createElement('div');
    mainRow.className = 'chapter-card-main';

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
    mainRow.append(btn);
    const offline = createDownloadControls(book, chapterEntry);
    if (offline) mainRow.append(offline.trigger);
    li.append(mainRow);
    if (offline) li.append(offline.status, offline.drawer);
    list.append(li);
  });
}

async function renderReadView(bookId, chapterId, pageId, mode, blockId) {
  const request = ++routeLoadId;
  const wasListening = isAudiobook();
  const listening = mode === 'listen';
  clearTimeout(scrollTimer);
  if (currentChapter && !el('view-reader').hidden) saveCurrentProgress();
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
      listening ? undefined : ensureTerminology(book)
    ]);
    if (request !== routeLoadId) return;

    currentChapter = data;
    currentChapterUrl = url;
    populatePageSelectors(currentChapter);

    const saved = store.getBookProgress(book.data.id);
    let anchorBlockId = '';
    if (pageId) {
      const requestedBlock = !listening && data.bookId === bookId && data.id === chapterId ? blockId : '';
      const target = resolveFavoriteTarget({ pageId, blockId: requestedBlock }, currentChapter);
      pageIndex = Math.max(0, target.pageIndex);
      if (target.blockIndex >= 0) anchorBlockId = requestedBlock;
    } else if (saved?.chapterId === currentChapter.id) {
      const pos = resolveSavedPosition(saved, currentChapter);
      pageIndex = pos.pageIndex;
    } else {
      pageIndex = 0;
    }

    const restoreBlock = !pageId || (wasListening && pageId === saved?.pageId);
    const scrollToBlockId = !listening && restoreBlock && saved?.chapterId === currentChapter.id
      ? resolveSavedPosition(saved, currentChapter).blockId
      : '';

    setStatus('');
    showView(listening ? 'view-audiobook' : 'view-reader');
    if (listening) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      el('audiobook-heading').focus({ preventScroll: true });
    }
    await showPage({ scrollToBlockId, anchorBlockId });
  } catch (error) {
    if (request === routeLoadId) {
      setStatus(error.message || 'Falha ao carregar o capítulo.');
    }
  }
}

async function syncRoute() {
  const hash = location.hash || '#/';
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if ((parts[0] === 'read' || parts[0] === 'listen') && parts[1]) {
    await renderReadView(parts[1], parts[2], parts[3], parts[0], parts[4]);
    return;
  }
  routeLoadId++;
  if (parts[0] === 'favorites') {
    renderFavoritesView();
    return;
  }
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
    getPage: () => el('view-reader').hidden || !el('help-panel').hidden || el('lightbox').open || readingDialogOpen()
      ? null : currentChapter?.pages[pageIndex],
    onDrag: dx => {
      if (reducedMotion.matches) return;
      pageTurnAnimation?.cancel();
      const passage = el('passage');
      const damped = Math.sign(dx) * Math.min(72, Math.abs(dx) * 0.42);
      lastDragOffset = damped;
      passage.classList.add('is-swiping');
      passage.style.transform = `translate3d(${damped.toFixed(1)}px, 0, 0)`;
      passage.style.opacity = String(Math.max(0.74, 1 - Math.abs(damped) / 280));
    },
    onDragCancel: () => {
      const passage = el('passage');
      const startTransform = passage.style.transform;
      const startOpacity = passage.style.opacity;
      passage.classList.remove('is-swiping');
      passage.style.transform = '';
      passage.style.opacity = '';
      lastDragOffset = 0;
      if (!reducedMotion.matches && startTransform) {
        pageTurnAnimation = passage.animate?.([
          { transform: startTransform, opacity: Number(startOpacity) || 0.88 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 }
        ], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    },
    onNavigate: movePage
  });
  el('toggle-settings').onclick = () => setSettingsOpen(el('settings-panel').hidden);
  el('favorite-page').onclick = () => {
    const ref = currentPageFavorite();
    if (!ref) return;
    const favorite = !store.isPageFavorite(ref);
    const persisted = store.setPageFavorite(ref, favorite);
    updateFavoritePage();
    el('favorite-feedback').textContent = (favorite ? 'Página adicionada aos favoritos.' : 'Página removida dos favoritos.')
      + (persisted ? '' : ' Alteração salva apenas nesta sessão.');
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
  el('audiobook-prev').onclick = () => movePage(-1);
  el('audiobook-next').onclick = () => movePage(1);
  el('header-page-pill').onchange = () => goToPage(Number(el('header-page-pill').value));
  el('page-select').onchange = () => goToPage(Number(el('page-select').value));
  el('open-page-picker').onclick = openPagePicker;

  el('sleep-timer').onchange = event => {
    const minutes = Number(event.target.value);
    if (!minutes) {
      sleepTimer.clear();
      el('sleep-timer-status').textContent = 'Temporizador desativado.';
      return;
    }
    const deadline = sleepTimer.start(minutes);
    const time = new Date(deadline).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    el('sleep-timer-status').textContent = `Pausa programada para ${time}.`;
  };
  el('track').addEventListener('timeupdate', () => sleepTimer.check());
  el('track').addEventListener('play', () => sleepTimer.check());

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
    if (readingDialogOpen()) return;
    if (event.key === 'Escape') {
      if (el('lightbox').open) closeLightbox();
      else if (!el('help-panel').hidden) closeHelp();
      else if (immersive.isActive()) immersive.setActive(false);
      else if (!el('settings-panel').hidden) setSettingsOpen(false);
      return;
    }
    if ((el('view-reader').hidden && !isAudiobook()) || !el('help-panel').hidden || el('lightbox').open) return;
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
    sleepTimer.check();
    if (document.visibilityState === 'hidden') player.savePosition();
  });
  window.addEventListener('pagehide', () => {
    saveCurrentProgress();
    audiobookMedia.setTrack(null);
    player.stopAll();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && currentChapter && (!el('view-reader').hidden || isAudiobook())) {
      sleepTimer.check();
      showPage({ syncHash: false });
    }
  });
}

async function start() {
  applyPreferences();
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

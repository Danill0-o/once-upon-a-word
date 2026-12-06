import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioPlayer } from '../js/audio-player.mjs';
import { createSpeechController } from '../js/speech.mjs';
import { createStore } from '../js/storage.mjs';
import { textHash } from '../scripts/validate-content.mjs';

function setupPlayer(positionStore) {
  const audio = new EventTarget();
  audio.paused = true;
  audio.ended = false;
  audio.playCalls = 0;
  audio.readyState = 0;
  audio.duration = NaN;
  audio.currentTime = 0;
  audio.pause = () => { audio.paused = true; };
  audio.load = () => {
    audio.ended = false;
    audio.readyState = 0;
    audio.duration = NaN;
    audio.currentTime = 0;
  };
  audio.removeAttribute = () => { audio.src = ''; };
  audio.play = async () => {
    audio.playCalls++;
    if (audio.rejectPlay) throw new DOMException('Interação necessária', 'NotAllowedError');
    audio.paused = false;
    audio.ended = false;
    audio.dispatchEvent(new Event('play'));
  };
  function end() {
    audio.paused = true;
    audio.ended = true;
    audio.dispatchEvent(new Event('ended'));
  }

  const spoken = [];
  const speech = { supported: true, stop() {}, speak(parts, options) { spoken.push({ parts, options }); return true; } };
  const elements = Object.fromEntries(
    ['mp3Box', 'speechBox', 'speakBtn', 'followCuesWrap', 'playPauseBtn', 'statusEl', 'timeLabel', 'seekInput',
      'followCuesInput', 'backBtn', 'forwardBtn', 'replayBtn', 'speechPauseBtn', 'stopBtn'].map(key => [
      key, { dataset: {}, setAttribute() {} }
    ])
  );
  const completed = [];
  const player = createAudioPlayer({ audioEl: audio, speech, elements,
    onPageEnd: page => completed.push(page.id), positionStore });
  function metadata(duration) {
    audio.readyState = 1;
    audio.duration = duration;
    audio.dispatchEvent(new Event('loadedmetadata'));
  }
  const page = {
    id: 'p001',
    blocks: [{ id: 'b001', versions: { simple: { sentences: [{ text: 'The last sentence.' }] } } }],
    audio: { simple: { src: '../audio/ch-001-p001-simple.mp3', textHash: textHash('The last sentence.') } }
  };
  const load = (options = {}) => player.loadPage({
    chapter: { id: 'ch-001', contentRevision: 1 },
    chapterUrl: 'https://example.test/content/books/demo/chapters/ch-001.json',
    page, level: 'simple', ...options
  });
  return { player, page, end, audio, load, metadata, completed, elements, spoken };
}

test('ouvir bloco usa a marca do MP3 no player principal e mantém os controles', async () => {
  const positionStore = { getAudioPosition: () => 4.8, saveAudioPosition() {} };
  const { player, page, audio, load, metadata, elements, spoken } = setupPlayer(positionStore);
  page.audio.simple.cues = [{ blockId: 'b001', startMs: 12_350, endMs: 18_000 }];
  await load();

  player.setRate(0.9);
  player.playBlock('b001');
  metadata(42);
  assert.equal(audio.currentTime, 12.35);
  assert.equal(audio.playbackRate, 0.9);
  assert.equal(audio.paused, false);
  assert.equal(elements.seekInput.value, '124');
  assert.equal(elements.timeLabel.textContent, '0:12 / 0:42');
  assert.deepEqual(spoken, []);

  elements.forwardBtn.onclick();
  assert.equal(audio.currentTime, 22.35);
  elements.backBtn.onclick();
  assert.ok(Math.abs(audio.currentTime - 12.35) < 0.001);
  elements.seekInput.value = '180';
  elements.seekInput.oninput();
  assert.equal(audio.currentTime, 18);
});

test('ouvir bloco sem uma marca disponível recorre à voz do dispositivo', async () => {
  const { player, page, audio, load, metadata, spoken, elements } = setupPlayer();
  page.audio.simple.cues = [{ blockId: 'b001', startMs: 12_350, endMs: 18_000 }];
  await load();
  metadata(7);
  player.playBlock('b001');
  assert.equal(audio.playCalls, 0);
  assert.deepEqual(spoken[0].parts, ['The last sentence.']);
  assert.match(elements.statusEl.textContent, /Voz do dispositivo/);

  page.audio = {};
  await load();
  player.playBlock('b001');
  assert.deepEqual(spoken[1].parts, ['The last sentence.']);
});

test('um MP3 só avança após tocar e terminar, uma vez por reprodução', async () => {
  const { audio, load, end, completed, elements } = setupPlayer();
  await load();
  assert.equal(audio.playCalls, 0);
  end();
  assert.deepEqual(completed, []);
  elements.playPauseBtn.onclick();
  end();
  end();
  assert.deepEqual(completed, ['p001']);
  await load({ autoPlay: () => true });
  assert.equal(audio.playCalls, 2);
});

test('pausa, pronúncia pontual e saída não disparam avanço', async () => {
  const { player, load, end, completed, elements } = setupPlayer();
  for (const cancel of [() => elements.playPauseBtn.onclick(), () => player.speakSnippet('last'), player.stopAll]) {
    await load();
    elements.playPauseBtn.onclick();
    cancel();
    end();
  }
  assert.deepEqual(completed, []);
});

test('a pausa programada cancela o avanço pendente e deixa a faixa pronta para retomar', async () => {
  const store = createStore(null);
  const { player, audio, load, metadata, end, completed, elements } = setupPlayer(store);
  const pending = load({ autoPlay: () => true });
  player.pausePlayback();
  await pending;
  assert.equal(audio.playCalls, 0);
  assert.match(audio.src, /p001-simple\.mp3/);
  metadata(40);
  elements.playPauseBtn.onclick();
  audio.currentTime = 10.35;
  player.pausePlayback();
  assert.equal(audio.paused, true);
  assert.equal(audio.currentTime, 10.35);
  end();
  assert.deepEqual(completed, []);
});

test('bloqueio do navegador mantém o MP3 pronto para tocar manualmente', async () => {
  const { audio, load, end, completed, elements } = setupPlayer();
  audio.rejectPlay = true;
  await load({ autoPlay: () => true });
  assert.match(elements.statusEl.textContent, /Toque em Ouvir/);
  assert.ok(audio.src.endsWith('.mp3?rev=1'));
  end();
  assert.deepEqual(completed, []);
  audio.rejectPlay = false;
  elements.playPauseBtn.onclick();
  assert.equal(audio.paused, false);
});

test('a voz do dispositivo sinaliza o fim de uma página, mas não de um trecho', async () => {
  const { player, page, load, spoken, completed } = setupPlayer();
  page.audio = {};
  await load({ autoPlay: () => true });
  assert.deepEqual(spoken[0].parts, ['The last sentence.']);
  spoken[0].options.onComplete();
  player.speakSnippet('last');
  assert.equal(spoken[1].options.onComplete, undefined);
  assert.deepEqual(completed, ['p001']);
});

test('o controlador de fala só conclui após a última frase sem erro ou cancelamento', () => {
  const utterances = [];
  const properties = ['SpeechSynthesisUtterance', 'speechSynthesis'];
  const previous = properties.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  try {
    globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    globalThis.speechSynthesis = { speak: utterance => utterances.push(utterance), getVoices: () => [], cancel() {} };
    const speech = createSpeechController();
    let finished = 0;
    const play = parts => speech.speak(parts, { onComplete: () => finished++ });
    play(['First.', 'Second.']);
    utterances.at(-1).onend();
    assert.equal(finished, 0);
    assert.equal(utterances.at(-1).text, 'Second.');
    utterances.at(-1).onend();
    assert.equal(finished, 1);
    play(['Canceled.']);
    speech.stop();
    utterances.at(-1).onend();
    play(['Failed.']);
    utterances.at(-1).onerror({ error: 'network' });
    utterances.at(-1).onend();
    assert.equal(finished, 1);
  } finally {
    for (const [i, key] of properties.entries()) {
      if (previous[i]) Object.defineProperty(globalThis, key, previous[i]);
      else delete globalThis[key];
    }
  }
});

test('o avanço é opt-in e a escolha persiste entre sessões', () => {
  const data = new Map();
  const storage = { setItem: (k, v) => data.set(k, v), getItem: k => data.get(k), removeItem: k => data.delete(k) };
  const store = createStore(storage);
  assert.equal(store.getPreferences().autoAdvance, false);
  store.savePreferences({ autoAdvance: true });
  assert.equal(createStore(storage).getPreferences().autoAdvance, true);
  store.savePreferences({ autoAdvance: 'true' });
  assert.equal(createStore(storage).getPreferences().autoAdvance, false);
});

test('a posição fracionária é retomada em pausa, isolada por nível e revisão da faixa', async () => {
  const store = createStore(null);
  const first = setupPlayer(store);
  first.page.blocks[0].versions.literal = first.page.blocks[0].versions.simple;
  first.page.audio.literal = { ...first.page.audio.simple, src: '../audio/ch-001-p001-literal.mp3' };
  await first.load();
  first.metadata(72);
  first.audio.currentTime = 16.273;
  first.audio.dispatchEvent(new Event('seeked'));
  await first.load({ level: 'literal' });
  first.metadata(72);
  assert.equal(first.audio.currentTime, 0);
  first.audio.currentTime = 32.125;
  first.player.stopAll();
  const reopened = setupPlayer(store);
  reopened.page.audio = first.page.audio;
  reopened.page.blocks = first.page.blocks;
  await reopened.load();
  assert.equal(reopened.audio.currentTime, 16.273);
  reopened.metadata(72);
  assert.equal(reopened.audio.currentTime, 16.273);
  assert.equal(reopened.audio.playCalls, 0);
  await reopened.load({ level: 'literal' });
  reopened.metadata(72);
  assert.equal(reopened.audio.currentTime, 32.125);
  await reopened.load({ chapter: { id: 'ch-001', contentRevision: 2 } });
  reopened.metadata(72);
  assert.equal(reopened.audio.currentTime, 0);
});

test('pausar, reiniciar e concluir salvam a posição correta', async t => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const entry = new Map();
  const store = {
    getAudioPosition: id => entry.get(id) ?? 0,
    saveAudioPosition: (id, seconds) => entry.set(id, seconds)
  };
  const { load, metadata, audio, elements, end } = setupPlayer(store);
  await load();
  metadata(60);
  elements.playPauseBtn.onclick();
  audio.currentTime = 15.789;
  audio.dispatchEvent(new Event('pause'));
  assert.deepEqual([...entry.values()], [15.789]);
  elements.replayBtn.onclick();
  assert.deepEqual([...entry.values()], [0]);
  audio.currentTime = 31.789;
  audio.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual([...entry.values()], [0]);
  now += 1001;
  audio.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual([...entry.values()], [31.789]);
  end();
  assert.deepEqual([...entry.values()], [0]);
  await load();
  metadata(60);
  assert.equal(audio.currentTime, 0);
});

test('marcadores persistem sem arredondamento e têm fallback se o armazenamento falhar', () => {
  const data = new Map();
  const storage = {
    setItem: (key, value) => data.set(key, value),
    getItem: key => data.get(key),
    removeItem: key => data.delete(key)
  };
  const store = createStore(storage);
  store.saveAudioPosition('simple', 18.1234);
  store.saveAudioPosition('literal', 39.5678);
  assert.equal(createStore(storage).getAudioPosition('simple'), 18.1234);
  store.saveAudioPosition('simple', 0);
  assert.equal(createStore(storage).getAudioPosition('simple'), 0);
  assert.equal(createStore(storage).getAudioPosition('literal'), 39.5678);
  const fallback = createStore({ setItem() { throw new Error('bloqueado'); } });
  fallback.saveAudioPosition('simple', 15.7489);
  assert.equal(fallback.getAudioPosition('simple'), 15.7489);
});

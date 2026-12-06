import { narration } from './narration.mjs';

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = String(total % 60).padStart(2, '0');
  return mins + ':' + secs;
}

export function formatVoiceLabel(voice) {
  if (!voice || typeof voice !== 'string') return 'Narração da página';
  const match = voice.match(/^(en-(?:GB|US|AU))(?:-[A-Za-z0-9]+)*-([A-Za-z0-9]+)$/i);
  if (!match) return 'Narração · ' + voice;
  const localeMap = {
    'en-gb': 'Inglês britânico',
    'en-us': 'Inglês americano',
    'en-au': 'Inglês australiano'
  };
  const label = localeMap[match[1].toLowerCase()] || 'Inglês';
  return `Narração · ${label} (${match[2]})`;
}

/**
 * Coordinate MP3 page narration and Web Speech fallback/snippet playback,
 * ensuring the two engines never play simultaneously.
 */
export function createAudioPlayer({ audioEl, speech, elements, onCueChange, onPageEnd, onTrackChange, positionStore }) {
  let renderId = 0;
  let playIntent = 0;
  let completionArmed = false;
  let currentPage = null;
  let currentLevel = 'simple';
  let currentRate = 1;
  let currentFollowCues = false;
  let currentCues = [];
  let mode = 'speech';
  let position = null;

  function savePosition({ periodic = false, reset = false } = {}) {
    if (!position || (!reset && (audioEl.readyState < 1 || position.resumeAt !== null))) return;
    const now = Date.now();
    if (periodic && (audioEl.paused || now - position.savedAt < 1000)) return;
    const seconds = reset || audioEl.ended || audioEl.currentTime >= audioEl.duration ? 0 : audioEl.currentTime;
    if (!Number.isFinite(seconds) || seconds < 0 || seconds === position.saved) return;
    positionStore.saveAudioPosition(position.id, seconds);
    position.saved = seconds;
    position.savedAt = now;
  }

  function restorePosition() {
    if (!position || position.resumeAt === null || audioEl.readyState < 1 || !Number.isFinite(audioEl.duration)) return;
    const seconds = position.resumeAt;
    position.resumeAt = null;
    if (seconds >= audioEl.duration) {
      audioEl.currentTime = 0;
      savePosition({ reset: true });
    } else if (audioEl.currentTime !== seconds) {
      audioEl.currentTime = seconds;
    }
  }

  function updateTimeDisplay() {
    const duration = Number.isFinite(audioEl.duration) ? audioEl.duration : 0;
    const current = Number.isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
    elements.timeLabel.textContent = formatTime(current) + ' / ' + formatTime(duration);
    if (duration > 0) {
      elements.seekInput.max = String(Math.ceil(duration * 10));
      elements.seekInput.value = String(Math.round(current * 10));
      elements.seekInput.disabled = false;
    } else {
      elements.seekInput.max = '100';
      elements.seekInput.value = '0';
      elements.seekInput.disabled = true;
    }
  }

  function updatePlayButton() {
    const isPlaying = mode === 'mp3' && !audioEl.paused && !audioEl.ended;
    elements.playPauseBtn.dataset.playing = String(isPlaying);
    elements.playPauseBtn.setAttribute('aria-pressed', String(isPlaying));
    elements.playPauseBtn.setAttribute('aria-label', isPlaying ? 'Pausar narração' : 'Ouvir narração');
  }

  function updateSpeechControls({ playing, paused }) {
    elements.speechPauseBtn.hidden = !playing;
    elements.stopBtn.hidden = !playing;
    if (playing) {
      elements.speechPauseBtn.textContent = paused ? 'Retomar' : 'Pausar';
    }
  }

  function resetAudioEl() {
    completionArmed = false;
    position = null;
    audioEl.onerror = null;
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
    currentCues = [];
    onCueChange?.('');
    updateTimeDisplay();
    updatePlayButton();
  }

  function enterSpeechMode(message) {
    mode = 'speech';
    resetAudioEl();
    onTrackChange?.(null);
    elements.mp3Box.hidden = true;
    elements.followCuesWrap.hidden = true;
    elements.speechBox.hidden = false;
    elements.speakBtn.hidden = !speech.supported;
    elements.statusEl.textContent = message
      || (speech.supported ? 'Voz do dispositivo' : 'Narração indisponível neste dispositivo.');
  }

  function pausePlayback() {
    savePosition();
    playIntent++;
    completionArmed = false;
    speech.stop();
    if (!audioEl.paused) audioEl.pause();
    updatePlayButton();
  }

  function stopAll() {
    renderId++;
    pausePlayback();
  }

  async function loadPage({ chapter, chapterUrl, page, level, rate, followCues, autoPlay }) {
    savePosition();
    const request = ++renderId;
    const intent = ++playIntent;
    const shouldPlay = () => intent === playIntent && autoPlay?.();
    currentPage = page;
    currentLevel = level;
    currentRate = rate ?? currentRate;
    currentFollowCues = Boolean(followCues);

    speech.stop();
    mode = 'loading';
    resetAudioEl();

    const item = page?.audio?.[level];
    if (!item || !globalThis.crypto?.subtle) {
      enterSpeechMode();
      if (shouldPlay()) speakPage();
      return;
    }

    try {
      const bytes = new TextEncoder().encode(narration(page, level));
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      if (request !== renderId) return;
      const hex = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
      const expected = '../audio/' + chapter.id + '-' + page.id + '-' + level + '.mp3';
      if (item.textHash !== 'sha256:' + hex || item.src !== expected) {
        enterSpeechMode();
        if (shouldPlay()) speakPage();
        return;
      }

      mode = 'mp3';
      const url = new URL(item.src, chapterUrl);
      url.searchParams.set('rev', chapter.contentRevision);
      if (positionStore) {
        const id = JSON.stringify([chapter.bookId, chapter.id, page.id, level, url.pathname,
          chapter.contentRevision, item.provider, item.voice, item.textHash]);
        const seconds = positionStore.getAudioPosition(id);
        position = { id, saved: seconds, resumeAt: seconds > 0 ? seconds : null, savedAt: 0 };
      }
      currentCues = Array.isArray(item.cues) ? item.cues : [];
      elements.mp3Box.hidden = false;
      elements.speechBox.hidden = true;
      elements.speakBtn.hidden = true;
      elements.followCuesWrap.hidden = currentCues.length === 0;
      elements.followCuesInput.checked = currentFollowCues;
      elements.statusEl.textContent = formatVoiceLabel(item.voice);

      audioEl.onerror = () => {
        if (request === renderId && audioEl.error) {
          enterSpeechMode('Voz do dispositivo');
        }
      };
      audioEl.src = url.href;
      // Com metadados pendentes, currentTime define o ponto de início da faixa.
      if (position?.resumeAt) audioEl.currentTime = position.resumeAt;
      audioEl.playbackRate = currentRate;
      updateTimeDisplay();
      updatePlayButton();
      onTrackChange?.(page);
      if (shouldPlay()) startMp3();
    } catch {
      if (request === renderId) {
        enterSpeechMode();
        if (shouldPlay()) speakPage();
      }
    }
  }

  function speakSentences(parts, onComplete) {
    const cleanParts = Array.isArray(parts) ? parts.map(p => String(p ?? '').trim()).filter(Boolean) : [];
    if (!cleanParts.length) return false;
    playIntent++;
    completionArmed = false;
    if (!audioEl.paused) audioEl.pause();
    updatePlayButton();
    return speech.speak(cleanParts, { rate: currentRate, onComplete });
  }

  function speakSnippet(text) {
    return speakSentences([text]);
  }

  function playBlock(blockId) {
    const block = currentPage?.blocks.find(item => item.id === blockId);
    if (!block) return;
    if (mode === 'loading') {
      elements.statusEl.textContent = 'A faixa está carregando. Toque novamente em instantes.';
      return;
    }

    const cue = currentCues.find(item => item.blockId === blockId);
    if (mode === 'mp3' && cue) {
      const start = cue.startMs / 1000;
      const withinTrack = !Number.isFinite(audioEl.duration) || start < audioEl.duration;
      if (Number.isFinite(start) && start >= 0 && withinTrack) {
        if (position) position.resumeAt = null;
        audioEl.currentTime = start;
        updateTimeDisplay();
        startMp3();
        return;
      }
    }

    const label = speakSentences(block.versions[currentLevel].sentences.map(s => s.text))
      ? 'Narração do bloco · Voz do dispositivo'
      : 'Narração deste bloco indisponível.';
    elements.statusEl.textContent = label;
  }

  function speakPage() {
    if (!currentPage) return false;
    const page = currentPage;
    const request = renderId;
    const parts = currentPage.blocks.flatMap(b => b.versions[currentLevel].sentences.map(s => s.text));
    return speakSentences(parts, () => {
      if (request === renderId) onPageEnd?.(page);
    });
  }

  function setRate(rate) {
    currentRate = rate;
    audioEl.playbackRate = rate;
  }

  function setFollowCues(enabled) {
    currentFollowCues = Boolean(enabled);
    if (!currentFollowCues) onCueChange?.('');
  }

  function syncActiveCue() {
    if (!currentFollowCues || !currentCues.length || audioEl.paused) {
      onCueChange?.('');
      return;
    }
    const ms = audioEl.currentTime * 1000;
    const active = currentCues.find(c => ms >= c.startMs && ms < c.endMs);
    onCueChange?.(active?.blockId ?? '');
  }

  function startMp3() {
    const request = renderId;
    const intent = ++playIntent;
    speech.stop();
    completionArmed = true;
    audioEl.playbackRate = currentRate;
    restorePosition();
    audioEl.play().catch(error => {
      if (request !== renderId || intent !== playIntent || mode !== 'mp3') return;
      completionArmed = false;
      if (error.name === 'NotAllowedError') {
        elements.statusEl.textContent = 'Toque em Ouvir narração para continuar.';
        updatePlayButton();
      } else {
        enterSpeechMode('Voz do dispositivo');
      }
    });
  }

  function playMp3() {
    if (mode === 'mp3' && audioEl.paused) startMp3();
  }

  function seekMp3(seconds) {
    if (mode !== 'mp3' || !Number.isFinite(audioEl.duration) || !Number.isFinite(seconds)) return;
    if (position) position.resumeAt = null;
    audioEl.currentTime = Math.max(0, Math.min(audioEl.duration, seconds));
    updateTimeDisplay();
  }

  elements.playPauseBtn.onclick = () => {
    if (mode !== 'mp3') return;
    if (audioEl.paused) playMp3();
    else pausePlayback();
  };
  elements.backBtn.onclick = () => seekMp3(audioEl.currentTime - 10);
  elements.forwardBtn.onclick = () => seekMp3(audioEl.currentTime + 10);

  elements.replayBtn.onclick = () => {
    if (mode !== 'mp3') return;
    if (position) position.resumeAt = null;
    audioEl.currentTime = 0;
    savePosition({ reset: true });
    startMp3();
  };

  elements.seekInput.oninput = () => seekMp3(Number(elements.seekInput.value) / 10);

  elements.speakBtn.onclick = speakPage;
  elements.speechPauseBtn.onclick = () => {
    if (speech.isPaused()) speech.resume();
    else speech.pause();
  };
  elements.stopBtn.onclick = () => speech.stop();

  audioEl.addEventListener('loadedmetadata', () => {
    restorePosition();
    updateTimeDisplay();
  });
  audioEl.addEventListener('durationchange', updateTimeDisplay);
  audioEl.addEventListener('timeupdate', () => {
    savePosition({ periodic: true });
    updateTimeDisplay();
    syncActiveCue();
  });
  audioEl.addEventListener('play', () => {
    speech.stop();
    if (mode === 'mp3') elements.statusEl.textContent = formatVoiceLabel(currentPage?.audio?.[currentLevel]?.voice);
    updatePlayButton();
  });
  audioEl.addEventListener('pause', () => {
    savePosition();
    updatePlayButton();
    if (!currentFollowCues) onCueChange?.('');
  });
  audioEl.addEventListener('ended', () => {
    savePosition({ reset: true });
    updatePlayButton();
    onCueChange?.('');
    if (completionArmed && mode === 'mp3' && audioEl.ended) {
      completionArmed = false;
      onPageEnd?.(currentPage);
    }
  });
  audioEl.addEventListener('seeked', () => savePosition());

  return {
    loadPage,
    playMp3,
    seekMp3,
    playBlock,
    speakSentences,
    speakSnippet,
    speakPage,
    setRate,
    setFollowCues,
    pausePlayback,
    stopAll,
    savePosition,
    updateSpeechControls,
    setStatusMessage: message => { elements.statusEl.textContent = message; }
  };
}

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
export function createAudioPlayer({ audioEl, speech, elements, onCueChange }) {
  let renderId = 0;
  let currentPage = null;
  let currentLevel = 'simple';
  let currentRate = 1;
  let currentVoiceURI = '';
  let currentFollowCues = false;
  let currentCues = [];
  let mode = 'speech';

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
    elements.mp3Box.hidden = true;
    elements.followCuesWrap.hidden = true;
    elements.speechBox.hidden = false;
    elements.speakBtn.hidden = !speech.supported;
    elements.statusEl.textContent = message
      || (speech.supported ? 'Voz do dispositivo' : 'Narração indisponível neste dispositivo.');
  }

  function stopAll() {
    speech.stop();
    if (!audioEl.paused) audioEl.pause();
    updatePlayButton();
  }

  async function loadPage({ chapter, chapterUrl, page, level, rate, voiceURI, followCues }) {
    const request = ++renderId;
    currentPage = page;
    currentLevel = level;
    currentRate = rate ?? currentRate;
    currentVoiceURI = voiceURI ?? currentVoiceURI;
    currentFollowCues = Boolean(followCues);

    speech.stop();
    resetAudioEl();

    const item = page?.audio?.[level];
    if (!item || !globalThis.crypto?.subtle) {
      enterSpeechMode();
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
        return;
      }

      mode = 'mp3';
      const url = new URL(item.src, chapterUrl);
      url.searchParams.set('rev', chapter.contentRevision);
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
      audioEl.playbackRate = currentRate;
      updateTimeDisplay();
      updatePlayButton();
    } catch {
      if (request === renderId) enterSpeechMode();
    }
  }

  function speakSentences(parts) {
    const cleanParts = Array.isArray(parts) ? parts.map(p => String(p ?? '').trim()).filter(Boolean) : [];
    if (!cleanParts.length) return false;
    if (!audioEl.paused) audioEl.pause();
    updatePlayButton();
    return speech.speak(cleanParts, { voiceURI: currentVoiceURI, rate: currentRate });
  }

  function speakSnippet(text) {
    return speakSentences([text]);
  }

  function speakPage() {
    if (!currentPage) return false;
    const parts = currentPage.blocks.flatMap(b => b.versions[currentLevel].sentences.map(s => s.text));
    return speakSentences(parts);
  }

  function setRate(rate) {
    currentRate = rate;
    audioEl.playbackRate = rate;
  }

  function setVoice(voiceURI) {
    currentVoiceURI = voiceURI;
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

  elements.playPauseBtn.onclick = () => {
    if (mode !== 'mp3') return;
    speech.stop();
    if (audioEl.paused) {
      audioEl.playbackRate = currentRate;
      audioEl.play().catch(() => enterSpeechMode('Voz do dispositivo'));
    } else {
      audioEl.pause();
    }
  };

  elements.backBtn.onclick = () => {
    if (mode !== 'mp3') return;
    audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 10);
    updateTimeDisplay();
  };

  elements.forwardBtn.onclick = () => {
    if (mode !== 'mp3') return;
    const duration = Number.isFinite(audioEl.duration) ? audioEl.duration : 0;
    audioEl.currentTime = Math.min(duration, (audioEl.currentTime || 0) + 10);
    updateTimeDisplay();
  };

  elements.replayBtn.onclick = () => {
    if (mode !== 'mp3') return;
    speech.stop();
    audioEl.currentTime = 0;
    audioEl.playbackRate = currentRate;
    audioEl.play().catch(() => enterSpeechMode('Voz do dispositivo'));
  };

  elements.seekInput.oninput = () => {
    if (mode !== 'mp3') return;
    audioEl.currentTime = Number(elements.seekInput.value) / 10;
    updateTimeDisplay();
  };

  elements.speakBtn.onclick = speakPage;
  elements.speechPauseBtn.onclick = () => {
    if (speech.isPaused()) speech.resume();
    else speech.pause();
  };
  elements.stopBtn.onclick = () => speech.stop();

  audioEl.addEventListener('loadedmetadata', updateTimeDisplay);
  audioEl.addEventListener('durationchange', updateTimeDisplay);
  audioEl.addEventListener('timeupdate', () => {
    updateTimeDisplay();
    syncActiveCue();
  });
  audioEl.addEventListener('play', () => {
    speech.stop();
    updatePlayButton();
  });
  audioEl.addEventListener('pause', () => {
    updatePlayButton();
    if (!currentFollowCues) onCueChange?.('');
  });
  audioEl.addEventListener('ended', () => {
    updatePlayButton();
    onCueChange?.('');
  });

  return {
    loadPage,
    speakSentences,
    speakSnippet,
    speakPage,
    setRate,
    setVoice,
    setFollowCues,
    stopAll,
    updateSpeechControls,
    setStatusMessage: message => { elements.statusEl.textContent = message; }
  };
}

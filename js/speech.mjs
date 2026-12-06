const LOCALE_PRIORITY = ['en-au', 'en-gb', 'en-us'];

function localeScore(lang = '') {
  const norm = lang.toLowerCase();
  const exact = LOCALE_PRIORITY.indexOf(norm);
  if (exact >= 0) return exact;
  const prefix = LOCALE_PRIORITY.findIndex(code => norm.startsWith(code));
  return prefix >= 0 ? prefix : LOCALE_PRIORITY.length;
}

function rankEnglishVoices(voices, preferLocal) {
  return voices
    .filter(voice => /^en\b/i.test(voice.lang || ''))
    .slice()
    .sort((a, b) => {
      if (preferLocal && a.localService !== b.localService) {
        return a.localService ? -1 : 1;
      }
      const localeDiff = localeScore(a.lang) - localeScore(b.lang);
      if (localeDiff !== 0) return localeDiff;
      return (a.name || '').localeCompare(b.name || '');
    });
}

/**
 * Encapsulate Web Speech API synthesis with sequential sentence playback,
 * voice ranking, rate control, and safe cancellation.
 */
export function createSpeechController({ onStateChange, onVoicesChange, onError } = {}) {
  const speech = globalThis.speechSynthesis;
  const Utterance = globalThis.SpeechSynthesisUtterance;
  const supported = Boolean(speech && Utterance);
  let sessionId = 0;
  let playing = false;
  let paused = false;

  function emitState(nextPlaying, nextPaused) {
    playing = nextPlaying;
    paused = nextPaused;
    onStateChange?.({ playing, paused });
  }

  function getVoices() {
    if (!supported) return [];
    const preferLocal = globalThis.navigator?.onLine === false;
    return rankEnglishVoices(speech.getVoices() || [], preferLocal).map(v => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      localService: Boolean(v.localService)
    }));
  }

  if (supported && typeof speech.addEventListener === 'function') {
    speech.addEventListener('voiceschanged', () => {
      onVoicesChange?.(getVoices());
    });
  }

  function stop() {
    sessionId++;
    if (supported) {
      try { speech.cancel(); } catch {}
    }
    if (playing || paused) emitState(false, false);
  }

  function pause() {
    if (!supported || !playing || paused) return;
    try {
      speech.pause();
      emitState(true, true);
    } catch {}
  }

  function resume() {
    if (!supported || !paused) return;
    try {
      speech.resume();
      emitState(true, false);
    } catch {}
  }

  function speak(parts, { voiceURI = '', rate = 1, onComplete } = {}) {
    stop();
    if (!supported || !Array.isArray(parts) || !parts.length) return false;
    const cleanParts = parts.map(p => String(p ?? '').trim()).filter(Boolean);
    if (!cleanParts.length) return false;

    const session = sessionId;
    const allVoices = speech.getVoices() || [];
    const ranked = rankEnglishVoices(allVoices, globalThis.navigator?.onLine === false);
    const chosen = (voiceURI && allVoices.find(v => v.voiceURI === voiceURI)) || ranked[0] || null;
    const safeRate = Number.isFinite(Number(rate)) ? Math.min(2, Math.max(0.5, Number(rate))) : 1;

    emitState(true, false);

    const say = index => {
      if (session !== sessionId) return;
      if (index >= cleanParts.length) {
        sessionId++;
        emitState(false, false);
        onComplete?.();
        return;
      }
      const utterance = new Utterance(cleanParts[index]);
      utterance.lang = chosen?.lang || 'en-AU';
      utterance.rate = safeRate;
      if (chosen) utterance.voice = chosen;
      utterance.onend = () => say(index + 1);
      utterance.onerror = event => {
        if (session !== sessionId) return;
        sessionId++;
        emitState(false, false);
        if (event?.error !== 'canceled' && event?.error !== 'interrupted') {
          onError?.('Não foi possível usar a voz do dispositivo.');
        }
      };
      try {
        speech.speak(utterance);
      } catch {
        if (session === sessionId) {
          sessionId++;
          emitState(false, false);
          onError?.('Não foi possível usar a voz do dispositivo.');
        }
      }
    };

    say(0);
    return true;
  }

  return {
    supported,
    getVoices,
    speak,
    pause,
    resume,
    stop,
    isPlaying: () => playing,
    isPaused: () => paused
  };
}

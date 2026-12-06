export function createAudiobookMediaSession({ audio, player, navigate, canControl,
  session = globalThis.navigator?.mediaSession, Metadata = globalThis.MediaMetadata }) {
  if (!session) return { setTrack() {} };

  let active = false;
  const allowed = action => details => {
    if (active && canControl()) action(details);
  };
  const actions = {
    play: allowed(() => player.playMp3()),
    pause: () => { if (active) player.pausePlayback(); },
    stop: () => { if (active) player.pausePlayback(); },
    seekbackward: allowed(({ seekOffset = 10 }) => player.seekMp3(audio.currentTime - seekOffset)),
    seekforward: allowed(({ seekOffset = 10 }) => player.seekMp3(audio.currentTime + seekOffset)),
    seekto: allowed(({ seekTime }) => player.seekMp3(seekTime)),
    previoustrack: allowed(() => navigate(-1)),
    nexttrack: allowed(() => navigate(1))
  };

  function sync() {
    if (!active) return;
    session.playbackState = audio.paused || audio.ended ? 'paused' : 'playing';
    if (!Number.isFinite(audio.duration) || audio.duration <= 0 || !Number.isFinite(audio.currentTime)
        || !Number.isFinite(audio.playbackRate) || audio.playbackRate <= 0) return;
    session.setPositionState?.({
      duration: audio.duration,
      playbackRate: audio.playbackRate,
      position: Math.min(audio.duration, Math.max(0, audio.currentTime))
    });
  }

  for (const event of ['play', 'pause', 'ended', 'loadedmetadata', 'durationchange', 'seeked', 'ratechange']) {
    audio.addEventListener(event, sync);
  }

  function setTrack(track) {
    if (!track && !active) return;
    active = Boolean(track);
    for (const [name, action] of Object.entries(actions)) {
      const available = active && (name !== 'previoustrack' || track.hasPrevious)
        && (name !== 'nexttrack' || track.hasNext);
      try { session.setActionHandler(name, available ? action : null); }
      catch { /* O sistema pode aceitar apenas parte dos controles. */ }
    }
    if (Metadata) session.metadata = track ? new Metadata(track.metadata) : null;
    session.setPositionState?.();
    if (active) sync();
    else session.playbackState = 'none';
  }

  return { setTrack };
}

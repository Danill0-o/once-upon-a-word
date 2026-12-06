import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudiobookMediaSession } from '../js/media-session.mjs';

test('controles do aparelho usam o player, respeitam limites e são liberados ao sair', () => {
  const audio = Object.assign(new EventTarget(), { paused: true, currentTime: 12, duration: 30, playbackRate: 1 });
  const events = [];
  const handlers = new Map();
  const session = {
    setActionHandler(name, handler) {
      if (name === 'stop') throw new DOMException('Ação indisponível', 'NotSupportedError');
      handlers.set(name, handler);
    },
    setPositionState(position) { this.position = position; }
  };
  const player = {
    playMp3: () => events.push('play'),
    pausePlayback: () => events.push('pause'),
    seekMp3: seconds => events.push(seconds)
  };
  let canControl = true;
  const media = createAudiobookMediaSession({
    audio, player, navigate: step => events.push('página ' + step), canControl: () => canControl,
    session, Metadata: class { constructor(data) { Object.assign(this, data); } }
  });
  media.setTrack({ hasNext: true, hasPrevious: false, metadata: { title: 'Página 1' } });
  assert.equal(session.metadata.title, 'Página 1');
  assert.equal(handlers.get('previoustrack'), null);
  for (const name of ['play', 'pause', 'seekbackward', 'seekforward', 'nexttrack']) handlers.get(name)({});
  handlers.get('seekto')({ seekTime: 6.25 });
  assert.deepEqual(events, ['play', 'pause', 2, 22, 'página 1', 6.25]);

  canControl = false;
  handlers.get('play')({});
  handlers.get('nexttrack')({});
  assert.equal(events.length, 6);
  audio.paused = false;
  audio.playbackRate = 1.15;
  audio.dispatchEvent(new Event('ratechange'));
  assert.equal(session.playbackState, 'playing');
  assert.deepEqual(session.position, { duration: 30, playbackRate: 1.15, position: 12 });
  media.setTrack(null);
  assert.equal(session.metadata, null);
  assert.equal(session.position, undefined);
  assert.equal(session.playbackState, 'none');
  assert.ok([...handlers.values()].every(handler => handler === null));
});

test('a narração funciona quando o navegador não oferece Media Session', () => {
  const media = createAudiobookMediaSession({ session: null });
  assert.doesNotThrow(() => media.setTrack({ metadata: { title: 'Página 1' } }));
});

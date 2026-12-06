import assert from 'node:assert/strict';
import test from 'node:test';
import { createSleepTimer } from '../js/sleep-timer.mjs';

function fakeClock() {
  let elapsed = 0;
  let nextId = 0;
  const queue = new Map();
  const clock = {
    now: () => elapsed,
    schedule(callback, delay) {
      const id = ++nextId;
      queue.set(id, { callback, at: elapsed + delay });
      return id;
    },
    cancel: id => queue.delete(id)
  };

  function advance(minutes, { run = true } = {}) {
    elapsed += minutes * 60_000;
    if (!run) return;
    for (const [id, task] of queue) {
      if (task.at > elapsed) continue;
      queue.delete(id);
      task.callback();
    }
  }
  return { clock, advance };
}

test('temporizador dispara uma vez ao atingir o horário programado', () => {
  const { clock, advance } = fakeClock();
  let expirations = 0;
  const timer = createSleepTimer(() => expirations++, clock);
  assert.equal(timer.start(15), 900_000);
  advance(14);
  assert.equal(expirations, 0);
  advance(1);
  assert.equal(expirations, 1);
  assert.equal(timer.check(), false);
  advance(60);
  assert.equal(expirations, 1);
});

test('conferir o relógio ao voltar à aba pausa mesmo com callback atrasado', () => {
  const { clock, advance } = fakeClock();
  let expirations = 0;
  const timer = createSleepTimer(() => expirations++, clock);
  timer.start(15);
  advance(16, { run: false });
  assert.equal(expirations, 0);
  assert.equal(timer.check(), true);
  advance(0);
  assert.equal(expirations, 1);
});

test('trocar o prazo ou sair do audiolivro cancela o prazo anterior', () => {
  const { clock, advance } = fakeClock();
  let expirations = 0;
  const timer = createSleepTimer(() => expirations++, clock);
  timer.start(15);
  advance(10);
  assert.equal(timer.start(30), 2_400_000);
  advance(29);
  assert.equal(expirations, 0);
  timer.clear();
  advance(60);
  assert.equal(expirations, 0);
  assert.equal(timer.check(), false);
});

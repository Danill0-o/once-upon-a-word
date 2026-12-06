import assert from 'node:assert/strict';
import test from 'node:test';
import { bindPageSwipe } from '../js/page-swipe.mjs';

const touch = (clientX, clientY, identifier = 3) => ({ clientX, clientY, identifier });

function setup() {
  const handlers = new Map();
  let swipeSurface = false;
  const surface = {
    toggleAttribute(name, enabled) {
      assert.equal(name, 'data-page-swipe');
      swipeSurface = enabled;
    },
    addEventListener(type, listener, options) {
      assert.equal(options.passive, true);
      handlers.set(type, listener);
    }
  };
  const selection = { isCollapsed: true };
  const visualViewport = new EventTarget();
  visualViewport.scale = 1;
  const viewport = {
    innerWidth: 390, scrollY: 0, visualViewport,
    getSelection: () => selection
  };
  const state = { page: 'p001' };
  const steps = [];
  bindPageSwipe(surface, { getPage: () => state.page, onNavigate: step => steps.push(step), viewport });
  const send = (type, timeStamp, touches, changedTouches = [], control = false) => handlers.get(type)({
    timeStamp, touches, changedTouches, target: { closest: () => control ? {} : null },
    preventDefault: () => assert.fail('O gesto deve preservar o comportamento padrão do navegador.')
  });
  return { send, viewport, selection, state, steps, swipeEnabled: () => swipeSurface };
}

test('deslizar à esquerda volta e deslizar à direita avança, uma página por gesto', () => {
  const { send, steps } = setup();
  send('touchstart', 0, [touch(300, 200)]);
  send('touchmove', 75, [touch(225, 207)]);
  send('touchend', 180, [], [touch(100, 218)]);
  send('touchend', 182, [], [touch(100, 218)]);
  send('touchstart', 250, [touch(79, 202)]);
  send('touchend', 425, [], [touch(273, 221)]);
  assert.deepEqual(steps, [-1, 1]);
});

test('rolagem vertical e mudança de página durante o toque cancelam um deslize', () => {
  const { send, viewport, state, steps } = setup();
  send('touchstart', 0, [touch(300, 200)]);
  send('touchmove', 50, [touch(295, 228)]);
  send('touchend', 175, [], [touch(100, 213)]);
  send('touchstart', 300, [touch(300, 200)]);
  viewport.scrollY = 30;
  send('touchend', 480, [], [touch(100, 200)]);
  send('touchstart', 520, [touch(300, 200)]);
  state.page = 'p002';
  send('touchend', 630, [], [touch(100, 200)]);
  assert.deepEqual(steps, []);
});

test('bordas, controles, seleção, toque prolongado e zoom ficam com o navegador', () => {
  const { send, viewport, selection, steps, swipeEnabled } = setup();
  send('touchstart', 0, [touch(13, 200)]);
  send('touchend', 180, [], [touch(200, 200)]);
  send('touchstart', 250, [touch(300, 200)], [], true);
  send('touchend', 430, [], [touch(100, 200)]);
  send('touchstart', 550, [touch(300, 200)]);
  send('touchend', 1150, [], [touch(100, 200)]);
  selection.isCollapsed = false;
  send('touchstart', 1200, [touch(300, 200)]);
  selection.isCollapsed = true;
  send('touchend', 1300, [], [touch(100, 200)]);
  send('touchstart', 1400, [touch(300, 200)]);
  selection.isCollapsed = false;
  send('touchmove', 1450, [touch(220, 200)]);
  selection.isCollapsed = true;
  send('touchend', 1530, [], [touch(100, 200)]);
  viewport.visualViewport.scale = 1.5;
  viewport.visualViewport.dispatchEvent(new Event('resize'));
  assert.equal(swipeEnabled(), false);
  send('touchstart', 1600, [touch(300, 200)]);
  send('touchend', 1750, [], [touch(100, 200)]);
  viewport.visualViewport.scale = 1;
  viewport.visualViewport.dispatchEvent(new Event('resize'));
  assert.equal(swipeEnabled(), true);
  send('touchstart', 1810, [touch(300, 200)]);
  send('touchmove', 1850, [touch(220, 200), touch(200, 250, 4)]);
  send('touchend', 1930, [], [touch(100, 200)]);
  send('touchstart', 2000, [touch(300, 200)]);
  send('touchcancel', 2050, []);
  send('touchend', 2100, [], [touch(100, 200)]);
  assert.deepEqual(steps, []);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { createImmersiveMode } from '../js/immersive.mjs';

function setup(scrollY) {
  let active = false;
  const root = {
    hasAttribute: name => name === 'data-immersive' && active,
    toggleAttribute(name, value) {
      assert.equal(name, 'data-immersive');
      active = value;
    }
  };
  const focused = [];
  const makeButton = name => {
    const button = new EventTarget();
    button.focus = options => focused.push({ name, options });
    return button;
  };
  const enterButton = makeButton('enter');
  const exitButton = makeButton('exit');
  const scroll = [];
  const viewport = { scrollY, scrollBy: options => scroll.push(options) };
  const getAnchor = () => ({ getBoundingClientRect: () => ({ top: active ? -150 : 50 }) });
  const mode = createImmersiveMode({ root, enterButton, exitButton, getAnchor, viewport });
  return { mode, enterButton, exitButton, focused, scroll };
}

test('alternar o modo preserva a altura do texto e move o foco para o controle correspondente', () => {
  const { mode, enterButton, exitButton, focused, scroll } = setup(500);
  assert.equal(mode.isActive(), false);
  enterButton.dispatchEvent(new Event('click'));
  assert.equal(mode.isActive(), true);
  exitButton.dispatchEvent(new Event('click'));
  assert.equal(mode.isActive(), false);
  assert.deepEqual(focused, [
    { name: 'exit', options: { preventScroll: true } },
    { name: 'enter', options: { preventScroll: true } }
  ]);
  assert.deepEqual(scroll, [{ top: -200, behavior: 'instant' }, { top: 200, behavior: 'instant' }]);
});

test('abertura no topo e saída para o sumário não reposicionam a página', () => {
  const { mode, enterButton, focused, scroll } = setup(0);
  enterButton.dispatchEvent(new Event('click'));
  mode.setActive(false, { preservePosition: false, focus: false });
  assert.equal(mode.isActive(), false);
  assert.equal(focused.length, 1);
  assert.deepEqual(scroll, []);
});

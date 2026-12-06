import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { observeReaderLayout } from '../js/reader-layout.mjs';

test('a altura reservada acompanha a doca e ignora controles ocultos ou no fluxo', () => {
  const visible = (position, height, inset = {}) => ({
    height, style: { position, display: 'block', top: '0px', bottom: '0px', ...inset },
    getBoundingClientRect() { return { height: this.height }; }
  });
  const header = visible('sticky', 81);
  const toolbar = visible('sticky', 45.5, { display: 'none', top: '20px' });
  const dock = visible('fixed', 134.25);
  const properties = new Map();
  let onResize;
  const targets = [];
  const viewport = {
    ResizeObserver: class {
      constructor(update) { onResize = update; }
      observe(element) { targets.push(element); }
    },
    getComputedStyle: element => element.style,
    addEventListener() {}
  };
  const layout = observeReaderLayout({
    root: { style: { setProperty: (key, value) => properties.set(key, value) } },
    header, toolbar, dock, viewport
  });

  assert.deepEqual(targets, [header, toolbar, dock]);
  assert.deepEqual(layout.measure(), { top: 81, bottom: 135 });
  assert.equal(properties.get('--reader-bottom-chrome'), '135px');
  dock.height = 178.5;
  onResize();
  assert.equal(properties.get('--reader-bottom-chrome'), '179px');

  toolbar.style.display = 'flex';
  header.style.display = dock.style.display = 'none';
  onResize();
  assert.deepEqual(layout.measure(), { top: 66, bottom: 0 });

  toolbar.style.display = 'none';
  header.style.display = dock.style.display = 'block';
  header.style.position = dock.style.position = 'static';
  onResize();
  assert.deepEqual(layout.measure(), { top: 0, bottom: 0 });
});

test('perfil e leitor habilitam áreas seguras e preservam o zoom do navegador', async () => {
  for (const file of ['index.html', 'reader.html']) {
    const html = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)?.[1];
    assert.match(viewport, /viewport-fit=cover/);
    assert.doesNotMatch(viewport, /maximum-scale|user-scalable/);
  }
});

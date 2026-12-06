import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root), 'utf8');
const manifest = JSON.parse(await read('manifest.webmanifest'));

test('o manifesto é compartilhado pelo perfil e pelo leitor e mantém o escopo do subcaminho', async () => {
  for (const page of ['index.html', 'reader.html']) {
    const html = await read(page);
    assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/);
    assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\.\/assets\/icons\/apple-touch-180\.png"/);
  }
  const site = new URL('https://example.test/once-upon-a-word/');
  const manifestUrl = new URL('manifest.webmanifest', site);
  for (const key of ['id', 'start_url', 'scope']) {
    assert.equal(new URL(manifest[key], manifestUrl).href, site.href);
  }
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.lang, 'pt-BR');
  assert.ok(manifest.name && manifest.short_name);
});

test('os ícones PNG têm os tamanhos declarados e cobrem Android e iOS', async () => {
  assert.ok(manifest.icons.some(icon => icon.purpose === 'any' && icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.purpose === 'any' && icon.sizes === '512x512'));
  assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable' && icon.sizes === '512x512'));

  for (const icon of [...manifest.icons, { src: './assets/icons/apple-touch-180.png', sizes: '180x180', type: 'image/png' }]) {
    assert.match(icon.src, /^\.\/assets\/icons\/[a-z0-9-]+\.png$/);
    const bytes = await readFile(new URL(icon.src, root));
    const image = await sharp(bytes).metadata();
    assert.equal(icon.type, 'image/png');
    assert.equal(image.format, 'png');
    assert.equal(`${image.width}x${image.height}`, icon.sizes);
    assert.equal(image.hasAlpha, false);
  }
});

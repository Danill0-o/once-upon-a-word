import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { demoLibrary as library } from '../test-support/demo-library.mjs';
import path from 'node:path';
import sharp from 'sharp';
import { chapterMedia } from '../js/offline.mjs';
import { anchor, narration, textHash, validateCatalog } from '../scripts/validate-content.mjs';

const demo = new URL('../content/', import.meta.url);
const sample = 'books/demo/chapters/ch-001.json';

test('as faixas dos capítulos publicados têm marcas para todos os blocos nos três níveis', async () => {
  for (const chapterId of ['ch-001', 'ch-002']) {
    const chapter = await load(new URL(`books/fanfic/chapters/${chapterId}.json`, demo));
    for (const page of chapter.pages) {
      for (const level of ['simple', 'intermediate', 'literal']) {
        assert.deepEqual(page.audio[level]?.cues?.map(cue => cue.blockId), page.blocks.map(block => block.id),
          `${chapterId}/${page.id}/${level}`);
      }
    }
  }
});

test('o capítulo 2 preserva a ordem editorial e exibe uma ilustração por página', async () => {
  const chapter = await load(new URL('books/fanfic/chapters/ch-002.json', demo));
  assert.equal(chapter.pages.length, 26);
  assert.deepEqual(chapter.pages.slice(12, 16).map(page => page.id), ['p013', 'p025', 'p026', 'p014']);
  assert.ok(chapter.pages.every(page => page.illustrations.length === 1));
  assert.equal(chapter.pages[0].illustrations[0].src, '../illustrations/ch-002-art-01.webp');
  assert.equal(chapter.pages[1].illustrations[0].placement, 'before');
  const newspaper = chapter.pages.at(-1).illustrations[0];
  assert.equal(newspaper.src, '../illustrations/ch-002-cover.webp');
  assert.equal(newspaper.afterBlockId, 'b104');
});
const load = async file => JSON.parse(await readFile(file, 'utf8'));

test('valida as duas páginas demonstrativas e contabiliza os três níveis', async t => {
  const result = await validateCatalog(await library(t));
  assert.equal(result.simple.blocos, 4);
  assert.equal(result.literal.frases, 7);
  assert.equal(result.intermediate.entradas, 4);
});

test('o capítulo completo mostrado no manual é instalável', async t => {
  const root = await library(t);
  const manual = await readFile(new URL('../docs/CONTENT_AUTHORING.md', import.meta.url), 'utf8');
  const [example] = [...manual.matchAll(/^`{3}json\r?\n([\s\S]*?)\r?\n`{3}/gm)];
  const chapter = JSON.parse(example[1]);
  await writeFile(path.join(root, sample), JSON.stringify(chapter));
  assert.equal((await validateCatalog(root)).simple.frases, 2);
});

test('a âncora usa UTF-16, distingue repetições e preserva apóstrofos', () => {
  const phrase = '🌙 She left the note on the left.';
  assert.deepEqual(anchor(phrase, {surface:'left', occurrence:2}), {start:28, end:32});
  assert.deepEqual(anchor("She won’t go.", {surface:'won’t', start:4, end:9}), {start:4,end:9});
  assert.throws(() => anchor(phrase, {surface:'left', occurrence:1, start:28, end:32}));
  assert.throws(() => anchor(phrase, {surface:'left', occurrence:3}));
});

test('o roteiro e o hash são reprodutíveis e contêm apenas a narrativa inglesa', async () => {
  const chapter = await load(new URL(sample, demo));
  const text = narration(chapter.pages[0], 'simple');
  assert.equal(text, 'The library was across the square. Its light was still on.\n\nLia held up her lamp and waited. A light flashed at the window. Then it flashed again.');
  assert.equal(textHash(text), 'sha256:edb1e87b91084f429d66c43fc90e743f9ab092110ca1b9bb607be478fe59ba88');
});

const invalid = [
  ['versão desconhecida', c => { c.schemaVersion = 2; }],
  ['nível ausente', c => { delete c.pages[0].blocks[0].versions.literal; }],
  ['tradução vazia', c => { c.pages[0].blocks[0].versions.literal.sentences[0].pt = ' '; }],
  ['página vazia', c => { c.pages[0].blocks = []; }],
  ['ID duplicado', c => { c.pages[1].blocks[0].id = 'b001'; }],
  ['âncora ambígua', c => { delete c.pages[0].blocks[0].versions.simple.glossary[0].occurrence; }],
  ['ênfase fora do texto', c => { c.pages[0].blocks[0].originalEmphasis = [{start:1,end:999}]; }],
  ['referência de imagem inexistente', c => { c.pages[0].illustrations = [{id:'i001',src:'../illustrations/ch-001-p001.webp',alt:'Janela',placement:'before'}]; }],
  ['bloco de ilustração inexistente', c => { c.pages[0].illustrations = [{id:'i001',src:'../illustrations/ch-001-p001.webp',alt:'Janela',placement:'afterBlock',afterBlockId:'b999'}]; }],
  ['caminho externo', c => { c.pages[0].illustrations = [{id:'i001',src:'../../outro.webp',alt:'Janela',placement:'before'}]; }],
  ['imagem compartilhada de outro capítulo', c => { c.pages[0].illustrations = [{id:'i001',src:'../illustrations/ch-002-art-01.webp',alt:'Janela',placement:'before'}]; }],
  ['subpasta disfarçada no nome compartilhado', c => { c.pages[0].illustrations = [{id:'i001',src:'../illustrations/ch-001-art/../../fora.webp',alt:'Janela',placement:'before'}]; }],
  ['capítulo com outro número', c => { c.number = 2; }]
];
for (const [label, change] of invalid) {
  test('rejeita ' + label, async t => {
    const root = await library(t);
    const file = path.join(root, sample);
    const chapter = await load(file);
    change(chapter);
    await writeFile(file, JSON.stringify(chapter));
    await assert.rejects(validateCatalog(root));
  });
}

test('a mesma ilustração pode abrir uma página e aparecer após um bloco em outra, com um só download', async t => {
  const root = await library(t);
  const file = path.join(root, sample);
  const chapter = await load(file);
  const src = '../illustrations/ch-001-art-01.webp';
  const illustration = { id: 'i001', src, alt: 'Janela' };
  chapter.pages[0].illustrations = [{ ...illustration, placement: 'before' }];
  chapter.pages[1].illustrations = [{ ...illustration, placement: 'afterBlock', afterBlockId: chapter.pages[1].blocks[0].id }];
  await writeFile(file, JSON.stringify(chapter));
  const directorio = path.join(root, 'books/demo/illustrations');
  await mkdir(directorio);
  const shared = path.join(directorio, 'ch-001-art-01.webp');
  const webp = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'grey' } }).webp().toBuffer();
  await writeFile(shared, webp);
  await validateCatalog(root);
  const files = chapterMedia(chapter, new URL('https://example.test/once-upon-a-word/content/' + sample), []);
  assert.deepEqual([...files], [[new URL(src + '?rev=' + chapter.contentRevision,
    'https://example.test/once-upon-a-word/content/' + sample).href, 'image']]);
  await writeFile(shared, webp.subarray(0, 16));
  await assert.rejects(validateCatalog(root), /WebP inválido/);
});

test('confere índice e livro ao instalar um segundo capítulo sem alterar código', async t => {
  const root = await library(t);
  const bookFile = path.join(root, 'books/demo/book.json');
  const book = await load(bookFile);
  const chapter = await load(path.join(root, sample));
  Object.assign(chapter, {id:'ch-002', number:2, title:'Segundo capítulo de teste'});
  book.chapters.push({id:chapter.id, title:chapter.title, path:'chapters/ch-002.json'});
  await writeFile(bookFile, JSON.stringify(book));
  await assert.rejects(validateCatalog(root));
  await writeFile(path.join(root, 'books/demo/chapters/ch-002.json'), JSON.stringify(chapter));
  assert.equal((await validateCatalog(root)).simple.blocos, 8);
});

test('confere presença da faixa, hash por nível e ordem das marcas', async t => {
  const root = await library(t);
  const file = path.join(root, sample);
  const chapter = await load(file);
  const page = chapter.pages[0];
  const track = {
    src:'../audio/ch-001-p001-simple.mp3', voice:'teste', provider:'mock',
    textHash:textHash(narration(page,'simple')),
    cues:[{blockId:'b001',startMs:0,endMs:450}, {blockId:'b002',startMs:450,endMs:1800}]
  };
  page.audio.simple = track;
  const save = () => writeFile(file, JSON.stringify(chapter));
  await save();
  await assert.rejects(validateCatalog(root), /ENOENT/);
  const mediaDir = path.join(root,'books/demo/audio');
  await mkdir(mediaDir);
  await writeFile(path.join(mediaDir,'ch-001-p001-simple.mp3'),'mock de presença de arquivo');
  await validateCatalog(root);
  track.cues[1].startMs = 400;
  await save();
  await assert.rejects(validateCatalog(root), /cue inválido/);
  delete track.cues;
  track.textHash = textHash(narration(page,'literal'));
  await save();
  await assert.rejects(validateCatalog(root), /textHash obsoleto/);
});

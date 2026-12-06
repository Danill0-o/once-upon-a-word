import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import sharp from 'sharp';
import { narration } from '../js/narration.mjs';
export { narration };

export const levels = ['simple', 'intermediate', 'literal'];
const ajv = new Ajv({ strictRequired: false });
const schemas = {};
for (const type of ['library', 'book', 'chapter', 'terminology']) {
  const file = new URL('../schemas/' + type + '.schema.json', import.meta.url);
  schemas[type] = ajv.compile(JSON.parse(await readFile(file, 'utf8')));
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function unique(items, label, key = item => item.id) {
  const seen = new Set();
  for (const item of items) {
    const value = key(item);
    check(!seen.has(value), label + ' duplicado: ' + value);
    seen.add(value);
  }
}

function inside(root, file) {
  const rel = path.relative(root, file);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

async function checkedFile(root, file) {
  const actual = await realpath(file);
  check(inside(root, actual), file + ': caminho fora da pasta permitida');
  const info = await stat(actual);
  check(info.isFile() && info.size > 0, file + ': arquivo vazio ou inválido');
  return info;
}

export async function readValidatedJson(root, file, type) {
  await checkedFile(root, file);
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    check(schemas[type](data), ajv.errorsText(schemas[type].errors));
    return data;
  } catch (error) {
    throw new Error(file + ': ' + error.message);
  }
}

export function anchor(text, entry) {
  const { surface, occurrence, start, end } = entry;
  check(surface.length > 0, 'surface vazia');
  let offset = start;
  if (occurrence !== undefined) {
    check(Number.isSafeInteger(occurrence) && occurrence > 0, 'occurrence inválida');
    let cursor = 0;
    for (let i = 0; i < occurrence; i++) {
      offset = text.indexOf(surface, cursor);
      check(offset >= 0, 'ocorrência inexistente: ' + surface);
      cursor = offset + surface.length;
    }
  }
  check(Number.isSafeInteger(offset) && offset >= 0, 'âncora sem posição');
  const limit = offset + surface.length;
  check(text.slice(offset, limit) === surface, 'surface divergente: ' + surface);
  if (start !== undefined || end !== undefined) {
    check(start === offset && end === limit, 'offsets divergentes: ' + surface);
  }
  return { start: offset, end: limit };
}

function emphasis(text, ranges = []) {
  let previous = 0;
  for (const { start, end } of ranges) {
    check(start >= previous && end > start && end <= text.length, 'ênfase fora de ordem ou de alcance');
    for (const at of [start, end]) {
      check(!(/[\uD800-\uDBFF]/u.test(text.charAt(at - 1)) && /[\uDC00-\uDFFF]/u.test(text.charAt(at))), 'ênfase divide um caractere');
    }
    previous = end;
  }
}

export function textHash(text) {
  return 'sha256:' + createHash('sha256').update(text, 'utf8').digest('hex');
}

function checkCues(page, cues = []) {
  let previousEnd = 0;
  let previousIndex = -1;
  for (const cue of cues) {
    const index = page.blocks.findIndex(block => block.id === cue.blockId);
    check(index > previousIndex && cue.startMs >= previousEnd && cue.endMs > cue.startMs, 'cue inválido: ' + cue.blockId);
    previousEnd = cue.endMs;
    previousIndex = index;
  }
}

function checkBlock(block, counts) {
  emphasis(block.originalPt, block.originalEmphasis);
  for (const level of levels) {
    const { sentences, glossary } = block.versions[level];
    unique(sentences, 'frase em ' + level);
    const texts = new Map(sentences.map(s => [s.id, s.text]));
    for (const s of sentences) {
      check(s.text === s.text.trim(), 'espaço externo em ' + s.id);
      emphasis(s.text, s.emphasis);
      emphasis(s.pt, s.ptEmphasis);
    }
    unique(glossary, 'âncora em ' + level, entry => {
      const text = texts.get(entry.sentenceId);
      check(text !== undefined, 'frase do glossário inexistente: ' + entry.sentenceId);
      const range = anchor(text, entry);
      return [entry.sentenceId, range.start, range.end].join('/');
    });
    counts[level].frases += sentences.length;
    counts[level].entradas += glossary.length;
    counts[level].blocos++;
    if (!glossary.length) counts[level].semGlossario++;
  }
}

async function pageMedia(root, chapter, page, preparingAudio, checkedIllustrations) {
  const prefix = chapter.id + '-' + page.id;
  const illustrationPrefix = '../illustrations/' + chapter.id + '-';
  unique(page.illustrations, 'ilustração');
  for (const img of page.illustrations) {
    check(img.src.startsWith(illustrationPrefix) &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(img.src.slice(illustrationPrefix.length)),
    'caminho da ilustração inválido: ' + img.src);
    check(!img.afterBlockId || page.blocks.some(b => b.id === img.afterBlockId), 'bloco da ilustração inexistente');
    if (checkedIllustrations.has(img.src)) continue;
    const file = img.src.slice(3);
    const imageFile = path.join(root, file);
    const info = await checkedFile(root, imageFile);
    try {
      const image = sharp(await readFile(imageFile), { failOn: 'warning' });
      check((await image.metadata()).format === 'webp', 'formato diferente de WebP');
      await image.stats();
    } catch (error) {
      throw new Error('WebP inválido: ' + file + ' (' + error.message + ')');
    }
    checkedIllustrations.add(img.src);
    if (info.size > 1024 * 1024) console.warn('Ilustração acima de 1 MiB: ' + file);
  }
  for (const [level, track] of Object.entries(page.audio)) {
    const file = 'audio/' + prefix + '-' + level + '.mp3';
    check(track.src === '../' + file, 'caminho MP3: esperado ../' + file);
    checkCues(page, track.cues);
    if (!preparingAudio) {
      check(track.textHash === textHash(narration(page, level)), 'textHash obsoleto em ' + level);
      await checkedFile(root, path.join(root, file));
    }
  }
}

function coverage() {
  return Object.fromEntries(levels.map(l => [l, { blocos: 0, frases: 0, entradas: 0, semGlossario: 0 }]));
}

export async function checkChapter(bookDir, chapter, file, { counts = coverage(), preparingAudio = false } = {}) {
  unique(chapter.pages, 'página em ' + file);
  unique(chapter.pages.flatMap(p => p.blocks), 'bloco em ' + file);
  const checkedIllustrations = new Set();
  for (const page of chapter.pages) {
    try {
      for (const block of page.blocks) {
        try { checkBlock(block, counts); } catch (error) { throw new Error(block.id + ': ' + error.message); }
      }
      if (narration(page, 'simple').split(/\s+/u).length > 160) console.warn('Página simples longa: ' + file + '/' + page.id);
      await pageMedia(bookDir, chapter, page, preparingAudio, checkedIllustrations);
    } catch (error) {
      throw new Error(file + '/' + page.id + ': ' + error.message);
    }
  }
}

export async function validateCatalog(folder = fileURLToPath(new URL('../content/', import.meta.url))) {
  const root = await realpath(folder);
  const library = await readValidatedJson(root, path.join(root, 'library.json'), 'library');
  unique(library.books, 'livro');
  const counts = coverage();
  for (const entry of library.books) {
    check(entry.path === 'books/' + entry.id + '/book.json', 'caminho do livro inválido: ' + entry.path);
    const bookDir = await realpath(path.join(root, 'books', entry.id));
    check(inside(root, bookDir), 'livro fora do catálogo');
    const book = await readValidatedJson(bookDir, path.join(bookDir, 'book.json'), 'book');
    check(book.id === entry.id, 'ID de livro divergente');
    if (book.terminology) {
      check(book.terminology === 'terminology.json', 'caminho da terminologia inválido');
      const terms = await readValidatedJson(bookDir, path.join(bookDir, book.terminology), 'terminology');
      check(terms.bookId === book.id, 'livro da terminologia divergente');
      unique(terms.terms, 'termo', t => t.pt);
    }
    if (book.cover) {
      check(book.cover === 'cover.webp', 'caminho da capa inválido');
      await checkedFile(bookDir, path.join(bookDir, book.cover));
    }
    unique(book.chapters, 'capítulo');
    let last = 0;
    for (const item of book.chapters) {
      check(item.path === 'chapters/' + item.id + '.json', 'caminho do capítulo inválido');
      const file = path.join(bookDir, item.path);
      const chapter = await readValidatedJson(bookDir, file, 'chapter');
      check(chapter.bookId === book.id && chapter.id === item.id && chapter.title === item.title, file + ': identificação divergente');
      check(chapter.number > last && chapter.id === 'ch-' + String(chapter.number).padStart(3, '0'), file + ': número ou ordem inválida');
      last = chapter.number;
      await checkChapter(bookDir, chapter, file, { counts });
    }
  }
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    console.table(await validateCatalog(process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

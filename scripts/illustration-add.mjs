import { mkdir, readFile, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { atomicWrite, jsonText, lockBook, optional } from './audio-files.mjs';
import { checkChapter, readValidatedJson, validateCatalog } from './validate-content.mjs';

async function confirmReplacement(file) {
  if (!process.stdin.isTTY) return false;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await prompt.question(`Substituir ${file}? Digite SIM para confirmar: `)).trim() === 'SIM';
  } finally {
    prompt.close();
  }
}

async function addIllustration(image, options) {
  const quality = Number(options.quality ?? 90);
  if (!Number.isInteger(quality) || quality < 1 || quality > 100) throw new Error('Use --quality de 1 a 100.');
  if (!options.chapter || !options.page || !options.alt?.trim()) throw new Error('Informe --chapter, --page e --alt.');
  if (options.replace && !/^i\d{3,}$/.test(options.replace)) throw new Error('Informe o ID da ilustração em --replace, por exemplo i001.');

  const chapterFile = await realpath(options.chapter);
  const root = path.dirname(path.dirname(chapterFile));
  const catalogRoot = path.dirname(path.dirname(root));
  if (path.basename(path.dirname(chapterFile)) !== 'chapters' || path.basename(path.dirname(root)) !== 'books') {
    throw new Error('Informe um capítulo em <catálogo>/books/<livro>/chapters/.');
  }
  const unlock = await lockBook(root);
  try {
    if (await optional(path.join(root, '.audio-work', 'pending.json'))) {
      throw new Error('Conclua a geração de áudio interrompida antes de editar o capítulo.');
    }
    const bookFile = path.join(root, 'book.json');
    const chapter = await readValidatedJson(root, chapterFile, 'chapter');
    const book = await readValidatedJson(root, bookFile, 'book');
    const catalog = await readValidatedJson(catalogRoot, path.join(catalogRoot, 'library.json'), 'library');
    if (!catalog.books.some(entry => entry.id === book.id && entry.path === 'books/' + path.basename(root) + '/book.json') ||
        !book.chapters.some(entry => entry.id === chapter.id && entry.path === 'chapters/' + path.basename(chapterFile))) {
      throw new Error('Cadastre o livro e o capítulo no catálogo antes de adicionar a ilustração.');
    }
    const page = chapter.pages.find(item => item.id === options.page);
    if (!page) throw new Error('Página inexistente: ' + options.page);
    if (options['after-block'] !== undefined && !page.blocks.some(block => block.id === options['after-block'])) {
      throw new Error('O bloco indicado não pertence à página.');
    }
    const index = page.illustrations.findIndex(item => item.id === options.replace);
    if (options.replace && index < 0) throw new Error('Ilustração inexistente: ' + options.replace);
    const next = Math.max(0, ...page.illustrations.map(item => Number(item.id.slice(1)))) + 1;
    const id = options.replace ?? 'i' + String(next).padStart(3, '0');
    const name = chapter.id + '-' + page.id + (id === 'i001' ? '' : '-' + id) + '.webp';
    const directory = path.join(root, 'illustrations');
    await mkdir(directory, { recursive: true });
    if (path.relative(directory, await realpath(directory))) throw new Error('Pasta de ilustrações redirecionada.');
    const target = path.join(directory, name);
    const original = await optional(target);
    if (!options.replace && original) throw new Error('Já existe um arquivo sem referência com esse nome: ' + target);
    if (options.replace && !await confirmReplacement(target)) return null;

    const converted = await sharp(image).autoOrient()
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    const beforeChapter = await readFile(chapterFile);
    const beforeBook = await readFile(bookFile);
    const afterBlockId = options['after-block'] ?? page.illustrations[index]?.afterBlockId;
    const item = { id, src: '../illustrations/' + name, alt: options.alt.trim(), placement: 'before' };
    if (afterBlockId && !options.before) Object.assign(item, { placement: 'afterBlock', afterBlockId });
    if (index < 0) page.illustrations.push(item);
    else page.illustrations[index] = item;
    chapter.contentRevision++;
    book.contentRevision++;

    const rollback = [];
    try {
      await atomicWrite(target, converted);
      rollback.push(() => original ? atomicWrite(target, original) : unlink(target));
      await checkChapter(root, chapter, chapterFile);
      await atomicWrite(chapterFile, jsonText(chapter));
      rollback.push(() => atomicWrite(chapterFile, beforeChapter));
      await atomicWrite(bookFile, jsonText(book));
      rollback.push(() => atomicWrite(bookFile, beforeBook));
      await validateCatalog(catalogRoot);
      return target;
    } catch (error) {
      const failures = [];
      for (const undo of rollback.reverse()) {
        try { await undo(); } catch (failure) { failures.push(failure.message); }
      }
      if (failures.length) throw new Error(error.message + ' Falha ao restaurar: ' + failures.join(', '));
      throw error;
    }
  } finally {
    await unlock();
  }
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    chapter: { type: 'string' }, page: { type: 'string' }, alt: { type: 'string' },
    'after-block': { type: 'string' }, before: { type: 'boolean' },
    quality: { type: 'string' }, replace: { type: 'string' }, help: { type: 'boolean' }
  } });
  if (values.help) {
    console.log('npm run illustration:add -- imagem --chapter caminho.json --page p001 --alt "Descrição" [--before | --after-block b001] [--quality 90] [--replace i001]');
  } else {
    if (positionals.length !== 1 || (values.before && values['after-block'] !== undefined)) {
      throw new Error('Informe uma imagem e no máximo uma posição. Consulte --help.');
    }
    const target = await addIllustration(positionals[0], values);
    console.log(target ? 'Ilustração validada e salva em ' + target : 'Substituição cancelada.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

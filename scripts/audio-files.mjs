import { mkdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { textHash } from './validate-content.mjs';
import { checkMp3 } from './google-speech.mjs';

export const jsonText = value => JSON.stringify(value, null, 2) + '\n';

export async function optional(file) {
  try { return await readFile(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function localDir(dir) {
  await mkdir(dir, { recursive: true });
  if (path.relative(dir, await realpath(dir)) !== '') throw new Error('Diretório de áudio redirecionado: ' + dir);
}

export async function atomicWrite(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(tmp, data, { flag: 'wx', flush: true });
    await rename(tmp, file);
  } finally {
    await unlink(tmp).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

export async function lockBook(root) {
  const work = path.join(root, '.audio-work');
  await localDir(work);
  const lock = path.join(work, 'writer.lock');
  try { await writeFile(lock, String(process.pid), { flag: 'wx' }); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error('Livro ocupado. Confira o PID em .audio-work/writer.lock e as instruções de recuperação.');
    throw error;
  }
  return () => unlink(lock);
}

// A transação guarda uma faixa já sintetizada e os dois JSONs. Reaplicar
// após interrupção é idempotente, inclusive se apenas o primeiro rename ocorreu.
export async function finishPending(root) {
  const work = path.join(root, '.audio-work');
  const journal = path.join(work, 'pending.json');
  const bytes = await optional(journal);
  if (!bytes) return;
  const tx = JSON.parse(bytes);
  if (!/^ch-\d{3,}$/.test(tx.chapterId) || !/^p\d{3,}$/.test(tx.pageId) ||
      !['simple', 'intermediate', 'literal'].includes(tx.level)) throw new Error('Transação de áudio inválida.');
  const name = tx.chapterId + '-' + tx.pageId + '-' + tx.level + '.mp3';
  const audioDir = path.join(root, 'audio');
  await localDir(audioDir);
  const records = [
    [path.join(root, 'chapters', tx.chapterId + '.json'), tx.chapter],
    [path.join(root, 'book.json'), tx.book]
  ];
  const updated = [];
  for (const [file, record] of records) {
    const current = jsonText(JSON.parse(await readFile(file, 'utf8')));
    if (current === record.after) continue;
    if (textHash(current) !== record.before) throw new Error('Edição concorrente em ' + file + '. Consulte o guia de recuperação.');
    updated.push([file, record.after]);
  }
  const mp3 = await readFile(path.join(work, 'track.mp3'));
  if (textHash(mp3) !== tx.digest) throw new Error('A cópia temporária do MP3 perdeu integridade.');
  checkMp3(mp3);
  const file = path.join(audioDir, name);
  await atomicWrite(file, mp3);
  for (const [target, data] of updated) await atomicWrite(target, data);
  await atomicWrite(path.join(work, name + '.sha256'), tx.digest);
  await unlink(journal);
  await unlink(path.join(work, 'track.mp3'));
  return tx.chapterId + '/' + tx.pageId + '/' + tx.level;
}

function updateIndex(book, chapter) {
  const entry = { id: chapter.id, title: chapter.title, path: 'chapters/' + chapter.id + '.json' };
  const existing = book.chapters.find(item => item.id === entry.id);
  if (existing) Object.assign(existing, entry);
  else {
    const next = book.chapters.findIndex(item => Number(item.id.slice(3)) > chapter.number);
    book.chapters.splice(next < 0 ? book.chapters.length : next, 0, entry);
  }
  book.contentRevision++;
}

export async function registerChapter(root, book, chapter) {
  const file = path.join(root, 'book.json');
  if (jsonText(JSON.parse(await readFile(file, 'utf8'))) !== jsonText(book)) {
    throw new Error('O índice foi editado durante a geração.');
  }
  updateIndex(book, chapter);
  await atomicWrite(file, jsonText(book));
}

export async function commitTrack(root, book, chapter, task, bytes) {
  const work = path.join(root, '.audio-work');
  const page = chapter.pages.find(item => item.id === task.pageId);
  const beforeChapter = textHash(jsonText(chapter));
  const beforeBook = textHash(jsonText(book));
  page.audio[task.level] = task.track;
  chapter.contentRevision++;
  updateIndex(book, chapter);
  const transaction = {
    chapterId: chapter.id, pageId: task.pageId, level: task.level, digest: textHash(bytes),
    chapter: { before: beforeChapter, after: jsonText(chapter) },
    book: { before: beforeBook, after: jsonText(book) }
  };
  await atomicWrite(path.join(work, 'track.mp3'), bytes);
  await atomicWrite(path.join(work, 'pending.json'), jsonText(transaction));
  await finishPending(root);
}

import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Os testes começam sem narração mesmo após o proprietário gravar a demonstração.
export async function demoLibrary(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ouw-demo-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const bookDir = path.join(root, 'books/demo');
  await mkdir(bookDir, {recursive:true});
  await cp(new URL('../content/books/demo/', import.meta.url), bookDir, {
    recursive:true, filter:file => !['audio', '.audio-work'].includes(path.basename(file))
  });
  const bookFile = path.join(bookDir,'book.json');
  const book = JSON.parse(await readFile(bookFile));
  book.chapters = book.chapters.filter(c => c.id === 'ch-001');
  book.contentRevision = 1;
  await writeFile(bookFile, JSON.stringify(book));
  const chapterFile = path.join(bookDir,book.chapters[0].path);
  const chapter = JSON.parse(await readFile(chapterFile));
  for (const page of chapter.pages) page.audio = {};
  chapter.contentRevision = 1;
  await writeFile(chapterFile, JSON.stringify(chapter));
  await writeFile(path.join(root,'library.json'), JSON.stringify({
    schemaVersion:1, books:[{id:'demo', path:'books/demo/book.json'}]
  }));
  return root;
}

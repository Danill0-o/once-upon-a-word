import { readFile } from 'node:fs/promises';
import { narration, textHash } from './validate-content.mjs';

const [file, pageId, level] = process.argv.slice(2);
try {
  if (!file || !pageId || !['simple', 'intermediate', 'literal'].includes(level)) {
    throw new Error('Uso: npm run audio:text -- arquivo.json p001 simple');
  }
  const chapter = JSON.parse(await readFile(file, 'utf8'));
  const page = chapter.pages.find(item => item.id === pageId);
  if (!page) throw new Error('Página inexistente: ' + pageId);
  const text = narration(page, level);
  console.log(JSON.stringify({ text, textHash: textHash(text) }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

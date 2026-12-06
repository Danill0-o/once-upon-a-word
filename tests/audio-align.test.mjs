import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { demoLibrary } from '../test-support/demo-library.mjs';
import { silentMp3 } from '../test-support/silent-mp3.mjs';
import { narration, textHash } from '../scripts/validate-content.mjs';

const exec = promisify(execFile);
const script = fileURLToPath(new URL('../scripts/audio-align.mjs', import.meta.url));
const read = async file => JSON.parse(await readFile(file, 'utf8'));

test('alinhamento simula, aplica marcas revisadas uma vez e recusa MP3 substituído', async t => {
  const root = path.join(await demoLibrary(t), 'books/demo');
  const file = path.join(root, 'chapters/ch-001.json');
  const index = path.join(root, 'book.json');
  const audio = path.join(root, 'audio/ch-001-p001-simple.mp3');
  const report = path.join(root, 'report.json');
  const chapter = await read(file);
  const book = await read(index);
  const page = chapter.pages[0];
  const bytes = silentMp3();
  const hash = textHash(narration(page, 'simple'));
  page.audio.simple = { src: '../audio/ch-001-p001-simple.mp3', provider: 'mock', voice: 'teste', textHash: hash };
  await writeFile(file, JSON.stringify(chapter));
  await mkdir(path.dirname(audio), { recursive: true });
  await writeFile(audio, bytes);
  const run = (...args) => exec(process.execPath, [script, file, ...args]);
  assert.match((await run('--page', 'p001', '--level', 'simple', '--dry-run')).stdout, /a medir/);
  assert.deepEqual(await read(file), chapter);

  const cues = page.blocks.map((block, i) => ({ blockId: block.id, startMs: i * 300, endMs: (i + 1) * 300 }));
  await writeFile(report, JSON.stringify({
    version: 1, chapterId: chapter.id, bookId: chapter.bookId,
    tracks: [{ pageId: page.id, level: 'simple', status: 'medido', textHash: hash,
      digest: textHash(bytes), durationMs: 1440, cues }]
  }));
  await run('--apply', report);
  const saved = await read(file);
  assert.deepEqual(saved.pages[0].audio.simple.cues, cues);
  assert.equal(saved.contentRevision, chapter.contentRevision + 1);
  assert.equal((await read(index)).contentRevision, book.contentRevision + 1);
  assert.match((await run('--apply', report)).stdout, /^0 faixa/);
  await writeFile(audio, Buffer.concat([bytes, bytes]));
  await assert.rejects(run('--apply', report), /mudou após a medição/);
  assert.deepEqual(await read(file), saved);
});

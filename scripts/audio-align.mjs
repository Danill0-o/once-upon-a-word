import { readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { atomicWrite, jsonText, lockBook, optional } from './audio-files.mjs';
import { checkMp3 } from './google-speech.mjs';
import { checkChapter, levels, narration, readValidatedJson, textHash } from './validate-content.mjs';

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function complete(page, track) {
  return track?.cues?.length === page.blocks.length
    && track.cues.every((cue, index) => cue.blockId === page.blocks[index].id);
}

async function readTrack(root, chapter, page, level) {
  const track = page.audio[level];
  const name = [chapter.id, page.id, level].join('-') + '.mp3';
  check(track?.src === '../audio/' + name, 'Referência de faixa inválida.');
  const hash = textHash(narration(page, level));
  check(track.textHash === hash, 'O roteiro mudou após a síntese.');
  const file = path.join(root, 'audio', name);
  check(!path.relative(file, await realpath(file)), 'Caminho de áudio redirecionado.');
  const bytes = await readFile(file);
  checkMp3(bytes);
  return { bytes, textHash: hash, digest: textHash(bytes) };
}

function reviewedCues(row, page) {
  check(Array.isArray(row.cues) && row.cues.length === page.blocks.length
    && Number.isSafeInteger(row.durationMs) && row.durationMs > 0, 'Relatório incompleto.');
  let previousEnd = 0;
  return row.cues.map(({ blockId, startMs, endMs }, index) => {
    check(blockId === page.blocks[index].id && Number.isSafeInteger(startMs) && Number.isSafeInteger(endMs)
      && startMs >= previousEnd && endMs > startMs && endMs <= row.durationMs, 'Marca inválida: ' + blockId);
    previousEnd = endMs;
    return { blockId, startMs, endMs };
  });
}

async function apply(root, file, reportFile) {
  const report = JSON.parse((await readFile(reportFile, 'utf8')).replace(/^\uFEFF/, ''));
  const unlock = await lockBook(root);
  try {
    check(!(await optional(path.join(root, '.audio-work', 'pending.json'))), 'Conclua a síntese pendente antes de aplicar marcas.');
    const chapter = await readValidatedJson(root, file, 'chapter');
    const bookFile = path.join(root, 'book.json');
    const book = await readValidatedJson(root, bookFile, 'book');
    check(report.version === 1 && report.bookId === chapter.bookId && report.chapterId === chapter.id
      && book.id === chapter.bookId && book.chapters.some(entry => entry.id === chapter.id && entry.path === 'chapters/' + path.basename(file))
      && Array.isArray(report.tracks), 'Relatório incompatível com o capítulo ou com o índice.');
    check(!report.tracks.some(row => row.status === 'erro'), 'Resolva os erros do relatório antes de aplicar.');
    let changed = 0;
    for (const row of report.tracks.filter(row => row.status === 'medido')) {
      const page = chapter.pages.find(item => item.id === row.pageId);
      check(page && levels.includes(row.level), 'Página ou nível inválido no relatório.');
      const current = await readTrack(root, chapter, page, row.level);
      check(current.digest === row.digest && current.textHash === row.textHash, 'A faixa ou o roteiro mudou após a medição.');
      const cues = reviewedCues(row, page);
      const track = page.audio[row.level];
      if (JSON.stringify(track.cues) === JSON.stringify(cues)) continue;
      track.cues = cues;
      changed++;
    }
    if (changed) {
      chapter.contentRevision++;
      book.contentRevision++;
      await checkChapter(root, chapter, file);
      // Atualiza o índice primeiro para invalidar caches, mesmo se uma interrupção exigir repetir o comando.
      await atomicWrite(bookFile, jsonText(book));
      await atomicWrite(file, jsonText(chapter));
    }
    console.log(`${changed} faixa(s) atualizada(s). Nenhum MP3 foi regravado.`);
  } finally {
    await unlock();
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { page: { type: 'string' }, level: { type: 'string' }, force: { type: 'boolean' },
      'dry-run': { type: 'boolean' }, report: { type: 'string' }, apply: { type: 'string' } }
  });
  check(positionals.length === 1, 'Uso: npm run audio:align -- <chapters/ch-NNN.json> [--page p001] [--level simple] [--dry-run | --report arquivo.json | --apply arquivo.json] [--force]');
  check(!values.apply || Object.keys(values).length === 1, 'Use --apply sem outras opções.');
  const file = await realpath(positionals[0]);
  check(path.basename(path.dirname(file)) === 'chapters' && /^ch-\d{3,}\.json$/.test(path.basename(file)), 'Informe um JSON dentro de chapters/.');
  const root = path.dirname(path.dirname(file));
  if (values.apply) return apply(root, file, values.apply);

  const chapter = await readValidatedJson(root, file, 'chapter');
  check(path.basename(file) === chapter.id + '.json', 'Nome do capítulo incompatível com seu ID.');
  check(!values.page || chapter.pages.some(page => page.id === values.page), 'Página inexistente.');
  check(!values.level || levels.includes(values.level), 'Nível inválido.');
  const tracks = [];
  let aligner;
  for (const page of chapter.pages.filter(page => !values.page || page.id === values.page)) {
    for (const level of values.level ? [values.level] : levels) {
      const track = page.audio[level];
      const row = { pageId: page.id, level, blocks: page.blocks.length, covered: track?.cues?.length ?? 0 };
      tracks.push(row);
      if (!track) row.status = 'sem MP3';
      else {
        try {
          const { bytes, digest, textHash } = await readTrack(root, chapter, page, level);
          if (!values.force && complete(page, track)) {
            row.status = 'já alinhado';
            continue;
          }
          row.status = 'a medir';
          if (values['dry-run']) continue;
          aligner ??= import('./audio-align-model.mjs').then(module => module.createAligner())
            .catch(error => {
              throw new Error('Prepare as ferramentas em private/audio-alignment conforme docs/AUDIO_GENERATION.md. ' + error.message);
            });
          const measure = await aligner;
          const result = await measure(page, level, bytes);
          Object.assign(row, result, { status: 'medido', digest, textHash, covered: result.cues.length });
        } catch (error) {
          row.status = 'erro';
          row.error = error.message;
        }
      }
    }
  }
  const report = jsonText({ version: 1, bookId: chapter.bookId, chapterId: chapter.id, tracks });
  if (values.report) await writeFile(values.report, report, { flag: 'wx' });
  console.table(tracks.map(({ pageId, level, blocks, covered, status, quality, error }) =>
    ({ página: pageId, nível: level, blocos: blocks, marcas: covered, status,
      'revisar com atenção': quality < -0.8 ? 'sim' : '', erro: error ?? '' })));
  if (!values.report && !values['dry-run'] && tracks.some(row => row.status === 'medido')) {
    console.log(report.trimEnd());
  }
  if (tracks.some(row => row.status === 'erro')) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

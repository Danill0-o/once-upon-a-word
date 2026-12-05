import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { levels, checkChapter, readValidatedJson, narration, textHash } from './validate-content.mjs';
import { googleProvider, checkMp3, confirmPlan, defaultVoice } from './google-speech.mjs';
import { usage } from './audio-usage.mjs';
import { commitTrack, finishPending, lockBook, optional, registerChapter } from './audio-files.mjs';

function cli(args) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    voice: {type:'string'}, page: {type:'string'}, level: {type:'string'}, 'dry-run': {type:'boolean'},
    execute: {type:'boolean'}, force: {type:'boolean'}, help: {type:'boolean', short:'h'}
  }});
  if (values.help) return null;
  if (positionals.length !== 1 || (values.execute && values['dry-run'])) {
    throw new Error('Informe um caminho de capítulo e um único modo. Consulte --help.');
  }
  return { file: positionals[0], ...values };
}

async function assess(root, chapter, page, level, voice) {
  const text = narration(page, level);
  const name = chapter.id + '-' + page.id + '-' + level + '.mp3';
  const track = { src: '../audio/' + name, voice, provider: 'google-cloud-tts', textHash: textHash(text) };
  const existing = page.audio[level];
  const file = path.join(root, 'audio', name);
  let reason = 'sem MP3';
  try {
    if (path.relative(file, await realpath(file)) !== '') throw new Error('MP3 redirecionado: ' + file);
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const media = await optional(file);
  if (media && !existing) reason = 'MP3 sem referência';
  if (media && existing) {
    if (existing.textHash !== track.textHash) reason = 'inglês alterado';
    else if (existing.voice !== voice || existing.provider !== track.provider) reason = 'voz ou provedor diferente';
    else {
      const digest = await optional(path.join(root, '.audio-work', name + '.sha256'));
      try {
        checkMp3(media);
        reason = digest && digest.toString() !== textHash(media) ? 'MP3 alterado' : 'atual';
      } catch { reason = 'MP3 inválido'; }
    }
  }
  return { pageId: page.id, level, track, text, cost: [...text].length, reason };
}

export async function generate(options, env = process.env, synthesize = googleProvider(env), confirm = confirmPlan) {
  const file = await realpath(options.file);
  const root = path.dirname(path.dirname(file));
  if (path.basename(path.dirname(file)) !== 'chapters') throw new Error('Escolha um arquivo em chapters/.');
  if (options.level !== undefined && !levels.includes(options.level)) throw new Error('Nível inválido.');
  const voice = options.voice || env.GOOGLE_TTS_VOICE || defaultVoice;
  const limit = Number(env.AUDIO_MAX_CHARACTERS ?? 100000);
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('AUDIO_MAX_CHARACTERS deve ser um inteiro positivo.');
  const voiceLanguage = /^en-[A-Z]{2}(?=-)/.exec(voice)?.[0];
  const language = (options.voice ? voiceLanguage : env.GOOGLE_TTS_LANGUAGE) || voiceLanguage;
  if (!/^en-[A-Z]{2}$/.test(language) || !voice.startsWith(language+'-')) throw new Error('Voz incompatível com o idioma configurado.');
  if ((env.GOOGLE_TTS_FORMAT || 'MP3') !== 'MP3') throw new Error('O contrato v1 exige MP3.');
  const category = voice.slice(language.length+1).split('-').slice(0,-1).join('-');
  if (!category) throw new Error('Nome de voz inválido.');
  const ledger = env.AUDIO_USAGE_FILE || path.resolve('private/audio-usage.sqlite');
  const monthly = Number(env.AUDIO_MONTHLY_CHARACTERS ?? 800000);
  if (!Number.isSafeInteger(monthly) || monthly<1) throw new Error('Limite mensal inválido.');
  const unlock = options.execute ? await lockBook(root) : null;
  try {
    let recovered;
    if (options.execute) recovered = await finishPending(root);
    else if (await optional(path.join(root, '.audio-work', 'pending.json'))) throw new Error('Existe uma gravação interrompida. Retome com --execute.');
    const chapter = await readValidatedJson(root, file, 'chapter');
    const book = await readValidatedJson(root, path.join(root, 'book.json'), 'book');
    const entry = book.chapters.find(c => c.id === chapter.id);
    const chapterPath = 'chapters/' + chapter.id + '.json';
    if (chapter.bookId !== book.id || (entry && entry.path !== chapterPath) ||
        path.basename(file) !== chapter.id + '.json' ||
        chapter.id !== 'ch-' + String(chapter.number).padStart(3, '0')) throw new Error('Capítulo divergente do índice do livro.');
    await checkChapter(root, chapter, file, { preparingAudio:true });
    const pages = options.page === undefined ? chapter.pages : chapter.pages.filter(p => p.id === options.page);
    if (!pages.length) throw new Error('Página inexistente: ' + options.page);
    const tasks = [];
    for (const page of pages) {
      for (const level of options.level ? [options.level] : levels) tasks.push(await assess(root, chapter, page, level, voice));
    }
    const plan = tasks.filter(t => options.force || t.reason !== 'atual');
    const report = {
      modo: options.execute ? 'geração' : 'simulação', voz: voice, idioma: language,
      atualizarIndice: entry?.title !== chapter.title,
      previstas: plan.length, reutilizadas: tasks.length - plan.length,
      caracteresTexto: plan.reduce((n, t) => n + [...t.text].length, 0),
      modelo: category, consumoMensal: usage(ledger,category,0,monthly), limiteMensal: monthly, limite: limit, reservado: 0,
      recuperada: recovered ?? null, geradas: [], pendentes: plan.map(t => t.pageId + '/' + t.level), falhas: [],
      faixas: tasks.map(t => ({ pagina:t.pageId, nivel:t.level, motivo:options.force && t.reason === 'atual' ? 'regeneração forçada' : t.reason }))
    };
    for (const t of plan) {
      const size = Buffer.byteLength(t.text);
      if (size > 5000) report.falhas.push(t.pageId+'/'+t.level+': '+size+' bytes excedem o limite de 5000.');
    }
    if (report.caracteresTexto + report.consumoMensal > monthly) report.falhas.push('Estimativa excede o limite mensal.');
    if (report.caracteresTexto > limit) report.falhas.push('Estimativa excede o limite por execução. Selecione menos faixas ou ajuste o limite local.');
    if (!options.force && plan.some(t => t.reason === 'MP3 sem referência')) report.falhas.push('Existe MP3 sem referência. Confira o arquivo antes de usar --force.');
    if (!options.execute || report.falhas.length) return report;
    if ((plan.length || report.atualizarIndice) && !await confirm(report)) { report.cancelada = true; return report; }
    for (const task of plan) {
      const id = task.pageId + '/' + task.level;
      try {
        usage(ledger, category, task.cost, monthly);
        report.reservado += task.cost;
        const bytes = await synthesize({ ...task, language });
        checkMp3(bytes);
        await commitTrack(root, book, chapter, task, bytes);
        report.geradas.push(id);
        report.pendentes.shift();
      } catch (error) {
        report.falhas.push(id + ': ' + error.message);
        break;
      }
    }
    if (!report.falhas.length && report.atualizarIndice && !report.geradas.length) {
      await registerChapter(root, book, chapter);
    }
    return report;
  } finally { if (unlock) await unlock(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = cli(process.argv.slice(2));
    if (!options) {
      console.log('npm run audio:generate -- capítulo.json [--page p001] [--level simple|intermediate|literal] [--voice nome] [--dry-run | --execute] [--force]');
    } else {
      try { process.loadEnvFile('.env'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      options.execute = !options['dry-run'];
      const result = await generate(options);
      console.log(JSON.stringify(result, null, 2));
      if (result.falhas.length) process.exitCode = 1;
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

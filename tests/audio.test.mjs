import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, writeFile, readdir, mkdir, unlink } from 'node:fs/promises';
import { demoLibrary } from '../test-support/demo-library.mjs';
import path from 'node:path';
import { generate } from '../scripts/audio-generate.mjs';
import { narration, textHash, validateCatalog } from '../scripts/validate-content.mjs';
import { silentMp3 } from '../test-support/silent-mp3.mjs';

async function fixture(t) {
  const root = await demoLibrary(t);
  const book = path.join(root, 'books/demo');
  const file = path.join(book, 'chapters/ch-001.json');
  const calls = [];
  const mock = async task => { calls.push(task); return silentMp3(); };
  const run = (args = {}, env = {}, provider = mock) => generate({file, execute:true, page:'p001', ...args}, {AUDIO_USAGE_FILE:path.join(root,'usage.sqlite'), ...env}, provider, async () => true);
  const chapter = async () => JSON.parse(await readFile(file));
  return {root, book, file, calls, run, chapter};
}

test('uma página gera os três MP3 canônicos e uma segunda execução reutiliza todos', async t => {
  const f = await fixture(t);
  const before = await f.chapter();
  const report = await f.run();
  assert.deepEqual(report.falhas, []);
  assert.equal(report.geradas.length, 3);
  const after = await f.chapter();
  const page = after.pages[0];
  assert.equal(after.contentRevision, before.contentRevision + 3);
  const bookFile = path.join(f.book, 'book.json');
  const book = JSON.parse(await readFile(bookFile));
  assert.equal(book.contentRevision, 4);
  assert.deepEqual(after.pages[1], before.pages[1]);
  assert.deepEqual(page.blocks, before.pages[0].blocks);
  for (const [level, track] of Object.entries(page.audio)) {
    const text = narration(page, level);
    assert.deepEqual(track, {src:'../audio/ch-001-p001-' + level + '.mp3', voice:'en-GB-Chirp3-HD-Gacrux', provider:'google-cloud-tts', textHash:textHash(text)});
    assert.equal(f.calls.find(call => call.level === level).language, 'en-GB');
    assert.equal(f.calls.find(call => call.level === level).text, text);
    assert.deepEqual(await readFile(path.resolve(path.dirname(f.file), track.src)), silentMp3());
  }
  assert.equal((await f.run()).reutilizadas, 3);
  assert.equal(f.calls.length, 3);
  assert.deepEqual(await f.chapter(), after);
  assert.deepEqual(JSON.parse(await readFile(bookFile)), book);
  await validateCatalog(f.root);
});

test('mudanças em PT, inglês, voz e regeneração forçada afetam apenas as faixas esperadas', async t => {
  const f = await fixture(t);
  await f.run();
  const chapter = await f.chapter();
  const s = chapter.pages[0].blocks[0].versions.simple.sentences[0];
  s.pt += ' (revisão)';
  await writeFile(f.file, JSON.stringify(chapter));
  assert.equal((await f.run()).reutilizadas, 3);
  s.text += ' It was late.';
  await writeFile(f.file, JSON.stringify(chapter));
  assert.deepEqual((await f.run()).geradas, ['p001/simple']);
  const different = {GOOGLE_TTS_VOICE:'en-AU-Neural2-A'};
  assert.equal((await f.run({}, different)).geradas.length, 3);
  assert.equal((await f.run({}, different)).reutilizadas, 3);
  assert.deepEqual((await f.run({force:true, level:'literal'}, different)).geradas, ['p001/literal']);
});

test('simulação, filtros e limite antes de qualquer chamada', async t => {
  const f = await fixture(t);
  assert.equal((await f.run({execute:false, page:undefined})).previstas, 6);
  assert.equal((await f.run({execute:false, page:undefined, level:'simple'})).previstas, 2);
  const limited = await f.run({}, {AUDIO_MAX_CHARACTERS:'7'});
  assert.equal(limited.falhas.length, 1);
  assert.equal(f.calls.length, 0);
  assert.deepEqual((await f.chapter()).pages[0].audio, {});
  await assert.rejects(f.run({page:'p999'}), /Página inexistente/);
  await assert.rejects(f.run({level:'outro'}), /Nível inválido/);
  const chapter = await f.chapter();
  delete chapter.pages[0].blocks[0].versions.simple;
  await writeFile(f.file, JSON.stringify(chapter));
  await assert.rejects(f.run(), /simple/);
});

test('salva o progresso antes de falha e retoma apenas as pendências', async t => {
  const f = await fixture(t);
  const first = await f.run({}, {}, async task => {
    
    if (task.level === 'intermediate') return silentMp3().subarray(0,150);
    return silentMp3();
  });
  assert.deepEqual(first.geradas, ['p001/simple']);
  assert.deepEqual(first.pendentes, ['p001/intermediate','p001/literal']);
  assert.match(first.falhas[0], /truncado/);
  assert.deepEqual(await readdir(path.join(f.book,'audio')), ['ch-001-p001-simple.mp3']);
  await validateCatalog(f.root);
  assert.deepEqual((await f.run()).geradas, first.pendentes);
  const prev = await f.chapter();
  const failed = await f.run({force:true}, {}, async () => Buffer.from('erro'));
  assert.equal(failed.geradas.length, 0);
  assert.deepEqual(await f.chapter(), prev);
});

test('recupera corrupção mesmo em limite de quadro e protege MP3 sem referência', async t => {
  const f = await fixture(t);
  const audio = path.join(f.book,'audio');
  await mkdir(audio);
  const file = path.join(audio,'ch-001-p001-simple.mp3');
  await writeFile(file, silentMp3());
  assert.equal((await f.run()).falhas.length, 1);
  assert.equal(f.calls.length, 0);
  await f.run({force:true});
  await writeFile(file, silentMp3().subarray(0,144 * 4));
  assert.deepEqual((await f.run()).geradas,['p001/simple']);
});

test('duas gerações simultâneas preservam o índice do livro', async t => {
  const f = await fixture(t);
  const first = await f.run({level:'simple'}, {}, async ({reserve}) => {

    await assert.rejects(f.run({page:'p002'}), /ocupado/);
    return silentMp3();
  });
  assert.equal(first.geradas.length, 1);
  await validateCatalog(f.root);
});

test('retoma uma gravação interrompida depois da síntese sem nova chamada', async t => {
  const f = await fixture(t);
  const target = path.join(f.book, 'audio');
  const first = await f.run({level:'simple'}, {}, async task => {
    
    await writeFile(target, 'obstrução temporária no destino do teste');
    return silentMp3();
  });
  assert.equal(first.falhas.length, 1);
  assert.deepEqual((await f.chapter()).pages[0].audio, {});
  await unlink(target);
  const result = await f.run({level:'simple'});
  assert.equal(result.recuperada, 'ch-001/p001/simple');
  assert.equal(f.calls.length, 0);
  assert.equal((await f.chapter()).contentRevision, 2);
  await validateCatalog(f.root);
});


test('inclui capítulo novo no índice e deriva o idioma da voz da linha de comando', async t => {
  const f = await fixture(t);
  const bookFile = path.join(f.book, 'book.json');
  const book = JSON.parse(await readFile(bookFile));
  book.chapters = [];
  await writeFile(bookFile, JSON.stringify(book));
  const options = {level:'simple', voice:'en-GB-Chirp3-HD-Gacrux'};
  const env = {GOOGLE_TTS_LANGUAGE:'en-AU'};
  assert.equal((await f.run({...options,execute:false},env)).atualizarIndice,true);
  assert.deepEqual(JSON.parse(await readFile(bookFile)).chapters,[]);
  assert.deepEqual((await f.run(options,env)).geradas,['p001/simple']);
  assert.equal(f.calls[0].language,'en-GB');
  assert.equal((await f.run(options,env)).reutilizadas,1);
  assert.equal(f.calls.length,1);
  await validateCatalog(f.root);
});

test('limite mensal inclui tentativa falha e bloqueia nova chamada', async t => {
  const f = await fixture(t);
  const estimate = await f.run({execute:false,level:'simple'});
  const config = {AUDIO_MONTHLY_CHARACTERS:String(estimate.caracteresTexto)};
  const first = await f.run({level:'simple'},config,async () => { throw new Error('indisponível'); });
  assert.equal(first.reservado,estimate.caracteresTexto);
  const second = await f.run({level:'simple'},config);
  assert.equal(second.consumoMensal,estimate.caracteresTexto);
  assert.match(second.falhas[0],/mensal/);
  assert.equal(f.calls.length,0);
});

test('valida bytes UTF-8 antes de enviar a página', async t => {
  const f = await fixture(t);
  const chapter = await f.chapter();
  chapter.pages[0].blocks[0].versions.simple.sentences[0].text += '🌙'.repeat(1250);
  await writeFile(f.file, JSON.stringify(chapter));
  const report = await f.run();
  assert.match(report.falhas[0], /p001\/simple.*5000/);
  assert.equal(f.calls.length,0);
});

test('recusa de confirmação preserva o contador e o capítulo', async t => {
  const f = await fixture(t);
  const report = await generate({file:f.file,execute:true,page:'p001'}, {AUDIO_USAGE_FILE:path.join(f.root,'usage.sqlite')},
    async () => assert.fail('chamada inesperada'), async plan => { assert.equal(plan.previstas,3); return false; });
  assert.equal(report.cancelada,true);
  assert.equal(report.reservado,0);
  assert.deepEqual((await f.chapter()).pages[0].audio,{});
});

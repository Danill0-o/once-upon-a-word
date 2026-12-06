import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const resources = new URL('../private/audio-alignment/', import.meta.url);

export async function createAligner() {
  const require = createRequire(new URL('package.json', resources));
  const ort = require('onnxruntime-node');
  const decode = (await import(pathToFileURL(require.resolve('audio-decode')))).default;
  const model = new URL('model.onnx', resources);
  const vocabFile = new URL('vocab.json', resources);
  const verify = async (file, expected) => {
    const bytes = await readFile(file);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (digest !== expected) throw new Error('Recurso de alinhamento inválido: ' + fileURLToPath(file));
    return bytes;
  };
  await verify(model, 'cd5040c147381580ed73258143dd8e0c28e800a09e74ee42ee2b3e8cb4d760a3');
  const vocab = JSON.parse(await verify(vocabFile, '4178db26b3c7570f6a47f14ac6a1c7b32950b8c2800fb097287e53776934f1c5'));
  const blank = vocab['<pad>'];
  const stride = 320;
  const rate = 16_000;
  const session = await ort.InferenceSession.create(fileURLToPath(model), {
    intraOpNumThreads: 3, interOpNumThreads: 1, logSeverityLevel: 3
  });

  function normalise(text) {
    assert.ok(!/\d/.test(text), 'Escreva os números por extenso para o alinhamento.');
    return text.normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase()
      .replace(/[’‘]/g, "'").replace(/[^A-Z']/g, ' ').replace(/(?:^|\s)'|'(?=\s|$)/g, ' ')
      .trim().replace(/\s+/g, '|');
  }

  function resample(mono, sourceRate) {
    const ratio = sourceRate / rate;
    return Float32Array.from({ length: Math.floor(mono.length / ratio) }, (_, i) => {
      const previous = Math.floor(i * ratio);
      const fraction = i * ratio - previous;
      return mono[previous] * (1 - fraction) + (mono[previous + 1] ?? 0) * fraction;
    });
  }

  async function emit(samples) {
    const chunk = rate * 10;
    const margin = rate;
    const output = [];
    for (let cursor = 0; cursor < samples.length; cursor += chunk) {
      const start = Math.max(0, cursor - margin);
      const end = Math.min(samples.length, cursor + chunk + margin);
      const inputs = samples.slice(start, end);
      let sum = 0;
      let square = 0;
      for (const x of inputs) {
        sum += x;
        square += x * x;
      }
      const mean = sum / inputs.length;
      const sd = Math.sqrt(Math.max(1e-7, square / inputs.length - mean * mean));
      for (let i = 0; i < inputs.length; i++) inputs[i] = (inputs[i] - mean) / sd;
      const { logits } = await session.run({
        input_values: new ort.Tensor('float32', inputs, [1, inputs.length])
      });
      const frames = logits.dims[1];
      const width = logits.dims[2];
      for (let index = 0; index < frames; index++) {
        const frame = start + index * stride;
        if (frame < cursor || frame >= cursor + chunk) continue;
        const scores = logits.data.slice(index * width, (index + 1) * width);
        output.push(scores);
      }
    }
    return output;
  }

  function align(logits, text) {
    const tokens = Int8Array.from(text, char => vocab[char]);
    const states = tokens.length * 2 + 1;
    const labels = new Int8Array(states);
    for (let i = 0; i < tokens.length; i++) labels[2 * i + 1] = tokens[i];
    const backtrack = new Uint8Array(states * logits.length);
    let prior = new Float32Array(states).fill(-Infinity);
    let current = new Float32Array(states);
    prior[0] = 0;

    for (let frame = 0; frame < logits.length; frame++) {
      const scores = logits[frame];
      const offset = frame * states;
      for (let s = 0; s < states; s++) {
        const label = labels[s];
        let best = prior[s];
        let step = 0;
        if (s && prior[s - 1] > best) {
          best = prior[s - 1];
          step = 1;
        }
        if (s > 1 && label !== blank && label !== labels[s - 2] && prior[s - 2] > best) {
          best = prior[s - 2];
          step = 2;
        }
        current[s] = best + scores[label];
        backtrack[offset + s] = step;
      }
      [prior, current] = [current, prior];
    }
    let state = states - (prior[states - 1] > prior[states - 2] ? 1 : 2);
    assert.ok(Number.isFinite(prior[state]));
    const spans = Array.from(tokens, () => ({ first: Infinity, last: -1, quality: -Infinity }));
    for (let frame = logits.length - 1; frame >= 0; frame--) {
      if (state % 2) {
        const span = spans[state >> 1];
        span.first = frame;
        span.last = Math.max(span.last, frame);
        const scores = logits[frame];
        span.quality = Math.max(span.quality, scores[labels[state]] - Math.max(...scores));
      }
      state -= backtrack[frame * states + state];
    }
    assert.ok(spans.every(x => Number.isFinite(x.first) && x.last >= x.first));
    return spans;
  }

  function precedingOnset(samples, peak, minimum) {
    const earliest = Math.max(minimum, peak - 285);
    let loudest = 0;
    const bins = [];
    for (let ms = earliest; ms < peak + 65; ms += 10) {
      let square = 0;
      const start = Math.floor(ms * rate / 1000);
      for (let i = start; i < start + 160; i++) square += (samples[i] ?? 0) ** 2;
      const rms = Math.sqrt(square / 160);
      bins.push({ ms, rms });
      loudest = Math.max(rms, loudest);
    }
    const threshold = Math.max(0.002, loudest * 0.07);
    let silence = 0;
    for (let i = bins.length - 1; i >= 0; i--) {
      const { ms, rms } = bins[i];
      if (ms >= peak - 15) continue;
      silence = rms < threshold ? silence + 1 : 0;
      if (silence >= 3) return Math.max(earliest, Math.round(ms + 10));
    }
    return Math.max(minimum, Math.round(peak - 120));
  }

  async function measure(page, level, bytes) {
    const { channelData, sampleRate } = await decode(bytes);
    const samples = resample(channelData[0], sampleRate);
    assert.ok(samples.some(sample => Math.abs(sample) > 0.003), 'O MP3 não contém fala detectável.');
    const duration = Math.floor(channelData[0].length * 1000 / sampleRate);
    const blocks = page.blocks.map(b => normalise(b.versions[level].sentences.map(s => s.text).join(' ')));
    assert.ok(blocks.every(Boolean));
    const spans = align(await emit(samples), blocks.join('|'));
    let offset = 0;
    let lastPeak = 0;
    const timed = blocks.map((text, i) => {
      const last = offset + text.length - 1;
      const peak = spans[offset].first * 20 + 12;
      const earlier = lastPeak;
      lastPeak = spans[last].last * 20 + 12;
      const startMs = precedingOnset(samples, peak, i === 0 ? 0 : earlier + 20);
      const qualities = spans.slice(offset, last + 1).map(s => s.quality);
      offset = last + 2;
      return { blockId: page.blocks[i].id, startMs, lastPeak, peak, avgQuality: qualities.reduce((a, b) => a + b, 0) / qualities.length };
    });
    const cues = timed.map(({ blockId, startMs, lastPeak }, index) => ({
      blockId,
      startMs,
      endMs: Math.min(timed[index + 1]?.startMs ?? duration, duration, lastPeak + 200)
    }));
    assert.ok(cues.every(cue => cue.startMs < cue.endMs));
    return { durationMs: duration, cues, quality: Math.min(...timed.map(item => item.avgQuality)) };
  }

  return measure;
}

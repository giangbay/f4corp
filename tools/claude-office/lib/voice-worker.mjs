// The process that listens and speaks. Started by voice.mjs, goes away with the office.
import { createRequire } from 'node:module';
import path from 'node:path';

const DIR = process.argv[2];
const at = (...names) => path.join(DIR, ...names);
const RATE = 16_000;
const WINDOW = 512;
const sherpa = createRequire(import.meta.url)(at('sherpa-onnx-node', 'sherpa-onnx.js'));

const once = (make) => { let made; return () => (made ??= make()); };
const ears = once(() => sherpa.OfflineRecognizer.createAsync({
  featConfig: { sampleRate: RATE, featureDim: 80 },
  modelConfig: { transducer: { encoder: at('hear', 'encoder.onnx'), decoder: at('hear', 'decoder.onnx'), joiner: at('hear', 'joiner.onnx') }, tokens: at('hear', 'tokens.txt'), numThreads: 4, provider: 'cpu' },
}));
const speak = (name) => at('speak', name);
const mouth = once(() => sherpa.OfflineTts.createAsync({
  model: {
    supertonic: { durationPredictor: speak('duration_predictor.int8.onnx'), textEncoder: speak('text_encoder.int8.onnx'), vectorEstimator: speak('vector_estimator.int8.onnx'), vocoder: speak('vocoder.int8.onnx'), ttsJson: speak('tts.json'), unicodeIndexer: speak('unicode_indexer.bin'), voiceStyle: speak('voice.bin') },
    numThreads: 2, provider: 'cpu', // more threads made it slower when measured
  },
  maxNumSentences: 1,
}));
// Tells speech from noise. A sentence is over after a short silence.
const newGate = () => new sherpa.Vad({ sileroVad: { model: at('silero_vad.onnx'), threshold: 0.5, minSpeechDuration: 0.25, minSilenceDuration: 0.8, maxSpeechDuration: 20, windowSize: WINDOW }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 60);

const MOST_STREAMS = 4;
const streams = new Map(); // one per person listening → { gate, left }, left being what did not fill a window yet
function streamFor(id) {
  if (!streams.has(id)) {
    streams.set(id, { gate: newGate(), left: new Float32Array(0) });
    if (streams.size > MOST_STREAMS) streams.delete(streams.keys().next().value);
  }
  return streams.get(id);
}
function feed(stream, samples) {
  const { gate, left } = stream;
  const all = new Float32Array(left.length + samples.length);
  all.set(left);
  samples.forEach((s, i) => { all[left.length + i] = s / 32768; });
  let used = 0;
  for (; used + WINDOW <= all.length; used += WINDOW) gate.acceptWaveform(all.slice(used, used + WINDOW));
  stream.left = all.slice(used);
}
async function wordsIn(samples) {
  const recognizer = await ears();
  const sound = recognizer.createStream();
  sound.acceptWaveform({ samples, sampleRate: RATE });
  return String((await recognizer.decodeAsync(sound)).text ?? '').trim().toLowerCase();
}

const DO = {
  async wake() { await Promise.all([ears(), mouth()]); return {}; },
  async hear({ stream: id, samples, end }) {
    const stream = streamFor(id);
    const { gate } = stream;
    feed(stream, samples);
    if (end) { feed(stream, new Int16Array(WINDOW)); gate.flush(); streams.delete(id); }
    const said = [];
    while (!gate.isEmpty()) {
      const { samples: part } = gate.front(false);
      gate.pop();
      const words = await wordsIn(part);
      if (words) said.push(words);
    }
    return { speaking: !end && gate.isDetected(), said };
  },
  async read({ text, voice }) {
    const { samples, sampleRate } = await (await mouth()).generateAsync({ text, generationConfig: new sherpa.GenerationConfig({ sid: voice, speed: 1.05, numSteps: 5, extra: { lang: 'vi' } }) });
    const sound = Int16Array.from(samples, (s) => Math.max(-1, Math.min(1, s)) * 32767);
    return { rate: sampleRate, bytes: Buffer.from(sound.buffer) };
  },
};

// Listening keeps its order, and so does speaking, but one does not wait for the other.
const lines = { hear: Promise.resolve(), read: Promise.resolve(), wake: Promise.resolve() };
process.on('message', ({ id, do: what, ...order }) => {
  lines[what] = lines[what].then(() => DO[what](order)).then((answer) => process.send({ id, ...answer }), (error) => process.send({ id, error: error.message }));
});
process.on('disconnect', () => process.exit(0));

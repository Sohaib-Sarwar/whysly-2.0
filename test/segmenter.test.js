const test = require('node:test');
const assert = require('node:assert');
const { Segmenter, toWav, BYTES_PER_MS } = require('../src/meeting/segmenter');

// 256 ms chunks of a sine tone (speech stand-in) or near-silence
function chunk(amplitude, ms = 256) {
  const samples = (ms * BYTES_PER_MS) / 2;
  const buf = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    buf.writeInt16LE(Math.round(Math.sin(i / 8) * amplitude * 32767), i * 2);
  }
  return buf;
}

test('emits one utterance after speech followed by a pause', () => {
  const out = [];
  const seg = new Segmenter((pcm, info) => out.push({ pcm, info }));
  let t = 0;
  for (let i = 0; i < 4; i++) seg.push(chunk(0.001), (t += 256));
  for (let i = 0; i < 8; i++) seg.push(chunk(0.3), (t += 256)); // ~2 s of speech
  assert.strictEqual(out.length, 0, 'nothing is emitted while speaking');
  for (let i = 0; i < 4; i++) seg.push(chunk(0.001), (t += 256)); // ~1 s pause
  assert.strictEqual(out.length, 1);
  assert.ok(out[0].info.speechMs >= 2000);
  assert.ok(out[0].pcm.length > 8 * 256 * BYTES_PER_MS, 'includes pre-roll and trailing audio');
});

test('ignores short noise bursts', () => {
  const out = [];
  const seg = new Segmenter((pcm) => out.push(pcm));
  seg.push(chunk(0.001));
  seg.push(chunk(0.3, 128)); // a click
  for (let i = 0; i < 5; i++) seg.push(chunk(0.001));
  assert.strictEqual(out.length, 0);
});

test('cuts very long speech into pieces', () => {
  const out = [];
  const seg = new Segmenter((pcm) => out.push(pcm), { maxSpeechMs: 3000 });
  seg.push(chunk(0.001));
  for (let i = 0; i < 30; i++) seg.push(chunk(0.3));
  assert.ok(out.length >= 2);
});

test('flush emits speech in progress', () => {
  const out = [];
  const seg = new Segmenter((pcm) => out.push(pcm));
  seg.push(chunk(0.001));
  for (let i = 0; i < 4; i++) seg.push(chunk(0.3));
  seg.flush();
  assert.strictEqual(out.length, 1);
});

test('toWav writes a valid 16 kHz mono header', () => {
  const wav = toWav(Buffer.alloc(3200));
  assert.strictEqual(wav.toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(wav.toString('ascii', 8, 12), 'WAVE');
  assert.strictEqual(wav.readUInt32LE(24), 16000);
  assert.strictEqual(wav.readUInt16LE(22), 1);
  assert.strictEqual(wav.readUInt32LE(40), 3200);
});

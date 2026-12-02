// Voice-activity segmenter. Turns a stream of 16 kHz mono 16-bit PCM chunks
// into utterances: audio is collected while someone speaks and emitted after a
// short pause, so each utterance can be transcribed on its own.
//
// Energy-based with an adaptive noise floor and hysteresis (it takes more
// energy to start an utterance than to keep one going), plus a short pre-roll
// so the first syllable is not clipped.

const BYTES_PER_MS = 32; // 16000 samples/s * 2 bytes / 1000

const DEFAULTS = {
  silenceMs: 700, // pause that ends an utterance
  minSpeechMs: 500, // shorter bursts are treated as noise
  maxSpeechMs: 15000, // long monologues are cut into pieces
  preRollMs: 300,
  energyFloor: 0.008
};

function rms(buffer) {
  const samples = Math.floor(buffer.length / 2);
  if (!samples) return 0;
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const s = buffer.readInt16LE(i * 2) / 32768;
    sum += s * s;
  }
  return Math.sqrt(sum / samples);
}

class Segmenter {
  /**
   * @param {(pcm: Buffer, info: {startedAt: number, speechMs: number}) => void} onUtterance
   */
  constructor(onUtterance, options = {}) {
    this.onUtterance = onUtterance;
    this.opts = { ...DEFAULTS, ...options };
    this.reset();
  }

  reset() {
    this.speaking = false;
    this.chunks = [];
    this.speechMs = 0;
    this.silenceMs = 0;
    this.noiseFloor = 0;
    this.noiseSeeded = false;
    this.preRoll = [];
    this.preRollMs = 0;
    this.startedAt = 0;
  }

  /** True while an utterance is in progress (used to spot speaker echo). */
  isSpeaking() {
    return this.speaking;
  }

  push(buffer, now = Date.now()) {
    if (!buffer || !buffer.length) return;
    const ms = buffer.length / BYTES_PER_MS;
    const energy = rms(buffer);
    const { energyFloor } = this.opts;

    if (!this.noiseSeeded) {
      this.noiseFloor = Math.min(energy, energyFloor);
      this.noiseSeeded = true;
    }
    const enter = Math.max(energyFloor, this.noiseFloor * 2.5);
    const exit = Math.max(energyFloor * 0.7, this.noiseFloor * 1.6);
    const voiced = this.speaking ? energy >= exit : energy >= enter;

    if (!this.speaking) {
      if (voiced) {
        this.speaking = true;
        this.startedAt = now - this.preRollMs;
        this.chunks = [...this.preRoll, buffer];
        this.speechMs = ms;
        this.silenceMs = 0;
        this.preRoll = [];
        this.preRollMs = 0;
      } else {
        this.noiseFloor = this.noiseFloor * 0.95 + energy * 0.05;
        this.preRoll.push(buffer);
        this.preRollMs += ms;
        while (this.preRollMs > this.opts.preRollMs && this.preRoll.length > 1) {
          this.preRollMs -= this.preRoll.shift().length / BYTES_PER_MS;
        }
      }
      return;
    }

    this.chunks.push(buffer);
    if (voiced) {
      this.speechMs += ms;
      this.silenceMs = 0;
    } else {
      this.silenceMs += ms;
    }

    const paused = this.silenceMs >= this.opts.silenceMs;
    if ((paused && this.speechMs >= this.opts.minSpeechMs) || this.speechMs >= this.opts.maxSpeechMs) {
      this.flush();
    } else if (paused) {
      // A cough or click, not speech
      this.speaking = false;
      this.chunks = [];
      this.speechMs = 0;
      this.silenceMs = 0;
    }
  }

  /** Emit whatever is being collected (also called when listening stops). */
  flush() {
    if (this.speaking && this.speechMs >= this.opts.minSpeechMs && this.chunks.length) {
      const pcm = Buffer.concat(this.chunks);
      this.onUtterance(pcm, { startedAt: this.startedAt, speechMs: this.speechMs });
    }
    this.speaking = false;
    this.chunks = [];
    this.speechMs = 0;
    this.silenceMs = 0;
  }
}

/** Wrap raw PCM in a WAV header so Gemini can read it. */
function toWav(pcm, sampleRate = 16000) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

module.exports = { Segmenter, toWav, rms, BYTES_PER_MS };

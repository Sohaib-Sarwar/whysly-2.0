// The live meeting pipeline:
//
//   audio chunks (them | you) -> Segmenter (per speaker) -> utterance WAV
//     -> Gemini: transcript + translation (+ suggested reply for "them")
//     -> MeetingSession -> UI events
//
// Each speaker has its own audio stream and its own segmenter, which is how
// lines are labelled "They" and "You" without guessing from voices.
const { EventEmitter } = require('events');
const { Segmenter, toWav } = require('./segmenter');
const { MeetingSession } = require('./session');
const { UtteranceParser } = require('./utterance-parser');
const prompts = require('../ai/prompts');
const log = require('../main/logger').scope('pipeline');

const MAX_PARALLEL = 3;
const CONTEXT_CHARS = 8000;

class MeetingPipeline extends EventEmitter {
  constructor({ gemini, settings, languagePacks = null }) {
    super();
    this.gemini = gemini;
    this.settings = settings;
    this.languagePacks = languagePacks;
    this.session = null;
    this.listening = false;
    this.queue = [];
    this.running = 0;
    this.segmenters = {
      them: new Segmenter((pcm, info) => this._utterance('them', pcm, info)),
      you: new Segmenter((pcm, info) => this._utterance('you', pcm, info))
    };
  }

  start() {
    this.session = new MeetingSession({
      brief: this.settings.get('brief'),
      targetLanguage: this.settings.get('targetLanguage')
    });
    Object.values(this.segmenters).forEach((s) => s.reset());
    this.listening = true;
    log.info('Meeting started', { audioMode: this.settings.get('audioMode') });
    return this.session;
  }

  setListening(on) {
    this.listening = !!on && !!this.session;
    if (!this.listening) Object.values(this.segmenters).forEach((s) => s.flush());
  }

  pushAudio(speaker, buffer) {
    if (!this.listening || !this.segmenters[speaker]) return;
    this.segmenters[speaker].push(Buffer.from(buffer));
  }

  _utterance(speaker, pcm, info) {
    if (!this.session) return;
    const line = this.session.addPending(speaker, info.startedAt);
    if (speaker === 'them') this.emit('line', publicLine(line));
    this.queue.push({ line, wav: toWav(pcm), session: this.session });
    this._drain();
  }

  _drain() {
    while (this.running < MAX_PARALLEL && this.queue.length) {
      const job = this.queue.shift();
      this.running++;
      this._transcribe(job)
        .catch((error) => {
          if (error.code === 'CANCELLED') return;
          log.warn('Utterance failed', { error: error.message });
          if (job.session === this.session) {
            this.session.remove(job.line.id);
            this.emit('line-remove', { id: job.line.id });
            this.emit('notice', { level: 'error', message: error.userMessage || 'Could not transcribe the last thing said.' });
          }
        })
        .finally(() => {
          this.running--;
          this._drain();
        });
    }
  }

  async _transcribe({ line, wav, session }) {
    const speaker = line.speaker;
    const suggest = speaker === 'them' && this.settings.get('suggestReplies');
    const started = Date.now();
    let replyStarted = false;

    const parser = new UtteranceParser({
      onHeader: (header) => {
        if (!header.text || header.lang === 'none') return;
        session.complete(line.id, header);
        if (speaker === 'them') this.emit('line-update', publicLine(line));
      },
      onReply: (piece) => {
        if (!replyStarted) {
          replyStarted = true;
          this.emit('reply-start', { lineId: line.id, question: line.translation || line.text });
        }
        this.emit('reply-delta', { lineId: line.id, piece });
      }
    });

    const request = {
      systemInstruction: {
        parts: [{
          text: prompts.utterance({
            speaker,
            suggest,
            targetLanguage: session.targetLanguage,
            brief: session.brief,
            packs: this.languagePacks ? this.languagePacks.installed() : [],
            context: session.transcript({ maxChars: CONTEXT_CHARS })
          })
        }]
      },
      contents: [{
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } },
          { text: speaker === 'them' ? 'The other person said this.' : 'The user said this.' }
        ]
      }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1024 }
    };

    await this.gemini.stream(request, { tier: 'live', onDelta: (piece) => parser.push(piece) });
    const result = parser.end();
    if (session !== this.session) return; // meeting was ended meanwhile

    if (!result.text) {
      session.remove(line.id);
      if (speaker === 'them') this.emit('line-remove', { id: line.id });
      return;
    }
    session.complete(line.id, result);

    if (speaker === 'you') {
      if (session.isEcho(line)) {
        session.remove(line.id);
        return;
      }
      this.emit('line', publicLine(line));
    } else {
      this.emit('line-update', publicLine(line));
    }

    if (result.reply) {
      session.setReply(line.id, result.reply);
      this.emit('reply-done', { lineId: line.id, reply: result.reply, ms: Date.now() - started });
    }
    log.info('Utterance done', { speaker, lang: result.lang, ms: Date.now() - started, reply: !!result.reply });
  }

  /** Answer a question about the meeting so far, streamed. */
  async ask(question, onDelta) {
    const session = this.session;
    const request = {
      systemInstruction: {
        parts: [{
          text: prompts.ask({
            targetLanguage: this.settings.get('targetLanguage'),
            brief: session ? session.brief : this.settings.get('brief'),
            transcript: session ? session.transcript() : ''
          })
        }]
      },
      contents: [{ role: 'user', parts: [{ text: String(question).slice(0, 4000) }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048 }
    };
    return this.gemini.stream(request, { tier: 'live', onDelta });
  }

  /** Stop listening and hand back the finished session (waits for pending lines). */
  async end() {
    const session = this.session;
    if (!session) return null;
    this.setListening(false);
    const deadline = Date.now() + 20000;
    while ((this.running || this.queue.length) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
    }
    session.endedAt = new Date();
    this.session = null;
    log.info('Meeting ended', { lines: session.doneLines().length });
    return session;
  }
}

function publicLine(line) {
  const { id, speaker, at, status, lang, text, translation } = line;
  return { id, speaker, at, status, lang, text, translation };
}

module.exports = { MeetingPipeline };

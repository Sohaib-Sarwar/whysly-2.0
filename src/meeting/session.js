// The meeting record: every transcript line (who, when, what, translation) and
// the replies Whysly suggested. Also decides when a "You" line is really the
// other person's voice leaking from the speakers into the microphone.

let nextId = 1;

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Share of words two sentences have in common (0..1). */
function similarity(a, b) {
  const x = new Set(normalize(a));
  const y = new Set(normalize(b));
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const word of x) if (y.has(word)) shared++;
  return shared / Math.min(x.size, y.size);
}

class MeetingSession {
  constructor({ brief = '', targetLanguage = 'English' } = {}) {
    this.brief = brief;
    this.targetLanguage = targetLanguage;
    this.startedAt = new Date();
    this.endedAt = null;
    this.lines = [];
  }

  /** Reserve a line as soon as an utterance ends, so lines keep speaking order. */
  addPending(speaker, at = Date.now()) {
    const line = { id: nextId++, speaker, at, status: 'pending', lang: '', text: '', translation: '', reply: '' };
    this.lines.push(line);
    return line;
  }

  get(id) {
    return this.lines.find((l) => l.id === id);
  }

  complete(id, { lang, text, translation }) {
    const line = this.get(id);
    if (!line) return null;
    Object.assign(line, { lang, text, translation, status: 'done' });
    return line;
  }

  remove(id) {
    this.lines = this.lines.filter((l) => l.id !== id);
  }

  setReply(id, reply) {
    const line = this.get(id);
    if (line) line.reply = reply;
  }

  /**
   * With laptop speakers, the microphone also hears the other person. Such a
   * "You" line repeats a "They" line said within a few seconds of it.
   */
  isEcho(line, windowMs = 12000) {
    if (line.speaker !== 'you') return false;
    return this.lines.some((other) => other.speaker === 'them' && other.status === 'done' &&
      Math.abs(other.at - line.at) < windowMs &&
      (similarity(other.text, line.text) >= 0.6 || (other.translation && similarity(other.translation, line.translation || line.text) >= 0.6)));
  }

  doneLines() {
    return this.lines.filter((l) => l.status === 'done' && l.text);
  }

  /** Plain-text transcript for prompts: "3. [They 10:02] text (translation)". */
  transcript({ maxChars = 60000, numbered = false } = {}) {
    const rows = this.doneLines().map((l, i) => {
      const who = l.speaker === 'them' ? 'They' : 'You';
      const time = new Date(l.at).toTimeString().slice(0, 5);
      const translated = l.translation ? ` (${this.targetLanguage}: ${l.translation})` : '';
      return `${numbered ? `${i + 1}. ` : ''}[${who} ${time}] ${l.text}${translated}`;
    });
    let text = rows.join('\n');
    if (text.length > maxChars) text = '…\n' + text.slice(text.length - maxChars);
    return text;
  }

  hasOtherSide() {
    return this.doneLines().some((l) => l.speaker === 'them');
  }
}

module.exports = { MeetingSession, similarity };

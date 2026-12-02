// Incremental parser for the streamed utterance answer:
//
//   LANG: ur
//   TEXT: <what was said>
//   TRANSLATION: <translation, or "=">
//   REPLY: none            (or REPLY: on its own line, then the reply)
//
// The header is reported as soon as it is complete, then reply text is passed
// through piece by piece so the UI can show it while it is being written.

const LABEL = /^\s*\**\s*(LANG|TEXT|TRANSLATION|REPLY)\s*\**\s*[:：]\s*\**\s*(.*)$/i;

class UtteranceParser {
  constructor({ onHeader, onReply } = {}) {
    this.onHeader = onHeader;
    this.onReply = onReply;
    this.buffer = '';
    this.header = { lang: '', text: '', translation: '' };
    this.headerDone = false;
    this.inReply = false;
    this.replyHeld = '';
    this.replyStarted = false;
    this.noReply = false;
    this.reply = '';
  }

  push(piece) {
    if (this.inReply) {
      this._replyText(piece);
      return;
    }
    this.buffer += piece;
    let idx;
    while (!this.inReply && (idx = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 1);
      this._line(line);
    }
    if (this.inReply && this.buffer) {
      const rest = this.buffer;
      this.buffer = '';
      this._replyText(rest);
    }
  }

  _line(line) {
    const match = line.match(LABEL);
    if (!match) {
      // Continuation of a multi-line TEXT or TRANSLATION
      if (line.trim() && this.last && !this.headerDone) {
        this.header[this.last] += ' ' + line.trim();
      }
      return;
    }
    const label = match[1].toUpperCase();
    const value = match[2].trim();
    if (label === 'LANG') {
      this.header.lang = value.toLowerCase();
      this.last = null;
    } else if (label === 'TEXT') {
      this.header.text = value;
      this.last = 'text';
    } else if (label === 'TRANSLATION') {
      this.header.translation = value;
      this.last = 'translation';
    } else if (label === 'REPLY') {
      this._finishHeader();
      if (/^(none|no|n\/a|-)?\.?$/i.test(value) && value) {
        this.noReply = true;
        this.inReply = false;
        this.buffer = '';
        this.done = true;
        return;
      }
      this.inReply = true;
      if (value) this._replyText(value + '\n');
    }
  }

  _finishHeader() {
    if (this.headerDone) return;
    this.headerDone = true;
    const h = this.header;
    h.lang = (h.lang || '').replace(/[^a-z-]/g, '');
    if (h.translation === '=' || h.translation === h.text) h.translation = '';
    if (this.onHeader) this.onHeader({ ...h });
  }

  _replyText(piece) {
    if (this.noReply || this.done) return;
    if (!this.replyStarted) {
      this.replyHeld += piece;
      const trimmed = this.replyHeld.replace(/^\s+/, '');
      // Hold back while it could still turn out to be "none"
      if (!trimmed || (trimmed.length <= 5 && 'none'.startsWith(trimmed.toLowerCase()))) return;
      if (/^none\b/i.test(trimmed)) {
        this.noReply = true;
        return;
      }
      this.replyStarted = true;
      piece = trimmed;
    }
    this.reply += piece;
    if (this.onReply) this.onReply(piece);
  }

  /** Call when the stream ends. Returns the parsed result. */
  end() {
    if (!this.inReply && this.buffer) {
      this._line(this.buffer);
      this.buffer = '';
    }
    this._finishHeader();
    const h = this.header;
    const silent = !h.text || h.lang === 'none' || /^\[?(inaudible|silence|noise|none)\]?\.?$/i.test(h.text);
    return {
      lang: silent ? 'none' : h.lang,
      text: silent ? '' : h.text,
      translation: silent ? '' : h.translation,
      reply: this.noReply ? '' : this.reply.trim()
    };
  }
}

module.exports = { UtteranceParser };

// Language packs: small JSON files that tell the transcription prompt which
// languages to expect, which script to write them in, and how to tell close
// languages apart (Urdu and Hindi, Punjabi in Shahmukhi or Gurmukhi, ...).
//
// Packs are published in the repository's language-packs/ folder, so a new
// language is one pull request. Installing a pack downloads the latest version
// from GitHub; when offline, the copy bundled with the app is used instead.
// Gemini recognises languages without a pack too; a pack makes the language
// expected, so detection, script and spelling are more reliable.
const fs = require('fs');
const path = require('path');
const log = require('./logger').scope('language-packs');

const REMOTE = 'https://raw.githubusercontent.com/Sohaib-Sarwar/whysly-2.0/main/language-packs';
const BUILT_IN = 'en';
const DOWNLOAD_TIMEOUT_MS = 8000;

class LanguagePacks {
  /**
   * @param {object} opts
   * @param {string} opts.dir         where installed packs are kept (<userData>/language-packs)
   * @param {string} opts.bundledDir  packs shipped with the app
   * @param {Function} [opts.download] async (url) => text; defaults to fetch
   */
  constructor({ dir, bundledDir, download = fetchText }) {
    this.dir = dir;
    this.bundledDir = bundledDir;
    this.download = download;
    this.cache = null;
    fs.mkdirSync(dir, { recursive: true });
  }

  /** Every pack Whysly knows about, with an installed flag. */
  list() {
    const index = readJson(path.join(this.bundledDir, 'index.json'));
    const installed = new Set(this.installed().map((p) => p.id));
    return (index && Array.isArray(index.packs) ? index.packs : [])
      .filter((p) => validId(p.id))
      .map((p) => ({
        id: p.id,
        name: String(p.name || p.id),
        nativeName: String(p.nativeName || ''),
        builtIn: p.id === BUILT_IN,
        installed: installed.has(p.id)
      }));
  }

  /** Installed packs, validated. English is always installed. */
  installed() {
    if (this.cache) return this.cache;
    const packs = [];
    const english = this._bundled(BUILT_IN);
    if (english) packs.push(english);
    let files = [];
    try {
      files = fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'));
    } catch (_) { /* no packs yet */ }
    for (const file of files) {
      const pack = validate(readJson(path.join(this.dir, file)));
      if (pack && pack.id !== BUILT_IN) packs.push(pack);
    }
    this.cache = packs;
    return packs;
  }

  async install(id) {
    if (!validId(id)) return { ok: false, error: 'Unknown language pack.' };
    if (id === BUILT_IN) return { ok: true, source: 'built-in' };
    let pack = null;
    let source = 'GitHub';
    try {
      pack = validate(JSON.parse(await this.download(`${REMOTE}/${id}.json`)));
      if (!pack || pack.id !== id) throw new Error('invalid pack');
    } catch (error) {
      log.warn('Download failed; using the bundled pack', { id, error: error.message });
      pack = this._bundled(id);
      source = 'bundled copy';
    }
    if (!pack) return { ok: false, error: 'This language pack could not be installed.' };
    fs.writeFileSync(path.join(this.dir, `${id}.json`), JSON.stringify(pack, null, 2));
    this.cache = null;
    log.info('Installed language pack', { id, version: pack.version, source });
    return { ok: true, source, version: pack.version };
  }

  remove(id) {
    if (!validId(id) || id === BUILT_IN) return { ok: false };
    fs.rmSync(path.join(this.dir, `${id}.json`), { force: true });
    this.cache = null;
    return { ok: true };
  }

  _bundled(id) {
    return validate(readJson(path.join(this.bundledDir, `${id}.json`)));
  }
}

/** Packs are data that ends up in a prompt, so only known, bounded fields are kept. */
function validate(raw) {
  if (!raw || typeof raw !== 'object' || !validId(raw.id)) return null;
  const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const recognition = Array.isArray(raw.recognition)
    ? raw.recognition.map((r) => text(r, 400)).filter(Boolean).slice(0, 6)
    : [];
  const name = text(raw.name, 40);
  if (!name) return null;
  return {
    id: raw.id,
    version: Number.isInteger(raw.version) ? raw.version : 1,
    name,
    nativeName: text(raw.nativeName, 40),
    direction: raw.direction === 'rtl' ? 'rtl' : 'ltr',
    script: text(raw.script, 80),
    recognition
  };
}

function validId(id) {
  return typeof id === 'string' && /^[a-z]{2,3}$/.test(id);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return null;
  }
}

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

module.exports = { LanguagePacks, validate };

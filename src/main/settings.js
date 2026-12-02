// Settings live in <userData>/settings.json. Gemini API keys are encrypted with
// Electron's safeStorage (DPAPI on Windows, Keychain on macOS) and are only
// decrypted in memory when a request needs them.
const fs = require('fs');
const path = require('path');
const log = require('./logger').scope('settings');

const DEFAULTS = {
  theme: 'dark', // 'dark' | 'light'
  targetLanguage: 'English', // translations, suggestions and notes are written in this language
  audioMode: 'both', // 'both' (meeting audio + my mic) | 'meeting' (meeting audio only)
  hideFromScreenShare: true,
  suggestReplies: true,
  redactNotes: true, // mask emails, phone, card and bank numbers in saved notes
  brief: '',
  bounds: null
};

const LANGUAGES = ['English', 'Urdu', 'Hindi', 'Arabic', 'Spanish', 'French', 'German', 'Portuguese', 'Turkish', 'Chinese'];
const MAX_KEYS = 5;

class SettingsStore {
  constructor({ dir, safeStorage }) {
    this.file = path.join(dir, 'settings.json');
    this.legacyEnv = path.join(dir, '.env');
    this.safeStorage = safeStorage;
    this.data = { ...DEFAULTS, keys: [] };
    this._load();
  }

  _load() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = { ...DEFAULTS, ...saved, keys: Array.isArray(saved.keys) ? saved.keys : [] };
    } catch (_) {
      // First run: no settings yet
    }
    if (!this.data.keys.length) this._importLegacyKeys();
  }

  /** Whysly 1.x kept keys in <userData>/.env. Move them into encrypted storage once. */
  _importLegacyKeys() {
    let text;
    try {
      text = fs.readFileSync(this.legacyEnv, 'utf8');
    } catch (_) {
      return;
    }
    const keys = [];
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*GEMINI_API_KEY(?:_\d+)?\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const value = match[1].trim().replace(/^['"]|['"]$/g, '');
      if (value && !/^your/i.test(value) && !keys.includes(value)) keys.push(value);
    }
    if (keys.length) {
      this.setKeys(keys.slice(0, MAX_KEYS));
      log.info('Imported API keys from Whysly 1.x', { count: Math.min(keys.length, MAX_KEYS) });
    }
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    } catch (error) {
      log.error('Could not save settings', { error: error.message });
    }
  }

  get(name) {
    return this.data[name];
  }

  /** Public settings for the renderer. Keys are reported as masked labels only. */
  publicView() {
    const { keys, ...rest } = this.data;
    return { ...rest, keys: this.getKeys().map(mask), languages: LANGUAGES, maxKeys: MAX_KEYS };
  }

  update(patch) {
    const allowed = ['theme', 'targetLanguage', 'audioMode', 'hideFromScreenShare', 'suggestReplies', 'redactNotes', 'brief', 'bounds'];
    for (const name of allowed) {
      if (patch[name] === undefined) continue;
      if (name === 'targetLanguage' && !LANGUAGES.includes(patch[name])) continue;
      if (name === 'theme' && !['dark', 'light'].includes(patch[name])) continue;
      if (name === 'audioMode' && !['both', 'meeting'].includes(patch[name])) continue;
      if (name === 'brief') {
        this.data.brief = String(patch.brief).slice(0, 2000);
        continue;
      }
      this.data[name] = patch[name];
    }
    this._save();
    return this.publicView();
  }

  getKeys() {
    const keys = [];
    for (const stored of this.data.keys) {
      try {
        const value = stored.enc && this.safeStorage.isEncryptionAvailable()
          ? this.safeStorage.decryptString(Buffer.from(stored.enc, 'base64'))
          : stored.plain;
        if (value) keys.push(value);
      } catch (_) {
        // A key encrypted by another Windows user cannot be read; skip it
      }
    }
    const fromEnv = (process.env.GEMINI_API_KEY || '').trim();
    if (fromEnv && !keys.includes(fromEnv)) keys.push(fromEnv);
    return keys;
  }

  setKeys(keys) {
    const canEncrypt = this.safeStorage.isEncryptionAvailable();
    this.data.keys = keys.slice(0, MAX_KEYS).map((key) => canEncrypt
      ? { enc: this.safeStorage.encryptString(key).toString('base64') }
      : { plain: key });
    this._save();
  }

  addKey(key) {
    const value = String(key || '').trim();
    if (!/^[A-Za-z0-9_\-]{20,}$/.test(value)) {
      return { ok: false, error: 'That doesn\'t look like a Gemini API key.' };
    }
    const keys = this.getKeys().filter((k) => k !== process.env.GEMINI_API_KEY);
    if (keys.includes(value)) return { ok: false, error: 'This key is already added.' };
    if (keys.length >= MAX_KEYS) return { ok: false, error: `You can add up to ${MAX_KEYS} keys.` };
    this.setKeys([...keys, value]);
    return { ok: true };
  }

  removeKey(index) {
    const keys = this.getKeys().filter((k) => k !== process.env.GEMINI_API_KEY);
    keys.splice(index, 1);
    this.setKeys(keys);
  }
}

function mask(key) {
  return key ? `•••• ${key.slice(-4)}` : '';
}

module.exports = { SettingsStore, LANGUAGES, mask };

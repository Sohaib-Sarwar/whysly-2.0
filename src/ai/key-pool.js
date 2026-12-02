// Spreads Gemini requests across every configured API key (round-robin) and
// remembers which key/model pairs are rate-limited, invalid or unavailable, so
// requests skip them instead of spending quota on calls that will fail.

const RATE_LIMIT_COOLDOWN_MS = 60 * 1000;
const OVERLOAD_COOLDOWN_MS = 30 * 1000;
const BAD_KEY_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const MISSING_MODEL_COOLDOWN_MS = 6 * 60 * 60 * 1000;

/** Milliseconds until midnight Pacific time, when Gemini's daily free quota resets. */
function msUntilPacificMidnight(now = new Date()) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(now).map((p) => [p.type, p.value]));
    const elapsed = (((Number(parts.hour) % 24) * 60 + Number(parts.minute)) * 60 + Number(parts.second)) * 1000;
    return 24 * 60 * 60 * 1000 - elapsed + 5000;
  } catch (_) {
    return 60 * 60 * 1000;
  }
}

function maskKey(key) {
  return key ? `…${key.slice(-4)}` : '(none)';
}

function formatWait(ms) {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 90) return `${s} s`;
  const m = Math.ceil(s / 60);
  if (m < 90) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Decide what a failed request means: retry elsewhere, cool something down, or give up. */
function classifyError(error) {
  const message = String((error && error.message) || error || '');
  const lower = message.toLowerCase();
  const statusMatch = message.match(/HTTP (\d{3})/) || message.match(/"code"\s*:\s*(\d{3})/);
  const status = statusMatch ? Number(statusMatch[1]) : 0;

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    const perDay = /perday|per_day|requests per day|daily/i.test(message);
    const delay = message.match(/"retryDelay"\s*:\s*"([\d.]+)s"/);
    const cooldownMs = perDay ? msUntilPacificMidnight() : delay ? Math.ceil(Number(delay[1]) * 1000) + 1000 : RATE_LIMIT_COOLDOWN_MS;
    return { kind: 'rate_limit', perDay, cooldownMs, scope: 'key+model' };
  }
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('api key expired') ||
      status === 401 || (status === 403 && !lower.includes('model'))) {
    return { kind: 'bad_key', cooldownMs: BAD_KEY_COOLDOWN_MS, scope: 'key' };
  }
  if (status === 404 || lower.includes('not_found')) {
    return { kind: 'missing_model', cooldownMs: MISSING_MODEL_COOLDOWN_MS, scope: 'model' };
  }
  if (status === 500 || status === 503 || lower.includes('unavailable') || lower.includes('overloaded') || lower.includes('high demand')) {
    return { kind: 'overloaded', cooldownMs: OVERLOAD_COOLDOWN_MS, scope: 'model' };
  }
  if (/timeout|econnreset|enotfound|econnrefused|socket hang up|network|request failed/.test(lower)) {
    return { kind: 'network', scope: 'none' };
  }
  return { kind: 'fatal', scope: 'none' };
}

class KeyPool {
  /** @param {() => string[]} getKeys returns the current API keys (decrypted, in memory) */
  constructor(getKeys) {
    this.getKeys = getKeys;
    this.cooldowns = new Map(); // "key|model" | "key|*" | "*|model" -> { until, reason }
    this.cursor = 0;
  }

  hasKeys() {
    return this.getKeys().length > 0;
  }

  blockedUntil(key, model) {
    const now = Date.now();
    let until = 0;
    for (const id of [`${key}|${model}`, `${key}|*`, `*|${model}`]) {
      const entry = this.cooldowns.get(id);
      if (entry && entry.until > now) until = Math.max(until, entry.until);
      else if (entry) this.cooldowns.delete(id);
    }
    return until;
  }

  /** {key, model} pairs to try: models in priority order, keys rotated so load is spread. */
  plan(models) {
    const keys = this.getKeys();
    const start = keys.length ? this.cursor % keys.length : 0;
    const rotated = keys.slice(start).concat(keys.slice(0, start));
    const out = [];
    for (const model of models) {
      for (const key of rotated) {
        if (!this.blockedUntil(key, model)) out.push({ key, model, label: maskKey(key) });
      }
    }
    return out;
  }

  reportSuccess() {
    this.cursor++;
  }

  reportFailure(key, model, error) {
    const info = classifyError(error);
    const id = info.scope === 'key+model' ? `${key}|${model}`
      : info.scope === 'key' ? `${key}|*`
        : info.scope === 'model' ? `*|${model}` : null;
    if (id) this.cooldowns.set(id, { until: Date.now() + info.cooldownMs, reason: info.kind });
    return info;
  }

  /** Earliest time (ms from now) any of the models becomes usable again, or null. */
  nextAvailableIn(models) {
    let soonest = Infinity;
    for (const model of models) {
      for (const key of this.getKeys()) {
        const until = this.blockedUntil(key, model);
        soonest = Math.min(soonest, until ? until - Date.now() : 0);
      }
    }
    return soonest === Infinity ? null : Math.max(0, soonest);
  }
}

module.exports = { KeyPool, classifyError, maskKey, formatWait };

// Gemini REST client: server-sent-event streaming, key rotation with model
// fallback, and "hedged" requests (a duplicate is sent when the first is slow
// to start; the faster one wins). No SDK: one HTTPS call per request.
const https = require('https');
const { KeyPool, formatWait } = require('./key-pool');
const log = require('../main/logger').scope('gemini');

const API = 'https://generativelanguage.googleapis.com/v1beta/models';

// Each model has its own free-tier quota, so falling back to another model
// also adds capacity.
const MODELS = {
  live: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'],
  notes: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite']
};

const REQUEST_TIMEOUT_MS = 45000;
const HEDGE_AFTER_MS = 3500;
// If neither the request nor its hedge has started answering by then, treat
// the model as overloaded and move on to the next one.
const FIRST_RESPONSE_TIMEOUT_MS = 15000;

class GeminiClient {
  constructor(getKeys) {
    this.pool = new KeyPool(getKeys);
    this.agent = new https.Agent({ keepAlive: true, maxSockets: 8 });
    this.inflight = new Set();
    this.generation = 0;
  }

  hasKeys() {
    return this.pool.hasKeys();
  }

  /** Abort every request in flight (meeting ended, app quitting). */
  cancelAll() {
    this.generation++;
    for (const req of this.inflight) req.destroy(new Error('cancelled'));
    this.inflight.clear();
  }

  /**
   * Stream a request. onDelta receives text pieces as they arrive; resolves
   * with the full text. tier picks the model list ('live' or 'notes').
   */
  async stream(request, { tier = 'live', onDelta } = {}) {
    const models = MODELS[tier];
    if (!this.pool.hasKeys()) throw userError('Add a Gemini API key in Settings first.');

    const generation = this.generation;
    let lastError = null;
    let networkRetry = false;
    const candidates = this.pool.plan(models);

    for (let i = 0; i < candidates.length; i++) {
      const { key, model, label } = candidates[i];
      if (this.pool.blockedUntil(key, model)) continue;
      let emitted = false;
      try {
        const text = await this._hedged(adaptForModel(request, model), model, key, (piece) => {
          emitted = true;
          if (onDelta) onDelta(piece);
        });
        if (generation !== this.generation) throw cancelled();
        if (!text) throw new Error('Empty response from Gemini');
        this.pool.reportSuccess();
        return text;
      } catch (error) {
        if (generation !== this.generation || error.code === 'CANCELLED') throw cancelled();
        lastError = error;
        if (emitted) throw error; // part of the answer is already on screen
        const info = this.pool.reportFailure(key, model, error);
        log.warn('Request failed', { key: label, model, reason: info.kind, error: String(error.message).slice(0, 200) });
        if (info.kind === 'network' && !networkRetry) {
          networkRetry = true;
          this.agent.destroy();
          this.agent = new https.Agent({ keepAlive: true, maxSockets: 8 });
          i--;
          continue;
        }
        if (info.kind === 'fatal' || info.kind === 'network') throw error;
      }
    }

    const wait = this.pool.nextAvailableIn(models);
    const error = userError(wait
      ? `Gemini is rate-limited on every key. Try again in ${formatWait(wait)}, or add another key in Settings.`
      : 'Gemini did not answer. Check your internet connection and API key.');
    error.cause = lastError;
    throw error;
  }

  /** Non-streaming convenience: returns the full text. */
  async generate(request, opts = {}) {
    return this.stream(request, opts);
  }

  /** Send the request; if no response has started after HEDGE_AFTER_MS, send a duplicate. */
  _hedged(request, model, key, onDelta) {
    return new Promise((resolve, reject) => {
      const attempts = [];
      let winner = null;
      let settled = false;
      let timer = null;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(giveUp);
        fn(value);
      };
      const giveUp = setTimeout(() => {
        if (winner || settled) return;
        attempts.forEach((a) => a.req && a.req.destroy(new Error('stalled')));
        finish(reject, new Error(`Model overloaded: no response within ${FIRST_RESPONSE_TIMEOUT_MS / 1000} s`));
      }, FIRST_RESPONSE_TIMEOUT_MS);
      const start = (fresh) => {
        const attempt = { req: null, failed: false };
        attempts.push(attempt);
        this._streamOnce(request, model, key, (piece) => {
          if (winner === attempt) onDelta(piece);
        }, {
          fresh,
          onRequest: (req) => {
            attempt.req = req;
            if (!fresh) {
              req.once('finish', () => {
                timer = setTimeout(() => {
                  if (!winner && !settled) {
                    log.info('Slow start; sending a parallel request', { model });
                    start(true);
                  }
                }, HEDGE_AFTER_MS);
              });
            }
          },
          onResponse: () => {
            if (winner) return;
            winner = attempt;
            clearTimeout(timer);
            clearTimeout(giveUp);
            attempts.forEach((other) => {
              if (other !== attempt && other.req) other.req.destroy(new Error('hedge lost'));
            });
          }
        }).then((text) => {
          if (winner === attempt) finish(resolve, text);
        }).catch((error) => {
          if (settled) return;
          if (winner === attempt) return finish(reject, error);
          if (winner) return;
          attempt.failed = true;
          if (attempts.every((a) => a.failed)) finish(reject, error);
        });
      };
      start(false);
    });
  }

  _streamOnce(request, model, key, onDelta, opts) {
    const body = JSON.stringify(request);
    return new Promise((resolve, reject) => {
      const req = https.request(`${API}/${model}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        agent: opts.fresh ? false : this.agent,
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'x-goog-api-key': key
        }
      }, (res) => {
        opts.onResponse();
        if (res.statusCode !== 200) {
          let err = '';
          res.on('data', (c) => { err += c; });
          res.on('end', () => reject(new Error(`HTTP ${res.statusCode}: ${err.slice(0, 600)}`)));
          return;
        }
        let full = '';
        let buffer = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          buffer += chunk;
          let idx;
          while ((idx = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            try {
              const json = JSON.parse(line.slice(5).trim());
              const parts = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || [];
              const piece = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
              if (piece) {
                full += piece;
                onDelta(piece);
              }
            } catch (_) { /* ignore keep-alive or partial frames */ }
          }
        });
        res.on('end', () => resolve(full.trim()));
        res.on('error', reject);
      });
      this.inflight.add(req);
      req.on('close', () => this.inflight.delete(req));
      opts.onRequest(req);
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error('Request timeout')));
      req.end(body);
    });
  }
}

/** Gemini 3.5+ uses thinkingLevel; older models use thinkingBudget. Keep thinking minimal for speed. */
function adaptForModel(request, model) {
  const config = { ...(request.generationConfig || {}) };
  if (/^gemini-(3\.[5-9]|[4-9])/.test(model)) config.thinkingConfig = { thinkingLevel: 'minimal' };
  else config.thinkingConfig = { thinkingBudget: 0 };
  return { ...request, generationConfig: config };
}

function userError(message) {
  const error = new Error(message);
  error.userMessage = message;
  return error;
}

function cancelled() {
  const error = new Error('Request cancelled');
  error.code = 'CANCELLED';
  return error;
}

module.exports = { GeminiClient, MODELS };

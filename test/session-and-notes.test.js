const test = require('node:test');
const assert = require('node:assert');
const { MeetingSession, similarity } = require('../src/meeting/session');
const { parseNotes, buildReport, toHtml, toMarkdown } = require('../src/meeting/notes');
const { classifyError, KeyPool } = require('../src/ai/key-pool');

test('similarity compares words, not characters', () => {
  assert.ok(similarity('Can you deliver by March?', 'can you deliver by march') > 0.9);
  assert.ok(similarity('Can you deliver by March?', 'What is the budget') < 0.3);
});

test('a "You" line that repeats a "They" line is speaker echo', () => {
  const s = new MeetingSession();
  const them = s.addPending('them', 1000);
  s.complete(them.id, { lang: 'en', text: 'Can you deliver the dashboard by March?', translation: '' });
  const echo = s.addPending('you', 1500);
  s.complete(echo.id, { lang: 'en', text: 'can you deliver the dashboard by march', translation: '' });
  const real = s.addPending('you', 4000);
  s.complete(real.id, { lang: 'en', text: 'Yes, if we freeze the scope this week.', translation: '' });
  assert.strictEqual(s.isEcho(echo), true);
  assert.strictEqual(s.isEcho(real), false);
});

test('transcript labels speakers and includes translations', () => {
  const s = new MeetingSession({ targetLanguage: 'English' });
  const a = s.addPending('them', Date.parse('2026-12-01T10:02:00'));
  s.complete(a.id, { lang: 'ur', text: 'بجٹ کتنا ہے؟', translation: 'What is the budget?' });
  const b = s.addPending('you', Date.parse('2026-12-01T10:03:00'));
  s.complete(b.id, { lang: 'en', text: 'Forty thousand dollars.', translation: '' });
  const text = s.transcript({ numbered: true });
  assert.match(text, /^1\. \[They 10:02\] بجٹ کتنا ہے؟ \(English: What is the budget\?\)/);
  assert.match(text, /2\. \[You 10:03\] Forty thousand dollars\.$/);
});

test('parseNotes accepts fenced JSON and fills missing fields', () => {
  const notes = parseNotes('```json\n{"title":"Kickoff","summary":"S","actionItems":[{"owner":"You","task":"Send plan","due":"Friday"},{"owner":"x"}]}\n```');
  assert.strictEqual(notes.title, 'Kickoff');
  assert.deepStrictEqual(notes.decisions, []);
  assert.strictEqual(notes.actionItems.length, 1, 'items without a task are dropped');
});

test('report renders to escaped HTML and Markdown', () => {
  const s = new MeetingSession({ targetLanguage: 'English' });
  s.startedAt = new Date('2026-12-01T10:00:00');
  s.endedAt = new Date('2026-12-01T10:12:00');
  const a = s.addPending('them', Date.parse('2026-12-01T10:02:00'));
  s.complete(a.id, { lang: 'en', text: 'Is <b>this</b> safe?', translation: '' });
  const report = buildReport(s, s.doneLines(), { title: 'Review', summary: 'Short.', keyPoints: [], decisions: ['Ship it'], actionItems: [], questions: [], openQuestions: [] }, '');
  const html = toHtml(report);
  assert.ok(html.includes('Is &lt;b&gt;this&lt;/b&gt; safe?'), 'model and transcript text is escaped');
  assert.ok(html.includes('12 min'), 'meeting length is shown');
  assert.ok(html.includes('data:image/png;base64,'), 'the Whysly logo is embedded');
  assert.ok(html.includes('>English<'), 'languages heard are listed');
  const md = toMarkdown(report);
  assert.match(md, /## Decisions\n\n- Ship it/);
});

test('error classification drives key rotation', () => {
  assert.strictEqual(classifyError(new Error('HTTP 429: {"error":{"status":"RESOURCE_EXHAUSTED"}}')).kind, 'rate_limit');
  assert.strictEqual(classifyError(new Error('HTTP 400: API key not valid')).kind, 'bad_key');
  assert.strictEqual(classifyError(new Error('HTTP 503: model overloaded')).kind, 'overloaded');
  assert.strictEqual(classifyError(new Error('socket hang up')).kind, 'network');
});

test('a rate-limited key is skipped until it cools down', () => {
  const pool = new KeyPool(() => ['key-one-xxxxxxxxxxxxxxxx', 'key-two-xxxxxxxxxxxxxxxx']);
  assert.strictEqual(pool.plan(['m']).length, 2);
  pool.reportFailure('key-one-xxxxxxxxxxxxxxxx', 'm', new Error('HTTP 429: quota'));
  const plan = pool.plan(['m']);
  assert.strictEqual(plan.length, 1);
  assert.strictEqual(plan[0].key, 'key-two-xxxxxxxxxxxxxxxx');
});

const fs = require('fs');
const os = require('os');
const path = require('path');
const { LanguagePacks, validate } = require('../src/main/language-packs');
const { languageGuide } = require('../src/ai/prompts');

test('language packs install from GitHub, fall back to the bundled copy, and feed the prompt', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whysly-packs-'));
  const bundledDir = path.join(__dirname, '..', 'language-packs');
  const offline = new LanguagePacks({ dir, bundledDir, download: async () => { throw new Error('offline'); } });
  assert.deepStrictEqual(offline.installed().map((p) => p.id), ['en'], 'English is built in');
  const result = await offline.install('ur');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.source, 'bundled copy');
  assert.ok(offline.list().find((p) => p.id === 'ur').installed);

  const online = new LanguagePacks({ dir, bundledDir, download: async () => JSON.stringify({ id: 'hi', name: 'Hindi', version: 2, script: 'Devanagari', recognition: ['rule'], extra: 'dropped' }) });
  assert.strictEqual((await online.install('hi')).source, 'GitHub');
  const guide = languageGuide(online.installed()).join('\n');
  assert.match(guide, /expects in this meeting: English, Hindi, Urdu|expects in this meeting: English, Urdu, Hindi/);
  assert.match(guide, /Hindi: write it in Devanagari\. rule/);

  assert.strictEqual(online.remove('en').ok, false, 'English cannot be removed');
  online.remove('ur');
  assert.ok(!online.installed().some((p) => p.id === 'ur'));
  assert.strictEqual(validate({ id: '../x', name: 'bad' }), null, 'ids are validated');
  assert.strictEqual(validate({ id: 'xx', name: 'X', recognition: ['a'.repeat(1000)] }).recognition[0].length, 400, 'rules are bounded');
  fs.rmSync(dir, { recursive: true, force: true });
});

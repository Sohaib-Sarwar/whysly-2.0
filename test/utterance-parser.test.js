const test = require('node:test');
const assert = require('node:assert');
const { UtteranceParser } = require('../src/meeting/utterance-parser');

function feed(text, sizes = [3, 7, 11]) {
  const events = { header: null, reply: '' };
  const parser = new UtteranceParser({
    onHeader: (h) => { events.header = h; },
    onReply: (piece) => { events.reply += piece; }
  });
  // Stream in uneven pieces, the way SSE chunks arrive
  let i = 0;
  let k = 0;
  while (i < text.length) {
    const size = sizes[k++ % sizes.length];
    parser.push(text.slice(i, i + size));
    i += size;
  }
  return { events, result: parser.end() };
}

test('parses transcript, translation and a streamed reply', () => {
  const { events, result } = feed([
    'LANG: ur',
    'TEXT: کیا آپ مارچ تک ڈیلیور کر سکتے ہیں؟',
    'TRANSLATION: Can you deliver by March?',
    'REPLY:',
    'Yes, March works if we lock the scope this week.',
    '- Design is already done',
    '- Two sprints left'
  ].join('\n'));
  assert.deepStrictEqual(events.header, { lang: 'ur', text: 'کیا آپ مارچ تک ڈیلیور کر سکتے ہیں؟', translation: 'Can you deliver by March?' });
  assert.strictEqual(result.lang, 'ur');
  assert.match(result.reply, /^Yes, March works/);
  assert.match(result.reply, /- Two sprints left$/);
  assert.strictEqual(events.reply.trim(), result.reply);
});

test('REPLY: none means no suggestion', () => {
  const { events, result } = feed('LANG: en\nTEXT: Thanks everyone for joining.\nTRANSLATION: =\nREPLY: none');
  assert.strictEqual(result.reply, '');
  assert.strictEqual(events.reply, '');
  assert.strictEqual(result.translation, '', '"=" means no translation needed');
  assert.strictEqual(result.text, 'Thanks everyone for joining.');
});

test('a reply of "none" on the next line is also no suggestion', () => {
  const { result } = feed('LANG: en\nTEXT: Okay.\nTRANSLATION: =\nREPLY:\nnone');
  assert.strictEqual(result.reply, '');
});

test('silence produces an empty result', () => {
  const { result } = feed('LANG: none');
  assert.strictEqual(result.text, '');
  assert.strictEqual(result.lang, 'none');
});

test('transcript-only answers (your own lines) work without REPLY', () => {
  const { events, result } = feed('LANG: hi\nTEXT: हाँ, हम कर सकते हैं।\nTRANSLATION: Yes, we can do it.');
  assert.strictEqual(result.translation, 'Yes, we can do it.');
  assert.strictEqual(events.header.lang, 'hi');
});

test('tolerates bold labels', () => {
  const { result } = feed('**LANG:** en\n**TEXT:** What is the budget?\n**TRANSLATION:** =\n**REPLY:**\nIt is fixed at forty thousand.');
  assert.strictEqual(result.text, 'What is the budget?');
  assert.strictEqual(result.reply, 'It is fixed at forty thousand.');
});

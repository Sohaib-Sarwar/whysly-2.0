const test = require('node:test');
const assert = require('node:assert');
const { redactText, redactReport, luhn, ibanValid } = require('../src/meeting/redact');
const { MeetingSession } = require('../src/meeting/session');
const { parseNotes, buildReport, toCsv, toHtml, toMarkdown } = require('../src/meeting/notes');

test('emails, phone numbers, valid cards and IBANs are masked', () => {
  const { text, count } = redactText('Mail ali.khan@northwind.pk or call +92 300 1234567. Card 4111 1111 1111 1111, IBAN GB82 WEST 1234 5698 7654 32.');
  assert.strictEqual(count, 4);
  assert.ok(!/northwind|1234567|4111|WEST/.test(text), text);
  assert.match(text, /\[email\].*\[phone\].*\[card number\].*\[bank account\]/);
});

test('dates, times, amounts and order numbers are left alone', () => {
  const input = 'Launch on 2027-03-01 at 10:30. Budget $40,000. Order 1234 5678 9012 3456 ships Friday.';
  const { text, count } = redactText(input);
  assert.strictEqual(count, 0, text);
  assert.strictEqual(text, input);
});

test('checksums', () => {
  assert.ok(luhn('4111111111111111'));
  assert.ok(!luhn('4111111111111112'));
  assert.ok(ibanValid('GB82WEST12345698765432'));
  assert.ok(!ibanValid('GB00WEST12345698765432'));
});

function sampleReport() {
  const s = new MeetingSession({ targetLanguage: 'English' });
  s.startedAt = new Date('2026-12-01T10:00:00');
  s.endedAt = new Date('2026-12-01T10:20:00');
  const a = s.addPending('them', Date.parse('2026-12-01T10:02:00'));
  s.complete(a.id, { lang: 'en', text: 'Send it to sara@acme.com please.', translation: '' });
  const notes = parseNotes(JSON.stringify({
    title: 'Kickoff', summary: 'Agreed scope.',
    actionItems: [{ owner: 'You', task: 'Send plan, with "dates"', due: 'Friday' }, { owner: 'Sara', task: '=HYPERLINK("x")', due: '' }],
    risks: ['Design sign-off could slip the March launch'],
    followUpEmail: { subject: 'Kickoff recap', body: 'Thanks all. I will email sara@acme.com the plan by Friday.' }
  }));
  return buildReport(s, s.doneLines(), notes, '');
}

test('notes carry risks and a follow-up email into every format', () => {
  const r = sampleReport();
  assert.deepStrictEqual(r.risks, ['Design sign-off could slip the March launch']);
  assert.strictEqual(r.followUpEmail.subject, 'Kickoff recap');
  const html = toHtml(r, { logo: '' });
  assert.ok(html.includes('Risks and blockers') && html.includes('Follow-up email'));
  assert.match(toMarkdown(r), /## Follow-up email\n\n\*\*Subject:\*\* Kickoff recap/);
});

test('redacting a report covers notes, email and transcript', () => {
  const { report, count } = redactReport(sampleReport());
  assert.strictEqual(count, 2);
  assert.strictEqual(report.redactions, 2);
  assert.ok(!JSON.stringify(report).includes('sara@acme.com'));
  assert.ok(toHtml(report, { logo: '' }).includes('2 sensitive values were masked'));
});

test('action items export as spreadsheet-safe CSV', () => {
  const csv = toCsv(sampleReport());
  const rows = csv.replace(/^﻿/, '').trim().split('\r\n');
  assert.ok(csv.startsWith('﻿'), 'BOM so Excel reads non-Latin scripts');
  assert.strictEqual(rows[0], 'Task,Owner,Due,Meeting,Date');
  assert.strictEqual(rows[1], '"Send plan, with ""dates""",You,Friday,Kickoff,2026-12-01');
  assert.ok(rows[2].startsWith(`"'=HYPERLINK`), 'formulas are neutralised');
});

test('emails transcribed as spoken are masked too', () => {
  const cases = [
    'Please send both to Aysha at northwindfoods.com. That is everything.',
    'Send it to ayesha at northwind foods dot com, thanks.',
    'My address is rohan.mehta at acme dot co dot in.',
  ];
  for (const input of cases) {
    const { text, count } = redactText(input);
    assert.strictEqual(count, 1, input);
    assert.ok(!/northwind|acme/i.test(text), text);
    assert.match(text, /\[email\]/);
  }
});

test('ordinary sentences with "at" are not mistaken for emails', () => {
  for (const input of ['Look at the plan by Friday.', 'We meet at 10 at the office.', 'Hosting is at Frankfurt dot the EU region.']) {
    assert.strictEqual(redactText(input).count, 0, input);
  }
});

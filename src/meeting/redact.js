// Masks personal and payment data before notes are saved or shown: email
// addresses, phone numbers, card numbers (Luhn-checked) and IBANs (mod-97
// checked). Checksums keep order numbers, dates and amounts from being masked.
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
// Emails as they are spoken and transcribed: "ayesha at northwindfoods.com",
// "ayesha at northwind foods dot com". A known top-level domain is required, so
// ordinary phrases with "at" are left alone.
const TLD = '(?:com|org|net|io|co|ai|app|dev|edu|gov|biz|info|me|uk|pk|in|de|fr|es|it|nl|ae|sa|tr|cn|au|ca|us)';
const LABEL = '[\\p{L}\\p{N}-]+(?: [\\p{L}\\p{N}-]+){0,2}';
const SPOKEN_EMAIL = new RegExp(`[\\p{L}\\p{N}._%+-]+ (?:at|@) ${LABEL}(?:(?:\\.| dot )${LABEL})*(?:\\.| dot )${TLD}\\b`, 'giu');
const CARD = /\b\d(?:[ -]?\d){12,18}\b/g;
const PHONE = /(?<![\w+])\+?\(?\d[\d ().-]{7,}\d(?!\w)/g;

function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

function ibanValid(raw) {
  const s = raw.replace(/ /g, '');
  if (s.length < 15 || s.length > 34) return false;
  const moved = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of moved) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

/** Returns { text, count } with sensitive values replaced by labels. */
function redactText(input) {
  let count = 0;
  const mask = (label) => { count++; return `[${label}]`; };
  let text = String(input == null ? '' : input);
  text = text.replace(IBAN, (m) => (ibanValid(m) ? mask('bank account') : m));
  text = text.replace(EMAIL, () => mask('email'));
  text = text.replace(SPOKEN_EMAIL, () => mask('email'));
  text = text.replace(CARD, (m) => {
    const d = m.replace(/\D/g, '');
    return d.length >= 13 && d.length <= 19 && luhn(d) ? mask('card number') : m;
  });
  text = text.replace(PHONE, (m) => {
    const d = m.replace(/\D/g, '').length;
    return d >= 9 && d <= 15 ? mask('phone') : m;
  });
  return { text, count };
}

/** Redacts every text field of a notes report in place of a copy; returns { report, count }. */
function redactReport(report) {
  let count = 0;
  const r = (s) => {
    if (!s) return s;
    const out = redactText(s);
    count += out.count;
    return out.text;
  };
  const copy = {
    ...report,
    title: r(report.title),
    summary: r(report.summary),
    keyPoints: report.keyPoints.map(r),
    decisions: report.decisions.map(r),
    risks: (report.risks || []).map(r),
    openQuestions: report.openQuestions.map(r),
    actionItems: report.actionItems.map((a) => ({ ...a, owner: r(a.owner), task: r(a.task), due: r(a.due) })),
    questions: report.questions.map((q) => ({ ...q, question: r(q.question), answer: r(q.answer) })),
    followUpEmail: report.followUpEmail ? { subject: r(report.followUpEmail.subject), body: r(report.followUpEmail.body) } : null,
    lines: report.lines.map((l) => ({ ...l, text: r(l.text), translation: r(l.translation) }))
  };
  copy.redactions = count;
  return { report: copy, count };
}

module.exports = { redactText, redactReport, luhn, ibanValid };

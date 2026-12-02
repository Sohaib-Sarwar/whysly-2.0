// Meeting notes: Gemini turns the transcript into structured notes (summary,
// decisions, action items, questions and answers), which are rendered to a
// clean A4 PDF and a Markdown copy in Documents/Whysly.
const fs = require('fs');
const path = require('path');
const prompts = require('../ai/prompts');
const log = require('../main/logger').scope('notes');

const RTL = /[֐-ࣿ]/;

async function writeNotes({ session, gemini }) {
  const lines = session.doneLines();
  let notes = null;
  let error = '';
  try {
    notes = await summarize({ session, gemini });
  } catch (e) {
    error = e.userMessage || 'Gemini could not write the summary';
    log.warn('Summary failed', { error: e.message });
  }
  return buildReport(session, lines, notes, error);
}

async function summarize({ session, gemini }) {
  const request = {
    systemInstruction: { parts: [{ text: prompts.notes({ targetLanguage: session.targetLanguage, brief: session.brief }) }] },
    contents: [{ role: 'user', parts: [{ text: session.transcript({ numbered: true, maxChars: 120000 }) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 8192, responseMimeType: 'application/json' }
  };
  const raw = await gemini.generate(request, { tier: 'notes' });
  return parseNotes(raw);
}

function parseNotes(raw) {
  const cleaned = String(raw).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const json = JSON.parse(cleaned.slice(cleaned.indexOf('{'), cleaned.lastIndexOf('}') + 1));
  const arr = (v) => (Array.isArray(v) ? v : []);
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  return {
    title: str(json.title),
    summary: str(json.summary),
    keyPoints: arr(json.keyPoints).map(str).filter(Boolean),
    decisions: arr(json.decisions).map(str).filter(Boolean),
    actionItems: arr(json.actionItems).map((a) => ({ owner: str(a && a.owner), task: str(a && a.task), due: str(a && a.due) })).filter((a) => a.task),
    questions: arr(json.questions).map((q) => ({ line: Number(q && q.line) || 0, question: str(q && q.question), answer: str(q && q.answer) })).filter((q) => q.question),
    openQuestions: arr(json.openQuestions).map(str).filter(Boolean),
    risks: arr(json.risks).map(str).filter(Boolean),
    followUpEmail: json.followUpEmail && str(json.followUpEmail.body)
      ? { subject: str(json.followUpEmail.subject) || 'Follow-up', body: str(json.followUpEmail.body) }
      : null
  };
}

function buildReport(session, lines, notes, error) {
  const startedAt = session.startedAt;
  const endedAt = session.endedAt || new Date();
  const n = notes || {};
  return {
    title: n.title || 'Meeting notes',
    startedAt,
    endedAt,
    minutes: Math.max(1, Math.round((endedAt - startedAt) / 60000)),
    targetLanguage: session.targetLanguage,
    summary: n.summary || '',
    keyPoints: n.keyPoints || [],
    decisions: n.decisions || [],
    actionItems: n.actionItems || [],
    questions: n.questions || [],
    openQuestions: n.openQuestions || [],
    risks: n.risks || [],
    followUpEmail: n.followUpEmail || null,
    redactions: 0,
    error,
    lines: lines.map((l) => ({
      time: clock(l.at),
      speaker: l.speaker === 'them' ? 'They' : 'You',
      text: l.text,
      translation: l.translation,
      lang: l.lang
    }))
  };
}

const LOGO_FILE = path.join(__dirname, '..', '..', 'assets', 'whysly.png');
const LANGUAGE_NAMES = {
  en: 'English', ur: 'Urdu', hi: 'Hindi', ar: 'Arabic', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese',
  tr: 'Turkish', zh: 'Chinese', bn: 'Bengali', pa: 'Punjabi', fa: 'Persian', it: 'Italian', ja: 'Japanese', ko: 'Korean', ru: 'Russian'
};

function logoDataUri() {
  try {
    return `data:image/png;base64,${fs.readFileSync(LOGO_FILE).toString('base64')}`;
  } catch (_) {
    return '';
  }
}

/** Languages heard in the meeting, most frequent first. */
function languagesHeard(lines) {
  const counts = new Map();
  for (const l of lines) {
    const code = String(l.lang || '').toLowerCase().split(/[-_]/)[0];
    if (!code) continue;
    const name = LANGUAGE_NAMES[code] || code.toUpperCase();
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

const plural = (n, one, many) => `<span><b>${n}</b> ${n === 1 ? one : many}</span>`;

function toHtml(r, { logo = logoDataUri() } = {}) {
  const list = (items) => `<ul class="bullets">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const section = (title, body) => `<section><h2>${title}</h2>${body}</section>`;
  const languages = languagesHeard(r.lines);
  const facts = [
    ['Date', day(r.startedAt)],
    ['Time', `${clock(r.startedAt)} – ${clock(r.endedAt)}`],
    ['Length', `${r.minutes} min`],
    ['Languages heard', languages.length ? languages.join(', ') : '—'],
    ['Notes in', r.targetLanguage]
  ];
  const counts = [
    plural(r.decisions.length, 'decision', 'decisions'),
    plural(r.actionItems.length, 'action item', 'action items'),
    ...(r.risks.length ? [plural(r.risks.length, 'risk', 'risks')] : []),
    plural(r.questions.length, 'question', 'questions'),
    plural(r.lines.length, 'line transcribed', 'lines transcribed')
  ];

  const actions = r.actionItems.length ? section('Action items', `<table class="grid"><thead><tr><th class="n">#</th><th>Task</th><th>Owner</th><th>Due</th></tr></thead><tbody>${
    r.actionItems.map((a, i) => `<tr><td class="n">${i + 1}</td><td>${esc(a.task)}</td><td class="owner">${esc(a.owner || '—')}</td><td class="due">${esc(a.due || '—')}</td></tr>`).join('')}</tbody></table>`) : '';
  const questions = r.questions.length ? section('Questions and answers', `<div class="qa">${
    r.questions.map((q, i) => `<div class="qa-item"><span class="qn">Q${i + 1}</span><div><p class="q">${esc(q.question)}</p><p class="a${q.answer ? '' : ' none'}">${esc(q.answer || 'Not answered in the meeting')}</p></div></div>`).join('')}</div>`) : '';
  const rows = r.lines.map((l) => {
    const main = l.translation || l.text;
    const original = l.translation ? `<p class="original" dir="${RTL.test(l.text) ? 'rtl' : 'ltr'}">${esc(l.text)}</p>` : '';
    const who = l.speaker === 'You' ? 'you' : 'they';
    return `<tr><td class="time">${esc(l.time)}</td><td class="who"><span class="chip ${who}">${esc(l.speaker)}</span></td><td><p>${esc(main)}</p>${original}</td></tr>`;
  }).join('');
  const img = (cls) => (logo ? `<img class="${cls}" src="${logo}" alt="">` : '');

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(r.title)}</title>
<style>
  @page { size: A4; margin: 16mm 16mm 18mm; }
  * { box-sizing: border-box; }
  :root { --ink: #16141f; --muted: #5b5868; --faint: #8a8796; --line: #e6e4ec; --panel: #f6f5f9; --accent: #5b21b6; --accent-soft: #efe9fb; }
  body { margin: 0; color: var(--ink); font: 10.25pt/1.55 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  p { margin: 0; }
  .top { display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
  .brand { display: flex; align-items: center; gap: 10px; font: 600 13pt/1 "Segoe UI Variable Display", "Segoe UI", sans-serif; }
  .logo { width: 30px; height: 30px; border-radius: 7px; }
  .doc-type { font-size: 8pt; color: var(--muted); text-transform: uppercase; letter-spacing: 0.14em; }
  h1 { margin: 22px 0 14px; font: 600 21pt/1.18 "Segoe UI Variable Display", "Segoe UI", sans-serif; letter-spacing: -0.01em; }
  .facts { display: flex; border: 1px solid var(--line); border-radius: 8px; }
  .fact { flex: 1 1 auto; padding: 8px 12px; border-left: 1px solid var(--line); }
  .fact:first-child { border-left: 0; }
  .fact .k { font-size: 7pt; color: var(--faint); text-transform: uppercase; letter-spacing: 0.1em; white-space: nowrap; }
  .fact .v { margin-top: 2px; font-weight: 600; font-size: 9.5pt; }
  .counts { display: flex; gap: 18px; margin-top: 10px; color: var(--muted); font-size: 9pt; }
  .counts b { color: var(--ink); font-variant-numeric: tabular-nums; }
  section { margin-top: 24px; }
  h2 { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 8.5pt; font-weight: 700; color: var(--accent); text-transform: uppercase; letter-spacing: 0.12em; break-after: avoid; }
  h2::after { content: ""; flex: 1; height: 1px; background: var(--line); }
  .summary { padding: 14px 16px; background: var(--panel); border-radius: 8px; font-size: 11pt; line-height: 1.6; }
  .bullets { margin: 0; padding: 0; list-style: none; }
  .bullets li { position: relative; padding-left: 16px; margin-bottom: 6px; break-inside: avoid; }
  .bullets li::before { content: ""; position: absolute; left: 2px; top: 0.62em; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); }
  table { width: 100%; border-collapse: collapse; }
  tr { break-inside: avoid; }
  td, th { vertical-align: top; text-align: left; }
  .grid { border: 1px solid var(--line); border-radius: 8px; border-collapse: separate; border-spacing: 0; overflow: hidden; }
  .grid th { padding: 7px 10px; background: var(--panel); font-size: 7.5pt; color: var(--muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; }
  .grid td { padding: 9px 10px; border-top: 1px solid var(--line); }
  .grid .n { width: 30px; color: var(--faint); font-variant-numeric: tabular-nums; }
  .grid td.owner { width: 110px; font-weight: 600; }
  .grid td.due { width: 110px; color: var(--accent); font-weight: 600; }
  .qa-item { display: flex; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line); break-inside: avoid; }
  .qa-item:first-child { border-top: 0; padding-top: 0; }
  .qn { flex: none; width: 30px; height: 20px; border-radius: 5px; background: var(--accent-soft); color: var(--accent); font-size: 8pt; font-weight: 700; text-align: center; line-height: 20px; }
  .q { font-weight: 600; }
  .a { margin-top: 3px; color: var(--muted); }
  .a.none { font-style: italic; color: var(--faint); }
  .bullets.risk li::before { background: #c2410c; border-radius: 1px; }
  .email { padding: 14px 16px; border: 1px solid var(--line); border-radius: 8px; break-inside: avoid; }
  .email .subj { font-weight: 600; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid var(--line); }
  .email .body { white-space: pre-wrap; color: var(--ink); }
  .redacted { margin-top: 14px; color: var(--muted); font-size: 8.5pt; }
  .note { margin-top: 18px; padding: 10px 12px; background: #fdf3e7; border-radius: 6px; color: #7a4a10; }
  .transcript td { padding: 7px 10px 7px 0; border-top: 1px solid var(--line); }
  .transcript tr:first-child td { border-top: 0; }
  td.time { width: 46px; color: var(--faint); font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 9pt; padding-top: 8px; }
  td.who { width: 54px; white-space: nowrap; }
  .chip { display: inline-block; min-width: 40px; padding: 1px 7px; border-radius: 4px; font-size: 8pt; font-weight: 700; text-align: center; }
  .chip.they { background: #ececf1; color: #3a3846; }
  .chip.you { background: var(--accent-soft); color: var(--accent); }
  .original { margin-top: 3px; color: var(--faint); font-size: 9.25pt; }
  .original[dir="rtl"] { text-align: right; }
  .end { display: flex; align-items: center; gap: 8px; margin-top: 28px; padding-top: 10px; border-top: 1px solid var(--line); color: var(--faint); font-size: 8pt; }
  .end .logo { width: 14px; height: 14px; border-radius: 3px; }
</style></head>
<body>
  <header class="top">
    <div class="brand">${img('logo')}<span>Whysly</span></div>
    <span class="doc-type">Meeting notes</span>
  </header>
  <h1>${esc(r.title)}</h1>
  <div class="facts">${facts.map(([k, v]) => `<div class="fact"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>
  <p class="counts">${counts.join('')}</p>
  ${r.summary ? section('Summary', `<p class="summary">${esc(r.summary)}</p>`) : ''}
  ${r.decisions.length ? section('Decisions', list(r.decisions)) : ''}
  ${actions}
  ${r.keyPoints.length ? section('What was discussed', list(r.keyPoints)) : ''}
  ${questions}
  ${r.risks.length ? section('Risks and blockers', `<ul class="bullets risk">${r.risks.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`) : ''}
  ${r.openQuestions.length ? section('Still open', list(r.openQuestions)) : ''}
  ${r.followUpEmail ? section('Follow-up email', `<div class="email"><p class="subj">Subject: ${esc(r.followUpEmail.subject)}</p><p class="body">${esc(r.followUpEmail.body)}</p></div>`) : ''}
  ${r.redactions ? `<p class="redacted">${r.redactions} sensitive value${r.redactions === 1 ? ' was' : 's were'} masked (email addresses, phone, card and bank numbers).</p>` : ''}
  ${r.error ? `<p class="note">The summary couldn't be written (${esc(r.error)}). The full transcript is below.</p>` : ''}
  ${section('Transcript', `<table class="transcript">${rows}</table>`)}
  <p class="end">${img('logo')}<span>Written by Whysly from the meeting audio. Transcription, translation and notes are by Google Gemini and can contain mistakes, so check anything important.</span></p>
</body></html>`;
}

function toMarkdown(r) {
  const out = [`# ${r.title}`, '', `${day(r.startedAt)}, ${clock(r.startedAt)} to ${clock(r.endedAt)}. About ${r.minutes} minute${r.minutes === 1 ? '' : 's'}.`, ''];
  const bullets = (title, items) => { if (items.length) out.push(`## ${title}`, '', ...items.map((i) => `- ${i}`), ''); };
  if (r.summary) out.push('## Summary', '', r.summary, '');
  bullets('Decisions', r.decisions);
  if (r.actionItems.length) {
    out.push('## Action items', '', '| Owner | Task | Due |', '|---|---|---|');
    r.actionItems.forEach((a) => out.push(`| ${cell(a.owner)} | ${cell(a.task)} | ${cell(a.due || '—')} |`));
    out.push('');
  }
  bullets('What was discussed', r.keyPoints);
  if (r.questions.length) {
    out.push('## Questions asked', '');
    r.questions.forEach((q, i) => out.push(`${i + 1}. **${q.question}**`, `   ${q.answer || 'Not answered'}`));
    out.push('');
  }
  bullets('Risks and blockers', r.risks);
  bullets('Still open', r.openQuestions);
  if (r.followUpEmail) out.push('## Follow-up email', '', `**Subject:** ${r.followUpEmail.subject}`, '', r.followUpEmail.body, '');
  if (r.redactions) out.push(`_${r.redactions} sensitive value${r.redactions === 1 ? ' was' : 's were'} masked._`, '');
  if (r.error) out.push(`_The summary couldn't be written (${r.error})._`, '');
  out.push('## Transcript', '');
  r.lines.forEach((l) => {
    out.push(`**${l.time} ${l.speaker}:** ${l.translation || l.text}  `);
    if (l.translation) out.push(`_${l.text}_  `);
  });
  return out.join('\n') + '\n';
}

async function savePdfAndMarkdown(report, dir, BrowserWindow) {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = `${report.startedAt.getFullYear()}-${pad(report.startedAt.getMonth() + 1)}-${pad(report.startedAt.getDate())} ${pad(report.startedAt.getHours())}${pad(report.startedAt.getMinutes())}`;
  const safeTitle = report.title.replace(/[\\/:*?"<>|]+/g, '').slice(0, 60).trim() || 'Meeting notes';
  const base = path.join(dir, `${stamp} ${safeTitle}`);
  fs.writeFileSync(`${base}.md`, toMarkdown(report), 'utf8');
  const csvPath = report.actionItems.length ? `${base} action items.csv` : '';
  if (csvPath) fs.writeFileSync(csvPath, toCsv(report), 'utf8');

  const win = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(toHtml(report))}`);
    const pdf = await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;margin:0 16mm;display:flex;justify-content:space-between;font-size:7.5px;color:#8a8796;font-family:Segoe UI,sans-serif"><span>Whysly &middot; ${esc(report.title)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`
    });
    fs.writeFileSync(`${base}.pdf`, pdf);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
  return { pdfPath: `${base}.pdf`, mdPath: `${base}.md`, csvPath };
}

/** Action items as CSV (with a BOM so Excel reads Urdu, Hindi and Arabic correctly), ready for Jira, Asana, Trello or a sheet. */
function toCsv(r) {
  const q = (v) => {
    const s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; // no formulas when opened in a spreadsheet
    return /[",]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const date = `${r.startedAt.getFullYear()}-${pad(r.startedAt.getMonth() + 1)}-${pad(r.startedAt.getDate())}`;
  const rows = [['Task', 'Owner', 'Due', 'Meeting', 'Date'], ...r.actionItems.map((a) => [a.task, a.owner, a.due, r.title, date])];
  return '﻿' + rows.map((row) => row.map(q).join(',')).join('\r\n') + '\r\n';
}

const pad = (n) => String(n).padStart(2, '0');
const clock = (d) => new Date(d).toTimeString().slice(0, 5);
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const cell = (s) => String(s || '').replace(/\|/g, '/').replace(/\n/g, ' ');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = { writeNotes, parseNotes, buildReport, toHtml, languagesHeard, toMarkdown, toCsv, savePdfAndMarkdown };

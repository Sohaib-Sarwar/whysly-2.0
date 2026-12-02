// Every instruction Whysly sends to Gemini lives here, so behaviour can be
// reviewed and tuned in one place.

const STYLE = [
  'Write the way a capable colleague talks: short sentences, everyday words, no filler.',
  'Never invent facts, numbers, names or commitments that are not in the meeting or the brief.',
  'No emojis. No headings.'
].join(' ');

/**
 * One utterance of audio -> transcript, translation and (for the other side)
 * a suggested reply, all in a single streamed answer so the transcript shows
 * up before the reply is written.
 */
function utterance({ speaker, targetLanguage, brief, context, suggest, packs = [] }) {
  const who = speaker === 'them'
    ? 'the other person in the meeting (heard through the computer speakers)'
    : 'the user (their own microphone)';
  const lines = [
    `You transcribe a live meeting for the user. The attached audio is one short utterance by ${who}.`,
    '',
    'Answer in exactly this format, each label at the start of its own line:',
    'LANG: two-letter code of the spoken language (en, ur, hi, ar, es, ...). Use "none" if there is no clear speech.',
    'TEXT: exactly what was said, in the original language and its usual script (Urdu in Urdu script, Hindi in Devanagari). Keep English technical terms as spoken.',
    '   Write only words you clearly hear in this audio. Never complete, guess or add sentences from the meeting context: the context is only for spelling names and terms.',
    `TRANSLATION: the same sentence in ${targetLanguage}. Write "=" if it was already said in ${targetLanguage}.`
  ];
  if (suggest) {
    lines.push(
      'REPLY: "none", or nothing on this line and then the suggested reply on the next lines.',
      '',
      'When to suggest a reply: only when this utterance asks the user something, asks them to decide, commit or explain, or raises a concern they should answer.',
      'For greetings, statements, thanks, small talk or the speaker thinking aloud, write REPLY: none.',
      'Opening a meeting or stating the agenda ("thanks for joining", "I\'d like to go over the plan", "let\'s start with the budget") is not a question: write REPLY: none.',
      '',
      `How to write the reply (in ${targetLanguage}):`,
      '- First line: one sentence the user can say out loud as their answer.',
      '- Then up to three short "- " bullet points with the specifics that support it, taken from the meeting or the brief.',
      '- If the answer needs information the user has not shared, suggest an honest reply that commits to confirming it, and say what to confirm.',
      STYLE
    );
  }
  lines.push(...languageGuide(packs));
  lines.push('', 'If the audio is silence, breathing, background noise or unintelligible, answer with LANG: none and nothing else. Do not invent speech.');
  if (brief) lines.push('', 'Meeting brief from the user:', brief);
  if (context) lines.push('', 'Meeting so far (oldest first):', context);
  return lines.join('\n');
}

/** Installed language packs become a short guide: languages to expect, their script, and how to tell them apart. */
function languageGuide(packs) {
  if (!packs.length) return [];
  const out = ['', `Languages the user expects in this meeting: ${packs.map((p) => p.name).join(', ')}. Other languages can still be spoken; transcribe them too.`];
  for (const p of packs) {
    const rules = [p.script ? `write it in ${p.script}.` : '', ...p.recognition].filter(Boolean).join(' ');
    if (rules) out.push(`- ${p.name}: ${rules}`);
  }
  return out;
}

function ask({ targetLanguage, brief, transcript }) {
  return [
    'You help the user during and after a meeting. Answer their question using the meeting transcript below.',
    'Quote or paraphrase what was actually said and say who said it. If the transcript does not contain the answer, say so plainly.',
    'If they ask you to draft something (an email, a reply, a summary), write it ready to send.',
    `Answer in ${targetLanguage}. Use short paragraphs or "- " bullets. ${STYLE}`,
    brief ? `\nMeeting brief:\n${brief}` : '',
    `\nTranscript (They = other participants, You = the user):\n${transcript || '(nothing has been said yet)'}`
  ].join('\n');
}

function notes({ targetLanguage, brief }) {
  return [
    'You write meeting notes from a transcript. They = other participants, You = the user.',
    `Write everything in ${targetLanguage}, in the third person, in plain language.`,
    'Return JSON only, with this shape:',
    '{',
    '  "title": "short title naming the topic, max 8 words",',
    '  "summary": "3 to 5 sentences: purpose, what was discussed, where it ended",',
    '  "keyPoints": ["the main points discussed"],',
    '  "decisions": ["things that were agreed"],',
    '  "actionItems": [{ "owner": "You | They | a name", "task": "what to do", "due": "deadline as said, or empty" }],',
    '  "questions": [{ "line": number, "question": "question They asked", "answer": "what You answered, or \\"Not answered\\"" }],',
    '  "openQuestions": ["things still unresolved"],',
    '  "risks": ["anything that could delay or endanger what was agreed: conditions (\\"as long as\\", \\"if\\"), dependencies, pending approvals, budget or compliance constraints. One sentence each, saying what could slip and why"],',
    '  "followUpEmail": { "subject": "short subject", "body": "a ready-to-send follow-up email from You to the other participants: thanks, recap of decisions, action items with owners and dates, next step. Under 160 words, no placeholders except a sign-off name" }',
    '}',
    'Look carefully for risks: a commitment that depends on a condition is a risk. Use empty arrays where nothing applies. Only include what is in the transcript. "line" refers to the numbered transcript line of the question.',
    'Write the follow-up email in the language of the notes. Do not invent commitments, dates or numbers that were not said.',
    brief ? `\nMeeting brief:\n${brief}` : ''
  ].join('\n');
}

module.exports = { utterance, ask, notes, languageGuide };

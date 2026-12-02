// Whysly UI: views (setup, home, live, notes, settings), the live transcript,
// suggested replies, questions about the meeting, and the finished notes.
(function () {
  const api = window.whysly;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RTL = /[֐-ࣿ]/;
  const LANG_NAMES = { en: 'EN', ur: 'UR', hi: 'HI', ar: 'AR', es: 'ES', fr: 'FR', de: 'DE', pt: 'PT', tr: 'TR', zh: 'ZH', pa: 'PA', bn: 'BN' };

  let settings = null;
  let state = 'idle';
  let view = 'home';
  let previousView = 'home';
  let startedAt = 0;
  let clockTimer = null;
  let notes = null;
  let reply = { lineId: null, text: '' };
  let askCount = 0;

  // ── Views ──
  function show(name) {
    if (name !== 'settings' && view !== 'settings') previousView = view;
    if (name === 'settings' && view !== 'settings') previousView = view;
    view = name;
    if (!$('toast').classList.contains('error')) $('toast').hidden = true;
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${name}`; });
    if (name === 'settings') renderSettings();
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const btn = $('themeBtn');
    btn.innerHTML = `<span data-icon="${theme === 'light' ? 'dark_mode' : 'light_mode'}"></span>`;
    btn.setAttribute('aria-label', theme === 'light' ? 'Dark theme' : 'Light theme');
    Icons.hydrate(btn);
  }

  // ── Status chip ──
  function setStatus() {
    const chip = $('status');
    chip.className = 'status' + (state === 'live' ? ' live' : state === 'writing' ? ' writing' : '');
    if (state === 'live' || state === 'paused') {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      const time = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      $('statusText').textContent = state === 'live' ? `Live ${time}` : `Paused ${time}`;
    } else {
      $('statusText').textContent = state === 'writing' ? 'Writing notes' : 'Ready';
    }
  }

  function onState(next) {
    const prev = state;
    state = next;
    if (next === 'live' && prev === 'idle') {
      startedAt = Date.now();
      resetFeed();
      show('live');
    }
    if (next === 'live') {
      clearInterval(clockTimer);
      clockTimer = setInterval(setStatus, 1000);
    }
    if (next !== 'live' && next !== 'paused') clearInterval(clockTimer);
    if (next === 'writing') {
      $('endBtn').disabled = true;
      $('endBtn').innerHTML = '<span data-icon="description"></span>Writing notes…';
      Icons.hydrate($('endBtn'));
    }
    if (next === 'idle' && view === 'live') show(notes ? 'notes' : 'home');
    const pause = $('pauseBtn');
    pause.innerHTML = next === 'paused'
      ? '<span data-icon="play_arrow"></span><span>Resume</span>'
      : '<span data-icon="pause"></span><span>Pause</span>';
    Icons.hydrate(pause);
    setStatus();
  }

  // ── Live transcript ──
  function resetFeed() {
    $('feed').innerHTML = '<div class="empty" id="feedEmpty"><span data-icon="hearing"></span>Listening…</div>';
    Icons.hydrate($('feed'));
    $('reply').hidden = true;
    reply = { lineId: null, text: '' };
    $('endBtn').disabled = false;
    $('endBtn').innerHTML = '<span data-icon="description"></span>End meeting';
    Icons.hydrate($('endBtn'));
  }

  function nearBottom() {
    const feed = $('feed');
    return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60;
  }

  function scrollFeed(force) {
    const feed = $('feed');
    if (force) feed.scrollTop = feed.scrollHeight;
  }

  function renderLine(line) {
    const stick = nearBottom();
    const empty = $('feedEmpty');
    if (empty) empty.remove();
    let el = document.querySelector(`.line[data-id="${line.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.dataset.id = line.id;
      el.dataset.at = line.at;
      // Keep speaking order even when transcriptions finish out of order
      const after = [...$('feed').querySelectorAll('.line')].find((other) => Number(other.dataset.at) > line.at);
      if (after) $('feed').insertBefore(el, after);
      else $('feed').appendChild(el);
    }
    el.className = `line ${line.speaker}${line.status === 'pending' ? ' pending' : ''}`;
    const time = new Date(line.at).toTimeString().slice(0, 5);
    const who = line.speaker === 'them' ? 'They' : 'You';
    const lang = line.lang && LANG_NAMES[line.lang] && line.lang !== 'en' ? `<span class="lang">${LANG_NAMES[line.lang]}</span>` : '';
    if (line.status === 'pending') {
      el.innerHTML = `<div class="line-meta"><span class="who">${who}</span><span>${time}</span></div><p class="line-text"><span class="typing"><i></i><i></i><i></i></span></p>`;
    } else {
      const main = line.translation || line.text;
      const original = line.translation
        ? `<p class="line-original" dir="${RTL.test(line.text) ? 'rtl' : 'ltr'}">${esc(line.text)}</p>`
        : '';
      el.innerHTML = `<div class="line-meta"><span class="who">${who}</span><span>${time}</span>${lang}</div><p class="line-text">${esc(main)}</p>${original}`;
    }
    scrollFeed(stick);
  }

  function removeLine({ id }) {
    const el = document.querySelector(`.line[data-id="${id}"]`);
    if (el) el.remove();
  }

  // ── Suggested reply ──
  function replyStart({ lineId, question }) {
    reply = { lineId, text: '' };
    $('reply').hidden = false;
    $('replyQ').textContent = question ? `They asked: ${question}` : '';
    $('replyBody').innerHTML = '<p><span class="typing"><i></i><i></i><i></i></span></p>';
  }

  function replyDelta({ lineId, piece }) {
    if (lineId !== reply.lineId) return;
    reply.text += piece;
    $('replyBody').innerHTML = Markdown.render(reply.text);
  }

  function replyDone({ lineId, reply: text }) {
    if (lineId !== reply.lineId) return;
    reply.text = text;
    $('replyBody').innerHTML = Markdown.render(text);
  }

  // ── Ask about the meeting ──
  async function ask() {
    const input = $('askInput');
    const question = input.value.trim();
    if (!question) return;
    input.value = '';
    autoGrow(input);
    const id = ++askCount;
    const stick = true;
    const empty = $('feedEmpty');
    if (empty) empty.remove();
    const box = document.createElement('div');
    box.className = 'answer';
    box.innerHTML = `<p class="q">${esc(question)}</p><div class="md" id="ans-${id}"><p><span class="typing"><i></i><i></i><i></i></span></p></div>`;
    $('feed').appendChild(box);
    scrollFeed(stick);
    let text = '';
    const off = api.meeting.onAskDelta((data) => {
      if (data.id !== id) return;
      text += data.piece;
      $(`ans-${id}`).innerHTML = Markdown.render(text);
      scrollFeed(nearBottom());
    });
    const result = await api.meeting.ask(id, question);
    off();
    if (!result.ok) $(`ans-${id}`).innerHTML = `<p>${esc(result.error)}</p>`;
    else $(`ans-${id}`).innerHTML = Markdown.render(result.answer);
  }

  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
    if (el === document.activeElement && el.selectionEnd === el.value.length) el.scrollTop = el.scrollHeight;
  }

  // ── Notes ──
  function renderNotes(report) {
    notes = report;
    const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    const parts = [
      `<h1>${esc(report.title)}</h1>`,
      `<p class="meta">${report.minutes} min · ${report.lines.length} lines · notes in ${esc(report.targetLanguage)}</p>`
    ];
    if (report.error) parts.push(`<p class="msg error">The summary couldn't be written (${esc(report.error)}). The transcript was still saved.</p>`);
    const card = (title, body, cls = '') => parts.push(`<section class="card n-card ${cls}"><h2>${title}</h2>${body}</section>`);
    if (report.summary) card('Summary', `<p>${esc(report.summary)}</p>`);
    if (report.decisions.length) card('Decisions', list(report.decisions));
    if (report.actionItems.length) {
      card('Action items', '<table>' + report.actionItems.map((a) =>
        `<tr><td class="owner">${esc(a.owner)}</td><td>${esc(a.task)}</td><td class="due">${esc(a.due || '—')}</td></tr>`).join('') + '</table>');
    }
    if (report.risks && report.risks.length) card('Risks and blockers', list(report.risks), 'risk');
    if (report.questions.length) {
      card('Questions asked', '<ul>' + report.questions.map((q) =>
        `<li><b>${esc(q.question)}</b><br><span class="qa-answer">${esc(q.answer || 'Not answered')}</span></li>`).join('') + '</ul>');
    }
    if (report.openQuestions.length) card('Still open', list(report.openQuestions));
    if (report.followUpEmail) {
      parts.push(`<section class="card n-card"><div class="email-head"><h2>Follow-up email</h2><button class="btn" id="copyEmail"><span data-icon="mail"></span>Copy</button></div>` +
        `<div class="email"><p class="subj">${esc(report.followUpEmail.subject)}</p><p class="body">${esc(report.followUpEmail.body)}</p></div></section>`);
    }
    $('notesBody').innerHTML = parts.join('');
    Icons.hydrate($('notesBody'));
    const copy = $('copyEmail');
    if (copy) {
      copy.onclick = async () => {
        await api.app.copy(`Subject: ${report.followUpEmail.subject}

${report.followUpEmail.body}`);
        notice({ level: 'info', message: 'Email copied.' });
      };
    }
    const saved = ['PDF', 'Markdown'].concat(report.csvPath ? ['CSV'] : []).join(', ');
    $('notesSavedText').textContent = report.redactions
      ? `Saved (${saved}). ${report.redactions} sensitive value${report.redactions === 1 ? '' : 's'} masked.`
      : `Saved to Documents\\Whysly (${saved}).`;
    $('openCsv').hidden = !report.csvPath;
    show('notes');
  }

  // ── Settings ──
  async function renderSettings() {
    settings = await api.settings.get();
    $('keyList').innerHTML = settings.keys.length
      ? settings.keys.map((k, i) => `<div class="key-row"><span data-icon="key"></span><span class="key-name">Key ${i + 1} · ${esc(k)}</span><button class="icon-btn" data-remove="${i}" aria-label="Remove key"><span data-icon="delete"></span></button></div>`).join('')
      : '<p class="hint">No keys yet.</p>';
    Icons.hydrate($('keyList'));
    $('optReplies').checked = !!settings.suggestReplies;
    $('optPrivacy').checked = !!settings.hideFromScreenShare;
    $('optRedact').checked = settings.redactNotes !== false;
    renderPacks();
  }

  async function renderPacks(busy = {}) {
    let packs;
    try {
      packs = await api.languages.list();
    } catch (_) {
      $('packList').innerHTML = '<p class="hint pack-empty">Language packs could not be loaded.</p>';
      return;
    }
    $('packList').innerHTML = packs.map((p) => {
      const label = p.nativeName && p.nativeName !== p.name ? `<span lang="${esc(p.id)}">${esc(p.nativeName)}</span>` : '';
      let action;
      if (busy[p.id]) action = `<span class="state">${esc(busy[p.id])}</span>`;
      else if (p.builtIn) action = '<span class="state"><span data-icon="check"></span>Built in</span>';
      else if (p.installed) action = `<span class="state"><span data-icon="check"></span>Installed</span><button class="btn" data-pack-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button>`;
      else action = `<button class="btn" data-pack-install="${esc(p.id)}"><span data-icon="add"></span>Install</button>`;
      return `<div class="pack-row" data-pack="${esc(p.id)}"><div class="pack-name"><b>${esc(p.name)}</b>${label}</div>${action}</div>`;
    }).join('');
    Icons.hydrate($('packList'));
  }

  async function installPack(id) {
    await renderPacks({ [id]: 'Installing…' });
    const result = await api.languages.install(id);
    await renderPacks();
    notice(result.ok
      ? { level: 'info', message: `Pack installed.` }
      : { level: 'error', message: result.error || 'Could not install the pack.' });
    return result;
  }

  function message(el, text, kind) {
    el.hidden = !text;
    el.textContent = text || '';
    el.className = `msg ${kind || ''}`;
  }

  // ── Toast ──
  let toastTimer = null;
  function notice({ level, message: text }) {
    $('toastText').textContent = text;
    $('toast').className = `toast ${level === 'error' ? 'error' : ''}`;
    $('toastIcon').dataset.icon = level === 'error' ? 'error' : 'info';
    $('toastIcon').dataset.iconDone = '';
    Icons.hydrate($('toast'));
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, level === 'error' ? 9000 : 4000);
  }

  // ── Wiring ──
  function bind() {
    $('themeBtn').onclick = async () => {
      const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      applyTheme(theme);
      settings = await api.settings.update({ theme });
    };
    $('settingsBtn').onclick = () => (view === 'settings' ? show(previousView) : show('settings'));
    $('settingsBack').onclick = () => show(settings && settings.keys.length ? previousView : 'setup');
    $('minBtn').onclick = () => api.app.minimize();
    $('hideBtn').onclick = () => api.app.hide();
    $('quitBtn').onclick = () => api.app.quit();
    $('toastClose').onclick = () => { $('toast').hidden = true; };
    document.querySelectorAll('[data-link]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        api.app.openExternal(el.dataset.link);
      });
    });

    $('setupSave').onclick = async () => {
      const result = await api.settings.addKey($('setupKey').value);
      if (!result.ok) return message($('setupMsg'), result.error, 'error');
      message($('setupMsg'), 'Checking the key…', '');
      const test = await api.settings.testKeys();
      if (!test.ok) return message($('setupMsg'), test.error, 'error');
      $('setupKey').value = '';
      settings = await api.settings.get();
      show('home');
    };

    $('targetLanguage').onchange = async (e) => { settings = await api.settings.update({ targetLanguage: e.target.value }); };
    $('brief').onchange = async (e) => { settings = await api.settings.update({ brief: e.target.value }); };
    $('audioMode').querySelectorAll('button').forEach((b) => {
      b.onclick = async () => {
        $('audioMode').querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        settings = await api.settings.update({ audioMode: b.dataset.value });
      };
    });
    $('startBtn').onclick = async () => {
      settings = await api.settings.update({ brief: $('brief').value });
      notes = null;
      api.meeting.start();
    };
    $('pauseBtn').onclick = () => (state === 'paused' ? api.meeting.start() : api.meeting.pause());
    $('endBtn').onclick = () => api.meeting.end();
    $('replyClose').onclick = () => { $('reply').hidden = true; };
    $('replyCopy').onclick = async () => {
      const first = reply.text.split('\n').find((l) => l.trim()) || '';
      await api.app.copy(first.replace(/\*\*/g, '').trim());
      notice({ level: 'info', message: 'Suggested reply copied.' });
    };
    $('askBtn').onclick = ask;
    $('askInput').addEventListener('input', (e) => autoGrow(e.target));
    $('brief').addEventListener('input', (e) => autoGrow(e.target));
    $('askInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        ask();
      }
    });
    $('openPdf').onclick = () => notes && api.notes.open(notes.pdfPath, 'open');
    $('openFolder').onclick = () => notes && api.notes.open(notes.pdfPath, 'folder');
    $('openCsv').onclick = () => notes && notes.csvPath && api.notes.open(notes.csvPath, 'open');
    $('newMeeting').onclick = () => show('home');

    $('addKey').onclick = async () => {
      const result = await api.settings.addKey($('newKey').value);
      if (!result.ok) return message($('keyMsg'), result.error, 'error');
      $('newKey').value = '';
      message($('keyMsg'), 'Key added.', 'ok');
      renderSettings();
    };
    $('packList').addEventListener('click', async (e) => {
      const install = e.target.closest('[data-pack-install]');
      const remove = e.target.closest('[data-pack-remove]');
      if (install) installPack(install.dataset.packInstall);
      if (remove) {
        await api.languages.remove(remove.dataset.packRemove);
        renderPacks();
      }
    });
    $('keyList').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-remove]');
      if (!btn) return;
      await api.settings.removeKey(Number(btn.dataset.remove));
      renderSettings();
    });
    $('testKeys').onclick = async () => {
      message($('keyMsg'), 'Testing…', '');
      const result = await api.settings.testKeys();
      message($('keyMsg'), result.ok ? 'Keys work.' : result.error, result.ok ? 'ok' : 'error');
    };
    $('optReplies').onchange = async (e) => { settings = await api.settings.update({ suggestReplies: e.target.checked }); };
    $('optPrivacy').onchange = async (e) => { settings = await api.settings.update({ hideFromScreenShare: e.target.checked }); };
    $('optRedact').onchange = async (e) => { settings = await api.settings.update({ redactNotes: e.target.checked }); };

    api.meeting.onState(({ state: next }) => onState(next));
    api.meeting.onLine(renderLine);
    api.meeting.onLineRemove(removeLine);
    api.meeting.onReplyStart(replyStart);
    api.meeting.onReplyDelta(replyDelta);
    api.meeting.onReplyDone(replyDone);
    api.meeting.onNotes(renderNotes);
    api.app.onNotice(notice);
    api.app.onShortcut(({ action }) => {
      if (action === 'ask' && view === 'live') $('askInput').focus();
    });
    api.audio.onStart(({ audioMode, demoStartAt }) => {
      Capture.start(audioMode, demoStartAt);
      if (demo && demoStartAt) scheduleDemoActions(demoStartAt);
    });
    api.audio.onStop(() => Capture.stop());
  }

  // ── Demo recording (only with WHYSLY_DEMO): type the brief, then ask and end on cue ──
  let demo = null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function typeInto(el, text, cps = 38) {
    el.focus();
    el.value = '';
    for (const ch of text) {
      el.value += ch;
      el.dispatchEvent(new Event('input'));
      await sleep(1000 / cps);
    }
  }
  async function runDemoIntro() {
    const launched = Date.now();
    await sleep(1200);
    if (demo.packs && demo.packs.length) {
      show('settings');
      await sleep(900);
      $('packList').previousElementSibling.previousElementSibling.scrollIntoView({ behavior: 'smooth', block: 'start' });
      await sleep(1600);
      for (const id of demo.packs) {
        const row = document.querySelector(`[data-pack-install="${id}"]`);
        if (row) row.focus();
        await sleep(700);
        await installPack(id);
        await sleep(1300);
      }
      await sleep(800);
      show('home');
      await sleep(700);
    }
    await sleep(Math.max(0, launched + (demo.briefAtMs || 0) - Date.now()));
    await typeInto($('brief'), demo.brief);
    $('brief').dispatchEvent(new Event('change'));
    await sleep(Math.max(900, launched + (demo.minIntroMs || 0) - Date.now()));
    $('startBtn').click();
  }
  function scheduleDemoActions(startAt) {
    for (const action of demo.actions) {
      setTimeout(async () => {
        if (action.type === 'ask') {
          await typeInto($('askInput'), action.text, 30);
          await sleep(500);
          ask();
        } else if (action.type === 'end') {
          api.meeting.end();
        } else if (action.type === 'scroll-notes') {
          const body = $('notesBody');
          body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
        }
      }, Math.max(0, startAt + action.at - Date.now()));
    }
  }

  async function init() {
    Icons.hydrate();
    settings = await api.settings.get();
    applyTheme(settings.theme);
    $('targetLanguage').innerHTML = settings.languages.map((l) => `<option${l === settings.targetLanguage ? ' selected' : ''}>${l}</option>`).join('');
    $('brief').value = settings.brief || '';
    requestAnimationFrame(() => autoGrow($('brief')));
    $('audioMode').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === settings.audioMode)));
    bind();
    const current = await api.meeting.state();
    demo = await api.app.demoConfig();
    if (demo && settings.keys.length) {
      show('home');
      setStatus();
      runDemoIntro();
      return;
    }
    if (!settings.keys.length) show('setup');
    else if (current.state === 'live' || current.state === 'paused') {
      show('live');
      onState(current.state);
    } else show('home');
    setStatus();
  }

  init();
})();

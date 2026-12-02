# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Whysly is a Windows desktop meeting assistant (Electron 29, plain JavaScript, no bundler, no framework). It listens to the meeting audio and the microphone as two separate streams, transcribes and translates each utterance with Google Gemini, suggests replies, and writes notes (PDF, Markdown, CSV) when the call ends. `site/` is a separate Next.js landing page deployed to Vercel.

## Commands

Desktop app (repo root):

```bash
npm start                                   # run the app (electron .)
npm test                                    # all tests: node --test test/*.test.js
node --test test/segmenter.test.js          # one test file
node --test --test-name-pattern="spoken" test/redact-and-export.test.js   # one test by name
npm run icons                               # regenerate src/renderer/icons.js
npm run build:win                           # NSIS installer -> dist/Whysly-Setup.exe
```

Tests use Node's built-in runner and cover the pure modules (segmenter, utterance parser, session, notes, redaction). They don't need Electron or an API key; CI runs them on Windows with `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.

Useful environment variables: `GEMINI_API_KEY` (used as an extra key, never written to settings), `WHYSLY_USER_DATA` (alternate userData folder, for a clean profile), `WHYSLY_DEBUG` (log to the console too), `WHYSLY_DEMO` (demo recording mode, see below).

Site (`site/`): `npm run dev`, `npm run build`, `npm run lint`. Type-check with `npx tsc --noEmit -p .`.

Release: pushing a `v*` tag runs `.github/workflows/release.yml`, which tests, builds the installer and publishes it as a GitHub Release. The site's download button points to the latest release's `Whysly-Setup.exe`.

## Architecture

### Processes and the IPC boundary

- `src/main/main.js` is the main process: one always-on-top window (`'screen-saver'` level, acrylic background on Windows 11 22H2+), tray, global shortcuts, and every `ipcMain` handler. It owns the meeting state machine (`idle → live ⇄ paused → writing → idle`).
- `src/preload.js` is the only bridge. It exposes `window.whysly` with namespaced calls (`settings`, `meeting`, `languages`, `notes`, `app`, `audio`). A new renderer capability needs a handler in `main.js` and an entry in `preload.js`.
- The renderer (`src/renderer/`) is sandboxed with a strict CSP: `script-src 'self'; style-src 'self'`. Inline `style="..."` attributes and inline scripts are blocked, so all styling goes in `styles.css` (setting `el.style.x` from JS is fine). `app.js` handles the views (setup, home, live, notes, settings), and some visible strings are set from `app.js`, overriding `index.html`.
- `src/renderer/icons.js` is generated. To add an icon, add its Material Icons name to `NAMES` in `scripts/build-icons.js`, run `npm run icons`, then use `<span data-icon="name">`.

### The live pipeline (who said what)

1. `renderer/audio.js` captures two streams that are never mixed: system loopback is "them", the microphone is "you". Each is converted to 16 kHz mono 16-bit PCM and sent to main with its speaker label. Speaker labels come from which stream the audio arrived on, not from voice recognition.
2. `meeting/pipeline.js` keeps one `Segmenter` per speaker. `meeting/segmenter.js` does energy-based voice activity detection with an adaptive noise floor, hysteresis and pre-roll, and emits one WAV per utterance.
3. Each utterance is one streamed Gemini request. Its system prompt is `ai/prompts.js utterance()`: brief, recent transcript and the installed language packs. The model answers in a line format (`LANG:` / `TEXT:` / `TRANSLATION:` / `REPLY:`), and `meeting/utterance-parser.js` parses it incrementally so the transcript line appears before the reply finishes streaming. Changing that output format means changing the prompt and the parser together, plus `test/utterance-parser.test.js`.
4. `meeting/session.js` stores the lines in speaking order. Results can finish out of order, so the UI inserts them by timestamp. `isEcho()` drops a "you" line that is really the other side leaking from the speakers into the mic.

### Gemini client

`ai/gemini.js` calls the REST API directly with SSE streaming; there is no SDK. Model tiers are in `MODELS` (`live` and `notes`, each an ordered fallback list). A request that is slow to start is hedged: a duplicate is sent and the faster one wins. `ai/key-pool.js` spreads requests round-robin across all of the user's API keys and remembers which key and model pairs are rate-limited, invalid or unavailable until the quota resets (midnight Pacific). Falling back to another model also adds quota, since each model has its own free-tier limit.

### Notes

`main.js endMeeting()` runs `notes.writeNotes()`, where Gemini returns JSON (`prompts.notes()`, parsed by `parseNotes`). If `redactNotes` is on, `meeting/redact.js redactReport()` runs next. Last comes `notes.savePdfAndMarkdown()`: the HTML is rendered to PDF in an offscreen `BrowserWindow`, and the Markdown and a tasks CSV are written to `Documents/Whysly`. Redaction masks emails (including spoken ones, "name at company dot com"), phone numbers, Luhn-valid card numbers and mod-97-valid IBANs. The checksums stop it from masking amounts and dates. The CSV has a BOM and neutralises formula injection. Any new text field in the report must be added to `redactReport`, `toHtml`, `toMarkdown` and, if relevant, `toCsv`.

### Settings and keys

`main/settings.js` stores `<userData>/settings.json`. Gemini keys are encrypted with Electron `safeStorage` (DPAPI on Windows) and only decrypted in memory. A new setting must be added both to the defaults and to the allowed-keys list. The logger only ever receives masked key labels.

### Language packs

`language-packs/*.json` and `index.json` tell the prompt which languages to expect, which script to use, and how to tell close languages apart. Examples are Urdu vs Hindi (by Persian/Arabic vs Sanskrit-origin vocabulary) and Punjabi Shahmukhi vs Gurmukhi. Installing a pack downloads it from `main` on GitHub (`raw.githubusercontent.com`); the copy bundled with the app is only an offline fallback. So a pack change reaches users, and the demo recorder, only after it is pushed to `main`. Bump `version` in the pack and in `index.json` when you change one.

### Demo mode

With `WHYSLY_DEMO=<folder>` (containing `script.json` and audio clips), the app redirects Documents into that folder. It also types the brief, installs packs, plays "your" clips in place of the mic, and triggers ask, end and scroll actions on a timeline (`readDemoConfig` / `markDemoStart` in `main.js`, `runDemoIntro` / `scheduleDemoActions` in `app.js`). The recorder that drives it, the fake call window and the narration live outside the repo. Demo code paths must stay inert when the variable is unset.

## Site (`site/`)

Next.js 16 (App Router, fully static), Tailwind 4 and `react-icons`, in a single page: `src/app/page.tsx`, with styles in `globals.css` and shared constants (download URL, demo video path, FAQ, pack list) in `src/lib/site.ts`. Vercel builds with root directory `site`. `vercel.json` skips a deploy when a commit didn't touch `site/` and sets security headers.

Design direction and the owner's explicit overrides (glow hero background, floating objects) are recorded in `site/DESIGN.md`; read it before changing the look. Product images in `public/shots/` are real crops from the recorded demo (684×1036), and `public/demo/` holds the demo video, poster and thumbnail that the README also links to.

## Product and copy rules

- Never show a version suffix such as "2.0", or Gemini model names, in user-facing text: app UI, README or site. "Google Gemini" as the provider is fine.
- Figures on the site and in the README are either cited (with a source) or measured from the demo or the project. Don't invent statistics, testimonials or compliance claims.
- Copy is short, plain and specific. Don't use em dashes in prose.
- Whysly is hidden from screen share by default (`setContentProtection`, the `hideFromScreenShare` setting). Keep that default.

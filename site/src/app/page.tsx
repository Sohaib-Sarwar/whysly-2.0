import fs from "node:fs";
import path from "node:path";
import Image from "next/image";
import {
  MdAdd,
  MdBolt,
  MdBusinessCenter,
  MdDarkMode,
  MdDescription,
  MdDownload,
  MdForum,
  MdGraphicEq,
  MdGroups,
  MdHistory,
  MdLanguage,
  MdLock,
  MdPublic,
  MdQuestionAnswer,
  MdTaskAlt,
  MdTranslate,
  MdVisibilityOff,
  MdVpnKey,
} from "react-icons/md";
import { FaGithub } from "react-icons/fa6";
import { DEMO_POSTER, DEMO_VIDEO, DOWNLOAD_URL, REPO_URL, faqs, languagePacks } from "@/lib/site";

// 3D objects generated with Higgsfield, cut out to transparent WebP. Purely decorative.
function Floaters({ items }: { items: { src: string; className: string; w: number; h: number }[] }) {
  return (
    <div className="floaters" aria-hidden="true">
      {items.map((item) => (
        <Image key={item.className} className={`floater ${item.className}`} src={item.src} alt="" width={item.w} height={item.h} />
      ))}
    </div>
  );
}

const heroFloaters = [
  { src: "/art/wave.webp", className: "f-wave", w: 639, h: 640 },
  { src: "/art/bubble.webp", className: "f-bubble", w: 640, h: 447 },
  { src: "/art/key.webp", className: "f-key", w: 640, h: 570 },
  { src: "/art/mic.webp", className: "f-mic", w: 513, h: 640 },
];
const closingFloaters = [
  { src: "/art/wave.webp", className: "f-close-wave", w: 639, h: 640 },
  { src: "/art/bubble.webp", className: "f-close-bubble", w: 640, h: 447 },
];

function Wave() {
  return (
    <span className="wave" aria-hidden>
      <span /><span /><span /><span /><span />
    </span>
  );
}

const SHOT = { width: 684, height: 1036 };

// The video is committed to public/demo; until it is, the section says so instead of showing an empty player.
const hasDemo = fs.existsSync(path.join(process.cwd(), "public", DEMO_VIDEO));

export default function Home() {
  return (
    <>
      <header className="nav">
        <div className="wrap nav-inner">
          <a className="brand" href="#top">
            <Image src="/logo.png" alt="" width={30} height={30} priority />
            Whysly
          </a>
          <nav className="nav-links" aria-label="Main">
            <a href="#demo">Demo</a>
            <a href="#features">Features</a>
            <a href="#uses">Use cases</a>
            <a href="#languages">Languages</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <a className="btn btn-primary btn-small" href={DOWNLOAD_URL}>
            <MdDownload aria-hidden />Download
          </a>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <Image className="hero-bg" src="/art/hero-bg.webp" alt="" fill priority sizes="100vw" />
          <Floaters items={heroFloaters} />
          <div className="wrap">
            <span className="live-pill"><Wave />Listening to your meeting</span>
            <h1>Every meeting, documented and understood</h1>
            <p className="lede">
              Whysly works alongside your calls. It records who said what, translates any language as it is spoken,
              suggests what to say when you are put on the spot, and hands you the summary, decisions and action items
              the moment the meeting ends, even the ones you could only half attend.
            </p>
            <div className="hero-ctas">
              <a className="btn btn-primary" href={DOWNLOAD_URL}><MdDownload aria-hidden />Download for Windows</a>
              <a className="btn btn-ghost" href="#demo">Watch the demo</a>
            </div>
            <p className="hero-meta">Free and open source. Windows 10 and 11, with your own Gemini API key.</p>

            <div className="scene" role="img" aria-label="The Whysly window during a call, next to the meeting notes PDF it wrote afterwards">
              <Image className="shot-paper" src="/shots/notes-pdf.png" alt="" width={1191} height={1684} priority />
              <Image className="shot-panel" src="/shots/app-urdu-reply.png" alt="" {...SHOT} priority />
            </div>
            <p className="scene-caption">Captured from the Whysly app: a question asked in Urdu, shown in English with a suggested reply, and the notes PDF written at the end.</p>
          </div>
        </section>

        <section className="works wrap" aria-label="Works with">
          <p>Works next to whatever your call runs on</p>
          <ul>
            <li>Google Meet</li>
            <li>Microsoft Teams</li>
            <li>Zoom</li>
            <li>Slack huddles</li>
            <li>Webex</li>
          </ul>
        </section>

        <section className="section wrap" id="problem" aria-labelledby="problem-title">
          <h2 id="problem-title">Meetings create work. Most of it is lost.</h2>
          <p className="intro">
            Every call ends with decisions to remember, promises to keep and follow-ups to send. Today that depends on whoever
            happened to take notes, in whatever language they happened to understand.
          </p>
          <div className="pains">
            <div>
              <h3>Decisions live in memory</h3>
              <p>A week later nobody agrees on what was decided, who owns the next step, or when it was due.</p>
            </div>
            <div>
              <h3>You can&apos;t be fully present everywhere</h3>
              <p>Back-to-back calls, a meeting that clashes with another, a call you can only half follow: whatever you missed is gone.</p>
            </div>
            <div>
              <h3>Language decides who keeps up</h3>
              <p>When a client or colleague switches to their own language, you lose the thread and they don&apos;t get the answer they needed.</p>
            </div>
            <div>
              <h3>Every hour of meetings costs another hour</h3>
              <p>Writing up notes, digging out who promised what, drafting the follow-up email: it all happens after the call, by hand.</p>
            </div>
          </div>
          <p className="answer-line">Whysly turns every call into a written, searchable record, in your language, while it is happening.</p>
        </section>

        <section className="section wrap" id="demo" aria-labelledby="demo-title">
          <h2 id="demo-title">See a whole meeting in three minutes</h2>
          <p className="intro">A narrated recording of the real app in a client call that switches between English, Urdu and Hindi, from installing languages to the finished notes. Subtitles are on.</p>
          {hasDemo ? (
            <div className="video">
              <video controls preload="metadata" poster={DEMO_POSTER} width={1920} height={1080} playsInline>
                <source src={DEMO_VIDEO} type="video/mp4" />
                Your browser can&apos;t play this video. <a href={DEMO_VIDEO}>Download the demo (MP4)</a>.
              </video>
            </div>
          ) : (
            <p className="video-pending">The narrated demo is being recorded and will appear here shortly.</p>
          )}
        </section>

        <section className="section wrap" id="steps" aria-labelledby="steps-title">
          <h2 id="steps-title">From call to finished notes, without lifting a pen</h2>
          <p className="intro">
            Whysly runs on your own computer, next to the call app you already use. Nobody new joins the meeting and there is nothing
            to set up per call.
          </p>
          <div className="steps">
            <div className="step">
              <h3>Start the meeting</h3>
              <p>Add a one-line brief, then press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>R</kbd>. Whysly hears the meeting and your microphone as two separate streams.</p>
            </div>
            <div className="step">
              <h3>Talk as usual</h3>
              <p>Every line appears labelled They or You, translated if needed. When they ask you something, a suggested reply appears.</p>
            </div>
            <div className="step">
              <h3>End and get the notes</h3>
              <p>Press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>E</kbd> for a PDF and Markdown file: summary, decisions, action items and every question with its answer.</p>
            </div>
          </div>
        </section>

        <section className="section wrap" id="features">
          <h2>Made for the middle of a conversation</h2>
          <p className="intro">Every image here is a capture of the real app from the recorded demo.</p>

          <article className="feature">
            <div>
              <span className="feature-icon"><MdTranslate aria-hidden /></span>
              <h3>Both sides, labelled, in your language</h3>
              <p>The meeting audio and your microphone are captured separately, so each line is marked They or You without guessing from voices. Speech in another language is shown translated, with the original in its own script underneath.</p>
            </div>
            <div className="feature-art art-violet">
              <Image className="panel" src="/shots/app-hindi-reply.png" alt="The live feed with a Hindi question about the budget translated into English and the Devanagari original underneath" {...SHOT} />
            </div>
          </article>

          <article className="feature">
            <div>
              <span className="feature-icon"><MdForum aria-hidden /></span>
              <h3>A reply ready when they ask you something</h3>
              <p>When the other side asks a question, Whysly suggests one sentence you can say, with the facts behind it from the meeting and your brief. Greetings and small talk are left alone, so the card only appears when it helps.</p>
            </div>
            <div className="feature-art art-blue">
              <Image className="panel" src="/shots/app-urdu-reply.png" alt="A suggested reply to an Urdu question: yes, we can target a March launch for version one, with the supporting points from the brief" {...SHOT} />
            </div>
          </article>

          <article className="feature">
            <div>
              <span className="feature-icon"><MdQuestionAnswer aria-hidden /></span>
              <h3>Ask about the meeting while it runs</h3>
              <p>Missed something? Ask &quot;what did they ask me to send, and by when?&quot; and Whysly answers from the transcript, quoting who said it. It can draft the follow-up email too.</p>
            </div>
            <div className="feature-art art-mix">
              <Image className="panel" src="/shots/app-ask.png" alt="An answer in the live feed: they asked you to send the project plan and the cost breakdown by Friday, with the quote" {...SHOT} />
            </div>
          </article>

          <article className="feature">
            <div>
              <span className="feature-icon"><MdTaskAlt aria-hidden /></span>
              <h3>Meeting notes when the call ends</h3>
              <p>End the meeting for a clean PDF and a Markdown file in Documents\Whysly: a summary, decisions, action items with owners and deadlines, every question with the answer you gave, and the translated transcript with the original lines kept underneath.</p>
            </div>
            <div className="feature-art art-violet paper-art">
              <Image src="/shots/notes-pdf.png" alt="Page one of the notes PDF with the meeting facts, summary, decisions, action items table and numbered questions and answers" width={1191} height={1684} />
            </div>
          </article>

          <div className="mini">
            <div>
              <MdLanguage aria-hidden />
              <h4>Language packs</h4>
              <p>Install the languages you expect from Settings. Each pack sets the script and how to tell similar languages apart.</p>
            </div>
            <div>
              <MdGraphicEq aria-hidden />
              <h4>Only real speech is sent</h4>
              <p>Voice activity detection cuts audio into utterances, so silence and background noise never leave your computer.</p>
            </div>
            <div>
              <MdBolt aria-hidden />
              <h4>Fast on a slow day</h4>
              <p>If Gemini is slow to start answering, a second request races the first and the faster one wins.</p>
            </div>
            <div>
              <MdVpnKey aria-hidden />
              <h4>Rotates your API keys</h4>
              <p>Add up to five free keys. Whysly moves on when one reaches its limit, and falls back across three models.</p>
            </div>
            <div>
              <MdVisibilityOff aria-hidden />
              <h4>Private on screen share</h4>
              <p>Like presenter notes: you see Whysly, people watching your shared screen don&apos;t. You can turn this off.</p>
            </div>
            <div>
              <MdDarkMode aria-hidden />
              <h4>Light or dark</h4>
              <p>A compact window that sits beside your call, in the theme that reads best on your screen.</p>
            </div>
          </div>
        </section>

        <section className="section wrap" id="uses" aria-labelledby="uses-title">
          <h2 id="uses-title">One assistant for every kind of meeting</h2>
          <p className="intro">The same live transcript, answers and notes, whatever the call is for.</p>
          <div className="uses">
            <div>
              <MdHistory aria-hidden />
              <h3>Meetings you can&apos;t fully attend</h3>
              <p>Keep the call open, set Whysly to listen to the meeting only, and get on with other work. When it ends, read the summary, the decisions and what was asked of you, with the full transcript behind it.</p>
            </div>
            <div>
              <MdDescription aria-hidden />
              <h3>A record of every meeting</h3>
              <p>Each call becomes a dated PDF and Markdown file with decisions, owners and deadlines, so there is always a written record to go back to.</p>
            </div>
            <div>
              <MdBusinessCenter aria-hidden />
              <h3>Client and sales calls</h3>
              <p>Answer questions with your real numbers from the brief, catch every request, and send the follow-up before the next call starts.</p>
            </div>
            <div>
              <MdPublic aria-hidden />
              <h3>Cross-border teams</h3>
              <p>Everyone speaks the language they think in. You read it in yours, with the original kept for anyone who needs it.</p>
            </div>
            <div>
              <MdGroups aria-hidden />
              <h3>Stand-ups and reviews</h3>
              <p>Action items with owners come out of every meeting automatically, instead of depending on who remembered to write them down.</p>
            </div>
          </div>
        </section>

        <section className="section wrap" id="languages" aria-labelledby="languages-title">
          <div className="lang-grid">
            <div>
              <h2 id="languages-title">Languages, installed from Settings</h2>
              <p className="intro">Press Install next to a language and its pack is downloaded from the GitHub repository; offline, the copy that ships with the app is used. A new language is one small JSON file, added with a pull request.</p>
              <ul className="packs" aria-label="Available language packs">
                {languagePacks.map((pack) => (
                  <li key={pack.name}>
                    <span>{pack.name}</span>
                    <span dir={"rtl" in pack ? "rtl" : undefined}>{pack.native}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="feature-art art-blue">
              <Image className="panel" src="/shots/app-language-packs.png" alt="The Language packs list in Settings with Urdu and Hindi installed and other languages ready to install" width={676} height={1020} />
            </div>
          </div>
        </section>

        <section className="section wrap" id="how" aria-labelledby="how-title">
          <h2 id="how-title">How the AI is used</h2>
          <p className="intro">An Electron app. The interface runs in a sandboxed window; audio processing, prompts and every call to Google Gemini happen in the Node.js main process.</p>
          <figure className="diagram">
            <Image src="/architecture.svg" alt="Architecture: meeting audio and microphone are captured separately, cut into utterances by voice activity detection, sent with a prompt to Google Gemini, and the streamed answer is parsed into transcript, translation and suggested reply. At the end the transcript becomes notes saved as PDF and Markdown." width={1600} height={940} unoptimized />
          </figure>
          <ol className="pipeline">
            <li><h3>Capture</h3><p>System audio and your microphone are recorded as two 16 kHz streams, which is how Whysly knows who is speaking.</p></li>
            <li><h3>Detect speech</h3><p>A voice activity detector with an adaptive noise floor cuts each stream into utterances.</p></li>
            <li><h3>One streamed request</h3><p>Each utterance goes to Gemini with the brief, recent transcript and language packs. The answer arrives as LANG, TEXT, TRANSLATION and REPLY, and the line is shown before the reply is finished.</p></li>
            <li><h3>Stay up</h3><p>Key rotation, fallback across three models, and a duplicate request after 3.5 seconds without a response.</p></li>
            <li><h3>Write the notes</h3><p>The transcript is sent once more and comes back as structured JSON, which is checked and rendered into PDF and Markdown locally.</p></li>
          </ol>
        </section>

        <section className="section wrap" aria-labelledby="numbers-title">
          <h2 id="numbers-title">Measured, not promised</h2>
          <p className="intro">From the recorded demo on a Windows laptop with Gemini&apos;s free tier, and from the project itself.</p>
          <div className="numbers">
            <div><strong>~2s</strong><span>from the last word to the line on screen</span></div>
            <div><strong>13</strong><span>language packs to install</span></div>
            <div><strong>10</strong><span>languages for translations and notes</span></div>
            <div><strong>0</strong><span>bots in your meeting</span></div>
          </div>
        </section>

        <section className="section wrap" id="open-source" aria-labelledby="oss-title">
          <h2 id="oss-title">Free, open source, and yours</h2>
          <p className="intro">Every feature is free with your own Gemini key. The code is MIT licensed, covered by unit tests, and each installer is built from the public source by GitHub Actions.</p>
          <div className="oss">
            <div><MdLock aria-hidden /><h4>No server, no account</h4><p>Audio goes from your computer to Google under your key. Notes stay in Documents\Whysly.</p></div>
            <div><MdVpnKey aria-hidden /><h4>Keys encrypted</h4><p>Stored with Windows data protection and only decrypted in memory when a request is made.</p></div>
            <div><FaGithub aria-hidden /><h4>Read every line</h4><p>Prompts, audio pipeline and notes writer are in one public repository.</p></div>
          </div>
          <div className="hero-ctas left">
            <a className="btn btn-ghost" href={REPO_URL}><FaGithub aria-hidden />Source on GitHub</a>
          </div>
        </section>

        <section className="section wrap" id="faq">
          <h2>Questions</h2>
          <div className="faq">
            {faqs.map((item) => (
              <details key={item.q}>
                <summary>{item.q}<MdAdd aria-hidden /></summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="closing" id="download">
          <Floaters items={closingFloaters} />
          <Image src="/logo.png" alt="" width={72} height={72} />
          <h2>Leave the meeting with the notes already written</h2>
          <p>Free for Windows 10 and 11. You&apos;ll need a free Google Gemini API key.</p>
          <div className="hero-ctas">
            <a className="btn btn-primary" href={DOWNLOAD_URL}><MdDownload aria-hidden />Download for Windows</a>
            <a className="btn btn-ghost" href="https://aistudio.google.com/apikey">Get a Gemini API key</a>
          </div>
          <p className="fine">The installer isn&apos;t code-signed yet, so Windows SmartScreen may warn you the first time: choose More info, then Run anyway.</p>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <span>© 2026 Whysly, by <a href="https://github.com/Sohaib-Sarwar">Sohaib Sarwar</a>. MIT licence. Use it where everyone agrees to be transcribed.</span>
          <nav aria-label="Footer">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href={REPO_URL}>GitHub</a>
          </nav>
        </div>
      </footer>
    </>
  );
}

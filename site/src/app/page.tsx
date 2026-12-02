import fs from "node:fs";
import path from "node:path";
import type { CSSProperties } from "react";
import Image from "next/image";
import {
  MdAdd,
  MdBolt,
  MdBusinessCenter,
  MdDescription,
  MdDownload,
  MdForum,
  MdGraphicEq,
  MdGroups,
  MdHistory,
  MdLanguage,
  MdLock,
  MdMail,
  MdShield,
  MdTableView,
  MdWarningAmber,
  MdPublic,
  MdQuestionAnswer,
  MdTaskAlt,
  MdTranslate,
  MdVisibilityOff,
  MdVpnKey,
} from "react-icons/md";
import { FaGithub } from "react-icons/fa6";
import { PiMicrosoftTeamsLogoFill } from "react-icons/pi";
import { SiDiscord, SiGooglemeet, SiGotomeeting, SiJitsi, SiSlack, SiTelegram, SiWebex, SiWhatsapp, SiZoom } from "react-icons/si";
import LivePipeline from "./live-pipeline";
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
// Which part of a tall app capture to show inside its frame (0% top, 100% bottom)
const focus = (y: string) => ({ "--focus": y }) as CSSProperties;

// The video is committed to public/demo; until it is, the section says so instead of showing an empty player.
const hasDemo = fs.existsSync(path.join(process.cwd(), "public", DEMO_VIDEO));

// Call apps shown in the "works with" strip. Whysly listens to Windows audio, so any app works; these are the common ones.
const callApps = [
  { name: "Google Meet", Icon: SiGooglemeet, color: "#00ac47" },
  { name: "Microsoft Teams", Icon: PiMicrosoftTeamsLogoFill, color: "#7b83eb" },
  { name: "Zoom", Icon: SiZoom, color: "#4a8cff" },
  { name: "Slack huddles", Icon: SiSlack, color: "#e01e5a" },
  { name: "Webex", Icon: SiWebex, color: "#00bceb" },
  { name: "Discord", Icon: SiDiscord, color: "#5865f2" },
  { name: "WhatsApp", Icon: SiWhatsapp, color: "#25d366" },
  { name: "Telegram", Icon: SiTelegram, color: "#26a5e4" },
  { name: "GoTo Meeting", Icon: SiGotomeeting, color: "#f68d2e" },
  { name: "Jitsi Meet", Icon: SiJitsi, color: "#4a9be0" },
];

const features = [
  {
    icon: MdTranslate,
    title: "Both sides. Every language.",
    text: "Every line is labelled They or You and shown in your language, with the original script underneath.",
    art: "art-violet",
    src: "/shots/app-hindi-reply.png",
    y: "72%",
    alt: "The live feed with a Hindi question about the budget translated into English and the Devanagari original underneath",
  },
  {
    icon: MdForum,
    title: "The right answer, before the silence.",
    text: "Asked a question? Whysly gives you one sentence to say, backed by your brief and the meeting so far.",
    art: "art-blue",
    src: "/shots/app-urdu-reply.png",
    y: "70%",
    alt: "A suggested reply to an Urdu question: yes, we can target a March launch for version one, with the supporting points from the brief",
  },
  {
    icon: MdQuestionAnswer,
    title: "Ask the meeting anything.",
    text: "“What did they ask me to send?” Answered from the transcript, with the exact quote.",
    art: "art-mix",
    src: "/shots/app-ask.png",
    y: "52%",
    alt: "An answer in the live feed: they asked you to send the project plan and the cost breakdown by Friday, with the quote",
  },
];

const solves = [
  {
    icon: MdMail,
    who: "Sales and client services",
    title: "Follow-up email, already written",
    text: "Thanks, decisions, who does what by when. Copy it and send it before the client has closed the tab.",
  },
  {
    icon: MdWarningAmber,
    who: "Project delivery and agencies",
    title: "Risks, caught on the call",
    text: "Every blocker or dependency that could slip a date gets its own section, with the reason it was raised.",
  },
  {
    icon: MdShield,
    who: "Finance, healthcare and legal",
    title: "Sensitive data, masked",
    text: "Emails, phone, card and bank numbers are masked before notes are saved. On by default. Notes never leave your PC.",
  },
  {
    icon: MdTableView,
    who: "Operations and PMOs",
    title: "Tasks straight into your tracker",
    text: "Action items as CSV, ready for Jira, Asana, Trello or Excel. Owner and due date included.",
  },
];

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
            <a href="#after">After the call</a>
            <a href="#uses">Use cases</a>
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
            <p className="lede">Live transcript and translation during the call. Summary, decisions and action items the moment it ends.</p>
            <div className="hero-ctas">
              <a className="btn btn-primary" href={DOWNLOAD_URL}><MdDownload aria-hidden />Download for Windows</a>
              <a className="btn btn-ghost" href="#demo">Watch the demo</a>
            </div>
            <p className="hero-meta">Free and open source · Windows 10 and 11</p>

            <div className="scene" role="img" aria-label="The Whysly window during a call, next to the meeting notes PDF it wrote afterwards">
              <Image className="shot-paper" src="/shots/notes-pdf.png" alt="" width={1191} height={1686} priority />
              <Image className="shot-panel" src="/shots/app-urdu-reply.png" alt="" {...SHOT} priority />
            </div>
          </div>
        </section>

        <section className="works" aria-labelledby="works-title">
          <p id="works-title" className="wrap">Works with the call app you already use, and any other that plays sound on Windows</p>
          <div className="marquee">
            <div className="marquee-track">
              {[0, 1].map((copy) => (
                <ul key={copy} className="marquee-list" aria-hidden={copy === 1 ? true : undefined}>
                  {callApps.map(({ name, Icon, color }) => (
                    <li key={name} style={{ "--brand": color } as CSSProperties}>
                      <Icon aria-hidden="true" />
                      {name}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </section>

        <section className="section wrap" id="problem" aria-labelledby="problem-title">
          <h2 id="problem-title" data-reveal>Meetings create work. Most of it is lost.</h2>
          <div className="pains stats" data-reveal="stagger">
            <div><b>55%</b><p>of workers say next steps are unclear when a meeting ends.</p></div>
            <div><b>56%</b><p>find it hard to summarise what a meeting was about.</p></div>
            <div><b>78%</b><p>say meetings stop them getting their own work done.</p></div>
            <div><b>1 switch</b><p>of language, and half the room is lost.</p></div>
          </div>
          <p className="source" data-reveal>
            Sources: <a href="https://www.microsoft.com/en-us/worklab/work-trend-index/will-ai-fix-work">Microsoft Work Trend Index 2023</a> (31,000 workers, 31 markets),{" "}
            <a href="https://fortune.com/2024/03/21/meetings-productivity-ineffective-atlassian-report/">Atlassian State of Teams 2024</a> (5,000 knowledge workers).
          </p>
          <p className="answer-line" data-reveal>Whysly writes it all down. Live, in your language.</p>
        </section>

        <section className="section wrap" id="demo" aria-labelledby="demo-title">
          <h2 id="demo-title" data-reveal>Watch a real meeting</h2>
          <p className="intro" data-reveal>One call, four people: Lahore, Mumbai, Berlin and you. English, Urdu, Hindi and German, start to finished notes.</p>
          {hasDemo ? (
            <figure className="video" data-reveal>
              <video controls preload="metadata" poster={DEMO_POSTER} width={1920} height={1080} playsInline>
                <source src={DEMO_VIDEO} type="video/mp4" />
                Your browser can&apos;t play this video. <a href={DEMO_VIDEO}>Download the demo (MP4)</a>.
              </video>
              <figcaption>
                <span>Recorded live on Windows with Google Gemini. Subtitles included.</span>
                <a href={DEMO_VIDEO} download>Download MP4</a>
              </figcaption>
            </figure>
          ) : (
            <p className="video-pending">The narrated demo is being recorded and will appear here shortly.</p>
          )}
        </section>

        <section className="section wrap" id="steps" aria-labelledby="steps-title">
          <h2 id="steps-title" data-reveal>Start. Talk. Get the notes.</h2>
          <div className="steps" data-reveal="stagger">
            <div className="step">
              <h3>Start</h3>
              <p>Press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>R</kbd>. Whysly hears both sides. No bot joins your call.</p>
            </div>
            <div className="step">
              <h3>Talk</h3>
              <p>Every line appears labelled and translated as it is said.</p>
            </div>
            <div className="step">
              <h3>Get the notes</h3>
              <p>Press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>E</kbd>. Summary, action items, risks and a follow-up email.</p>
            </div>
          </div>
        </section>

        <section className="section wrap" id="features" aria-labelledby="features-title">
          <h2 id="features-title" data-reveal>Built for the moment you&apos;re on the spot</h2>

          {features.map((f) => (
            <article className="feature" key={f.title}>
              <div data-reveal>
                <span className="feature-icon"><f.icon aria-hidden /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
              <div className={`feature-art ${f.art}`} data-reveal="window">
                <Image className="shot" src={f.src} alt={f.alt} {...SHOT} style={focus(f.y)} sizes="(max-width: 820px) 90vw, 420px" />
              </div>
            </article>
          ))}

          <article className="feature">
            <div data-reveal>
              <span className="feature-icon"><MdTaskAlt aria-hidden /></span>
              <h3>Notes, written before you hang up.</h3>
              <p>Summary, decisions, owners, deadlines, risks and every question with its answer. Saved on your computer.</p>
            </div>
            <div className="feature-art art-violet" data-reveal="window">
              <Image className="shot paper" src="/shots/notes-pdf.png" alt="Page one of the notes PDF with the meeting facts, summary, decisions, action items table and numbered questions and answers" width={1191} height={1686} sizes="(max-width: 820px) 90vw, 460px" />
            </div>
          </article>

          <div className="mini" data-reveal="stagger">
            <div><MdGraphicEq aria-hidden /><h4>Only speech leaves</h4><p>Voice detection drops silence and noise.</p></div>
            <div><MdBolt aria-hidden /><h4>Never stalls</h4><p>Five keys, three models, hedged requests.</p></div>
            <div><MdVisibilityOff aria-hidden /><h4>Hidden on screen share</h4><p>You see it. Your audience doesn&apos;t.</p></div>
            <div><MdLanguage aria-hidden /><h4>Ten note languages</h4><p>Get the notes in the language you read best.</p></div>
          </div>
        </section>

        <section className="section wrap" id="after" aria-labelledby="after-title">
          <h2 id="after-title" data-reveal>The work after the call, done.</h2>
          <p className="intro" data-reveal>The hour after a meeting goes on recaps, emails and tickets. Whysly hands you all three.</p>
          <div className="solves" data-reveal="stagger">
            {solves.map((x) => (
              <div key={x.title}>
                <span className="solve-icon"><x.icon aria-hidden /></span>
                <span className="who">{x.who}</span>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section wrap" id="uses" aria-labelledby="uses-title">
          <h2 id="uses-title" data-reveal>Every kind of meeting</h2>
          <div className="uses" data-reveal="stagger">
            <div><MdHistory aria-hidden /><h3>The meeting you can&apos;t attend</h3><p>Leave Whysly listening. Read the summary, the decisions and what was asked of you afterwards.</p></div>
            <div><MdDescription aria-hidden /><h3>A record of every call</h3><p>A dated PDF with owners and deadlines.</p></div>
            <div><MdBusinessCenter aria-hidden /><h3>Client and sales calls</h3><p>Answer with your real numbers. Miss no request.</p></div>
            <div><MdPublic aria-hidden /><h3>Cross-border teams</h3><p>Everyone speaks their language. You read yours.</p></div>
            <div><MdGroups aria-hidden /><h3>Stand-ups and reviews</h3><p>Action items, captured without a note-taker.</p></div>
          </div>
        </section>

        <section className="section wrap" id="languages" aria-labelledby="languages-title">
          <div className="lang-grid">
            <div>
              <h2 id="languages-title" data-reveal>13 languages. One click each.</h2>
              <p className="intro" data-reveal>Install language packs from Settings. Adding a new one is a single pull request.</p>
              <ul className="packs" aria-label="Available language packs" data-reveal="stagger">
                {languagePacks.map((pack) => (
                  <li key={pack.name}>
                    <span>{pack.name}</span>
                    <span dir={"rtl" in pack ? "rtl" : undefined}>{pack.native}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="feature-art art-blue" data-reveal="window">
              <Image className="shot" src="/shots/app-language-packs.png" alt="The Language packs list in Settings with Urdu and Hindi installed and other languages ready to install" width={653} height={1020} style={focus("0%")} sizes="(max-width: 820px) 90vw, 420px" />
            </div>
          </div>
        </section>

        <section className="section wrap" id="how" aria-labelledby="how-title">
          <h2 id="how-title" data-reveal>How the AI works</h2>
          <p className="intro" data-reveal>An Electron app. Audio processing and every Gemini call run in the Node.js main process.</p>
          <div data-reveal>
            <LivePipeline />
          </div>
          <p className="diagram-link">Want the full picture? <a href="/architecture.svg">Open the architecture diagram</a>.</p>
        </section>

        <section className="section wrap" aria-labelledby="numbers-title">
          <h2 id="numbers-title" data-reveal>Measured, not promised</h2>
          <p className="intro" data-reveal>From the recorded demo on a Windows laptop.</p>
          <div className="numbers" data-reveal="stagger">
            <div><strong>~2s</strong><span>from last word to line on screen</span></div>
            <div><strong>13</strong><span>language packs</span></div>
            <div><strong>10</strong><span>languages for notes</span></div>
            <div><strong>0</strong><span>bots in your meeting</span></div>
          </div>
        </section>

        <section className="section wrap" id="open-source" aria-labelledby="oss-title">
          <h2 id="oss-title" data-reveal>Free. Open source. Private.</h2>
          <div className="oss" data-reveal="stagger">
            <div><MdLock aria-hidden /><h4>No server, no account</h4><p>Your computer talks to Google under your key. Nothing else.</p></div>
            <div><MdVpnKey aria-hidden /><h4>Keys encrypted</h4><p>Protected by Windows data protection.</p></div>
            <div><FaGithub aria-hidden /><h4>Built in public</h4><p>MIT licensed, tested, released by GitHub Actions.</p></div>
          </div>
          <div className="hero-ctas left" data-reveal>
            <a className="btn btn-ghost" href={REPO_URL}><FaGithub aria-hidden />Source on GitHub</a>
          </div>
        </section>

        <section className="section wrap" id="faq" aria-labelledby="faq-title">
          <h2 id="faq-title" data-reveal>Questions</h2>
          <div className="faq" data-reveal>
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
          <Image src="/logo.png" alt="" width={72} height={72} data-reveal />
          <h2 data-reveal>Leave every meeting with the notes already written</h2>
          <p data-reveal>Free for Windows 10 and 11.</p>
          <div className="hero-ctas" data-reveal>
            <a className="btn btn-primary" href={DOWNLOAD_URL}><MdDownload aria-hidden />Download for Windows</a>
            <a className="btn btn-ghost" href="https://aistudio.google.com/apikey">Get a free Gemini key</a>
          </div>
          <p className="fine">Not code-signed yet. If SmartScreen warns you, choose More info, then Run anyway.</p>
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

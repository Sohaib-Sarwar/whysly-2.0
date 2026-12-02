"use client";

import { useEffect, useRef, useState } from "react";
import { MdPause, MdPlayArrow } from "react-icons/md";

// A replay of the real pipeline: each utterance from the recorded demo moves through
// capture, voice detection and the request, Gemini streams the answer in Whysly's fixed
// format, and the parser turns it into the live feed. The text is the demo's actual output.

type Turn = {
  who: "They" | "You";
  lang: string;
  code: string;
  text: string;
  original?: string;
  rtl?: boolean;
  reply?: string;
  before?: string[]; // log lines shown before the response (key rotation, hedging)
};

const TURNS: Turn[] = [
  {
    who: "They",
    lang: "Urdu",
    code: "ur",
    original: "بہت اچھا، کیا آپ مارچ تک پہلا ورژن لانچ کر سکتے ہیں؟",
    rtl: true,
    text: "Very good, can you launch the first version by March?",
    reply: "Yes, we can target a March launch for version one.",
  },
  {
    who: "You",
    lang: "English",
    code: "en",
    text: "Yes, March works, as long as we freeze the scope this week.",
    before: ["! 429 RESOURCE_EXHAUSTED on key 1: rotating to key 2"],
  },
  {
    who: "They",
    lang: "Hindi",
    code: "hi",
    original: "और बजट के बारे में क्या? क्या चालिस हजार डॉलर में सब कुछ हो जाएगा?",
    text: "And what about the budget? Will everything be covered in forty thousand dollars?",
    reply: "Yes, $40k covers version one; online payments come in phase two.",
    before: ["! no first token after 3.5 s: hedged request sent, first answer wins"],
  },
];

const NOTES = {
  summary: "Kickoff for the Northwind delivery app: version one launches in March if the scope is frozen this week.",
  decisions: ["Launch the first version by March", "Keep the budget at $40,000", "Defer online payments to phase two"],
  action: { task: "Send the project plan and cost breakdown", owner: "You", due: "Friday" },
  risk: "Launch slips if the scope is not frozen this week",
  email: "Kickoff recap: March launch, plan by Friday",
};

function rawFor(index: number): string {
  if (index === TURNS.length) {
    return [
      "> request · Gemini · JSON mode · full transcript",
      `{"summary": "${NOTES.summary}",`,
      ` "decisions": [${NOTES.decisions.map((d) => `"${d}"`).join(", ")}],`,
      ` "actionItems": [{"task": "${NOTES.action.task}", "owner": "${NOTES.action.owner}", "due": "${NOTES.action.due}"}],`,
      ` "risks": ["${NOTES.risk}"],`,
      ` "followUpEmail": {"subject": "${NOTES.email}", "body": "…"}}`,
      "✓ JSON valid · emails masked · saved PDF, Markdown and tasks CSV to Documents\\Whysly",
    ].join("\n");
  }
  const t = TURNS[index];
  const key = index >= 1 ? 2 : 1;
  return [
    ...(t.before ?? []),
    `> request · Gemini · streaming · key ${key} of 5`,
    `LANG: ${t.code}`,
    `TEXT: ${t.original ?? t.text}`,
    `TRANSLATION: ${t.original ? t.text : "="}`,
    `REPLY: ${t.reply ?? "none"}`,
  ].join("\n");
}

type Phase = "capture" | "vad" | "request" | "stream" | "hold";
const TURN_PHASES: { phase: Phase; ms: number }[] = [
  { phase: "capture", ms: 1300 },
  { phase: "vad", ms: 900 },
  { phase: "request", ms: 900 },
  { phase: "stream", ms: 0 },
  { phase: "hold", ms: 2600 },
];
const NOTES_PHASES: { phase: Phase; ms: number }[] = [
  { phase: "request", ms: 1200 },
  { phase: "stream", ms: 0 },
  { phase: "hold", ms: 4200 },
];

const NODES = [
  { id: "capture", title: "Capture", sub: "Meeting + mic, 16 kHz" },
  { id: "vad", title: "Voice detection", sub: "Cuts utterances" },
  { id: "request", title: "Request", sub: "Audio, brief, packs" },
  { id: "gemini", title: "Gemini", sub: "Streaming (SSE)" },
  { id: "parser", title: "Parser", sub: "LANG · TEXT · REPLY" },
  { id: "output", title: "Live feed", sub: "Shown as it streams" },
] as const;
const NOTES_SUBS: Record<string, string> = {
  capture: "Meeting ended",
  vad: "Not needed",
  request: "Full transcript",
  gemini: "JSON output",
  parser: "Validate JSON",
  output: "PDF + Markdown",
};

const ACTIVE: Record<Phase, string[]> = {
  capture: ["capture"],
  vad: ["vad"],
  request: ["request"],
  stream: ["gemini", "parser", "output"],
  hold: ["output"],
};
// Outgoing connector of these nodes carries data in this phase
const FLOWING: Record<Phase, string[]> = {
  capture: [],
  vad: ["capture"],
  request: ["vad"],
  stream: ["request", "gemini", "parser"],
  hold: [],
};

const CHARS_PER_TICK = 3;
const TICK_MS = 24;

/** The part of a field that has streamed in so far, and whether its line is complete. */
function field(raw: string, shown: number, name: string) {
  const start = raw.indexOf(`\n${name}: `);
  if (start < 0) return { value: "", done: false, started: false };
  const from = start + name.length + 3;
  const end = raw.indexOf("\n", from) === -1 ? raw.length : raw.indexOf("\n", from);
  return { value: raw.slice(from, Math.min(end, shown)), done: shown >= end, started: shown > from };
}

export default function LivePipeline() {
  const root = useRef<HTMLDivElement>(null);
  const [turn, setTurn] = useState(0);
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  const isNotes = turn === TURNS.length;
  const phases = isNotes ? NOTES_PHASES : TURN_PHASES;
  const phase = phases[step].phase;
  const raw = rawFor(turn);
  const running = visible && !paused;

  // Only run while on screen. With reduced motion, start paused on a finished frame.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let first = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(([entry]) => {
      if (first && reduce) {
        setPaused(true);
        setStep(TURN_PHASES.length - 1);
        setShown(rawFor(0).length);
      }
      first = false;
      setVisible(entry.isIntersecting);
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const advance = () => {
      if (step + 1 < phases.length) {
        setStep(step + 1);
        return;
      }
      setTurn((turn + 1) % (TURNS.length + 1));
      setStep(0);
      setShown(0);
    };
    if (phase === "stream") {
      if (shown < raw.length) {
        const id = setTimeout(() => setShown(Math.min(raw.length, shown + CHARS_PER_TICK)), TICK_MS);
        return () => clearTimeout(id);
      }
      const id = setTimeout(advance, 350);
      return () => clearTimeout(id);
    }
    const id = setTimeout(advance, phases[step].ms);
    return () => clearTimeout(id);
  }, [running, phase, step, shown, turn, raw.length, phases]);

  const active = ACTIVE[phase];
  const flowing = FLOWING[phase];
  const current = isNotes ? null : TURNS[turn];
  const streamed = phase === "stream" || phase === "hold";
  const history = TURNS.slice(0, isNotes ? TURNS.length : turn);

  const text = field(raw, shown, "TEXT");
  const translation = field(raw, shown, "TRANSLATION");
  const reply = field(raw, shown, "REPLY");
  const notesProgress = isNotes && streamed ? shown / raw.length : 0;

  const rawLines = streamed ? raw.slice(0, shown).split("\n") : [];

  return (
    <div className="live" ref={root}>
      <div className="live-bar">
        <span className={`live-dot${running ? " on" : ""}`} aria-hidden />
        <strong>Live pipeline</strong>
        <span className="live-note">Replaying real output from the recorded demo</span>
        <button type="button" className="live-toggle" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the pipeline animation" : "Pause the pipeline animation"}>
          {paused ? <MdPlayArrow aria-hidden /> : <MdPause aria-hidden />}
        </button>
      </div>

      <ol className="live-nodes" aria-label="Pipeline stages">
        {NODES.map((n) => (
          <li key={n.id} className={`${active.includes(n.id) ? "on" : ""}${flowing.includes(n.id) ? " flow" : ""}`}>
            <span className="live-node-title">{n.title}</span>
            <span className="live-node-sub">{isNotes ? NOTES_SUBS[n.id] : n.sub}</span>
            {n.id === "capture" && (
              <span className="live-sources">
                {(["They", "You"] as const).map((who) => (
                  <span key={who} className={!isNotes && current?.who === who && phase === "capture" ? "talking" : ""}>
                    <i /><i /><i />{who}
                  </span>
                ))}
              </span>
            )}
            {n.id === "gemini" && (
              <span className="live-chips">
                <span className={!isNotes && turn === 1 && (phase === "request" || phase === "stream") ? "hit" : ""}>Key pool</span>
                <span className={!isNotes && turn === 2 && (phase === "request" || phase === "stream") ? "hit" : ""}>Hedge</span>
              </span>
            )}
          </li>
        ))}
      </ol>

      <div className="live-panels">
        <div className="live-console" aria-label="Raw model output">
          <div className="live-panel-head">Gemini response stream</div>
          <pre aria-live="off">
            {rawLines.map((line, i) => {
              const m = line.match(/^(LANG|TEXT|TRANSLATION|REPLY): ?(.*)$/);
              const kind = line.startsWith(">") ? "req" : line.startsWith("!") ? "warn" : line.startsWith("✓") ? "ok" : "";
              return (
                <span key={i} className={`ln ${kind}`} dir="auto">
                  {m ? (<><b>{m[1]}:</b> {m[2]}</>) : line}
                  {"\n"}
                </span>
              );
            })}
            {phase !== "hold" && <span className="caret" aria-hidden />}
            {!streamed && (
              <span className="ln wait">
                {phase === "capture" ? (isNotes ? "" : `listening · ${current?.who === "You" ? "microphone" : "meeting audio"}`) : phase === "vad" ? "utterance detected · encoding WAV" : isNotes ? "meeting ended · sending the transcript" : "building request · brief + recent transcript + language packs"}
              </span>
            )}
          </pre>
        </div>

        <div className="live-feed" aria-label="What Whysly shows">
          <div className="live-panel-head">{isNotes ? "Meeting notes" : "Whysly live feed"}</div>
          {isNotes ? (
            <div className="live-notes">
              <div className={notesProgress > 0.25 ? "in" : ""}><h5>Summary</h5><p>{NOTES.summary}</p></div>
              <div className={notesProgress > 0.5 ? "in" : ""}><h5>Decisions</h5><ul>{NOTES.decisions.map((d) => <li key={d}>{d}</li>)}</ul></div>
              <div className={notesProgress > 0.75 ? "in" : ""}><h5>Action item</h5><p>{NOTES.action.task} · <b>{NOTES.action.owner}</b> · {NOTES.action.due}</p></div>
              <div className={notesProgress > 0.88 ? "in" : ""}><h5>Risk</h5><p>{NOTES.risk}</p></div>
              <div className={notesProgress > 0.97 ? "in" : ""}><h5>Follow-up email</h5><p>{NOTES.email}</p></div>
            </div>
          ) : (
            <div className="live-lines">
              {history.slice(-1).map((t) => (
                <div className="live-line past" key={t.text}>
                  <span className={`who ${t.who === "You" ? "you" : ""}`}>{t.who}</span>
                  <p>{t.text}</p>
                </div>
              ))}
              {current && streamed && text.done && (
                <div className="live-line">
                  <span className={`who ${current.who === "You" ? "you" : ""}`}>{current.who}</span>
                  {current.original && <span className="lang">{current.lang}</span>}
                  <p>{translation.done && current.original ? translation.value : current.original ? "Translating…" : text.value}</p>
                  {current.original && <p className="orig" dir={current.rtl ? "rtl" : "ltr"}>{current.original}</p>}
                </div>
              )}
              {current?.reply && reply.started && (
                <div className="live-reply">
                  <span>Suggested reply</span>
                  <p>{reply.value}{!reply.done && <span className="caret" aria-hidden />}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

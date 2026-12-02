// Site-wide settings.
export const REPO_URL = "https://github.com/Sohaib-Sarwar/whysly-2.0";

// The newest installer, published by the GitHub Actions release workflow.
export const DOWNLOAD_URL = `${REPO_URL}/releases/latest/download/Whysly-Setup.exe`;

// Narrated demo recorded from the real app (public/demo/).
export const DEMO_VIDEO = "/demo/whysly-demo.mp4";
export const DEMO_POSTER = "/demo/whysly-demo-poster.jpg";

export const languagePacks = [
  { name: "English", native: "Built in" },
  { name: "Urdu", native: "اردو", rtl: true },
  { name: "Hindi", native: "हिन्दी" },
  { name: "Punjabi", native: "ਪੰਜਾਬੀ / پنجابی" },
  { name: "Bengali", native: "বাংলা" },
  { name: "Arabic", native: "العربية", rtl: true },
  { name: "Persian", native: "فارسی", rtl: true },
  { name: "Turkish", native: "Türkçe" },
  { name: "Spanish", native: "Español" },
  { name: "French", native: "Français" },
  { name: "German", native: "Deutsch" },
  { name: "Portuguese", native: "Português" },
  { name: "Chinese (Mandarin)", native: "中文" },
] as const;

export const faqs = [
  {
    q: "Is Whysly free?",
    a: "Yes. Whysly is free and open source under the MIT licence. It uses your own Google Gemini API key, which you can create for free in Google AI Studio; the free tier is enough for normal meetings, and you can add up to five keys.",
  },
  {
    q: "Can it document a meeting I can't fully attend?",
    a: "Yes, as long as the call is open on your computer. Join the call, choose Meeting only so Whysly listens to the other participants, and start it. You can work on something else; when the meeting ends you get the summary, decisions, action items and every question that was asked, with the full transcript. Whysly doesn't join meetings by itself.",
  },
  {
    q: "How does it hear the meeting?",
    a: "It records what your computer plays, which is the other people in Meet, Teams, Zoom or any call app, and, if you choose, your microphone as a separate stream. Nothing joins your call and no bot appears in the participant list.",
  },
  {
    q: "Which languages does it understand?",
    a: "Gemini recognises speech in many languages. Language packs, installed from Settings, make the ones you expect reliable: Urdu, Hindi, Punjabi, Bengali, Arabic, Persian, Turkish, Spanish, French, German, Portuguese and Mandarin, with English built in. Translations and notes can be written in ten languages.",
  },
  {
    q: "How fast is it?",
    a: "In our recorded demo on a Windows laptop, each line appeared about two seconds after the speaker stopped, and the suggested reply followed while it was still being written.",
  },
  {
    q: "Where does my data go?",
    a: "Speech segments go from your computer straight to Google Gemini under your own key. There is no Whysly server and no account. Notes are saved only on your computer, and your API keys are encrypted with Windows data protection.",
  },
  {
    q: "Is it okay to use in my meeting?",
    a: "Ask first. Transcribing people without their consent is illegal in some places. Use Whysly where everyone in the meeting has agreed to it being transcribed.",
  },
] as const;

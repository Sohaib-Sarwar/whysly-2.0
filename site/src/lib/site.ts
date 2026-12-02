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
    a: "Yes. Free and open source under MIT. It runs on your own Google Gemini API key, and the free tier covers normal meetings.",
  },
  {
    q: "Can it document a meeting I can't fully attend?",
    a: "Yes, as long as the call is open on your computer. Choose Meeting only, start it, and read the summary, decisions and action items when it ends.",
  },
  {
    q: "Does a bot join my call?",
    a: "No. Whysly listens to your computer's audio and, if you want, your microphone. Nobody new appears in the meeting.",
  },
  {
    q: "Which languages does it understand?",
    a: "English is built in. Install Urdu, Hindi, Punjabi, Bengali, Arabic, Persian, Turkish, Spanish, French, German, Portuguese or Mandarin from Settings. Notes can be written in ten languages.",
  },
  {
    q: "Where does my data go?",
    a: "From your computer straight to Google under your key. No Whysly server, no account. Notes stay on your computer and keys are encrypted.",
  },
  {
    q: "What happens to card numbers or emails said in a call?",
    a: "They are masked in the saved notes, transcript and follow-up email: emails, phone numbers, card numbers (Luhn-checked) and IBANs. On by default; switch it off in Settings.",
  },
  {
    q: "Is it okay to use in my meeting?",
    a: "Ask first. Recording people without consent is illegal in some places. Use Whysly where everyone has agreed.",
  },
] as const;

// Shared SEO & metadata constants (keep free of browser-only APIs).

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  process.env.APP_URL?.trim() ||
  "https://trysutra.vercel.app";

export const SITE_URL = rawSiteUrl.replace(/\/+$/, "");
export const SITE_NAME = "Sutra";
export const SITE_AUTHOR = "Ajeet Patel";
export const SITE_AUTHOR_URL = "https://ajeetpatel.dev";

export interface PageMetaConfig {
  path: string;
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  noindex?: boolean;
  nofollow?: boolean;
}

export const pages: Record<"home" | "ask" | "scan" | "settings" | "note", PageMetaConfig> = {
  home: {
    path: "/",
    title: "Sutra — Zero-Friction AI Notes for Voice, Scans & Reminders",
    description:
      "Capture thoughts by voice (English, Hindi, Hinglish & 22 Indian languages), camera scan, or quick text. Cleaned, distilled, and auto-filed locally with Sarvam AI—no folders, no login.",
  },
  ask: {
    path: "/ask",
    title: "Ask Your Notes — Sutra",
    description:
      "Query your evergreen ideas, quotes, and episodic history in plain language with streaming Sarvam 105B answers and clickable inline note citations.",
  },
  scan: {
    path: "/scan",
    title: "Scan Notes & Labels — Sutra",
    description:
      "Turn handwritten notebook pages into structured Markdown and distill medicine strips or product labels into 1-line action items with Sarvam Document AI.",
  },
  settings: {
    path: "/settings",
    title: "Settings & Personal Dictionary — Sutra",
    description:
      "Manage your custom voice vocabulary, Brief and capture languages, and local note export.",
    noindex: true,
  },
  note: {
    path: "/notes",
    title: "Note — Sutra",
    description: "Private note stored locally on your device in Sutra.",
    noindex: true,
    nofollow: true,
  },
};

export const SITE_KEYWORDS = [
  "AI note taking app",
  "voice notes PWA",
  "Hinglish voice transcription",
  "Hindi voice notes",
  "Indian language AI notes",
  "Sarvam AI",
  "Sarvam Dictate",
  "handwritten note scanner",
  "medicine label scanner",
  "local-first notes app",
  "zero-friction note taking",
  "smart reminders PWA",
  "no login notes app",
];

export const SITE_FAQS = [
  {
    question: "What is Sutra?",
    answer:
      "Sutra is a mobile-first, local-first Progressive Web App for zero-friction note-taking powered by Sarvam AI. Users capture thoughts by voice, camera scan, or text, and Sutra automatically cleans, distills, tags, and organizes them without folders or manual tagging.",
  },
  {
    question: "Does Sutra require an account or cloud login?",
    answer:
      "No. Sutra has no login wall and no backend database. All notes, voice recordings, and scanned images are stored locally on your device using IndexedDB (Dexie.js).",
  },
  {
    question: "Which languages does Sutra support?",
    answer:
      "Voice capture and document scanning support English and 22 Indian languages (including Hindi and Hinglish code-mixing) via Sarvam Dictate and Document AI. The spoken task Brief supports 11 languages (English, Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Odia, Punjabi) plus Hinglish via Sarvam Bulbul.",
  },
  {
    question: "How does Sutra's 3-tier memory lifecycle work?",
    answer:
      "Sarvam Prism auto-files every note into one of three tiers: ephemeral (chores and errands that auto-purge 24 hours after completion and stay excluded from search), episodic (events and logged history that move out of the inbox after 48 hours and stay searchable), and evergreen (ideas, quotes, and technical notes kept permanently and weighted highest in Ask Your Notes).",
  },
  {
    question: "Can Sutra send reminders when the app is closed?",
    answer:
      "Yes. Sutra extracts dates and times from English, Hindi, or Hinglish reminders automatically. Installed PWAs can schedule closed-app Web Push alerts via Upstash QStash, and every reminder also includes 1-tap Google Calendar and .ics export as a reliable fallback.",
  },
];

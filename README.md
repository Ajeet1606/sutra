# Sutra — Zero-Friction AI Note-Taking PWA

A mobile-first, local-first Progressive Web App for ultra-fast note capture powered by **Sarvam AI**. Speak naturally in English, Hindi, or Hinglish, snap a photo of handwritten notes or product labels, or type a quick thought—Sutra cleans, distills, extracts reminders, and auto-files everything locally with zero folders, zero manual tagging, and zero login wall.

<p align="center">
  <img src="./public/home_screen.png" alt="Sutra home screen" width="420" />
</p>

---

## Key Features

### Effortless Multi-Modal Capture
- **Voice Capture (`Sarvam Dictate` → `Sarvam 105B`)** — Tap the mic button (or hold `Space` on desktop) to speak in English, Hindi, or Hinglish with true `language_code: "auto"` detection (completely independent of the Brief language).
  - `dictate-v1` transcribes verbatim with custom vocabulary (up to 1,000 terms) and code-mix support.
  - `sarvam-105b` (`reasoning_effort: "none"`) then strips fillers/rambling, resolves self-corrections, preserves names/dates/times/script, and extracts a crisp title + clean Markdown bullets—while keeping `rawTranscript` verbatim.
  - Includes a real-time Web Audio API waveform visualizer, cross-browser MIME detection (`audio/webm;codecs=opus` on Chrome/Android, `audio/mp4` on Safari/iOS), Screen Wake Lock support, and **30s / 10 MB client-side Dictate guardrails** (live `00:18 / 00:30` counter, progress bar, 5s terracotta warning, and auto-stop).
- **Smart Camera & Document Scan (`Sarvam Document AI` + `Sarvam 105B`)** — Clicking the camera button opens a source chooser offering both **Open Camera** (live webcam/rear-camera viewfinder via `getUserMedia`) and **Select Existing File** (Finder/Gallery).
  - **Book pages, checklists & handwritten notes** keep their faithful structured Markdown.
  - **Dense labels, medicine strips & receipts** are automatically distilled into a crisp **1-line Action Item** (e.g., `Uprise-D3 60 K`) with 1-tap intent chips: **`Buy / Refill`** (`ephemeral`), **`Take Today`** (`ephemeral`), and **`Log History`** (`episodic`).
  - Full OCR and key facts (dosage, strength, expiry) stay tucked inside a collapsed **`Show extracted details`** drawer—keeping the feed spotless while remaining searchable in **Ask Your Notes**.
- **Quick Type Composer & Desktop Shortcuts** — Capture raw text from the floating dock or press **`⌘K` (Mac) / `Ctrl+K` (Windows/Linux)** to toggle Quick Type, **`⌘Enter` / `Ctrl+Enter`** to save, **`Hold Space`** to speak (release to stop & auto-file, or quick-tap to toggle), and **`Escape`** to dismiss.

### Smart Reminders (Zero-Backend Calendar Handoff)
- **Automatic Date & Time Extraction** — `Sarvam Prism` flags `hasReminder` on voice and text captures (e.g., *"Remind me to take medicine on 1st of Jan"* or *"kal subah 9 baje"*), then `Sarvam 105B` resolves the exact local datetime & timezone offset (defaulting to 9:00 AM if only a date is spoken).
- **1-Tap Calendar Pill (`ReminderPill`)** — Displays a subtle `🔔 JAN 1 · 9:00 AM` pill on cards and Note Detail (plus **`Add Reminder`** on any note). Edit date/time inline, then open a pre-filled **Google Calendar** event or download a **`VALARM` `.ics` file** for **Apple Calendar / Outlook** so your calendar app delivers notifications even when Sutra is closed.

### 3-Tier Memory Lifecycle (Local-First via Dexie.js / IndexedDB)
Every note is stored privately on your device (including audio blobs and scanned image thumbnails)—no backend database or authentication required:

| Tier | Examples | Lifecycle Rule |
| --- | --- | --- |
| **`ephemeral`** | Chores, errands, medicine reminders | Checking off sets a 24-hour grace period (`deleteAt`), hides it from the inbox, and permanently purges it on app startup once expired. Strictly excluded from `/api/ask`. |
| **`episodic`** | Trips, meetings, logged history | Drops out of the active Inbox after 48 hours; stays permanently searchable in **History** and **Ask Your Notes** (including extracted scan details). |
| **`evergreen`** | Ideas, book quotes, technical notes | Permanently active in the Inbox and weighted highest in **Ask Your Notes**. |

A lightweight client-side **Garbage Collector** runs on app mount to purge expired `ephemeral` tasks and surface overdue unchecked tasks with 1-tap **`Done (Clear)`** / **`Push to Today`** actions.

### Intelligent Recall, Audio Brief & Transparency
- **Ask Your Notes (`Sarvam 105B`)** — Streaming Q&A across `evergreen` and `episodic` notes (including extracted details from logged scans and today's date in the prompt), with clickable inline `[Note · ...]` citations, quick prompt chips (`Recap recent events`, `Key ideas & quotes`, `What did I scan?`), and voice queries (with the same 30s guardrail).
- **Time-Aware Spoken Brief (`Sarvam Bulbul` TTS)** — Dynamically switches between **Morning**, **Afternoon**, **Evening**, and **Tonight's Brief** based on the user's local clock, with a **1-tap `EN` · `हि` · `Hinglish` switcher** right on the banner (independent from voice input language) and a smooth 60fps progress bar.
- **Note Detail Polish** — Inline title & Markdown body editing (`⌘Enter` / `Ctrl+Enter` to save), Clean vs. Raw Transcript toggle (voice notes), collapsed **`Show extracted details`** drawer (scans), collapsed **`AI trace`** drawer showing what each Sarvam model decided (vocab fixes, refinement word reduction, Prism confidence scores), 60fps `requestAnimationFrame` audio scrubber, and custom in-app confirmation modals (`ConfirmModal`) for Delete Note and Clear Local Data.
- **Personal Dictionary & Data Portability** — Persist custom vocabulary terms (up to 1,000) in `localStorage`, export all notes to Markdown (`.md`), or clear local data anytime.
- **1-Click Demo Mode** — Includes a real Bulbul-generated Hinglish voice clip (`public/demo/hinglish-sample.wav`) that runs through the full `/api/dictate → /api/classify` pipeline without microphone permissions.

### Design, PWA & Analytics
- Minimalist editorial light theme: `#FAF8F5` warm cream canvas, `#FFFFFF` cards with `1px solid #E8E4DC` borders, `#141413` ink-black actions, `#D9381E` terracotta recording/destructive state, zero drop shadows.
- Responsive mobile-first (`390×844`) layout centered in a `680px` single-column feed on desktop.
- Installable PWA (`public/manifest.json` with separate `any` and `maskable` icons + `public/sw.js` skipping `/api/*`, `/_vercel/*`, and HMR).
- **Vercel Analytics** (`@vercel/analytics/next`) wired in the root layout.

---

## Sarvam AI Models & API Routes

All Sarvam AI calls run server-side inside Next.js Route Handlers using `process.env.SARVAM_API_KEY` (never exposed to the client).

| Route | Sarvam Endpoint / Model | Purpose |
| --- | --- | --- |
| `POST /api/dictate` | `POST /v2/dictate` (`dictate-v1`) + `sarvam-105b` | Transcribes audio (`language_code: "auto"`, `codemix`, custom vocab) and refines fillers/rambling into a crisp title + clean Markdown |
| `POST /api/scan` | `POST /doc-ai/v1/job/parse` | Async Document AI OCR → structured Markdown |
| `POST /api/distill` | `POST /v2/chat/completions` (`sarvam-105b`) | Distills noisy label/medicine OCR into 1-line items + concise details (`reasoning_effort: "none"`) |
| `POST /api/classify` | `POST /v2/systemone` (`sarvam-prism`) | Returns `category`, `memoryTier`, `isActionable`, `urgency` (`1–5`), and `hasReminder`. Confidence `< 0.85` defaults to `episodic` with `needsReview: true` |
| `POST /api/reminder` | `POST /v2/chat/completions` (`sarvam-105b`) | Parses English/Hindi/Hinglish relative dates & times into ISO-8601 reminders (`reasoning_effort: "none"`) |
| `POST /api/ask` | `POST /v2/chat/completions` (`sarvam-105b`) | Streaming RAG chat over `evergreen` + `episodic` notes with inline citations (`reasoning_effort: "none"`) |
| `POST /api/brief` | `POST /text-to-speech` (`bulbul:v3`) | Generates playable time-aware WAV briefs in English, Hindi, or Hinglish |
| `GET /api/status` | Server env check | Returns `{ configured: boolean }` so the UI shows a setup banner if `SARVAM_API_KEY` is unset |

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS + `lucide-react` + Google Fonts (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`)
- **Local Storage:** IndexedDB via **Dexie.js** (`dexie` + `dexie-react-hooks`) + `localStorage` for preferences
- **AI Backend:** Sarvam AI REST APIs via Next.js Route Handlers
- **Analytics:** `@vercel/analytics`
- **Package Manager:** `pnpm`

---

## Screens

| Route | Screen |
| --- | --- |
| `/` | Main Capture & Inbox (Time-aware Brief with `EN`/`हि`/`Hinglish` switcher, Overdue GC prompt, Filter chips, Floating Capture Dock, Voice Recording sheet with 30s limit, Camera source modal) |
| `/scan` | Scan Preview (Clean Note / Extracted Markdown / Original Photo tabs, 1-tap intent chips, collapsed details drawer, auto-filing footer) |
| `/notes/[id]` | Note Detail (Inline title/body editing, Clean vs. Raw Transcript toggle, extracted details drawer, collapsed AI Trace drawer, 60fps audio scrubber, Reminder pill, category/tier controls, custom Delete modal) |
| `/ask` | Ask Your Notes (Streaming Sarvam 105B answers, clickable inline citations, long-term memory quick prompts, 30s voice query) |
| `/settings` | Settings & Personal Dictionary (Custom vocabulary chips, capture preferences, 1-click demo voice note, export `.md`, custom Clear Local Data modal) |

---

## Setup Guide

### Prerequisites
- Node.js `18.18+` (recommended `20+` or `22+`)
- `pnpm` (`npm install -g pnpm`)
- A **Sarvam AI API key** from [dashboard.sarvam.ai](https://dashboard.sarvam.ai/)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
```
Open `.env.local` and set your key:
```env
SARVAM_API_KEY=your_sarvam_api_key_here
```
> Keep this server-side only (never prefix with `NEXT_PUBLIC_`).

### 3. Run the Development Server
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000). The inbox starts clean with zero seed data—tap the mic button, hold `Space`, press `⌘K`/`Ctrl+K`, scan a photo, or click **Try Sample Hinglish Voice Note**.

### 4. (Optional) Regenerate Hinglish Demo Audio
`public/demo/hinglish-sample.wav` already includes a Bulbul-generated Hinglish sample clip. To regenerate it with a different script or speaker:
```bash
SARVAM_API_KEY=your_key pnpm generate:demo-audio
```

### 5. Build & Run for Production
```bash
pnpm typecheck
pnpm build
pnpm start
```

> **Note:** Don't run `pnpm build` while `pnpm dev` is running in another terminal—they share `.next/`. Stop the dev server first, or recover with `rm -rf .next && pnpm dev`.

---

## Installing as a PWA

- **iOS (Safari):** Open the deployed HTTPS URL → **Share** → **Add to Home Screen**.
- **Android (Chrome):** Open the deployed HTTPS URL → menu → **Install app** / **Add to Home Screen**.
- **Desktop (Chrome/Edge):** Click the install icon in the address bar.

*(Microphone, camera access, and PWA installability require `http://localhost` or `https://` — LAN HTTP URLs like `http://192.168.x.x:3000` are blocked by Chrome.)*

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── ask/route.ts         # Sarvam 105B streaming Q&A
│   │   ├── brief/route.ts       # Sarvam Bulbul time-aware TTS (EN/HI/Hinglish)
│   │   ├── classify/route.ts    # Sarvam Prism auto-filing + hasReminder
│   │   ├── dictate/route.ts     # Sarvam Dictate + 105B refinement
│   │   ├── distill/route.ts     # Sarvam 105B label/photo distillation
│   │   ├── reminder/route.ts    # Sarvam 105B date/time extraction
│   │   ├── scan/route.ts        # Sarvam Document AI OCR
│   │   └── status/route.ts      # API key configuration check
│   ├── ask/page.tsx             # Ask Your Notes screen
│   ├── notes/[id]/page.tsx      # Note Detail screen
│   ├── scan/page.tsx            # Scan Preview screen
│   ├── settings/page.tsx        # Settings & Personal Dictionary
│   ├── globals.css
│   └── layout.tsx               # Metadata, fonts, SW & Vercel Analytics
├── components/
│   ├── AiTraceDrawer.tsx        # Collapsed multi-model decision trace
│   ├── ApiKeyBanner.tsx
│   ├── CameraCaptureModal.tsx   # Live webcam + file picker chooser
│   ├── ConfirmModal.tsx         # Custom Sutra confirmation dialog
│   ├── MarkdownContent.tsx
│   ├── MorningBriefBanner.tsx   # Time-aware brief + EN/HI/Hinglish toggle
│   ├── NoteCard.tsx
│   ├── ReminderPill.tsx         # Google Calendar & .ics reminder sheet
│   ├── ServiceWorkerRegistrar.tsx
│   └── VoiceRecordingSheet.tsx  # Waveform sheet + 30s Dictate limit bar
├── hooks/
│   └── useAudioRecorder.ts      # Cross-browser MediaRecorder + Wake Lock + 30s cap
├── lib/
│   ├── calendar.ts              # Google Calendar URL & RFC 5545 .ics export
│   ├── db.ts                    # Dexie schema & 3-tier GC
│   ├── format.ts                # Formatting & time-aware brief helper
│   ├── pendingScan.ts           # Strict-Mode-safe file handoff
│   ├── pipeline.ts              # Client capture pipelines + 30s/10MB guards
│   ├── sarvam.ts                # Server-side Sarvam helpers
│   └── settings.ts              # localStorage persistence (decoupled Brief/Voice)
├── types/
│   └── note.ts
└── css.d.ts                     # CSS side-effect import type declaration
```

---

## Troubleshooting

- **Banner says `SARVAM_API_KEY NOT SET`:** Confirm `.env.local` exists at the project root with `SARVAM_API_KEY=...` and restart `pnpm dev`.
- **Chrome says "This app can't be installed":** Use `http://localhost` or an HTTPS deployment (like Vercel). Check **DevTools → Application → Manifest** for any blocked requests.
- **Camera permission denied on macOS:** Check **System Settings → Privacy & Security → Camera** and allow your browser, or choose **Select Existing File**.
- **HEIC image preview unavailable in Chrome:** Chrome on macOS doesn't natively preview `.heic` files in `<img>` (OCR still runs cleanly). Use JPG/PNG or capture live with the camera.
- **Clearing old test notes:** Use **Settings → Clear Local Data** if you previously loaded older notes into your browser's IndexedDB.

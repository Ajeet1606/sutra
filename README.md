# Sutra — Zero-Friction AI Note-Taking PWA

A mobile-first, local-first Progressive Web App for ultra-fast note capture powered by **Sarvam AI**. Speak naturally in English, Hindi, or Hinglish, snap a photo of handwritten notes or product labels, or type a quick thought—Sutra cleans, distills, and auto-files everything locally with zero folders, zero manual tagging, and zero login wall.

<p align="center">
  <img src="./public/home_screen.png" alt="Sutra home screen" width="420" />
</p>

---

## Key Features

### Effortless Multi-Modal Capture
- **Voice Capture (`Sarvam Dictate`)** — Tap/hold the mic button to record in English, Hindi, or Hinglish. Removes filler words, resolves mid-sentence self-corrections, respects your custom dictionary (up to 1,000 terms), and formats clean Markdown bullets. Includes a real-time Web Audio API waveform visualizer, cross-browser MIME detection (`audio/webm;codecs=opus` on Chrome/Android, `audio/mp4` on Safari/iOS), and Screen Wake Lock support.
- **Smart Camera & Document Scan (`Sarvam Document AI` + `Sarvam 105B`)** — Clicking the camera button opens a source chooser offering both **Open Camera** (live webcam/rear-camera viewfinder via `getUserMedia`) and **Select Existing File** (Finder/Gallery).
  - **Book pages, checklists & handwritten notes** keep their faithful structured Markdown.
  - **Dense labels, medicine strips & receipts** are automatically distilled into a crisp **1-line Action Item** (e.g., `Uprise-D3 60 K`) with 1-tap intent chips: **`Buy / Refill`** (`ephemeral`), **`Take Today`** (`ephemeral`), and **`Log History`** (`episodic`).
  - Full OCR and key facts (dosage, strength, expiry) stay tucked inside a collapsed **`Show extracted details`** drawer—keeping the feed spotless while remaining searchable in **Ask Your Notes**.
- **Quick Type Composer** — Capture raw text straight from the floating dock with automatic Prism classification.

### 3-Tier Memory Lifecycle (Local-First via Dexie.js / IndexedDB)
Every note is stored privately on your device (including audio blobs and scanned image thumbnails)—no backend database or authentication required:

| Tier | Examples | Lifecycle Rule |
| --- | --- | --- |
| **`ephemeral`** | Chores, errands, medicine reminders | Checking off sets a 24-hour grace period (`deleteAt`), hides it from the inbox, and permanently purges it on app startup once expired. Excluded from `/api/ask` search context. |
| **`episodic`** | Trips, meetings, logged history | Drops out of the active Inbox after 48 hours; stays permanently searchable in **History** and **Ask Your Notes** (including extracted scan details). |
| **`evergreen`** | Ideas, book quotes, technical notes | Permanently active in the Inbox and weighted highest in **Ask Your Notes**. |

A lightweight client-side **Garbage Collector** runs on app mount to purge expired `ephemeral` tasks and surface overdue unchecked tasks with 1-tap **`Done (Clear)`** / **`Push to Today`** actions.

### Intelligent Recall & Audio Brief
- **Ask Your Notes (`Sarvam 105B`)** — Streaming Q&A across your `evergreen` and `episodic` notes (including extracted details from logged scans), with clickable inline `[Note · ...]` citations, quick prompt chips, and voice queries.
- **Morning Brief (`Sarvam Bulbul` TTS)** — Generates a crisp 20–40 second spoken summary of your top 3 urgent active tasks with a smooth 60fps progress bar.
- **Clean vs. Raw Toggle & 60fps Playback** — On Note Detail, voice notes toggle between cleaned Markdown and the verbatim raw transcript, with a smooth `requestAnimationFrame` audio scrubber and `MediaRecorder` duration fallback.
- **Personal Dictionary & Data Portability** — Persist custom vocabulary terms (up to 1,000) in `localStorage`, export all notes to Markdown (`.md`), or clear local data anytime.
- **1-Click Demo Mode** — Try the full `/api/dictate` → `/api/classify` flow without microphone permissions using the bundled sample audio clip.

### Design & PWA
- Minimalist high-contrast light editorial theme: `#FAF8F5` warm cream canvas, `#FFFFFF` cards with `1px solid #E8E4DC` borders, `#141413` ink-black actions, `#D9381E` terracotta recording state, zero drop shadows.
- Responsive mobile-first (`390×844`) layout centered in a `680px` single-column reading feed on desktop.
- Installable PWA (`public/manifest.json` + `public/sw.js` service worker).

---

## Sarvam AI Models & API Routes

All Sarvam AI calls run server-side inside Next.js Route Handlers using `process.env.SARVAM_API_KEY` (never exposed to the client).

| Route | Sarvam Endpoint / Model | Purpose |
| --- | --- | --- |
| `POST /api/dictate` | `POST /v2/dictate` (`dictate-v1`) | Voice-to-clean-text (`mode: "codemix"`, `style.rules`, `vocabulary`) |
| `POST /api/scan` | `POST /doc-ai/v1/job/parse` | Async Document AI OCR → structured Markdown |
| `POST /api/distill` | `POST /v2/chat/completions` (`sarvam-105b`) | Distills noisy label/medicine OCR into 1-line items + concise details (`reasoning_effort: "none"`) |
| `POST /api/classify` | `POST /v2/systemone` (`sarvam-prism`) | Returns `category`, `memoryTier`, `isActionable`, and `urgency` (`1–5`). Confidence `< 0.85` safely defaults to `episodic` with `needsReview: true` |
| `POST /api/ask` | `POST /v2/chat/completions` (`sarvam-105b`) | Streaming RAG chat over `evergreen` + `episodic` notes with inline citations (`reasoning_effort: "none"`) |
| `POST /api/brief` | `POST /text-to-speech` (`bulbul:v3`) | Generates playable Morning Brief WAV audio |
| `GET /api/status` | Server env check | Returns `{ configured: boolean }` so the UI shows a setup banner if `SARVAM_API_KEY` is unset |

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS + `lucide-react` + Google Fonts (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`)
- **Local Storage:** IndexedDB via **Dexie.js** (`dexie` + `dexie-react-hooks`) + `localStorage` for preferences
- **AI Backend:** Sarvam AI REST APIs via Next.js Route Handlers
- **Package Manager:** `pnpm`

---

## Screens

| Route | Screen |
| --- | --- |
| `/` | Main Capture & Inbox (Morning Brief, Overdue GC prompt, Filter chips, Floating Capture Dock, Voice Recording sheet, Camera source modal) |
| `/scan` | Scan Preview (Clean Note / Extracted Markdown / Original Photo tabs, 1-tap intent chips, collapsed details drawer, auto-filing footer) |
| `/notes/[id]` | Note Detail (Clean vs. Raw Transcript toggle, extracted details drawer for scans, 60fps audio scrubber, editable checklists, category & memory tier controls) |
| `/ask` | Ask Your Notes (streaming Sarvam 105B answers, clickable inline citations, quick prompts, voice query) |
| `/settings` | Settings & Personal Dictionary (custom vocabulary chips, capture preferences, 1-click demo voice note, export `.md`, clear local data) |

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
Open [http://localhost:3000](http://localhost:3000). The inbox starts clean with zero seed data—capture a voice note, scan a photo, type a quick note, or click **Try Sample Hinglish Voice Note**.

### 4. (Optional) Generate Real Hinglish Demo Audio
The bundled `public/demo/hinglish-sample.wav` is a lightweight placeholder chime so the repo stays small. Once your API key is configured, replace it with real Hinglish speech generated by Sarvam Bulbul TTS:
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

*(Microphone and camera access via `getUserMedia` require `localhost` or `https://`.)*

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── ask/route.ts         # Sarvam 105B streaming Q&A
│   │   ├── brief/route.ts       # Sarvam Bulbul Morning Brief TTS
│   │   ├── classify/route.ts    # Sarvam Prism auto-filing
│   │   ├── dictate/route.ts     # Sarvam Dictate voice cleanup
│   │   ├── distill/route.ts     # Sarvam 105B label/photo distillation
│   │   ├── scan/route.ts        # Sarvam Document AI OCR
│   │   └── status/route.ts      # API key configuration check
│   ├── ask/page.tsx             # Ask Your Notes screen
│   ├── notes/[id]/page.tsx      # Note Detail screen
│   ├── scan/page.tsx            # Scan Preview screen
│   ├── settings/page.tsx        # Settings & Personal Dictionary
│   ├── layout.tsx               # Metadata, fonts & SW registration
│   └── page.tsx                 # Main Capture & Inbox
├── components/
│   ├── ApiKeyBanner.tsx
│   ├── CameraCaptureModal.tsx   # Live webcam + file picker chooser
│   ├── MarkdownContent.tsx
│   ├── MorningBriefBanner.tsx   # Bulbul TTS banner + 60fps bar
│   ├── NoteCard.tsx
│   ├── ServiceWorkerRegistrar.tsx
│   └── VoiceRecordingSheet.tsx  # Waveform recording bottom sheet
├── hooks/
│   └── useAudioRecorder.ts      # Cross-browser MediaRecorder + Wake Lock
├── lib/
│   ├── db.ts                    # Dexie schema & 3-tier GC
│   ├── format.ts
│   ├── pendingScan.ts           # Strict-Mode-safe file handoff
│   ├── pipeline.ts              # Client pipeline helpers
│   ├── sarvam.ts                # Server-side Sarvam helpers
│   └── settings.ts              # localStorage persistence
└── types/
    └── note.ts
```

---

## Troubleshooting

- **Banner says `SARVAM_API_KEY NOT SET`:** Confirm `.env.local` exists at the project root with `SARVAM_API_KEY=...` and restart `pnpm dev`.
- **Camera permission denied on macOS:** Check **System Settings → Privacy & Security → Camera** and allow your browser, or choose **Select Existing File**.
- **HEIC image preview unavailable in Chrome:** Chrome on macOS doesn't natively preview `.heic` files in `<img>` (OCR still runs cleanly). Use JPG/PNG or capture live with the camera.
- **Clearing old test notes:** Use **Settings → Clear Local Data** if you previously loaded older notes into your browser's IndexedDB.

# Sutra — Zero-Friction AI Note-Taking PWA

A mobile-first, local-first Progressive Web App for ultra-fast note capture powered by **Sarvam AI**. Speak in English, Hindi, or Hinglish, snap photos of handwritten notes or product labels, or type raw thoughts—Sutra cleans, distills, extracts reminders, and auto-files everything locally with zero folders and zero login wall.

<p align="center">
  <img src="./public/home_screen.png" alt="Sutra home screen" width="420" />
</p>

---

## Core Features

- **Voice Capture (`Dictate` → `Sarvam 105B`)** — Tap to record (or hold `Space` on desktop) in English, Hindi, or any of 22 Indian languages with auto-detection, custom dictionary support (up to 1,000 terms), and filler removal into crisp titles and Markdown bullets. Keeps the verbatim transcript for side-by-side comparison.
- **Smart Scan & Label Distillation (`Document AI` + `Sarvam 105B`)** — Capture live from the camera or upload an image. Book pages and checklists keep structured Markdown, while dense product/medicine labels distill into a 1-line action item with 1-tap intent chips (`Buy / Refill`, `Take Today`, `Log History`) and full OCR tucked into a collapsible drawer.
- **3-Tier Memory Lifecycle (Local-First)** — Powered by **Dexie.js / IndexedDB** with no backend database or authentication:
  - **`ephemeral`** — Chores & reminders; auto-purges 24 hours after completion and stays excluded from Ask Your Notes.
  - **`episodic`** — Events & logged history; leaves the active Inbox after 48 hours, stays searchable in **History** and **Ask Your Notes**.
  - **`evergreen`** — Ideas, quotes & technical notes; permanently active and weighted highest in search.
- **Smart Reminders (`Prism` + `Sarvam 105B`)** — Automatically detects dates/times in English, Hindi, or Hinglish voice/text notes and offers 1-tap **Google Calendar** and **`.ics`** (Apple/Outlook) export so calendar apps handle reliable notifications.
- **Ask Your Notes (`Sarvam 105B`)** — Streaming Q&A across `evergreen` and `episodic` notes with clickable inline citations and voice queries.
- **Time-Aware Spoken Brief (`Bulbul TTS`)** — Plays a concise summary of your active tasks across **11 Indian languages + Hinglish** (configured in Settings), adapting greetings to the local time of day.
- **AI Transparency & Editing** — Inline note editing, editable category/memory tier/urgency, individual bullet checklists, and a collapsed **AI trace** timeline showing each Sarvam model step.
- **PWA & Quick Capture** — Installable on Android, iOS, and desktop with long-press shortcuts and `/?capture=voice|scan|type` deep links (works with iOS Shortcuts, Action Button, and Lock Screen). Includes a **1-click Hinglish demo note** and Markdown export.

---

## Sarvam AI Models & API Routes

All Sarvam AI calls run server-side using `process.env.SARVAM_API_KEY`.

| Route | Model / Endpoint | Purpose |
| --- | --- | --- |
| `POST /api/dictate` | `dictate-v1` + `sarvam-105b` | Transcribes audio (`auto`, `codemix`, custom vocab) and refines into clean notes |
| `POST /api/scan` | Document AI (`parse`) | Extracts text and layout from photos into Markdown |
| `POST /api/distill` | `sarvam-105b` | Distills dense label/medicine OCR into 1-line items + concise details |
| `POST /api/classify` | `sarvam-prism` | Auto-files category, memory tier, actionability, urgency (`1–5`), and reminder intent |
| `POST /api/reminder` | `sarvam-105b` | Extracts structured local dates/times from spoken/typed reminders |
| `POST /api/ask` | `sarvam-105b` | Streaming Q&A over `evergreen` & `episodic` notes with citations |
| `POST /api/brief` | `bulbul:v3` + `sarvam-105b` | Generates time-aware spoken task briefs in 11 Indic languages + Hinglish |
| `GET /api/status` | Server env check | Checks whether `SARVAM_API_KEY` is configured |

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS + `lucide-react`
- **Local Storage:** IndexedDB via **Dexie.js** + `localStorage`
- **AI Backend:** Sarvam AI REST APIs via Next.js Route Handlers
- **Analytics:** `@vercel/analytics`

---

## Setup Guide

### Prerequisites
- Node.js `18.18+` (recommended `20+` or `22+`)
- `pnpm`
- A **Sarvam AI API key** from [dashboard.sarvam.ai](https://dashboard.sarvam.ai/)

### 1. Install & Configure
```bash
pnpm install
cp .env.example .env.local
```
Set your key in `.env.local`:
```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

### 2. Run Locally
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000). The inbox starts empty—record a voice note, scan a photo, press `⌘K`/`Ctrl+K` to type, or click **Try Sample Hinglish Voice Note**.

### 3. Production Build
```bash
pnpm typecheck
pnpm build
pnpm start
```

*(Optional)* Regenerate the bundled Hinglish demo clip (`public/demo/hinglish-sample.wav`) with:
```bash
SARVAM_API_KEY=your_key pnpm generate:demo-audio
```

---

## Installing as a PWA

- **Android (Chrome):** Open the HTTPS URL → **Install app** *(long-press icon for quick actions)*.
- **iOS (Safari):** Open the HTTPS URL → **Share** → **Add to Home Screen**. *(Use Apple Shortcuts with `https://<your-url>/?capture=voice` for a 1-tap Lock Screen/Action Button trigger.)*
- **Desktop (Chrome/Edge):** Click the install icon in the address bar.

---

## Screens

| Route | Screen |
| --- | --- |
| `/` | Main Capture & Inbox |
| `/scan` | Scan Preview & Intent Chips |
| `/notes/[id]` | Note Detail, Audio Playback & AI Trace |
| `/ask` | Ask Your Notes (Streaming Chat) |
| `/settings` | Personal Dictionary, Languages & Data |

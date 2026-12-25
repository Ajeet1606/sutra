// Generates public/demo/hinglish-sample.wav using Sarvam Bulbul TTS.
// Usage: SARVAM_API_KEY=your_key npm run generate:demo-audio

import fs from "node:fs";
import path from "node:path";

const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) {
  console.error("Missing SARVAM_API_KEY. Run: SARVAM_API_KEY=your_key npm run generate:demo-audio");
  process.exit(1);
}

const sampleScript =
  "Umm, haan ek kaam karna hai Wednesday ko electricity bill pay karna hai... oh and also blog post ke liye WebRTC NAT traversal ka ek rough diagram sketch karna hai. Also Sarvam Dictate aur Next.js PWA caching test karna mat bhoolna.";

const res = await fetch("https://api.sarvam.ai/text-to-speech", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "api-subscription-key": apiKey,
  },
  body: JSON.stringify({
    text: sampleScript,
    language_code: "hi-IN",
    model: "bulbul:v3",
    speaker: "shubh",
    speech_sample_rate: 16000,
  }),
});

if (!res.ok) {
  const err = await res.text();
  console.error(`Sarvam TTS failed (${res.status}):`, err);
  process.exit(1);
}

const data = await res.json();
const base64Audio = data?.audios?.[0];
if (!base64Audio) {
  console.error("No audio returned from Sarvam TTS:", data);
  process.exit(1);
}

const outPath = path.join(process.cwd(), "public", "demo", "hinglish-sample.wav");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, Buffer.from(base64Audio, "base64"));
console.log(`Generated real Hinglish demo audio at ${outPath}`);

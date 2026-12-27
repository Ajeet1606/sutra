export interface IndicLanguage {
  code: string;
  name: string;
  nativeLabel: string;
  shortCode: string;
}

/**
 * The 11 languages supported by Sarvam Bulbul TTS (`bulbul:v3`).
 * Dictate and Document AI also support these plus 11 more Indic languages via "auto".
 */
export const BULBUL_LANGUAGES: IndicLanguage[] = [
  { code: "en-IN", name: "English", nativeLabel: "English", shortCode: "EN" },
  { code: "hi-IN", name: "Hindi", nativeLabel: "हिन्दी", shortCode: "HI" },
  { code: "bn-IN", name: "Bengali", nativeLabel: "বাংলা", shortCode: "BN" },
  { code: "ta-IN", name: "Tamil", nativeLabel: "தமிழ்", shortCode: "TA" },
  { code: "te-IN", name: "Telugu", nativeLabel: "తెలుగు", shortCode: "TE" },
  { code: "kn-IN", name: "Kannada", nativeLabel: "ಕನ್ನಡ", shortCode: "KN" },
  { code: "ml-IN", name: "Malayalam", nativeLabel: "മലയാളം", shortCode: "ML" },
  { code: "mr-IN", name: "Marathi", nativeLabel: "मराठी", shortCode: "MR" },
  { code: "gu-IN", name: "Gujarati", nativeLabel: "ગુજરાતી", shortCode: "GU" },
  { code: "od-IN", name: "Odia", nativeLabel: "ଓଡ଼ିଆ", shortCode: "OD" },
  { code: "pa-IN", name: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", shortCode: "PA" },
];

export const VALID_BULBUL_CODES = new Set(BULBUL_LANGUAGES.map((l) => l.code));

export function getLanguageMeta(code?: string): IndicLanguage | undefined {
  if (!code) return undefined;
  return BULBUL_LANGUAGES.find((l) => l.code === code);
}

export function normalizeBriefLanguage(code?: string): string {
  if (code === "auto") return "auto";
  if (code && VALID_BULBUL_CODES.has(code)) return code;
  return "en-IN";
}

export function getBriefLanguageLabel(code?: string): string {
  if (code === "auto") return "Hinglish";
  return getLanguageMeta(code)?.name ?? "English";
}

export function getCaptureLanguageBadge(code?: string): string {
  if (!code || code === "auto") return "Auto · 22 Indic";
  const meta = getLanguageMeta(code);
  return meta ? `${meta.name} · ${meta.shortCode}` : code.toUpperCase();
}

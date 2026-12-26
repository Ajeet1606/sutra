import { AppSettings, DEFAULT_SETTINGS } from "@/types/note";

const SETTINGS_KEY = "sutra_settings_v1";

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      customVocabulary: Array.isArray(parsed.customVocabulary)
        ? parsed.customVocabulary.filter((t): t is string => typeof t === "string" && t.trim().length > 0).slice(0, 1000)
        : DEFAULT_SETTINGS.customVocabulary,
      autoFileHighConfidence:
        typeof parsed.autoFileHighConfidence === "boolean"
          ? parsed.autoFileHighConfidence
          : DEFAULT_SETTINGS.autoFileHighConfidence,
      keepScreenAwake:
        typeof parsed.keepScreenAwake === "boolean"
          ? parsed.keepScreenAwake
          : DEFAULT_SETTINGS.keepScreenAwake,
      defaultLanguage:
        typeof parsed.defaultLanguage === "string"
          ? parsed.defaultLanguage
          : DEFAULT_SETTINGS.defaultLanguage,
      briefLanguage:
        typeof parsed.briefLanguage === "string"
          ? parsed.briefLanguage
          : DEFAULT_SETTINGS.briefLanguage,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

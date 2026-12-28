"use client";

import { ArrowLeft, AudioLines, Bell, Loader2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  clearAllLocalData,
  db,
  exportNotesAsMarkdown,
} from "@/lib/db";
import { BULBUL_LANGUAGES } from "@/lib/languages";
import { runDemoHinglishVoicePipeline } from "@/lib/pipeline";
import { isIosNeedsInstall, schedulePushReminder } from "@/lib/push";
import { loadSettings, saveSettings } from "@/lib/settings";
import { AppSettings, DEFAULT_SETTINGS } from "@/types/note";

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [addingTerm, setAddingTerm] = useState(false);
  const [termDraft, setTermDraft] = useState("");
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  useEffect(() => {
    setSettings(loadSettings());
  }, []);

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleRemoveTerm = (term: string) => {
    updateSettings({
      ...settings,
      customVocabulary: settings.customVocabulary.filter((t) => t !== term),
    });
  };

  const handleAddTerm = () => {
    const cleaned = termDraft.trim();
    if (!cleaned) {
      setAddingTerm(false);
      return;
    }
    if (
      settings.customVocabulary.length < 1000 &&
      !settings.customVocabulary.some((t) => t.toLowerCase() === cleaned.toLowerCase())
    ) {
      updateSettings({
        ...settings,
        customVocabulary: [...settings.customVocabulary, cleaned],
      });
    }
    setTermDraft("");
    setAddingTerm(false);
  };

  const handleRunDemo = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsDemoRunning(true);
    try {
      const saved = await runDemoHinglishVoicePipeline();
      router.push(`/notes/${saved.id}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to run sample Hinglish voice note."
      );
    } finally {
      setIsDemoRunning(false);
    }
  };

  const handleExport = async () => {
    const allNotes = await db.notes.toArray();
    const md = exportNotesAsMarkdown(allNotes);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateSlug = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `sutra-notes-${dateSlug}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${allNotes.length} notes as Markdown.`);
  };

  const handleTestPush = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (isIosNeedsInstall()) {
      setErrorMessage(
        "On iPhone/iPad, install Sutra to your Home Screen first (Share → Add to Home Screen) to receive Sutra notifications."
      );
      return;
    }
    setIsTestingPush(true);
    try {
      await schedulePushReminder({
        title: "Sutra Test Alert",
        body: "Notifications are working — even when Sutra is closed.",
        fireAtMs: Date.now() + 10_000,
      });
      setStatusMessage("Test notification scheduled — lock your screen or switch apps for 10 seconds.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not schedule test notification."
      );
    } finally {
      setIsTestingPush(false);
    }
  };

  const handleClearConfirm = async () => {
    setClearModalOpen(false);
    await clearAllLocalData();
    setStatusMessage("All local notes cleared.");
  };

  return (
    <div className="min-h-screen flex flex-col max-w-[680px] mx-auto">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-surface px-lg py-md flex items-center gap-sm border-b border-outline">
        <Link
          href="/"
          aria-label="Back to inbox"
          className="inline-flex items-center justify-center w-10 h-10 -ml-sm rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
        </Link>
        <h1 className="font-title text-title-md text-on-surface">Settings</h1>
      </header>

      {/* Settings Sections */}
      <main className="flex-1 px-lg py-lg flex flex-col gap-2xl pb-3xl">
        {statusMessage && (
          <div className="rounded-card bg-surface-subtle border border-outline px-lg py-md">
            <p className="font-body text-body-sm text-on-surface">{statusMessage}</p>
          </div>
        )}
        {errorMessage && (
          <div className="rounded-card bg-surface-card border border-recording/40 px-lg py-md">
            <p className="font-body text-body-sm text-recording text-pretty">{errorMessage}</p>
          </div>
        )}

        {/* Section 1: Custom Vocabulary */}
        <section className="flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <h2 className="font-headline text-headline-md text-on-surface">Personal Dictionary</h2>
            <p className="font-body text-body-sm text-on-surface-muted text-pretty">
              Add names, tech terms, or project names so voice capture never misspells them ({settings.customVocabulary.length}/1000).
            </p>
          </div>

          <div className="rounded-card bg-surface-card border border-outline p-lg flex flex-wrap items-center gap-sm">
            {settings.customVocabulary.map((term) => (
              <span
                key={term}
                className="inline-flex items-center gap-xs rounded-full bg-surface-subtle text-on-surface-subtle border border-outline px-md py-xs font-label text-label-md"
              >
                <span>{term}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTerm(term)}
                  aria-label={`Remove ${term}`}
                  className="inline-flex items-center justify-center text-on-surface-muted hover:text-on-surface"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}

            {addingTerm ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddTerm();
                }}
                className="inline-flex items-center gap-xs"
              >
                <input
                  type="text"
                  autoFocus
                  value={termDraft}
                  onChange={(e) => setTermDraft(e.target.value)}
                  onBlur={handleAddTerm}
                  placeholder="Type term…"
                  className="w-32 rounded-full bg-surface border border-primary px-md py-xs font-label text-label-md text-on-surface focus:outline-none"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingTerm(true)}
                className="inline-flex items-center gap-xs rounded-full bg-transparent text-on-surface-muted border border-outline px-md py-xs font-label text-label-md hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add term</span>
              </button>
            )}
          </div>
        </section>

        {/* Section 2: Capture Preferences */}
        <section className="flex flex-col gap-md">
          <h2 className="font-headline text-headline-md text-on-surface">Capture Preferences</h2>

          <div className="rounded-card bg-surface-card border border-outline px-lg divide-y divide-outline">
            <div className="py-md flex items-center justify-between gap-md">
              <span className="font-body text-body-md text-on-surface">
                Auto-file high-confidence notes
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoFileHighConfidence}
                aria-label="Auto-file high-confidence notes"
                onClick={() =>
                  updateSettings({
                    ...settings,
                    autoFileHighConfidence: !settings.autoFileHighConfidence,
                  })
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-xs transition-colors duration-state-change ${
                  settings.autoFileHighConfidence ? "bg-primary" : "bg-outline"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 rounded-full transition-transform duration-state-change ${
                    settings.autoFileHighConfidence
                      ? "translate-x-5 bg-on-primary"
                      : "translate-x-0 bg-surface-card"
                  }`}
                />
              </button>
            </div>

            <div className="py-md flex items-center justify-between gap-md">
              <span className="font-body text-body-md text-on-surface">
                Keep screen awake while recording
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.keepScreenAwake}
                aria-label="Keep screen awake while recording"
                onClick={() =>
                  updateSettings({
                    ...settings,
                    keepScreenAwake: !settings.keepScreenAwake,
                  })
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-xs transition-colors duration-state-change ${
                  settings.keepScreenAwake ? "bg-primary" : "bg-outline"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 rounded-full transition-transform duration-state-change ${
                    settings.keepScreenAwake
                      ? "translate-x-5 bg-on-primary"
                      : "translate-x-0 bg-surface-card"
                  }`}
                />
              </button>
            </div>

            <div className="py-md flex items-center justify-between gap-md">
              <div className="flex flex-col gap-0.5">
                <label
                  htmlFor="brief-language-select"
                  className="font-body text-body-md text-on-surface"
                >
                  Brief language
                </label>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Spoken audio brief (11 Bulbul languages + Hinglish)
                </span>
              </div>
              <select
                id="brief-language-select"
                value={settings.briefLanguage}
                onChange={(e) =>
                  updateSettings({ ...settings, briefLanguage: e.target.value })
                }
                className="bg-transparent font-mono text-mono-xs uppercase text-on-surface-muted text-right focus:outline-none cursor-pointer shrink-0"
              >
                <option value="auto">Hinglish (Code-mix)</option>
                {BULBUL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="py-md flex items-center justify-between gap-md">
              <div className="flex flex-col gap-0.5">
                <label
                  htmlFor="default-language-select"
                  className="font-body text-body-md text-on-surface"
                >
                  Voice &amp; scan language
                </label>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Auto-detects English &amp; 22 Indian languages
                </span>
              </div>
              <select
                id="default-language-select"
                value={settings.defaultLanguage}
                onChange={(e) =>
                  updateSettings({ ...settings, defaultLanguage: e.target.value })
                }
                className="bg-transparent font-mono text-mono-xs uppercase text-on-surface-muted text-right focus:outline-none cursor-pointer shrink-0"
              >
                <option value="auto">Auto (EN + 22 Indic)</option>
                {BULBUL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Section 3: Demo & Data */}
        <section className="flex flex-col gap-md">
          <h2 className="font-headline text-headline-md text-on-surface">Demo &amp; Data</h2>

          <div className="flex flex-col gap-sm">
            <button
              type="button"
              disabled={isDemoRunning}
              onClick={handleRunDemo}
              className="w-full inline-flex items-center justify-center gap-sm rounded-md bg-surface-card text-on-surface-card border border-outline px-lg py-md font-label text-label-md hover:bg-surface-subtle disabled:opacity-60 transition-colors duration-state-change"
            >
              {isDemoRunning ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
              ) : (
                <AudioLines className="w-[18px] h-[18px]" strokeWidth={1.75} />
              )}
              <span>Try Sample Hinglish Voice Note</span>
            </button>

            <button
              type="button"
              disabled={isTestingPush}
              onClick={() => void handleTestPush()}
              className="w-full inline-flex items-center justify-center gap-sm rounded-md bg-surface-card text-on-surface-card border border-outline px-lg py-md font-label text-label-md hover:bg-surface-subtle disabled:opacity-60 transition-colors duration-state-change"
            >
              {isTestingPush ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
              ) : (
                <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
              )}
              <span>Send Test Notification (10s)</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="w-full inline-flex items-center justify-center rounded-md bg-surface-card text-on-surface-card border border-outline px-lg py-md font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
            >
              Export All Notes (.md)
            </button>

            <button
              type="button"
              onClick={() => setClearModalOpen(true)}
              className="w-full inline-flex items-center justify-center rounded-md bg-surface-card border border-outline text-recording px-lg py-md font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
            >
              Clear Local Data
            </button>
          </div>
        </section>
      </main>

      <ConfirmModal
        open={clearModalOpen}
        title="Clear all local data?"
        description="All locally stored notes, voice memos, and scanned images will be permanently deleted. This cannot be undone."
        confirmLabel="Clear Data"
        onConfirm={() => void handleClearConfirm()}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
}
